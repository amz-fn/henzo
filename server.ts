import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

interface PlayerConn {
  ws: WebSocket;
  champIdx: number;
  side: 'p1' | 'p2';
}

interface Room {
  code: string;
  p1: PlayerConn | null;
  p2: PlayerConn | null;
  inMatch: boolean;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function sendJson(ws: WebSocket | null | undefined, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoomState(room: Room): void {
  const payload = {
    type: 'room_state',
    code: room.code,
    inMatch: room.inMatch,
    p1: room.p1 ? { champIdx: room.p1.champIdx } : null,
    p2: room.p2 ? { champIdx: room.p2.champIdx } : null,
  };
  sendJson(room.p1?.ws, { ...payload, yourSide: 'p1' });
  sendJson(room.p2?.ws, { ...payload, yourSide: 'p2' });
}

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const rooms = new Map<string, Room>();
  const socketToRoom = new Map<WebSocket, { room: Room; side: 'p1' | 'p2' }>();

  const detachSocket = (ws: WebSocket) => {
    const info = socketToRoom.get(ws);
    if (!info) return;
    socketToRoom.delete(ws);
    const { room, side } = info;
    if (side === 'p1') room.p1 = null;
    else room.p2 = null;

    if (!room.p1 && !room.p2) {
      rooms.delete(room.code);
      return;
    }

    // Promote P2 to P1 if P1 left before/after match
    if (!room.p1 && room.p2) {
      room.p1 = room.p2;
      room.p1.side = 'p1';
      room.p2 = null;
      socketToRoom.set(room.p1.ws, { room, side: 'p1' });
    }
    room.inMatch = false;
    const remaining = room.p1 || room.p2;
    sendJson(remaining?.ws, { type: 'opponent_left' });
    broadcastRoomState(room);
  };

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw: Buffer) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const champIdx = Math.max(0, Math.min(4, Number(msg.champIdx) || 0));

      if (type === 'create_room') {
        detachSocket(ws);
        let code = makeRoomCode();
        while (rooms.has(code)) code = makeRoomCode();
        const room: Room = { code, p1: { ws, champIdx, side: 'p1' }, p2: null, inMatch: false };
        rooms.set(code, room);
        socketToRoom.set(ws, { room, side: 'p1' });
        broadcastRoomState(room);
        return;
      }

      if (type === 'join_room') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
          return;
        }
        if (room.p1 && room.p2) {
          sendJson(ws, { type: 'error', message: `Room "${code}" is already full.` });
          return;
        }
        detachSocket(ws);
        if (!room.p1) {
          room.p1 = { ws, champIdx, side: 'p1' };
          socketToRoom.set(ws, { room, side: 'p1' });
        } else {
          room.p2 = { ws, champIdx, side: 'p2' };
          socketToRoom.set(ws, { room, side: 'p2' });
        }
        broadcastRoomState(room);
        return;
      }

      if (type === 'quick_match') {
        detachSocket(ws);
        let openRoom: Room | undefined;
        for (const r of rooms.values()) {
          if (r.p1 && !r.p2 && !r.inMatch && r.p1.ws !== ws) {
            openRoom = r;
            break;
          }
        }
        if (openRoom) {
          openRoom.p2 = { ws, champIdx, side: 'p2' };
          socketToRoom.set(ws, { room: openRoom, side: 'p2' });
          broadcastRoomState(openRoom);
        } else {
          let code = makeRoomCode();
          while (rooms.has(code)) code = makeRoomCode();
          const room: Room = { code, p1: { ws, champIdx, side: 'p1' }, p2: null, inMatch: false };
          rooms.set(code, room);
          socketToRoom.set(ws, { room, side: 'p1' });
          broadcastRoomState(room);
        }
        return;
      }

      const info = socketToRoom.get(ws);
      if (!info) return;
      const { room, side } = info;
      const player = side === 'p1' ? room.p1 : room.p2;
      const other = side === 'p1' ? room.p2 : room.p1;

      if (type === 'select_champ' && player) {
        player.champIdx = champIdx;
        broadcastRoomState(room);
        return;
      }

      if (type === 'start_match') {
        if (!room.p1 || !room.p2) {
          sendJson(ws, { type: 'error', message: 'Waiting for opponent to join the room.' });
          return;
        }
        room.inMatch = true;
        const payload = {
          type: 'match_start',
          code: room.code,
          p1Champ: room.p1.champIdx,
          p2Champ: room.p2.champIdx,
        };
        sendJson(room.p1.ws, payload);
        sendJson(room.p2.ws, payload);
        return;
      }

      if (type === 'action' && other) {
        sendJson(other.ws, {
          type: 'remote_action',
          side,
          actionType: msg.actionType,
          powerIdx: Number(msg.powerIdx) || 0,
          dmgRoll: Number(msg.dmgRoll) || 0.5,
          x: Number(msg.x) || 0,
          tx: Number(msg.tx) || 0,
        });
        return;
      }

      if (type === 'state_sync' && other) {
        sendJson(other.ws, {
          type: 'state_sync',
          p1: msg.p1,
          p2: msg.p2,
        });
        return;
      }

      if (type === 'leave_room') {
        detachSocket(ws);
      }
    });

    ws.on('close', () => detachSocket(ws));
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Champions of the Rift server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
