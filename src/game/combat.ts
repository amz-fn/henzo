import { ChampionDef, POWER_COSTS } from './roster';

export const MAX_FIGHTER_HP = 2000;

export type GameMode = 'duel' | 'practice' | 'tournament' | 'multiplayer';
export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type FighterActionType = 'a' | 'd' | 'f' | 'b' | 'p';

export interface FighterState {
  def: ChampionDef;
  hp: number;
  maxHp: number;
  trailHp: number;
  en: number;
  x: number;
  tx: number;
  face: 1 | -1;
  cd: number;
  blk: number;
  atT: number;
  atD: number;
  atK: number;
  cmb: number;
  hit: number;
  bh: number;
  ph: number;
  lv: number;
  bb: number;
  ko: number;
  sg: number;
}

export interface MatchStats {
  winnerSide: 'player' | 'enemy';
  winnerName: string;
  loserName: string;
  durationSec: number;
  damageDealt: number;
  powersUsed: number;
  mode: GameMode;
}

export function createFighterState(def: ChampionDef, x: number, face: 1 | -1, mode: GameMode): FighterState {
  return {
    def,
    hp: MAX_FIGHTER_HP,
    maxHp: MAX_FIGHTER_HP,
    trailHp: MAX_FIGHTER_HP,
    en: mode === 'practice' ? def.powerCount : 0,
    x,
    tx: x,
    face,
    cd: 0,
    blk: 0,
    atT: 0,
    atD: 0.24,
    atK: 0,
    cmb: 0,
    hit: 0,
    bh: 0,
    ph: 0,
    lv: 0,
    bb: 0,
    ko: 0,
    sg: 1,
  };
}

export function canUsePower(fighter: FighterState, powerIndex: number, mode: GameMode): boolean {
  if (powerIndex < 0 || powerIndex >= fighter.def.powerCount) return false;
  if (mode === 'practice') return true;
  return fighter.en >= POWER_COSTS[powerIndex] - 0.001;
}

export function computeMovementTarget(
  actor: FighterState,
  opponent: FighterState,
  dir: 'f' | 'b',
): number {
  const gap = Math.abs(actor.tx - opponent.tx);
  if (dir === 'f') {
    if (gap <= 2.3) return actor.tx;
    return actor.x + actor.face * Math.min(1.25, gap - 2.1);
  }
  return Math.max(-10, Math.min(10, actor.x - actor.face * 1.25));
}

export function applyDamage(
  target: FighterState,
  rawDamage: number,
  source: FighterState | null,
  forceUnblockable: boolean,
  mode: GameMode,
): { finalDamage: number; blocked: boolean } {
  const blocked = target.blk > 0 && !forceUnblockable;
  const finalDamage = Math.round(blocked ? rawDamage * 0.25 : rawDamage);
  if (blocked) {
    target.bh = 0.25;
  }
  target.hp = Math.max(0, target.hp - finalDamage);
  target.hit = 0.2;

  if (mode === 'practice') {
    if (source) source.en = source.def.powerCount;
    target.en = target.def.powerCount;
  } else {
    if (source && !forceUnblockable) {
      source.en = Math.min(source.def.powerCount, source.en + 0.35);
    }
    if (!forceUnblockable) {
      target.en = Math.min(target.def.powerCount, target.en + 0.22);
    }
  }

  return { finalDamage, blocked };
}

export function consumePowerEnergy(fighter: FighterState, powerIndex: number, mode: GameMode): boolean {
  if (!canUsePower(fighter, powerIndex, mode)) return false;
  if (mode !== 'practice') {
    fighter.en = Math.max(0, fighter.en - POWER_COSTS[powerIndex]);
  }
  return true;
}

export function decideAiAction(
  ai: FighterState,
  player: FighterState,
  rng = Math.random,
): { type: FighterActionType; powerIndex?: number; nextDelay: number } {
  const gap = Math.abs(ai.tx - player.tx);
  if (gap > 3.4) {
    return { type: 'f', nextDelay: 0.16 };
  }
  let highestReady = -1;
  for (let i = ai.def.powerCount - 1; i >= 0; i--) {
    if (ai.en >= POWER_COSTS[i] - 0.001) {
      highestReady = i;
      break;
    }
  }
  if (highestReady >= 0 && rng() < 0.6) {
    return { type: 'p', powerIndex: highestReady, nextDelay: 0.8 + rng() * 0.5 };
  }
  const roll = rng();
  if (roll < 0.64) return { type: 'a', nextDelay: 0.65 + rng() * 0.55 };
  if (roll < 0.84) return { type: 'd', nextDelay: 0.75 + rng() * 0.5 };
  return { type: 'b', nextDelay: 0.5 + rng() * 0.4 };
}
