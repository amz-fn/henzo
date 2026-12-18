import React from 'react';
import { ChampionDef, ROSTER } from '../game/roster';
import { GameMode } from '../game/combat';

interface ChampionSelectProps {
  selectedIdx: number;
  mode: GameMode;
  onSelectPreview: (idx: number) => void;
  onStartMatch: (idx: number) => void;
  onModeChange: (mode: GameMode) => void;
  onOpenTournament: () => void;
  onOpenMultiplayer: () => void;
}

export const ChampionSelect: React.FC<ChampionSelectProps> = ({
  selectedIdx,
  mode,
  onSelectPreview,
  onStartMatch,
  onModeChange,
  onOpenTournament,
  onOpenMultiplayer,
}) => {
  const activeChamp: ChampionDef = ROSTER[selectedIdx] ?? ROSTER[0];

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto px-4 py-4 md:px-10 md:py-6 pointer-events-auto"
      style={{
        background:
          'linear-gradient(180deg, rgba(7,7,15,0.82) 0%, rgba(7,7,15,0.18) 38%, rgba(7,7,15,0.72) 64%, rgba(7,7,15,0.95) 100%)',
      }}
    >
      {/* Top Title Lockup & Mode Toggle */}
      <div className="mx-auto flex w-full max-w-6xl shrink-0 flex-col items-center gap-2.5 pt-4 sm:pt-0">
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-2.5 sm:gap-4" aria-label="Champions of the Rift 3D">
            <svg viewBox="0 0 64 28" className="hidden sm:block h-6 w-14 shrink-0" aria-hidden="true">
              <polygon points="4,14 14,4 24,14 14,24" fill="none" stroke={activeChamp.accent} strokeWidth="1.8" />
              <line x1="28" y1="14" x2="62" y2="14" stroke={activeChamp.color} strokeWidth="1.5" />
            </svg>
            <h1 className="font-display text-xl sm:text-3xl md:text-4xl font-extrabold tracking-[0.14em] text-[#f8fafc] whitespace-nowrap">
              CHAMPIONS OF THE RIFT
            </h1>
            <svg viewBox="0 0 64 28" className="hidden sm:block h-6 w-14 shrink-0" aria-hidden="true">
              <line x1="2" y1="14" x2="36" y2="14" stroke={activeChamp.color} strokeWidth="1.5" />
              <polygon points="40,14 50,4 60,14 50,24" fill="none" stroke={activeChamp.accent} strokeWidth="1.8" />
            </svg>
          </div>
          <p className="mt-1 text-xs md:text-sm text-[#c4cae6]">
            All 5 champions command 8 powers · 2000 HP endurance · 50s unskippable realms & endings
          </p>
        </div>

        {/* Mode Segmented Control & Primary Start CTA */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <div
            className="inline-flex flex-wrap items-center justify-center rounded-lg border border-white/15 bg-[#0f101d]/90 p-1 gap-0.5"
            role="group"
            aria-label="Battle mode"
          >
            <button
              type="button"
              onClick={() => onModeChange('duel')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'duel'
                  ? 'bg-[#eef0ff] text-[#07070d]'
                  : 'text-[#9aa0c0] hover:text-white'
              }`}
            >
              Duel AI
            </button>
            <button
              type="button"
              onClick={() => onModeChange('practice')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'practice'
                  ? 'bg-[#eef0ff] text-[#07070d]'
                  : 'text-[#9aa0c0] hover:text-white'
              }`}
            >
              Showcase · Full Energy
            </button>
            <button
              type="button"
              onClick={onOpenTournament}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'tournament'
                  ? 'bg-[#eef0ff] text-[#07070d]'
                  : 'text-[#9aa0c0] hover:text-white'
              }`}
            >
              Tournament
            </button>
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'multiplayer'
                  ? 'bg-[#eef0ff] text-[#07070d]'
                  : 'text-[#9aa0c0] hover:text-white'
              }`}
            >
              Multiplayer PvP
            </button>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={() => {
              if (mode === 'tournament') onOpenTournament();
              else if (mode === 'multiplayer') onOpenMultiplayer();
              else onStartMatch(selectedIdx);
            }}
            className="rounded-lg px-5 py-2 text-xs md:text-sm font-bold tracking-wide text-[#06060b] transition-transform hover:scale-[1.03] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: activeChamp.accent,
              boxShadow: `0 0 22px ${activeChamp.color}88`,
            }}
          >
            {mode === 'tournament'
              ? `Enter Tournament as ${activeChamp.name}`
              : mode === 'multiplayer'
                ? 'Open PvP Lobby'
                : `Fight as ${activeChamp.name}`}
          </button>
        </div>
      </div>

      {/* Open Showcase Spacer on Desktop so 3D Champion stands visibly above cards */}
      <div className="hidden md:block min-h-36 flex-1 pointer-events-none" />

      {/* 5-Champion Grid */}
      <div className="mx-auto w-full max-w-7xl shrink-0 py-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 md:gap-3">
          {ROSTER.map((champ) => {
            const isSelected = champ.idx === selectedIdx;
            return (
              <button
                key={champ.idx}
                type="button"
                onClick={() => {
                  onSelectPreview(champ.idx);
                  if (mode === 'tournament') onOpenTournament();
                  else if (mode === 'multiplayer') onOpenMultiplayer();
                  else onStartMatch(champ.idx);
                }}
                onMouseEnter={() => onSelectPreview(champ.idx)}
                onFocus={() => onSelectPreview(champ.idx)}
                aria-label={`${champ.name}, ${champ.role}, ${champ.powerCount} powers`}
                className="group relative flex flex-col items-start text-left rounded-xl p-2.5 sm:p-3 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
                style={{
                  backgroundColor: isSelected ? 'rgba(24, 24, 40, 0.96)' : 'rgba(15, 16, 29, 0.88)',
                  border: `1.5px solid ${isSelected ? champ.accent : `${champ.color}aa`}`,
                  boxShadow: isSelected ? `0 0 20px ${champ.color}66` : '0 4px 16px rgba(0,0,0,0.45)',
                }}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className="text-xs sm:text-sm font-bold leading-tight tracking-[0.01em]"
                    style={{ color: champ.accent }}
                  >
                    {champ.name}
                  </span>
                  <span
                    className="text-[11px] font-bold tracking-wider shrink-0"
                    style={{ color: champ.accent }}
                  >
                    ★
                  </span>
                </div>

                <span className="mt-1 text-[11px] sm:text-xs text-[#b2b8da] leading-snug">{champ.role}</span>

                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#8d94b8]">
                  <span className="font-mono-num">{champ.powerCount} Powers</span>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: champ.accent }}>50s Realm</span>
                </div>

                <div className="mt-1.5 w-full truncate text-[11px] text-[#7c83a8]">
                  Ult: {champ.powers[champ.powers.length - 1]}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Flat Controls Legend */}
      <div className="mx-auto shrink-0 pt-1 text-center text-[11px] sm:text-xs text-[#a5abd0] tracking-wide pointer-events-none">
        W Forward · S Back · A Attack · F Defend · Keys 1–8 Powers · Mobile Touch Joystick · P Pause · M Mute
      </div>
    </div>
  );
};
