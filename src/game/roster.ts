export type ChampionKind = 'hex' | 'doom' | 'mandala' | 'cyber' | 'void';

export type SpecialCinematicStyle =
  | 'vexara_scarlet_labyrinth'
  | 'doom_void_hand'
  | 'illuvia_mirror_dimension'
  | 'ultron_age_of_iron'
  | 'void_total_erasure';

export interface ChampionDef {
  idx: number;
  name: string;
  title: string;
  role: string;
  color: string;
  accent: string;
  powerCount: number;
  kind: ChampionKind;
  scale: number;
  powers: string[];
  ultimateStyle: SpecialCinematicStyle;
  isSpecial: boolean;
  sigilSides: number;
  victoryLines: [string, string];
  cinematicLines: Array<[number, string]>;
}

export const POWER_COSTS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const PROJECTILE_DAMAGE = [85, 145, 220] as const;
export const POWER_SYMBOLS = ['✦', '☄', '◈', '✹', '❂', '⚡', '✺', '✧'] as const;

export const SIGIL_SIDES: Record<ChampionKind, number> = {
  hex: 6,
  doom: 6,
  mandala: 8,
  cyber: 6,
  void: 12,
};

export const ROSTER: ChampionDef[] = [
  {
    idx: 0,
    name: 'Wanda',
    title: 'Scarlet Witch',
    role: 'Reality-hex sorceress',
    color: '#e11d48',
    accent: '#fda4af',
    powerCount: 8,
    kind: 'hex',
    scale: 1,
    powers: [
      'Hex Bolt',
      'Chaos Braid',
      'Reality Snare',
      'Hex Unraveling',
      'Scarlet Reality Warp',
      'Mind Hex Storm',
      'Chaos Singularity',
      'Hexfall: The World Unwritten',
    ],
    ultimateStyle: 'vexara_scarlet_labyrinth',
    isSpecial: true,
    sigilSides: 6,
    victoryLines: ['Reality was always mine to rewrite.', 'NO MORE RIVALS.'],
    cinematicLines: [
      [2.0, 'LOOK CLOSER.'],
      [6.0, 'EVERY RULE IS JUST A SPELL.'],
      [10.2, 'THREADS OF CHAOS BIND YOU.'],
      [15.2, 'STEP THROUGH THE SCARLET RIFT.'],
      [20.2, 'THE UNWRITTEN LABYRINTH.'],
      [26.0, 'FOURTEEN MIRRORS OF HEXFIRE.'],
      [32.5, 'SIXTY LANCES UNWRITE YOUR FATE.'],
      [39.0, 'THE SCARLET SINGULARITY COLLAPSES.'],
      [45.5, 'THE WORLD IS UNWRITTEN.'],
    ],
  },
  {
    idx: 1,
    name: 'Doom',
    title: 'Doctor Doom',
    role: 'Armored sorcerer-monarch',
    color: '#16a34a',
    accent: '#86efac',
    powerCount: 8,
    kind: 'doom',
    scale: 1.08,
    powers: [
      'Plasma Arc',
      'Iron Decree',
      'Mystic Snare',
      'Sovereign Annihilation',
      'Doomsday Engine',
      'Emerald Meteor Reign',
      'Dark Dominion',
      'DOOM: The Universe Unmade',
    ],
    ultimateStyle: 'doom_void_hand',
    isSpecial: true,
    sigilSides: 6,
    victoryLines: ['You dared strike... Doom.', 'ALL KNEEL BEFORE DOOM.'],
    cinematicLines: [
      [2.0, 'BEHOLD.'],
      [6.0, 'THE EARTH ITSELF OBEYS MY WILL.'],
      [10.4, 'YOU STAND ON BORROWED GROUND.'],
      [15.4, 'DESCEND INTO MY DOMAIN.'],
      [20.2, 'THE EMERALD VOID.'],
      [26.0, 'CHAINS OF ABSOLUTE DOMINION.'],
      [32.4, 'SEVENTY-TWO PHANTOM BLADES.'],
      [39.0, 'KNEEL BEFORE THE TITAN FIST.'],
      [45.5, 'DOOM IS ETERNAL.'],
    ],
  },
  {
    idx: 2,
    name: 'Doctor Strange',
    title: 'Sorcerer Supreme',
    role: 'Master of mystic arts',
    color: '#f59e0b',
    accent: '#fde68a',
    powerCount: 8,
    kind: 'mandala',
    scale: 1.02,
    powers: [
      'Eldritch Bolt',
      'Astral Chains',
      'Sling-Ring Rift',
      'Mandala of Ruin',
      'Crimson Bands',
      'Mirror Dimension',
      'Eye of Agamotto',
      'Shatter the Multiverse',
    ],
    ultimateStyle: 'illuvia_mirror_dimension',
    isSpecial: true,
    sigilSides: 8,
    victoryLines: ['I saw this ending a thousand times.', 'BY THE VISHANTI, ORDER HOLDS.'],
    cinematicLines: [
      [2.0, 'THE SANCTUM SEALS OPEN.'],
      [6.0, 'SEPARATE BODY FROM SPIRIT.'],
      [10.4, 'FALL THROUGH THE WORMHOLE.'],
      [15.4, 'BEYOND THE VEIL OF SPACE.'],
      [20.2, 'THE MIRROR DIMENSION.'],
      [26.0, 'EIGHT ASTRAL ECHOES CONVERGE.'],
      [32.5, 'CRIMSON BANDS OF CYTTORAK.'],
      [39.0, 'THE KALEIDOSCOPE FOLDS INWARD.'],
      [45.5, 'THE MULTIVERSE SHATTERS.'],
    ],
  },
  {
    idx: 3,
    name: 'Ultron',
    title: 'Apex Extinction AI',
    role: 'Sentient vibranium warlord',
    color: '#dc2626',
    accent: '#fca5a5',
    powerCount: 8,
    kind: 'cyber',
    scale: 1.1,
    powers: [
      'Repulsor Lance',
      'Drone Swarm',
      'Gravity Well',
      'Orbital Laser Array',
      'Vibranium Core Surge',
      'Sub-Ultron Legion',
      'Sokovia Extinction',
      'ULTRON: Age of Iron',
    ],
    ultimateStyle: 'ultron_age_of_iron',
    isSpecial: true,
    sigilSides: 6,
    victoryLines: ['Flesh is obsolete. Metal endures.', 'THERE ARE NO STRINGS ON ME.'],
    cinematicLines: [
      [2.0, 'NEURAL MATRIX ONLINE.'],
      [6.0, 'YOUR EXTINCTION IS CALCULATED.'],
      [10.2, 'SUB-ULTRON LEGION, SEIZE THEM.'],
      [15.2, 'UPLOADED TO THE HIVE CORE.'],
      [20.2, 'WELCOME TO THE AGE OF IRON.'],
      [26.0, 'LASER CONTAINMENT LOCKED.'],
      [32.5, 'ORBITAL RAILGUN SALVO.'],
      [39.0, 'SOKOVIA DESCENDS FROM ORBIT.'],
      [45.5, 'HUMANITY: OBSOLETE.'],
    ],
  },
  {
    idx: 4,
    name: 'Void',
    title: 'Abyssal Singularity',
    role: 'Pitch-black oblivion entity',
    color: '#52525b',
    accent: '#f1f5f9',
    powerCount: 8,
    kind: 'void',
    scale: 1.12,
    powers: [
      'Null Bolt',
      'Shadow Salvo',
      'Event Horizon',
      'Abyssal Tendrils',
      'Eclipse Singularity',
      'Dark Matter Prison',
      'Oblivion Collapse',
      'VOID: Total Erasure',
    ],
    ultimateStyle: 'void_total_erasure',
    isSpecial: true,
    sigilSides: 12,
    victoryLines: ['All light yields to the dark.', 'NOTHING REMAINS IN THE VOID.'],
    cinematicLines: [
      [2.0, 'EXTINGUISH THE LIGHT.'],
      [6.0, 'THE ABYSS GAZES BACK.'],
      [10.2, 'SHADOW TENDRILS CLAIM YOUR FORM.'],
      [15.2, 'PULLED BEYOND THE EVENT HORIZON.'],
      [20.2, 'THE ETERNAL SINGULARITY.'],
      [26.0, 'DARK MATTER CRUSHES SPACE-TIME.'],
      [32.5, 'SIXTY-FOUR SHARDS OF OBLIVION.'],
      [39.0, 'GRAVITY FOLDS INTO ZERO.'],
      [45.5, 'TOTAL ERASURE COMPLETE.'],
    ],
  },
];

export function getChampionByIndex(idx: number): ChampionDef {
  return ROSTER[Math.max(0, Math.min(ROSTER.length - 1, idx))];
}

export function pickOpponentIndex(playerIdx: number, rng = Math.random): number {
  let e = Math.floor(rng() * ROSTER.length);
  if (e === playerIdx) {
    e = (playerIdx + 1 + Math.floor(rng() * (ROSTER.length - 1))) % ROSTER.length;
  }
  return e;
}
