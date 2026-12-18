import { FighterActionType } from './combat';

export interface RoomStatePayload {
  type: 'room_state';
  code: string;
  inMatch: boolean;
  yourSide: 'p1' | 'p2';
  p1: { champIdx: number } | null;
  p2: { champIdx: number } | null;
}

export interface MatchStartPayload {
  type: 'match_start';
  code: string;
  p1Champ: number;
  p2Champ: number;
}

export interface RemoteActionPayload {
  type: 'remote_action';
  side: 'p1' | 'p2';
  actionType: FighterActionType;
  powerIdx: number;
  dmgRoll: number;
  x: number;
  tx: number;
}

export interface StateSyncPayload {
  type: 'state_sync';
  p1: { x: number; tx: number; hp: number; en: number; blk: number };
  p2: { x: number; tx: number; hp: number; en: number; blk: number };
}

export type ServerMessage =
  | RoomStatePayload
  | MatchStartPayload
  | RemoteActionPayload
  | StateSyncPayload
  | { type: 'opponent_left' }
  | { type: 'error'; message: string };

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private onMsg: (msg: ServerMessage) => void;
  private onConnChange: (connected: boolean) => void;

  constructor(onMsg: (msg: ServerMessage) => void, onConnChange: (connected: boolean) => void) {
    this.onMsg = onMsg;
    this.onConnChange = onConnChange;
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const configuredUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
      let wsUrl: string;
      if (configuredUrl) {
        const normalized = configuredUrl.replace(/^http/i, 'ws').replace(/\/+$/, '');
        wsUrl = normalized.endsWith('/ws') ? normalized : `${normalized}/ws`;
      } else if (window.location.hostname.endsWith('.github.io')) {
        this.onConnChange(false);
        reject(new Error('No multiplayer WebSocket server configured for GitHub Pages.'));
        return;
      } else {
        wsUrl = `${window.location.origin.replace(/^http/, 'ws')}/ws`;
      }
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.onConnChange(true);
        resolve();
      };
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as ServerMessage;
          this.onMsg(parsed);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onerror = () => {
        this.onConnChange(false);
        reject(new Error('WebSocket connection error'));
      };
      ws.onclose = () => {
        this.onConnChange(false);
        if (this.ws === ws) this.ws = null;
      };
    });
  }

  send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
