import { ChampionDef, ROSTER, getChampionByIndex } from './roster';

export interface TournamentSlot {
  champIdx: number;
  label: string;
  isPlayer: boolean;
}

export interface TournamentMatch {
  id: string;
  round: 0 | 1 | 2; // 0 = Quarterfinal, 1 = Semifinal, 2 = Grand Final
  a: TournamentSlot | null;
  b: TournamentSlot | null;
  winner: TournamentSlot | null;
}

export interface TournamentState {
  playerChampIdx: number;
  currentRound: 0 | 1 | 2;
  status: 'in_progress' | 'champion' | 'eliminated';
  matches: TournamentMatch[]; // length 7: [QF0, QF1, QF2, QF3, SF0, SF1, FINAL]
}

export const ROUND_NAMES = ['Quarterfinals', 'Semifinals', 'Grand Final'] as const;

export function createTournamentBracket(playerChampIdx: number, rng = Math.random): TournamentState {
  const others = ROSTER.filter((c) => c.idx !== playerChampIdx).map((c) => c.idx);
  // Build 7 challengers around the player across an 8-seed bracket (distinct Void/Wanda/Doom/Strange/Ultron lineup)
  const seeds: number[] = [];
  for (let i = 0; i < 7; i++) {
    seeds.push(others[(i + Math.floor(rng() * others.length)) % others.length]);
  }
  // Guarantee every non-player champion appears in the first 4 unique challenger spots
  const uniqueFirst = [...others];
  for (let i = uniqueFirst.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [uniqueFirst[i], uniqueFirst[j]] = [uniqueFirst[j], uniqueFirst[i]];
  }
  const fullChallengers = [
    uniqueFirst[0],
    uniqueFirst[1],
    uniqueFirst[2],
    uniqueFirst[3],
    seeds[4],
    seeds[5],
    seeds[6],
  ];

  const slot = (idx: number, isPlayer = false): TournamentSlot => ({
    champIdx: idx,
    label: isPlayer ? `${getChampionByIndex(idx).name} (You)` : getChampionByIndex(idx).name,
    isPlayer,
  });

  const matches: TournamentMatch[] = [
    { id: 'QF1', round: 0, a: slot(playerChampIdx, true), b: slot(fullChallengers[0]), winner: null },
    { id: 'QF2', round: 0, a: slot(fullChallengers[1]), b: slot(fullChallengers[2]), winner: null },
    { id: 'QF3', round: 0, a: slot(fullChallengers[3]), b: slot(fullChallengers[4]), winner: null },
    { id: 'QF4', round: 0, a: slot(fullChallengers[5]), b: slot(fullChallengers[6]), winner: null },
    { id: 'SF1', round: 1, a: null, b: null, winner: null },
    { id: 'SF2', round: 1, a: null, b: null, winner: null },
    { id: 'FINAL', round: 2, a: null, b: null, winner: null },
  ];

  return {
    playerChampIdx,
    currentRound: 0,
    status: 'in_progress',
    matches,
  };
}

export function getCurrentPlayerTournamentOpponent(t: TournamentState): ChampionDef | null {
  if (t.status !== 'in_progress') return null;
  const active = t.matches.find((m) => m.round === t.currentRound && (m.a?.isPlayer || m.b?.isPlayer));
  if (!active || !active.a || !active.b) return null;
  const oppSlot = active.a.isPlayer ? active.b : active.a;
  return getChampionByIndex(oppSlot.champIdx);
}

export function recordPlayerTournamentResult(
  state: TournamentState,
  playerWon: boolean,
  rng = Math.random,
): TournamentState {
  const nextMatches = state.matches.map((m) => ({ ...m }));
  const round = state.currentRound;

  const roundMatches = nextMatches.filter((m) => m.round === round);
  roundMatches.forEach((m) => {
    if (!m.a || !m.b) return;
    if (m.a.isPlayer || m.b.isPlayer) {
      const pSlot = m.a.isPlayer ? m.a : m.b;
      const eSlot = m.a.isPlayer ? m.b : m.a;
      m.winner = playerWon ? pSlot : eSlot;
    } else if (!m.winner) {
      m.winner = rng() < 0.5 ? m.a : m.b;
    }
  });

  if (round === 0) {
    nextMatches[4].a = nextMatches[0].winner;
    nextMatches[4].b = nextMatches[1].winner;
    nextMatches[5].a = nextMatches[2].winner;
    nextMatches[5].b = nextMatches[3].winner;
  } else if (round === 1) {
    nextMatches[6].a = nextMatches[4].winner;
    nextMatches[6].b = nextMatches[5].winner;
  }

  if (!playerWon) {
    // Auto-complete remaining bracket matches cleanly so the bracket renders a winner
    if (round === 0) {
      nextMatches[4].winner = nextMatches[4].a ?? nextMatches[4].b;
      nextMatches[5].winner = nextMatches[5].a ?? nextMatches[5].b;
      nextMatches[6].a = nextMatches[4].winner;
      nextMatches[6].b = nextMatches[5].winner;
      nextMatches[6].winner = nextMatches[6].a ?? nextMatches[6].b;
    } else if (round === 1) {
      nextMatches[6].winner = nextMatches[6].a ?? nextMatches[6].b;
    }
    return {
      ...state,
      status: 'eliminated',
      matches: nextMatches,
    };
  }

  if (round === 2) {
    return {
      ...state,
      status: 'champion',
      matches: nextMatches,
    };
  }

  return {
    ...state,
    currentRound: (round + 1) as 0 | 1 | 2,
    matches: nextMatches,
  };
}
