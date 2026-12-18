import assert from 'node:assert/strict';
import test from 'node:test';
import { POWER_COSTS, ROSTER, pickOpponentIndex } from './roster.ts';
import {
  MAX_FIGHTER_HP,
  applyDamage,
  canUsePower,
  computeMovementTarget,
  consumePowerEnergy,
  createFighterState,
  decideAiAction,
} from './combat.ts';
import {
  createTournamentBracket,
  getCurrentPlayerTournamentOpponent,
  recordPlayerTournamentResult,
} from './tournament.ts';

test('roster contains Wanda, Doom, Doctor Strange, Ultron, and Void as 5 special-power champions', () => {
  assert.equal(ROSTER.length, 5);
  assert.deepEqual(
    ROSTER.map((c) => c.name),
    ['Wanda', 'Doom', 'Doctor Strange', 'Ultron', 'Void'],
  );
  for (const champ of ROSTER) {
    assert.equal(champ.isSpecial, true);
    assert.equal(champ.powerCount, 8);
    assert.equal(champ.powers.length, 8);
  }
  assert.equal(ROSTER[4].kind, 'void');
  assert.equal(ROSTER[4].ultimateStyle, 'void_total_erasure');
});

test('fighter starts with doubled 2000 HP endurance', () => {
  const f = createFighterState(ROSTER[4], -4, 1, 'duel');
  assert.equal(MAX_FIGHTER_HP, 2000);
  assert.equal(f.hp, 2000);
  assert.equal(f.maxHp, 2000);
  assert.equal(f.trailHp, 2000);
});

test('practice mode grants full energy and preserves energy on power use', () => {
  const fighter = createFighterState(ROSTER[0], -4, 1, 'practice');
  assert.equal(fighter.en, 8);
  assert.equal(canUsePower(fighter, 7, 'practice'), true);
  assert.equal(consumePowerEnergy(fighter, 7, 'practice'), true);
  assert.equal(fighter.en, 8);
});

test('duel mode enforces power energy costs and deducts energy', () => {
  const fighter = createFighterState(ROSTER[1], -4, 1, 'duel');
  assert.equal(canUsePower(fighter, 0, 'duel'), false);
  fighter.en = 5.5;
  assert.equal(canUsePower(fighter, 4, 'duel'), true);
  assert.equal(canUsePower(fighter, 5, 'duel'), false);
  assert.equal(consumePowerEnergy(fighter, 4, 'duel'), true);
  assert.ok(Math.abs(fighter.en - (5.5 - POWER_COSTS[4])) < 0.001);
});

test('blocking reduces normal damage by 75% unless force-unblockable', () => {
  const player = createFighterState(ROSTER[0], -4, 1, 'duel');
  const enemy = createFighterState(ROSTER[4], 4, -1, 'duel');
  enemy.blk = 1;

  const blockedHit = applyDamage(enemy, 100, player, false, 'duel');
  assert.equal(blockedHit.blocked, true);
  assert.equal(blockedHit.finalDamage, 25);
  assert.equal(enemy.hp, 1975);

  const unblockableHit = applyDamage(enemy, 400, player, true, 'duel');
  assert.equal(unblockableHit.blocked, false);
  assert.equal(unblockableHit.finalDamage, 400);
  assert.equal(enemy.hp, 1575);
});

test('movement stays inside arena bounds and prevents overlapping opponent', () => {
  const p = createFighterState(ROSTER[0], -2, 1, 'duel');
  const e = createFighterState(ROSTER[1], 0, -1, 'duel');
  assert.equal(computeMovementTarget(p, e, 'f'), -2);

  p.x = -9.5;
  p.tx = -9.5;
  assert.equal(computeMovementTarget(p, e, 'b'), -10);
});

test('AI closes distance when far and casts ready powers when in range', () => {
  const player = createFighterState(ROSTER[0], -4, 1, 'duel');
  const ai = createFighterState(ROSTER[3], 4, -1, 'duel');
  assert.equal(decideAiAction(ai, player, () => 0.2).type, 'f');

  ai.tx = -1;
  ai.en = 8;
  const decision = decideAiAction(ai, player, () => 0.1);
  assert.equal(decision.type, 'p');
  assert.equal(decision.powerIndex, 7);
});

test('pickOpponentIndex never picks the player index', () => {
  for (let p = 0; p < ROSTER.length; p++) {
    for (let sample = 0; sample < 20; sample++) {
      assert.notEqual(pickOpponentIndex(p, () => sample / 20), p);
    }
  }
});

test('tournament bracket advances 3 rounds cleanly to champion or elimination', () => {
  let bracket = createTournamentBracket(4, () => 0.25);
  assert.equal(bracket.status, 'in_progress');
  assert.equal(bracket.currentRound, 0);
  assert.equal(bracket.matches.length, 7);
  assert.ok(getCurrentPlayerTournamentOpponent(bracket));

  bracket = recordPlayerTournamentResult(bracket, true, () => 0.4);
  assert.equal(bracket.currentRound, 1);
  assert.equal(bracket.status, 'in_progress');

  bracket = recordPlayerTournamentResult(bracket, true, () => 0.4);
  assert.equal(bracket.currentRound, 2);
  assert.equal(bracket.status, 'in_progress');

  bracket = recordPlayerTournamentResult(bracket, true, () => 0.4);
  assert.equal(bracket.status, 'champion');

  const lostBracket = recordPlayerTournamentResult(createTournamentBracket(0, () => 0.1), false);
  assert.equal(lostBracket.status, 'eliminated');
});
