import React from 'react';
import { getChampionByIndex } from '../game/roster';
import { ROUND_NAMES, TournamentMatch, TournamentState, getCurrentPlayerTournamentOpponent } from '../game/tournament';

interface TournamentBracketModalProps {
  bracket: TournamentState;
  onStartNextMatch: () => void;
  onRestartTournament: () => void;
  onClose: () => void;
}

const MatchCard: React.FC<{ match: TournamentMatch }> = ({ match }) => {
  const renderSlot = (slot: TournamentMatch['a'], isWinner: boolean) => {
    if (!slot) {
      return <div className="px-2.5 py-1.5 text-xs text-[#64748b]">TBD</div>;
    }
    const def = getChampionByIndex(slot.champIdx);
    return (
      <div
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs ${
          isWinner ? 'font-bold bg-white/8' : 'text-[#cbd5e1]'
        }`}
      >
        <span className="truncate" style={{ color: slot.isPlayer ? def.accent : undefined }}>
          {slot.label}
        </span>
        {isWinner && <span className="text-[10px] font-bold text-emerald-400">WIN</span>}
      </div>
    );
  };

  return (
    <div className="overflow-hidden rounded-lg border border-white/12 bg-[#0a0b15]">
      <div className="border-b border-white/10">
        {renderSlot(match.a, Boolean(match.winner && match.a && match.winner.label === match.a.label))}
      </div>
      <div>
        {renderSlot(match.b, Boolean(match.winner && match.b && match.winner.label === match.b.label))}
      </div>
    </div>
  );
};

export const TournamentBracketModal: React.FC<TournamentBracketModalProps> = ({
  bracket,
  onStartNextMatch,
  onRestartTournament,
  onClose,
}) => {
  const playerDef = getChampionByIndex(bracket.playerChampIdx);
  const nextOpp = getCurrentPlayerTournamentOpponent(bracket);
  const qf = bracket.matches.slice(0, 4);
  const sf = bracket.matches.slice(4, 6);
  const final = bracket.matches[6];

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/82 p-4 overflow-y-auto pointer-events-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0f101d] p-5 md:p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <div className="text-xs font-semibold tracking-widest text-[#94a3b8]">
              SINGLE-ELIMINATION CHAMPIONSHIP
            </div>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-wider text-white">
              {bracket.status === 'champion'
                ? 'RIFT TOURNAMENT CHAMPION'
                : bracket.status === 'eliminated'
                  ? 'ELIMINATED IN TOURNAMENT'
                  : `${ROUND_NAMES[bracket.currentRound]} · ${playerDef.name}`}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {bracket.status === 'in_progress' && nextOpp && (
              <button
                type="button"
                onClick={onStartNextMatch}
                className="rounded-lg px-4 py-2 text-xs md:text-sm font-bold text-[#07070d] cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: playerDef.accent }}
              >
                Fight {nextOpp.name}
              </button>
            )}
            <button
              type="button"
              onClick={onRestartTournament}
              className="rounded-lg border border-white/15 bg-[#191b2e] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#242742] cursor-pointer whitespace-nowrap"
            >
              Reset Bracket
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 px-3.5 py-2 text-xs font-medium text-[#cbd5e1] hover:text-white cursor-pointer whitespace-nowrap"
            >
              Roster
            </button>
          </div>
        </div>

        {/* 3-Round Bracket Grid */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#94a3b8] tracking-wide">Quarterfinals</div>
            {qf.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>

          <div className="space-y-6">
            <div className="text-xs font-semibold text-[#94a3b8] tracking-wide">Semifinals</div>
            {sf.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#94a3b8] tracking-wide">Grand Final</div>
            <MatchCard match={final} />
            {final.winner && (
              <div className="rounded-xl border border-white/15 bg-[#090a12] p-3 text-center">
                <div className="text-[11px] text-[#94a3b8]">Tournament Winner</div>
                <div className="mt-1 font-display text-lg font-extrabold text-amber-300">
                  {final.winner.label}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
