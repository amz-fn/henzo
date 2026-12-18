import React from 'react';
import { ChampionDef, POWER_COSTS, POWER_SYMBOLS } from '../game/roster';
import { FighterActionType, GameMode, GamePhase, MAX_FIGHTER_HP, MatchStats } from '../game/combat';
import { TouchJoystick } from './TouchJoystick';

export interface HudDomRefs {
  playerHpBar: React.RefObject<HTMLDivElement | null>;
  playerTrailBar: React.RefObject<HTMLDivElement | null>;
  playerHpText: React.RefObject<HTMLSpanElement | null>;
  playerGems: React.RefObject<HTMLDivElement | null>;
  enemyHpBar: React.RefObject<HTMLDivElement | null>;
  enemyTrailBar: React.RefObject<HTMLDivElement | null>;
  enemyHpText: React.RefObject<HTMLSpanElement | null>;
  enemyGems: React.RefObject<HTMLDivElement | null>;
  slotsWrap: React.RefObject<HTMLDivElement | null>;
  controlsDock: React.RefObject<HTMLDivElement | null>;
  damageLayer: React.RefObject<HTMLDivElement | null>;
  capEl: React.RefObject<HTMLDivElement | null>;
  subEl: React.RefObject<HTMLDivElement | null>;
  pgEl: React.RefObject<HTMLDivElement | null>;
  flashEl: React.RefObject<HTMLDivElement | null>;
  vigEl: React.RefObject<HTMLDivElement | null>;
  tintEl: React.RefObject<HTMLDivElement | null>;
  speedEl: React.RefObject<HTMLDivElement | null>;
  lbTopEl: React.RefObject<HTMLDivElement | null>;
  lbBotEl: React.RefObject<HTMLDivElement | null>;
}

interface CombatHudProps {
  phase: GamePhase;
  mode: GameMode;
  isMobile: boolean;
  playerDef: ChampionDef;
  enemyDef: ChampionDef;
  muted: boolean;
  stats: MatchStats | null;
  refs: HudDomRefs;
  onAction: (type: FighterActionType, powerIdx?: number) => void;
  onHoldMove: (dir: 'f' | 'b' | null) => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestartMatch: () => void;
  onReturnToRoster: () => void;
  onOpenTournamentBracket?: () => void;
}

export const CombatHud: React.FC<CombatHudProps> = ({
  phase,
  mode,
  isMobile,
  playerDef,
  enemyDef,
  muted,
  stats,
  refs,
  onAction,
  onHoldMove,
  onToggleMute,
  onTogglePause,
  onRestartMatch,
  onReturnToRoster,
  onOpenTournamentBracket,
}) => {
  const isPlayingOrOver = phase === 'playing' || phase === 'paused' || phase === 'gameover';
  if (!isPlayingOrOver) return null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Cinematic Post FX Layers */}
      <div
        ref={refs.flashEl}
        className="absolute inset-0 bg-white pointer-events-none"
        style={{ opacity: 0 }}
      />
      <div
        ref={refs.vigEl}
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: 0,
          background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,0.88) 100%)',
        }}
      />
      <div
        ref={refs.tintEl}
        className="absolute inset-0 pointer-events-none"
        style={{ opacity: 0, background: '#00ff66', mixBlendMode: 'color' }}
      />
      <div
        ref={refs.speedEl}
        className="absolute -inset-1/4 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0) 0deg 3deg, rgba(255,255,255,0.4) 3.4deg 4deg)',
          WebkitMask: 'radial-gradient(circle, rgba(0,0,0,0) 22%, #000 70%)',
          mask: 'radial-gradient(circle, rgba(0,0,0,0) 22%, #000 70%)',
          mixBlendMode: 'screen',
        }}
      />
      <div ref={refs.lbTopEl} className="absolute top-0 left-0 right-0 bg-black pointer-events-none" style={{ height: 0 }} />
      <div ref={refs.lbBotEl} className="absolute bottom-0 left-0 right-0 bg-black pointer-events-none" style={{ height: 0 }} />

      {/* Floating Damage Numbers Container */}
      <div ref={refs.damageLayer} className="absolute inset-0 pointer-events-none" />

      {/* Top Vitality & Energy HUD (right padding reserves space for top-right 'aman' emblem) */}
      <div className="relative z-20 flex items-start justify-between gap-1.5 pl-2 pr-24 pt-2 sm:gap-4 sm:pl-6 sm:pr-32 sm:pt-4">
        {/* Player Bar */}
        <div className="min-w-0 flex-1 max-w-md rounded-lg border border-white/10 bg-[#0b0c17]/80 px-2 py-1.5 sm:px-3 sm:py-2">
          <div className="flex items-baseline justify-between gap-1.5">
            <span className="truncate text-[11px] sm:text-sm font-bold" style={{ color: playerDef.accent }}>
              {playerDef.name}
            </span>
            <span ref={refs.playerHpText} className="font-mono-num text-[11px] sm:text-xs font-bold text-white shrink-0">
              {MAX_FIGHTER_HP}
            </span>
          </div>
          <div className="relative mt-1 h-2.5 sm:h-3 w-full overflow-hidden rounded-sm bg-black/75">
            <div
              ref={refs.playerTrailBar}
              className="absolute inset-y-0 left-0 bg-white/75"
              style={{ width: '100%' }}
            />
            <div
              ref={refs.playerHpBar}
              className="absolute inset-y-0 left-0"
              style={{ width: '100%', backgroundColor: '#4ade80' }}
            />
          </div>
          <div ref={refs.playerGems} className="mt-1.5 flex gap-0.5 sm:gap-1">
            {Array.from({ length: playerDef.powerCount }).map((_, idx) => (
              <div
                key={idx}
                className="h-1.5 sm:h-2 flex-1 overflow-hidden rounded-xs bg-black/80 border border-white/10"
              >
                <div
                  className="h-full"
                  style={{
                    width: mode === 'practice' ? '100%' : '0%',
                    backgroundColor: playerDef.accent,
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Center Compact Utility Buttons */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title="Mute (M)"
            className="grid h-7 w-7 sm:h-9 sm:w-9 place-items-center rounded-lg border border-white/15 bg-[#0d0e1a]/88 text-[#e2e8f0] hover:border-white/40 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              {muted ? (
                <path d="M22 9l-6 6M16 9l6 6" />
              ) : (
                <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14" />
              )}
            </svg>
          </button>
          {mode !== 'multiplayer' && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game (P)"
              title="Pause (P)"
              className="grid h-7 w-7 sm:h-9 sm:w-9 place-items-center rounded-lg border border-white/15 bg-[#0d0e1a]/88 text-[#e2e8f0] hover:border-white/40 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnToRoster();
            }}
            aria-label="Choose champion (R)"
            title="Switch Champion (R)"
            className="grid h-7 w-7 sm:h-9 sm:w-9 place-items-center rounded-lg border border-white/15 bg-[#0d0e1a]/88 text-[#e2e8f0] hover:border-white/40 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
        </div>

        {/* Enemy Bar */}
        <div className="min-w-0 flex-1 max-w-md rounded-lg border border-white/10 bg-[#0b0c17]/80 px-2 py-1.5 sm:px-3 sm:py-2 text-right">
          <div className="flex items-baseline justify-between gap-1.5">
            <span ref={refs.enemyHpText} className="font-mono-num text-[11px] sm:text-xs font-bold text-white shrink-0">
              {MAX_FIGHTER_HP}
            </span>
            <span className="truncate text-[11px] sm:text-sm font-bold" style={{ color: enemyDef.accent }}>
              {enemyDef.name}
            </span>
          </div>
          <div className="relative mt-1 h-2.5 sm:h-3 w-full overflow-hidden rounded-sm bg-black/75">
            <div
              ref={refs.enemyTrailBar}
              className="absolute inset-y-0 right-0 bg-white/75"
              style={{ width: '100%' }}
            />
            <div
              ref={refs.enemyHpBar}
              className="absolute inset-y-0 right-0"
              style={{ width: '100%', backgroundColor: '#f87171' }}
            />
          </div>
          <div ref={refs.enemyGems} className="mt-1.5 flex flex-row-reverse gap-0.5 sm:gap-1">
            {Array.from({ length: enemyDef.powerCount }).map((_, idx) => (
              <div
                key={idx}
                className="h-1.5 sm:h-2 flex-1 overflow-hidden rounded-xs bg-black/80 border border-white/10"
              >
                <div
                  className="h-full ml-auto"
                  style={{
                    width: mode === 'practice' ? '100%' : '0%',
                    backgroundColor: enemyDef.accent,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cinematic Captions, Subtitles & Progress Bar (Unskippable for both Player & Opponent) */}
      <div
        ref={refs.capEl}
        className="absolute left-2 right-2 bottom-24 md:bottom-28 text-center font-display font-extrabold tracking-[0.2em] text-lg md:text-4xl pointer-events-none"
        style={{ opacity: 0, textShadow: '0 0 24px currentColor' }}
      />
      <div
        ref={refs.subEl}
        className="absolute inset-x-4 md:inset-x-28 bottom-3 md:bottom-4 text-center font-bold tracking-[0.16em] text-xs md:text-xl text-white pointer-events-none"
        style={{ opacity: 0, textShadow: '0 2px 14px #000, 0 0 8px #000' }}
      />
      <div
        ref={refs.pgEl}
        className="absolute left-0 bottom-0 h-1 bg-white/70 pointer-events-none"
        style={{ width: 0 }}
      />

      {/* Bottom Controls Dock (Mobile Joystick vs Desktop Bar + Clickable Power Symbols) */}
      <div
        ref={refs.controlsDock}
        className="absolute inset-x-0 bottom-3 z-20 flex items-end justify-between gap-2 px-3 sm:gap-3 sm:px-6 pointer-events-none"
      >
        {/* Left Control Zone: Virtual Touch Joystick on Mobile OR Action Buttons on Desktop */}
        {isMobile ? (
          <TouchJoystick
            accentColor={playerDef.accent}
            onHoldMove={onHoldMove}
            onAction={(type) => onAction(type)}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={() => onHoldMove('b')}
              onPointerUp={() => onHoldMove(null)}
              onPointerLeave={() => onHoldMove(null)}
              onClick={(e) => e.currentTarget.blur()}
              className="rounded-lg border border-white/15 bg-[#0d0e1b]/88 px-3 py-2 text-xs font-semibold text-[#eef0ff] hover:border-white/40 active:scale-95 cursor-pointer"
            >
              Back (S)
            </button>
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={() => onHoldMove('f')}
              onPointerUp={() => onHoldMove(null)}
              onPointerLeave={() => onHoldMove(null)}
              onClick={(e) => e.currentTarget.blur()}
              className="rounded-lg border border-white/15 bg-[#0d0e1b]/88 px-3 py-2 text-xs font-semibold text-[#eef0ff] hover:border-white/40 active:scale-95 cursor-pointer"
            >
              Forward (W)
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onAction('a');
              }}
              className="rounded-lg border border-white/20 bg-[#17192d]/92 px-3.5 py-2 text-xs font-bold text-white hover:border-white/50 active:scale-95 cursor-pointer"
            >
              Attack (A)
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onAction('d');
              }}
              className="rounded-lg border border-white/15 bg-[#0d0e1b]/88 px-3 py-2 text-xs font-semibold text-[#eef0ff] hover:border-white/40 active:scale-95 cursor-pointer"
            >
              Defend (F)
            </button>
          </div>
        )}

        {/* Right Control Zone: Clickable Special Power Symbols (Grid on Mobile, Row on Desktop) */}
        <div
          ref={refs.slotsWrap}
          className={
            isMobile
              ? 'grid grid-cols-4 gap-1.5 pointer-events-auto'
              : 'flex flex-wrap items-center justify-end gap-2 pointer-events-auto'
          }
        >
          {playerDef.powers.map((powerName, j) => {
            const isUlt = j === playerDef.powerCount - 1;
            const symbol = isUlt
              ? playerDef.kind === 'doom'
                ? '☠'
                : playerDef.kind === 'hex'
                  ? '✺'
                  : playerDef.kind === 'cyber'
                    ? '✧'
                    : playerDef.kind === 'void'
                      ? '◉'
                      : '❂'
              : POWER_SYMBOLS[j];
            return (
              <button
                key={j}
                type="button"
                tabIndex={-1}
                data-power-slot={j}
                aria-label={`${powerName} (Key ${j + 1}, Cost ${POWER_COSTS[j]})`}
                title={`${powerName} · Cost ${POWER_COSTS[j]}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onAction('p', j);
                }}
                className="relative grid h-11 w-11 md:h-13 md:w-13 place-items-center rounded-full text-lg md:text-2xl transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                style={{
                  border: `2px solid ${playerDef.color}`,
                  background: 'radial-gradient(circle, rgba(16,18,32,0.85), rgba(5,5,12,0.96))',
                  color: playerDef.accent,
                  boxShadow: `0 0 14px ${playerDef.color}80`,
                }}
              >
                <span aria-hidden="true">{symbol}</span>
                {!isMobile && (
                  <span className="absolute -top-1 -left-1 rounded bg-black px-1 text-[10px] font-bold text-white font-mono-num">
                    {j + 1}
                  </span>
                )}
                <span
                  className="absolute -bottom-1 -right-1 rounded px-1 text-[10px] font-bold text-black font-mono-num"
                  style={{ backgroundColor: playerDef.accent }}
                >
                  {POWER_COSTS[j]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pause Modal */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/75 pointer-events-auto px-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0f101d] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold tracking-wider text-white">DUEL PAUSED</h2>
            <p className="mt-1.5 text-xs text-[#9aa0c0]">
              {playerDef.name} vs {enemyDef.name}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full rounded-lg py-2.5 text-sm font-bold text-[#07070d] cursor-pointer"
                style={{ backgroundColor: playerDef.accent }}
              >
                Resume Duel
              </button>
              <button
                type="button"
                onClick={onRestartMatch}
                className="w-full rounded-lg border border-white/15 bg-[#191b2e] py-2.5 text-sm font-semibold text-white hover:bg-[#23263f] cursor-pointer"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={onReturnToRoster}
                className="w-full rounded-lg border border-white/10 bg-transparent py-2.5 text-sm font-medium text-[#b4bad8] hover:text-white cursor-pointer"
              >
                Choose Champion
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {phase === 'gameover' && stats && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/75 pointer-events-auto px-4">
          <div
            className="w-full max-w-md rounded-2xl border bg-[#0f101d] p-6 text-center shadow-2xl"
            style={{ borderColor: `${playerDef.accent}66` }}
          >
            <div className="text-xs font-semibold tracking-widest text-[#9aa0c0]">
              {stats.winnerSide === 'player' ? 'ASCENSION COMPLETE' : 'DEFEATED IN THE RIFT'}
            </div>
            <h2
              className="mt-1 font-display text-3xl md:text-4xl font-extrabold tracking-wider"
              style={{ color: stats.winnerSide === 'player' ? playerDef.accent : '#f87171' }}
            >
              {stats.winnerSide === 'player' ? 'VICTORY' : 'DEFEAT'}
            </h2>
            <p className="mt-1 text-sm text-[#cbd5e1]">
              {stats.winnerName} prevailed over {stats.loserName}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5 rounded-xl border border-white/10 bg-[#080912] p-3">
              <div>
                <div className="text-[11px] text-[#8389ae]">Duration</div>
                <div className="mt-0.5 font-mono-num text-lg font-bold text-white">
                  {Math.round(stats.durationSec)}s
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8389ae]">Damage</div>
                <div className="mt-0.5 font-mono-num text-lg font-bold text-white">
                  {Math.round(stats.damageDealt)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8389ae]">Powers</div>
                <div className="mt-0.5 font-mono-num text-lg font-bold text-white">
                  {stats.powersUsed}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
              {stats.mode === 'tournament' && onOpenTournamentBracket ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onOpenTournamentBracket}
                  className="flex-1 rounded-lg py-2.5 text-sm font-bold text-[#07070d] cursor-pointer"
                  style={{ backgroundColor: playerDef.accent }}
                >
                  Continue Bracket
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestartMatch}
                  className="flex-1 rounded-lg py-2.5 text-sm font-bold text-[#07070d] cursor-pointer"
                  style={{ backgroundColor: playerDef.accent }}
                >
                  Play Again
                </button>
              )}
              <button
                type="button"
                onClick={onReturnToRoster}
                className="flex-1 rounded-lg border border-white/15 bg-[#191b2e] py-2.5 text-sm font-semibold text-white hover:bg-[#23263f] cursor-pointer"
              >
                Choose Champion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
