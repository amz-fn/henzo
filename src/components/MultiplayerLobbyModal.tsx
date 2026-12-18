import React, { useState } from 'react';
import { ROSTER, getChampionByIndex } from '../game/roster';
import { RoomStatePayload } from '../game/multiplayer';

interface MultiplayerLobbyModalProps {
  connected: boolean;
  room: RoomStatePayload | null;
  errorMsg: string;
  selectedIdx: number;
  onSelectChamp: (idx: number) => void;
  onCreateRoom: () => void;
  onQuickMatch: () => void;
  onJoinRoom: (code: string) => void;
  onStartMatch: () => void;
  onClose: () => void;
}

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  connected,
  room,
  errorMsg,
  selectedIdx,
  onSelectChamp,
  onCreateRoom,
  onQuickMatch,
  onJoinRoom,
  onStartMatch,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState('');

  const p1Def = room?.p1 ? getChampionByIndex(room.p1.champIdx) : null;
  const p2Def = room?.p2 ? getChampionByIndex(room.p2.champIdx) : null;

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/82 p-4 overflow-y-auto pointer-events-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0f101d] p-5 md:p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div>
            <div className="text-xs font-semibold tracking-widest text-[#94a3b8]">
              ONLINE MULTIPLAYER ARENA
            </div>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-wider text-white">
              {room ? `ROOM ${room.code}` : 'LIVE PVP DUEL'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-[#cbd5e1] hover:text-white cursor-pointer"
          >
            Back
          </button>
        </div>

        <p className="mt-3 text-xs text-[#b4bad8]">
          {connected
            ? 'Both players watch all 50-second power cinematics and victory scenes together with zero skipping.'
            : errorMsg
              ? 'Live PvP server not connected.'
              : 'Connecting to battle server...'}
        </p>

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {!room ? (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onQuickMatch}
              disabled={!connected}
              className="rounded-xl bg-[#eef0ff] px-4 py-3 text-sm font-bold text-[#07070d] hover:bg-white disabled:opacity-40 cursor-pointer"
            >
              Quick Match
            </button>
            <button
              type="button"
              onClick={onCreateRoom}
              disabled={!connected}
              className="rounded-xl border border-white/20 bg-[#191b2e] px-4 py-3 text-sm font-bold text-white hover:bg-[#23263f] disabled:opacity-40 cursor-pointer"
            >
              Create Room Code
            </button>

            <form
              className="sm:col-span-2 flex gap-2 pt-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim()) onJoinRoom(joinCode);
              }}
            >
              <input
                type="text"
                maxLength={6}
                placeholder="Enter room code (e.g. A7KQ)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="flex-1 rounded-lg border border-white/15 bg-[#080912] px-3 py-2 text-sm text-white placeholder-[#64748b] focus:border-white/40 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!connected || !joinCode.trim()}
                className="rounded-lg border border-white/20 bg-[#1d2036] px-4 py-2 text-xs font-bold text-white hover:bg-[#292d4a] disabled:opacity-40 cursor-pointer"
              >
                Join Room
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/15 bg-[#090a13] p-3.5">
                <div className="text-[11px] font-semibold text-[#94a3b8]">
                  Player 1 {room.yourSide === 'p1' ? '(You)' : '(Opponent)'}
                </div>
                <div className="mt-1 text-base font-bold" style={{ color: p1Def?.accent || '#fff' }}>
                  {p1Def?.name || 'Waiting...'}
                </div>
                <div className="text-xs text-[#94a3b8]">{p1Def?.title}</div>
              </div>

              <div className="rounded-xl border border-white/15 bg-[#090a13] p-3.5">
                <div className="text-[11px] font-semibold text-[#94a3b8]">
                  Player 2 {room.yourSide === 'p2' ? '(You)' : '(Opponent)'}
                </div>
                <div className="mt-1 text-base font-bold" style={{ color: p2Def?.accent || '#94a3b8' }}>
                  {p2Def ? p2Def.name : 'Share code to invite opponent'}
                </div>
                <div className="text-xs text-[#94a3b8]">
                  {p2Def ? p2Def.title : `Room Code: ${room.code}`}
                </div>
              </div>
            </div>

            {/* Champion Picker inside Lobby */}
            <div>
              <div className="mb-2 text-xs font-semibold text-[#cbd5e1]">Select Your Champion</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {ROSTER.map((champ) => {
                  const active = champ.idx === selectedIdx;
                  return (
                    <button
                      key={champ.idx}
                      type="button"
                      onClick={() => onSelectChamp(champ.idx)}
                      className="rounded-lg border px-2.5 py-2 text-left text-xs font-bold cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? champ.accent : 'rgba(255,255,255,0.12)',
                        backgroundColor: active ? 'rgba(255,255,255,0.1)' : '#090a13',
                        color: champ.accent,
                      }}
                    >
                      <div className="truncate">{champ.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <div className="text-xs text-[#94a3b8]">
                {room.p2 ? 'Both fighters ready' : `Waiting in Room ${room.code}...`}
              </div>
              {room.yourSide === 'p1' ? (
                <button
                  type="button"
                  disabled={!room.p2}
                  onClick={onStartMatch}
                  className="rounded-lg bg-emerald-400 px-5 py-2 text-xs font-bold text-[#05060b] hover:bg-emerald-300 disabled:opacity-40 cursor-pointer"
                >
                  Start Live Match
                </button>
              ) : (
                <span className="text-xs font-semibold text-amber-300">
                  Waiting for host to start...
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
