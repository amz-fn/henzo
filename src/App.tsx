import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChampionDef, PROJECTILE_DAMAGE, ROSTER, getChampionByIndex, pickOpponentIndex } from './game/roster';
import {
  FighterActionType,
  FighterState,
  GameMode,
  GamePhase,
  MatchStats,
  applyDamage,
  canUsePower,
  computeMovementTarget,
  consumePowerEnergy,
  createFighterState,
  decideAiAction,
} from './game/combat';
import {
  TournamentState,
  createTournamentBracket,
  getCurrentPlayerTournamentOpponent,
  recordPlayerTournamentResult,
} from './game/tournament';
import { MultiplayerClient, RoomStatePayload, ServerMessage } from './game/multiplayer';
import { ArenaWorld, createArenaWorld, makeSprite } from './game/arena';
import { FighterRig, animateFighter, buildFighterMesh } from './game/fighters';
import { CinematicContext, CinematicOverlayState, createCinematic, endCinematic, tickCinematic } from './game/cinematics';
import { VictoryShowContext, endVictoryShow, startVictoryShow, tickVictoryShow } from './game/victory';
import { soundEngine } from './game/audio';
import { ChampionSelect } from './components/ChampionSelect';
import { CombatHud, HudDomRefs } from './components/CombatHud';
import { TournamentBracketModal } from './components/TournamentBracketModal';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';

interface ActiveShot {
  sprite: THREE.Sprite;
  src: FighterState;
  target: FighterState;
  dmg: number;
  powerIdx: number;
  y: number;
  heavy: boolean;
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('mobile') === '1') return true;
  const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent);
  return coarse || uaMobile || window.innerWidth <= 820;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [mode, setMode] = useState<GameMode>('duel');
  const [isMobile, setIsMobile] = useState<boolean>(() => detectMobileDevice());
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [playerDef, setPlayerDef] = useState<ChampionDef>(ROSTER[0]);
  const [enemyDef, setEnemyDef] = useState<ChampionDef>(ROSTER[4]);
  const [muted, setMuted] = useState<boolean>(false);
  const [matchStats, setMatchStats] = useState<MatchStats | null>(null);

  // Tournament modal & bracket state
  const [tournament, setTournament] = useState<TournamentState | null>(null);
  const [showTournamentModal, setShowTournamentModal] = useState<boolean>(false);

  // Multiplayer lobby & WebSocket state
  const [showMultiplayerModal, setShowMultiplayerModal] = useState<boolean>(false);
  const [mpConnected, setMpConnected] = useState<boolean>(false);
  const [mpRoom, setMpRoom] = useState<RoomStatePayload | null>(null);
  const [mpError, setMpError] = useState<string>('');
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const mpSideRef = useRef<'p1' | 'p2'>('p1');

  const hudRefs: HudDomRefs = {
    playerHpBar: useRef<HTMLDivElement | null>(null),
    playerTrailBar: useRef<HTMLDivElement | null>(null),
    playerHpText: useRef<HTMLSpanElement | null>(null),
    playerGems: useRef<HTMLDivElement | null>(null),
    enemyHpBar: useRef<HTMLDivElement | null>(null),
    enemyTrailBar: useRef<HTMLDivElement | null>(null),
    enemyHpText: useRef<HTMLSpanElement | null>(null),
    enemyGems: useRef<HTMLDivElement | null>(null),
    slotsWrap: useRef<HTMLDivElement | null>(null),
    controlsDock: useRef<HTMLDivElement | null>(null),
    damageLayer: useRef<HTMLDivElement | null>(null),
    capEl: useRef<HTMLDivElement | null>(null),
    subEl: useRef<HTMLDivElement | null>(null),
    pgEl: useRef<HTMLDivElement | null>(null),
    flashEl: useRef<HTMLDivElement | null>(null),
    vigEl: useRef<HTMLDivElement | null>(null),
    tintEl: useRef<HTMLDivElement | null>(null),
    speedEl: useRef<HTMLDivElement | null>(null),
    lbTopEl: useRef<HTMLDivElement | null>(null),
    lbBotEl: useRef<HTMLDivElement | null>(null),
  };

  // Mutable simulation state held in ref so 60Hz loop never triggers React re-renders
  const simRef = useRef<{
    world: ArenaWorld | null;
    phase: GamePhase;
    mode: GameMode;
    selectedIdx: number;
    mpSide: 'p1' | 'p2';
    previewRig: FighterRig | null;
    player: FighterState | null;
    playerRig: FighterRig | null;
    enemy: FighterState | null;
    enemyRig: FighterRig | null;
    shots: ActiveShot[];
    cine: CinematicContext | null;
    vic: VictoryShowContext | null;
    elapsed: number;
    matchTime: number;
    damageDealt: number;
    powersUsed: number;
    over: boolean;
    winnerSide: 'player' | 'enemy';
    aiTimer: number;
    syncTimer: number;
    holdDir: 'f' | 'b' | null;
    holdStepTimer: number;
    camTargetPos: THREE.Vector3;
    camTargetLook: THREE.Vector3;
    camState: { fov: number; roll: number; shake: number; flash: number; hitstop: number };
    pendingTimeouts: number[];
  }>({
    world: null,
    phase: 'title',
    mode: 'duel',
    selectedIdx: 0,
    mpSide: 'p1',
    previewRig: null,
    player: null,
    playerRig: null,
    enemy: null,
    enemyRig: null,
    shots: [],
    cine: null,
    vic: null,
    elapsed: 0,
    matchTime: 0,
    damageDealt: 0,
    powersUsed: 0,
    over: false,
    winnerSide: 'player',
    aiTimer: 0.9,
    syncTimer: 0.25,
    holdDir: null,
    holdStepTimer: 0,
    camTargetPos: new THREE.Vector3(0, 3.4, 14.5),
    camTargetLook: new THREE.Vector3(0, 2.3, 0),
    camState: { fov: 48, roll: 0, shake: 0, flash: 0, hitstop: 0 },
    pendingTimeouts: [],
  });

  // Auto-detect mobile / coarse pointer on resize
  useEffect(() => {
    const updateMobile = () => setIsMobile(detectMobileDevice());
    updateMobile();
    window.addEventListener('resize', updateMobile);
    return () => window.removeEventListener('resize', updateMobile);
  }, []);

  useEffect(() => {
    simRef.current.phase = phase;
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    simRef.current.mode = mode;
  }, [mode]);

  const spawnDamagePop = useCallback((x: number, y: number, text: string | number, color: string) => {
    const world = simRef.current.world;
    const layer = hudRefs.damageLayer.current;
    if (!world || !layer) return;
    const v = new THREE.Vector3(x, y, 0).project(world.camera);
    if (v.z < -1 || v.z > 1) return;
    const el = document.createElement('div');
    el.className = 'damage-pop text-xl md:text-2xl';
    el.textContent = String(text);
    el.style.color = color;
    el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`;
    layer.appendChild(el);
    window.setTimeout(() => el.remove(), 900);
  }, []);

  const clearOverlayNodes = useCallback(() => {
    if (hudRefs.capEl.current) hudRefs.capEl.current.style.opacity = '0';
    if (hudRefs.subEl.current) hudRefs.subEl.current.style.opacity = '0';
    if (hudRefs.pgEl.current) hudRefs.pgEl.current.style.width = '0%';
    if (hudRefs.flashEl.current) hudRefs.flashEl.current.style.opacity = '0';
    if (hudRefs.vigEl.current) hudRefs.vigEl.current.style.opacity = '0';
    if (hudRefs.tintEl.current) hudRefs.tintEl.current.style.opacity = '0';
    if (hudRefs.speedEl.current) hudRefs.speedEl.current.style.opacity = '0';
    if (hudRefs.lbTopEl.current) hudRefs.lbTopEl.current.style.height = '0';
    if (hudRefs.lbBotEl.current) hudRefs.lbBotEl.current.style.height = '0';
  }, []);

  const cleanupMatchEntities = useCallback(() => {
    const sim = simRef.current;
    sim.pendingTimeouts.forEach((id) => window.clearTimeout(id));
    sim.pendingTimeouts = [];
    if (sim.world) {
      if (sim.cine) {
        endCinematic(sim.cine, sim.world);
        sim.cine = null;
      }
      if (sim.vic) {
        endVictoryShow(sim.vic, sim.world);
        sim.vic = null;
      }
      if (sim.playerRig) {
        sim.world.scene.remove(sim.playerRig.root);
        sim.playerRig = null;
      }
      if (sim.enemyRig) {
        sim.world.scene.remove(sim.enemyRig.root);
        sim.enemyRig = null;
      }
      if (sim.previewRig) {
        sim.world.scene.remove(sim.previewRig.root);
        sim.previewRig = null;
      }
      sim.shots.forEach((s) => sim.world?.scene.remove(s.sprite));
      sim.shots = [];
      sim.world.restoreAtmosphere();
    }
    clearOverlayNodes();
  }, [clearOverlayNodes]);

  const spawnPreviewChampion = useCallback((idx: number) => {
    const sim = simRef.current;
    if (!sim.world) return;
    if (sim.previewRig) {
      sim.world.scene.remove(sim.previewRig.root);
      sim.previewRig = null;
    }
    const def = getChampionByIndex(idx);
    const { root, rig } = buildFighterMesh(def, sim.world.glowTex);
    root.position.set(0, 0, 0);
    sim.world.scene.add(root);
    sim.previewRig = rig;
  }, []);

  const handleSelectPreview = useCallback(
    (idx: number) => {
      setSelectedIdx(idx);
      simRef.current.selectedIdx = idx;
      if (simRef.current.phase === 'title') {
        spawnPreviewChampion(idx);
      }
    },
    [spawnPreviewChampion],
  );

  const startMatch = useCallback(
    (champIdx: number, explicitOppIdx?: number, mpSide: 'p1' | 'p2' = 'p1') => {
      soundEngine.unlock();
      const sim = simRef.current;
      if (!sim.world) return;
      cleanupMatchEntities();

      const pDef = getChampionByIndex(champIdx);
      const oppIdx = explicitOppIdx !== undefined ? explicitOppIdx : pickOpponentIndex(champIdx);
      const eDef = getChampionByIndex(oppIdx);

      // Left fighter is P1 (-4, +1), Right fighter is P2 (+4, -1)
      const pOnLeft = mpSide === 'p1';
      const pX = pOnLeft ? -4 : 4;
      const pFace: 1 | -1 = pOnLeft ? 1 : -1;
      const eX = pOnLeft ? 4 : -4;
      const eFace: 1 | -1 = pOnLeft ? -1 : 1;

      const pState = createFighterState(pDef, pX, pFace, sim.mode);
      const eState = createFighterState(eDef, eX, eFace, sim.mode);

      const pBuilt = buildFighterMesh(pDef, sim.world.glowTex);
      pBuilt.root.position.set(pX, 0, 0);
      pBuilt.root.rotation.y = pFace * (Math.PI / 2);
      sim.world.scene.add(pBuilt.root);

      const eBuilt = buildFighterMesh(eDef, sim.world.glowTex);
      eBuilt.root.position.set(eX, 0, 0);
      eBuilt.root.rotation.y = eFace * (Math.PI / 2);
      sim.world.scene.add(eBuilt.root);

      sim.mpSide = mpSide;
      sim.player = pState;
      sim.playerRig = pBuilt.rig;
      sim.enemy = eState;
      sim.enemyRig = eBuilt.rig;
      sim.over = false;
      sim.matchTime = 0;
      sim.damageDealt = 0;
      sim.powersUsed = 0;
      sim.aiTimer = 0.85;
      sim.syncTimer = 0.25;
      sim.holdDir = null;
      sim.camState = { fov: 48, roll: 0, shake: 0, flash: 0, hitstop: 0 };
      const aspect = sim.world.camera.aspect || 1;
      const pz = aspect < 1 ? Math.min(2.15, 1.08 / Math.max(0.42, aspect)) : 1;
      sim.camTargetPos.set(0, 3.4, 14.36 * pz);
      sim.camTargetLook.set(0, 2.3, 0);
      sim.world.camera.position.copy(sim.camTargetPos);
      sim.world.camera.lookAt(sim.camTargetLook);

      setShowTournamentModal(false);
      setShowMultiplayerModal(false);
      setSelectedIdx(champIdx);
      setPlayerDef(pDef);
      setEnemyDef(eDef);
      setMatchStats(null);
      setPhase('playing');

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [cleanupMatchEntities],
  );

  const returnToRoster = useCallback(() => {
    cleanupMatchEntities();
    if (simRef.current.mode === 'multiplayer') {
      mpClientRef.current?.send({ type: 'leave_room' });
      setMpRoom(null);
    }
    setShowTournamentModal(false);
    setShowMultiplayerModal(false);
    setMatchStats(null);
    setPhase('title');
    spawnPreviewChampion(simRef.current.selectedIdx);
  }, [cleanupMatchEntities, spawnPreviewChampion]);

  const hurtTarget = useCallback(
    (target: FighterState, rawDamage: number, src: FighterState | null, force: boolean) => {
      const sim = simRef.current;
      const { finalDamage, blocked } = applyDamage(target, rawDamage, src, force, sim.mode);
      if (src === sim.player) {
        sim.damageDealt += finalDamage;
      }
      sim.camState.hitstop = Math.max(sim.camState.hitstop, rawDamage > 100 ? 0.08 : 0.04);
      sim.camState.shake = Math.max(sim.camState.shake, rawDamage > 100 ? 0.5 : 0.22);
      spawnDamagePop(target.x, 3.6, blocked ? `${finalDamage} (Blocked)` : finalDamage, force ? '#ffffff' : '#fde047');
      if (sim.world) {
        sim.world.particles.emit(target.x, 2, 0, 38, target.def.accent, 9);
      }
      soundEngine.playHit(rawDamage > 100, blocked);
    },
    [spawnDamagePop],
  );

  const performAction = useCallback(
    (
      actor: FighterState,
      opponent: FighterState,
      type: FighterActionType,
      powerIdx = 0,
      fromRemote = false,
      dmgRoll?: number,
    ) => {
      const sim = simRef.current;
      if (sim.phase !== 'playing' || sim.over || sim.cine || sim.vic) return;
      if (!fromRemote && type !== 'p' && type !== 'd' && actor.cd > 0) return;

      const roll = dmgRoll !== undefined ? dmgRoll : Math.random();

      if (type === 'p') {
        if (powerIdx < 0 || powerIdx >= actor.def.powerCount) return;
        if (!fromRemote && !canUsePower(actor, powerIdx, sim.mode)) {
          spawnDamagePop(actor.x, 3.6, 'Need energy', '#94a3b8');
          return;
        }
        if (sim.mode === 'multiplayer' && !fromRemote && actor === sim.player) {
          mpClientRef.current?.send({
            type: 'action',
            actionType: 'p',
            powerIdx,
            dmgRoll: roll,
            x: actor.x,
            tx: actor.tx,
          });
        }
        consumePowerEnergy(actor, powerIdx, sim.mode);
        actor.cd = 0.55;
        actor.atT = actor.atD = 0.5;
        actor.atK = 3;
        if (actor === sim.player) sim.powersUsed += 1;
        soundEngine.playCast(powerIdx);

        if (powerIdx < 3) {
          const spawnProj = (delayMs: number, sz: number, y: number, dmg: number, heavy: boolean) => {
            const tid = window.setTimeout(() => {
              if (sim.over || sim.cine || sim.phase !== 'playing' || !sim.world) return;
              const sprite = makeSprite(sim.world.glowTex, actor.def.accent, sz);
              sprite.position.set(actor.x + actor.face * 1.2, y, 0);
              sim.world.scene.add(sprite);
              sim.shots.push({ sprite, src: actor, target: opponent, dmg, powerIdx, y, heavy });
            }, delayMs);
            sim.pendingTimeouts.push(tid);
          };
          if (powerIdx === 0) {
            spawnProj(210, 1.45, 2.4, PROJECTILE_DAMAGE[0], false);
          } else if (powerIdx === 1) {
            [0, 1, 2].forEach((q) => spawnProj(200 + q * 130, 1.25, 2 + q * 0.5, PROJECTILE_DAMAGE[1] / 3, false));
          } else {
            spawnProj(240, 3.2, 0.75, PROJECTILE_DAMAGE[2], true);
          }
        } else if (sim.world && sim.playerRig && sim.enemyRig) {
          const aRig = actor === sim.player ? sim.playerRig : sim.enemyRig;
          const oRig = opponent === sim.player ? sim.playerRig : sim.enemyRig;
          sim.cine = createCinematic(
            sim.world,
            actor,
            aRig,
            opponent,
            oRig,
            powerIdx,
            hurtTarget,
            (x, y, val, col) => spawnDamagePop(x, y, val, col),
          );
        }
        return;
      }

      if (sim.mode === 'multiplayer' && !fromRemote && actor === sim.player) {
        mpClientRef.current?.send({
          type: 'action',
          actionType: type,
          powerIdx: 0,
          dmgRoll: roll,
          x: actor.x,
          tx: actor.tx,
        });
      }

      actor.cd = type === 'f' || type === 'b' ? 0.08 : type === 'd' ? 0.18 : 0.24;
      if (type === 'a') {
        actor.atT = actor.atD = 0.24;
        actor.atK = actor.cmb = (actor.cmb + 1) % 3;
        soundEngine.playSwing();
        const gap = Math.abs(actor.tx - opponent.tx);
        if (gap <= 3.45) {
          const dmg = 55 + roll * 18 + actor.atK * 10;
          const tid = window.setTimeout(() => {
            if (sim.phase === 'playing' && !sim.over && !sim.cine) {
              hurtTarget(opponent, dmg, actor, false);
            }
          }, 75);
          sim.pendingTimeouts.push(tid);
        } else {
          spawnDamagePop(actor.x, 3.6, 'Too far', '#94a3b8');
        }
      } else if (type === 'd') {
        actor.atT = 0;
        actor.blk = 0.85;
      } else if (type === 'f' || type === 'b') {
        actor.tx = computeMovementTarget(actor, opponent, type);
      }
    },
    [hurtTarget, spawnDamagePop],
  );

  // Ref callback bridge so multiplayer WS messages always invoke latest performAction & startMatch
  const mpHandlersRef = useRef<{
    onServerMsg: (msg: ServerMessage) => void;
  }>({
    onServerMsg: () => {},
  });

  useEffect(() => {
    mpHandlersRef.current.onServerMsg = (msg: ServerMessage) => {
      if (msg.type === 'room_state') {
        mpSideRef.current = msg.yourSide;
        setMpError('');
        setMpRoom(msg);
      } else if (msg.type === 'error') {
        setMpError(msg.message);
      } else if (msg.type === 'opponent_left') {
        setMpError('Opponent disconnected from the room.');
        if (simRef.current.phase === 'playing') {
          returnToRoster();
          setMode('multiplayer');
          setShowMultiplayerModal(true);
        }
      } else if (msg.type === 'match_start') {
        const mySide = mpSideRef.current;
        const myChamp = mySide === 'p1' ? msg.p1Champ : msg.p2Champ;
        const oppChamp = mySide === 'p1' ? msg.p2Champ : msg.p1Champ;
        simRef.current.mode = 'multiplayer';
        setMode('multiplayer');
        startMatch(myChamp, oppChamp, mySide);
      } else if (msg.type === 'remote_action') {
        const sim = simRef.current;
        if (!sim.enemy || !sim.player) return;
        sim.enemy.x = msg.x;
        sim.enemy.tx = msg.tx;
        performAction(sim.enemy, sim.player, msg.actionType, msg.powerIdx, true, msg.dmgRoll);
      } else if (msg.type === 'state_sync') {
        const sim = simRef.current;
        if (!sim.player || !sim.enemy || sim.cine || sim.vic) return;
        if (sim.mpSide === 'p2') {
          sim.player.hp = msg.p2.hp;
          sim.player.en = msg.p2.en;
          sim.enemy.hp = msg.p1.hp;
          sim.enemy.en = msg.p1.en;
        }
      }
    };
  }, [mpRoom?.yourSide, performAction, returnToRoster, startMatch]);

  const ensureMpConnected = useCallback(async () => {
    if (!mpClientRef.current) {
      mpClientRef.current = new MultiplayerClient(
        (m) => mpHandlersRef.current.onServerMsg(m),
        (conn) => setMpConnected(conn),
      );
    }
    try {
      await mpClientRef.current.connect();
    } catch {
      setMpError(
        'Live PvP requires a running Node WebSocket server (set VITE_WS_URL for GitHub Pages). Duel AI, Showcase, and Tournament modes work offline.',
      );
    }
  }, []);

  const handleOpenTournament = useCallback(() => {
    setMode('tournament');
    simRef.current.mode = 'tournament';
    setTournament(createTournamentBracket(selectedIdx));
    setShowTournamentModal(true);
  }, [selectedIdx]);

  const handleOpenMultiplayer = useCallback(() => {
    setMode('multiplayer');
    simRef.current.mode = 'multiplayer';
    setMpError('');
    setShowMultiplayerModal(true);
    void ensureMpConnected();
  }, [ensureMpConnected]);

  const handleStartTournamentBout = useCallback(() => {
    if (!tournament) return;
    const opp = getCurrentPlayerTournamentOpponent(tournament);
    if (!opp) return;
    startMatch(tournament.playerChampIdx, opp.idx, 'p1');
  }, [startMatch, tournament]);

  const handlePlayerAction = useCallback(
    (type: FighterActionType, powerIdx?: number) => {
      soundEngine.unlock();
      const sim = simRef.current;
      if (!sim.player || !sim.enemy) return;
      performAction(sim.player, sim.enemy, type, powerIdx);
    },
    [performAction],
  );

  const handleToggleMute = useCallback(() => {
    setMuted(soundEngine.toggleMute());
  }, []);

  const handleTogglePause = useCallback(() => {
    if (simRef.current.mode === 'multiplayer') return;
    setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  // Keyboard bindings on window
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const sim = simRef.current;

      if (k === 'm') {
        setMuted(soundEngine.toggleMute());
        return;
      }

      if (sim.phase === 'title' && !showTournamentModal && !showMultiplayerModal) {
        if (k === 'enter' || k === ' ') {
          e.preventDefault();
          startMatch(sim.selectedIdx);
        }
        return;
      }

      if (k === 'p' || k === 'escape') {
        if ((sim.phase === 'playing' || sim.phase === 'paused') && sim.mode !== 'multiplayer') {
          e.preventDefault();
          setPhase((prev) => (prev === 'playing' ? 'paused' : 'playing'));
        }
        return;
      }

      if (k === 'r' && (sim.phase === 'playing' || sim.phase === 'paused')) {
        e.preventDefault();
        returnToRoster();
        return;
      }

      if (sim.phase !== 'playing' || !sim.player || !sim.enemy) return;
      if (k === 'a') performAction(sim.player, sim.enemy, 'a');
      else if (k === 'f' || k === 'd') performAction(sim.player, sim.enemy, 'd');
      else if (k === 'w' || k === 'arrowright') performAction(sim.player, sim.enemy, sim.player.face === 1 ? 'f' : 'b');
      else if (k === 's' || k === 'arrowleft') performAction(sim.player, sim.enemy, sim.player.face === 1 ? 'b' : 'f');
      else if (/^[1-8]$/.test(k)) performAction(sim.player, sim.enemy, 'p', Number(k) - 1);
    };

    const onBlur = () => {
      simRef.current.holdDir = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
    };
  }, [performAction, returnToRoster, showMultiplayerModal, showTournamentModal, startMatch]);

  // Mount Three.js world & animation loop ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const world = createArenaWorld(mount);
    const sim = simRef.current;
    sim.world = world;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const champParam = Number(params.get('champ'));
      const startIdx = Number.isFinite(champParam) && champParam >= 0 && champParam < ROSTER.length ? champParam : 0;
      if (params.get('practice') === '1') {
        sim.mode = 'practice';
        setMode('practice');
      }
      startMatch(startIdx);
    } else {
      spawnPreviewChampion(0);
    }

    const handleResize = () => {
      const w = Math.max(320, mount.clientWidth || window.innerWidth);
      const h = Math.max(180, mount.clientHeight || window.innerHeight);
      world.camera.aspect = w / h;
      world.camera.updateProjectionMatrix();
      world.renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(mount);
    window.addEventListener('resize', handleResize);

    let frameId = 0;
    let lastTs = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = world.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 16);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 4);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 16);
        }
      };
      frameId = window.setTimeout(poll, 4);
    };

    const overlayState: CinematicOverlayState = {
      caption: '',
      captionColor: '#ffffff',
      captionOpacity: 0,
      subtitle: '',
      subtitleOpacity: 0,
      subtitleShadowColor: '#000000',
      progressPct: 0,
      flashOpacity: 0,
      vignetteOpacity: 0,
      tintColor: '#00ff66',
      tintOpacity: 0,
      speedlinesOpacity: 0,
      speedlinesTransform: '',
      letterboxPct: 0,
      canSkip: false,
    };

    const tick = (now?: number) => {
      if (disposed) return;
      const ts = now ?? performance.now();
      let dt = Math.min(world.isSoftwareGl ? 0.14 : 0.05, (ts - lastTs) / 1000 || 0.016);
      lastTs = ts;
      const portraitZoom = world.camera.aspect < 1 ? Math.min(2.15, 1.08 / Math.max(0.42, world.camera.aspect)) : 1;

      if (sim.phase !== 'paused') {
        if (sim.camState.hitstop > 0) {
          sim.camState.hitstop -= dt;
          dt *= 0.12;
        }
        sim.elapsed += dt;
        world.updateEnv(dt, sim.elapsed, Boolean(sim.cine?.dw));

        if (sim.phase === 'title') {
          const orbitAngle = sim.elapsed * 0.28;
          const dist = 10.2 * portraitZoom;
          sim.camTargetPos.set(Math.sin(orbitAngle) * dist, 2.55, Math.cos(orbitAngle) * dist);
          sim.camTargetLook.set(0, 1.1, 0);
          world.camera.position.lerp(sim.camTargetPos, 1 - Math.exp(-dt * 4));
          world.camera.lookAt(sim.camTargetLook);
          if (sim.previewRig) {
            sim.previewRig.root.rotation.y = Math.sin(sim.elapsed * 0.5) * 0.35;
            sim.previewRig.body.position.y = 1.2 + Math.sin(sim.elapsed * 2.2) * 0.04;
            if (sim.previewRig.halo) sim.previewRig.halo.rotation.z += dt * 0.9;
          }
        } else if (sim.player && sim.enemy && sim.playerRig && sim.enemyRig) {
          if (!sim.over && !sim.cine && !sim.vic) {
            sim.matchTime += dt;
          }

          if (sim.holdDir && !sim.cine && !sim.over) {
            sim.holdStepTimer -= dt;
            if (sim.holdStepTimer <= 0) {
              sim.holdStepTimer = 0.1;
              performAction(sim.player, sim.enemy, sim.holdDir);
            }
          }

          for (const [f, rig] of [
            [sim.player, sim.playerRig],
            [sim.enemy, sim.enemyRig],
          ] as [FighterState, FighterRig][]) {
            f.cd = Math.max(0, f.cd - dt);
            f.blk = Math.max(0, f.blk - dt);
            f.atT = Math.max(0, f.atT - dt);
            f.hit = Math.max(0, f.hit - dt);
            f.trailHp += (f.hp - f.trailHp) * Math.min(1, dt * 4);
            if (sim.mode === 'practice') {
              f.en = f.def.powerCount;
            } else {
              f.en = Math.min(f.def.powerCount, f.en + 0.075 * dt);
            }
            animateFighter(
              f,
              rig,
              dt,
              sim.elapsed,
              world.particles,
              Boolean(sim.cine && (sim.cine.big || !sim.cine.done)) || Boolean(sim.vic && sim.vic.f === f),
            );
          }

          // Host P1 sends authoritative state snapshots in multiplayer mode
          if (sim.mode === 'multiplayer' && sim.mpSide === 'p1' && !sim.cine && !sim.vic && !sim.over) {
            sim.syncTimer -= dt;
            if (sim.syncTimer <= 0) {
              sim.syncTimer = 0.25;
              mpClientRef.current?.send({
                type: 'state_sync',
                p1: { x: sim.player.x, tx: sim.player.tx, hp: sim.player.hp, en: sim.player.en, blk: sim.player.blk },
                p2: { x: sim.enemy.x, tx: sim.enemy.tx, hp: sim.enemy.hp, en: sim.enemy.en, blk: sim.enemy.blk },
              });
            }
          }

          // Active Cinematic or Victory Show (No Skip allowed)
          if (sim.cine) {
            const finished = tickCinematic(
              sim.cine,
              world,
              dt,
              sim.elapsed,
              sim.camTargetPos,
              sim.camTargetLook,
              sim.camState,
              overlayState,
            );
            if (hudRefs.capEl.current) {
              hudRefs.capEl.current.textContent = overlayState.caption;
              hudRefs.capEl.current.style.color = overlayState.captionColor;
              hudRefs.capEl.current.style.opacity = String(overlayState.captionOpacity);
            }
            if (hudRefs.subEl.current) {
              hudRefs.subEl.current.textContent = overlayState.subtitle;
              hudRefs.subEl.current.style.opacity = String(overlayState.subtitleOpacity);
              hudRefs.subEl.current.style.textShadow = `0 2px 14px #000, 0 0 8px ${overlayState.subtitleShadowColor}`;
            }
            if (hudRefs.pgEl.current) hudRefs.pgEl.current.style.width = `${overlayState.progressPct}%`;
            if (hudRefs.vigEl.current) hudRefs.vigEl.current.style.opacity = String(overlayState.vignetteOpacity);
            if (hudRefs.tintEl.current) {
              hudRefs.tintEl.current.style.background = overlayState.tintColor;
              hudRefs.tintEl.current.style.opacity = String(overlayState.tintOpacity);
            }
            if (hudRefs.speedEl.current) {
              hudRefs.speedEl.current.style.opacity = String(overlayState.speedlinesOpacity);
              hudRefs.speedEl.current.style.transform = overlayState.speedlinesTransform;
            }
            if (hudRefs.lbTopEl.current) hudRefs.lbTopEl.current.style.height = `${overlayState.letterboxPct}%`;
            if (hudRefs.lbBotEl.current) hudRefs.lbBotEl.current.style.height = `${overlayState.letterboxPct}%`;

            if (finished) {
              endCinematic(sim.cine, world);
              sim.cine = null;
              clearOverlayNodes();
            }
          } else if (sim.vic) {
            const vRes = tickVictoryShow(
              sim.vic,
              world,
              dt,
              sim.elapsed,
              sim.camTargetPos,
              sim.camTargetLook,
              sim.camState,
            );
            if (hudRefs.capEl.current) {
              hudRefs.capEl.current.textContent = vRes.caption;
              hudRefs.capEl.current.style.color = sim.vic.f.def.accent;
              hudRefs.capEl.current.style.opacity = String(vRes.captionOpacity);
            }
            if (hudRefs.subEl.current) {
              hudRefs.subEl.current.textContent = vRes.subtitle;
              hudRefs.subEl.current.style.opacity = String(vRes.subtitleOpacity);
            }
            if (hudRefs.speedEl.current) {
              hudRefs.speedEl.current.style.opacity = String(vRes.speedlinesOpacity);
              hudRefs.speedEl.current.style.transform = vRes.speedlinesTransform;
            }
            if (hudRefs.vigEl.current) hudRefs.vigEl.current.style.opacity = String(vRes.vignetteOpacity);
            if (hudRefs.lbTopEl.current) hudRefs.lbTopEl.current.style.height = `${vRes.letterboxPct}%`;
            if (hudRefs.lbBotEl.current) hudRefs.lbBotEl.current.style.height = `${vRes.letterboxPct}%`;

            if (vRes.done) {
              endVictoryShow(sim.vic, world);
              sim.vic = null;
              clearOverlayNodes();
              const winF = sim.winnerSide === 'player' ? sim.player : sim.enemy;
              const loseF = sim.winnerSide === 'player' ? sim.enemy : sim.player;
              if (sim.mode === 'tournament') {
                setTournament((prev) => (prev ? recordPlayerTournamentResult(prev, sim.winnerSide === 'player') : prev));
              }
              setMatchStats({
                winnerSide: sim.winnerSide,
                winnerName: winF.def.name,
                loserName: loseF.def.name,
                durationSec: sim.matchTime,
                damageDealt: sim.damageDealt,
                powersUsed: sim.powersUsed,
                mode: sim.mode,
              });
              setPhase('gameover');
            }
          } else {
            // AI only runs in non-multiplayer modes
            if (sim.mode !== 'multiplayer') {
              sim.aiTimer -= dt;
              if (sim.aiTimer <= 0 && !sim.over) {
                const decision = decideAiAction(sim.enemy, sim.player);
                sim.aiTimer = decision.nextDelay;
                performAction(sim.enemy, sim.player, decision.type, decision.powerIndex);
              }
            }

            const mx = (sim.player.x + sim.enemy.x) / 2;
            const gap = Math.abs(sim.player.x - sim.enemy.x);
            sim.camTargetPos.set(mx, 3.4, (11 + gap * 0.42) * portraitZoom);
            sim.camTargetLook.set(mx, 2.3, 0);
            sim.camState.fov = 48;
            sim.camState.roll *= 0.9;
          }

          sim.shots = sim.shots.filter((s) => {
            const dx = s.target.x - s.sprite.position.x;
            s.sprite.position.x += Math.sign(dx) * (16 + s.powerIdx * 5) * dt;
            world.particles.emit(s.sprite.position.x, s.y, 0, s.heavy ? 8 : 3, s.src.def.accent, s.heavy ? 4 : 2);
            if (Math.abs(dx) < 1.0) {
              hurtTarget(s.target, s.dmg, s.src, false);
              world.particles.emit(s.target.x, 2, 0, 56, s.src.def.color, 14);
              if (s.heavy) sim.camState.shake = Math.max(sim.camState.shake, 0.8);
              world.scene.remove(s.sprite);
              return false;
            }
            return true;
          });

          // Check KO -> Start 50s Victory Show
          if (!sim.over && (sim.player.hp <= 0 || sim.enemy.hp <= 0)) {
            sim.over = true;
            if (sim.cine) {
              endCinematic(sim.cine, world);
              sim.cine = null;
              clearOverlayNodes();
            }
            sim.winnerSide = sim.player.hp > 0 ? 'player' : 'enemy';
            const winF = sim.winnerSide === 'player' ? sim.player : sim.enemy;
            const winRig = sim.winnerSide === 'player' ? sim.playerRig : sim.enemyRig;
            sim.vic = startVictoryShow(world, winF, winRig);
          }

          const camRate = sim.cine ? (sim.cine.big ? 5 : 4.5) : 4;
          const kCam = 1 - Math.exp(-dt * camRate);
          world.camera.position.lerp(sim.camTargetPos, kCam);
          world.camera.fov += (sim.camState.fov - world.camera.fov) * Math.min(1, dt * 4);
          world.camera.updateProjectionMatrix();

          sim.camState.shake = Math.max(0, sim.camState.shake - dt * 1.5);
          sim.camState.flash = Math.max(0, sim.camState.flash - dt * 1.3);
          const sk = sim.camState.shake;
          const shakeVec = new THREE.Vector3(
            (Math.random() - 0.5) * sk,
            (Math.random() - 0.5) * sk,
            (Math.random() - 0.5) * sk * 0.6,
          );
          world.camera.position.add(shakeVec);
          world.camera.lookAt(sim.camTargetLook);
          world.camera.rotation.z += sim.camState.roll + (Math.random() - 0.5) * sk * 0.06;

          if (hudRefs.flashEl.current) hudRefs.flashEl.current.style.opacity = String(sim.camState.flash);
          const hideControls = Boolean(sim.cine || sim.vic);
          if (hudRefs.controlsDock.current) {
            hudRefs.controlsDock.current.style.opacity = hideControls ? '0' : '1';
          }
          if (hudRefs.slotsWrap.current) hudRefs.slotsWrap.current.style.opacity = hideControls ? '0' : '1';

          if (hudRefs.playerHpBar.current) hudRefs.playerHpBar.current.style.width = `${(sim.player.hp / sim.player.maxHp) * 100}%`;
          if (hudRefs.playerTrailBar.current) hudRefs.playerTrailBar.current.style.width = `${(sim.player.trailHp / sim.player.maxHp) * 100}%`;
          if (hudRefs.playerHpText.current) hudRefs.playerHpText.current.textContent = String(Math.round(sim.player.hp));
          if (hudRefs.playerGems.current) {
            const kids = hudRefs.playerGems.current.children;
            for (let i = 0; i < kids.length; i++) {
              const bar = kids[i].firstElementChild as HTMLElement | null;
              if (bar) bar.style.width = `${Math.max(0, Math.min(1, sim.player.en - i)) * 100}%`;
            }
          }

          if (hudRefs.enemyHpBar.current) hudRefs.enemyHpBar.current.style.width = `${(sim.enemy.hp / sim.enemy.maxHp) * 100}%`;
          if (hudRefs.enemyTrailBar.current) hudRefs.enemyTrailBar.current.style.width = `${(sim.enemy.trailHp / sim.enemy.maxHp) * 100}%`;
          if (hudRefs.enemyHpText.current) hudRefs.enemyHpText.current.textContent = String(Math.round(sim.enemy.hp));
          if (hudRefs.enemyGems.current) {
            const kids = hudRefs.enemyGems.current.children;
            for (let i = 0; i < kids.length; i++) {
              const bar = kids[i].firstElementChild as HTMLElement | null;
              if (bar) bar.style.width = `${Math.max(0, Math.min(1, sim.enemy.en - i)) * 100}%`;
            }
          }

          if (hudRefs.slotsWrap.current) {
            const btns = hudRefs.slotsWrap.current.children;
            for (let j = 0; j < btns.length; j++) {
              const btn = btns[j] as HTMLButtonElement;
              const ready = canUsePower(sim.player, j, sim.mode);
              btn.style.opacity = ready ? '1' : '0.32';
              btn.style.filter = ready ? 'none' : 'grayscale(1)';
            }
          }
        }

        world.particles.update(dt);
      }

      world.renderer.render(world.scene, world.camera);
      if (world.isSoftwareGl) {
        afterDraw(() => tick());
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (world.isSoftwareGl) {
      tick();
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
      cleanupMatchEntities();
      mpClientRef.current?.disconnect();
      world.dispose();
    };
  }, [cleanupMatchEntities, clearOverlayNodes, hurtTarget, performAction, spawnPreviewChampion, startMatch]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#07070d]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="arena-canvas"
        className="absolute inset-0 h-full w-full"
      />

      {/* Top-Right 'aman' Emblem */}
      <div
        aria-label="aman emblem"
        className="fixed top-2.5 right-3 z-50 pointer-events-none flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#090a15]/88 px-2.5 py-1 shadow-lg"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-300" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="12,2 21,9 17,21 7,21 3,9" />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" />
        </svg>
        <span className="font-display text-xs font-extrabold tracking-[0.16em] text-white lowercase">
          aman
        </span>
      </div>

      {/* Title / Champion Select Screen */}
      {phase === 'title' && (
        <ChampionSelect
          selectedIdx={selectedIdx}
          mode={mode}
          onSelectPreview={handleSelectPreview}
          onStartMatch={(idx) => startMatch(idx)}
          onModeChange={setMode}
          onOpenTournament={handleOpenTournament}
          onOpenMultiplayer={handleOpenMultiplayer}
        />
      )}

      {/* Tournament Bracket Modal */}
      {showTournamentModal && tournament && (
        <TournamentBracketModal
          bracket={tournament}
          onStartNextMatch={handleStartTournamentBout}
          onRestartTournament={() => setTournament(createTournamentBracket(selectedIdx))}
          onClose={() => {
            setShowTournamentModal(false);
            if (phase === 'gameover') returnToRoster();
          }}
        />
      )}

      {/* Multiplayer Lobby Modal */}
      {showMultiplayerModal && (
        <MultiplayerLobbyModal
          connected={mpConnected}
          room={mpRoom}
          errorMsg={mpError}
          selectedIdx={selectedIdx}
          onSelectChamp={(idx) => {
            handleSelectPreview(idx);
            mpClientRef.current?.send({ type: 'select_champ', champIdx: idx });
          }}
          onCreateRoom={() => mpClientRef.current?.send({ type: 'create_room', champIdx: selectedIdx })}
          onQuickMatch={() => mpClientRef.current?.send({ type: 'quick_match', champIdx: selectedIdx })}
          onJoinRoom={(code) => mpClientRef.current?.send({ type: 'join_room', code, champIdx: selectedIdx })}
          onStartMatch={() => mpClientRef.current?.send({ type: 'start_match' })}
          onClose={() => {
            mpClientRef.current?.send({ type: 'leave_room' });
            setMpRoom(null);
            setShowMultiplayerModal(false);
          }}
        />
      )}

      {/* Combat HUD + Unskippable Cinematics + Pause + Outcome Modals */}
      <CombatHud
        phase={phase}
        mode={mode}
        isMobile={isMobile}
        playerDef={playerDef}
        enemyDef={enemyDef}
        muted={muted}
        stats={matchStats}
        refs={hudRefs}
        onAction={handlePlayerAction}
        onHoldMove={(dir) => {
          simRef.current.holdDir = dir;
          simRef.current.holdStepTimer = 0;
        }}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onRestartMatch={() => startMatch(selectedIdx)}
        onReturnToRoster={returnToRoster}
        onOpenTournamentBracket={() => setShowTournamentModal(true)}
      />
    </main>
  );
}
