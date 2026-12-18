import * as THREE from 'three';
import { ArenaWorld, addMat, makeSprite } from './arena';
import { FighterState } from './combat';
import { FighterRig } from './fighters';
import { soundEngine } from './audio';

export interface CinematicOverlayState {
  caption: string;
  captionColor: string;
  captionOpacity: number;
  subtitle: string;
  subtitleOpacity: number;
  subtitleShadowColor: string;
  progressPct: number;
  flashOpacity: number;
  vignetteOpacity: number;
  tintColor: string;
  tintOpacity: number;
  speedlinesOpacity: number;
  speedlinesTransform: string;
  letterboxPct: number;
  canSkip: boolean;
}

export interface CinematicContext {
  f: FighterState;
  fRig: FighterRig;
  o: FighterState;
  oRig: FighterRig;
  powerIndex: number;
  t: number;
  len: number;
  world: boolean;
  big: boolean;
  done: boolean;
  f2: boolean;
  dw: boolean;
  rs: boolean;
  lr: number;
  hid: THREE.Object3D[];
  objs: THREE.Object3D[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  bag: Record<string, any>;
  onHurt: (target: FighterState, dmg: number, src: FighterState, force: boolean) => void;
  onDamagePop: (x: number, y: number, val: number, color: string) => void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const smooth = (x: number) => x * x * (3 - 2 * x);

function makeBolt(color: THREE.ColorRepresentation = 0xffffff): THREE.Line {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3));
  const l = new THREE.Line(
    g,
    new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending }),
  );
  l.frustumCulled = false;
  return l;
}

function updateBolt(l: THREE.Line, a: THREE.Vector3, b: THREE.Vector3): void {
  const p = l.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < 12; i++) {
    const q = i / 11;
    const j = i && i < 11 ? 1 : 0;
    p.setXYZ(
      i,
      a.x + (b.x - a.x) * q + j * (Math.random() - 0.5) * 2.1,
      a.y + (b.y - a.y) * q,
      a.z + (b.z - a.z) * q + j * (Math.random() - 0.5) * 2.1,
    );
  }
  p.needsUpdate = true;
}

function orientBeam(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius: number): void {
  const d = b.clone().sub(a);
  const len = Math.max(0.001, d.length());
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  mesh.scale.set(radius, len, radius);
}

function mkHand(col: THREE.ColorRepresentation, em: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: em,
    emissiveIntensity: 0.85,
    roughness: 0.35,
    metalness: 0.35,
    transparent: true,
    opacity: 0.94,
  });
  const pt = (geo: THREE.BufferGeometry, x: number, y: number, z: number, p: THREE.Object3D) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    p.add(m);
    return m;
  };
  const fs: THREE.Group[][] = [];
  pt(new THREE.BoxGeometry(1.5, 1.7, 0.55), 0, 0.85, 0, g);
  pt(new THREE.SphereGeometry(0.4, 10, 8), 0, 0.1, 0, g);
  for (let i = 0; i < 5; i++) {
    const th = i === 4;
    const r0 = new THREE.Group();
    r0.position.set(th ? 0.8 : -0.55 + i * 0.37, th ? 0.5 : 1.7, 0);
    if (th) r0.rotation.z = -1;
    g.add(r0);
    const L = th ? 0.55 : [0.65, 0.8, 0.75, 0.6][i];
    const sg: THREE.Group[] = [];
    let par = r0;
    for (let s = 0; s < 3; s++) {
      const jt = new THREE.Group();
      jt.position.y = s ? L : 0;
      par.add(jt);
      pt(new THREE.CylinderGeometry(0.12, 0.14, L, 8), 0, L / 2, 0, jt);
      pt(new THREE.SphereGeometry(0.15, 8, 8), 0, L, 0, jt);
      sg.push(jt);
      par = jt;
    }
    fs.push(sg);
  }
  g.userData.fs = fs;
  return g;
}

function setHandCurl(h: THREE.Group, k: number): void {
  const fs = h.userData.fs as THREE.Group[][];
  fs.forEach((fg, i) => fg.forEach((s) => (s.rotation.x = k * (i === 4 ? 0.8 : 1))));
}

function mkDiamondMirror(
  col: THREE.ColorRepresentation,
  accent: THREE.ColorRepresentation,
  w = 1.6,
  h = 2.6,
): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, h / 2);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, -h / 2);
  shape.lineTo(-w / 2, 0);
  shape.closePath();
  const planeGeo = new THREE.ShapeGeometry(shape);
  const mirrorMat = new THREE.MeshBasicMaterial({
    color: col,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const borderGeo = new THREE.EdgesGeometry(planeGeo);
  const borderMat = new THREE.LineBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.95,
  });
  g.add(new THREE.Mesh(planeGeo, mirrorMat), new THREE.LineSegments(borderGeo, borderMat));
  return g;
}

function mkAstralSilhouette(col: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: col,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.3, 1.1, 8), mat);
  torso.position.y = 1.8;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), mat);
  head.position.y = 2.65;
  const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 1.0, 6), mat);
  lArm.position.set(-0.62, 1.85, 0);
  lArm.rotation.z = 0.25;
  const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 1.0, 6), mat);
  rArm.position.set(0.62, 1.85, 0);
  rArm.rotation.z = -0.25;
  g.add(torso, head, lArm, rArm);
  return g;
}

function mkSubUltronDrone(col: THREE.ColorRepresentation, accent: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.9,
    roughness: 0.22,
    emissive: col,
    emissiveIntensity: 0.25,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), hullMat);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), addMat(accent, 0.95));
  eye.position.z = 0.42;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 6, 6), addMat(col, 0.95));
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 0.28), hullMat);
  finL.position.set(-0.55, 0.1, -0.1);
  finL.rotation.z = 0.35;
  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 0.28), hullMat);
  finR.position.set(0.55, 0.1, -0.1);
  finR.rotation.z = -0.35;
  g.add(core, eye, ring, finL, finR);
  return g;
}

function hideArenaForRealm(c: CinematicContext, world: ArenaWorld): void {
  if (c.dw) return;
  c.dw = true;
  c.hid = [];
  world.scene.children.forEach((x) => {
    if (
      x === c.fRig.root ||
      x === c.oRig.root ||
      x === world.particles.points ||
      x === world.amb ||
      x === world.sun ||
      c.objs.includes(x)
    ) {
      return;
    }
    if (x.visible) {
      x.visible = false;
      c.hid.push(x);
    }
  });
}

function restoreArenaFromRealm(c: CinematicContext): void {
  if (!c.dw || c.rs) return;
  c.rs = true;
  c.hid.forEach((x) => (x.visible = true));
  c.oRig.root.position.set(c.o.x, 0, 0);
  c.oRig.root.rotation.set(0, c.o.face * (Math.PI / 2), 0);
  c.oRig.root.scale.setScalar(c.o.def.scale * 0.92);
}

export function createCinematic(
  world: ArenaWorld,
  f: FighterState,
  fRig: FighterRig,
  o: FighterState,
  oRig: FighterRig,
  powerIndex: number,
  onHurt: (target: FighterState, dmg: number, src: FighterState, force: boolean) => void,
  onDamagePop: (x: number, y: number, val: number, color: string) => void,
): CinematicContext {
  const isUltimate = powerIndex === f.def.powerCount - 1;
  const big = isUltimate;
  const c: CinematicContext = {
    f,
    fRig,
    o,
    oRig,
    powerIndex,
    t: 0,
    len: 50,
    world: isUltimate,
    big,
    done: false,
    f2: false,
    dw: false,
    rs: false,
    lr: 0,
    hid: [],
    objs: [],
    bag: {},
    onHurt,
    onDamagePop,
  };

  soundEngine.playCinematicSurge(big ? 110 : 155, 0.75);
  if (big) {
    if (f.def.ultimateStyle === 'doom_void_hand') setupDoom(c, world);
    else if (f.def.ultimateStyle === 'vexara_scarlet_labyrinth') setupWanda(c, world);
    else if (f.def.ultimateStyle === 'illuvia_mirror_dimension') setupStrange(c, world);
    else if (f.def.ultimateStyle === 'ultron_age_of_iron') setupUltron(c, world);
    else setupVoid(c, world);
  } else {
    setupMidPower(c, world);
  }
  return c;
}

export function endCinematic(c: CinematicContext, world: ArenaWorld): void {
  c.fRig.root.position.set(c.f.x, 0, 0);
  c.fRig.root.rotation.set(0, c.f.face * (Math.PI / 2), 0);
  c.oRig.root.position.set(c.o.x, 0, 0);
  c.oRig.root.rotation.set(0, c.o.face * (Math.PI / 2), 0);
  c.oRig.root.scale.setScalar(c.o.def.scale * 0.92);
  c.hid.forEach((x) => (x.visible = true));
  c.objs.forEach((x) => world.scene.remove(x));
  world.restoreAtmosphere();
}

function addObj<T extends THREE.Object3D>(c: CinematicContext, world: ArenaWorld, obj: T): T {
  world.scene.add(obj);
  c.objs.push(obj);
  return obj;
}

/* ============================================================================
 *  1. DOOM (40s) — LATVERIAN WHIPS, ABYSSAL HAND DRAG, EMERALD VOID, 72 BLADES, TITAN FIST & METEOR HALO
 * ========================================================================== */
function setupDoom(c: CinematicContext, world: ArenaWorld): void {
  const { f, o } = c;
  const ad = <T extends THREE.Object3D>(x: T) => addObj(c, world, x);
  const th = new THREE.Color(f.def.color);
  th.multiplyScalar(1 / Math.max(th.r, th.g, th.b));
  c.bag.th = th;
  c.bag.rings = [];
  c.bag.sh = [];
  c.bag.lt = ad(new THREE.PointLight(f.def.accent, 0, 80));
  c.bag.lt.position.set((f.x + o.x) / 2, 9, 7);

  const ag = ad(new THREE.Group());
  const vg = ad(new THREE.Group());
  vg.visible = false;
  c.bag.ag = ag;
  c.bag.vg = vg;

  const gg = new THREE.Group();
  ag.add(gg);
  [
    [1.1, 6],
    [1.8, 4],
    [2.5, 8],
    [3.2, 6],
  ].forEach(([r, n], j) =>
    gg.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.045 + j * 0.01, 6, n), addMat(j % 2 ? f.def.color : f.def.accent, 0.95))),
  );
  gg.scale.setScalar(0.01);
  c.bag.gg = gg;

  // Twin Emerald Plasma Whips + Orbiting Runes in Act 1
  c.bag.whips = [0, 1].map(() => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(f.def.accent, 0.92));
    b.visible = false;
    ag.add(b);
    return b;
  });

  const pd = new THREE.Mesh(
    new THREE.CircleGeometry(3.8, 48),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.94 }),
  );
  pd.rotation.x = -Math.PI / 2;
  pd.position.set(o.x, 0.06, 0);
  pd.scale.setScalar(0.01);
  ag.add(pd);
  c.bag.pd = pd;

  const ck: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.14), addMat(f.def.accent, 0.9));
    m.userData.a = (i / 14) * Math.PI * 2;
    ag.add(m);
    ck.push(m);
  }
  c.bag.ck = ck;

  const h1 = mkHand(f.def.color, f.def.accent);
  h1.scale.setScalar(1.35);
  h1.visible = false;
  ag.add(h1);
  c.bag.h1 = h1;

  const Mk = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = vg) => {
    const q = new THREE.Mesh(g, m);
    q.position.set(x, y, z);
    p.add(q);
    return q;
  };

  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const x = cv.getContext('2d')!;
  x.fillStyle = '#010a05';
  x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 200; i++) {
    const a = i * 0.45;
    const r = i * 2.2;
    const px = 512 + Math.cos(a) * r * 1.3;
    const py = 256 + Math.sin(a) * r * 0.6;
    const rr = 50 + i * 0.4;
    const gr = x.createRadialGradient(px, py, 0, px, py, rr);
    gr.addColorStop(0, 'rgba(134,239,172,0.16)');
    gr.addColorStop(1, 'rgba(134,239,172,0)');
    x.fillStyle = gr;
    x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  for (let i = 0; i < 420; i++) {
    x.fillStyle = `rgba(190,255,210,${Math.random()})`;
    x.fillRect(Math.random() * 1024, Math.random() * 512, 1.5, 1.5);
  }
  const skyTex = new THREE.CanvasTexture(cv);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  c.bag.sky = Mk(
    new THREE.SphereGeometry(250, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
    0,
    0,
    0,
  );

  const dm = new THREE.MeshStandardMaterial({
    color: th.clone().multiplyScalar(0.12),
    emissive: th,
    emissiveIntensity: 0.14,
    roughness: 0.68,
    flatShading: true,
  });
  Mk(new THREE.CylinderGeometry(11.5, 12.5, 1.2, 48), dm, 0, -0.6, 0);
  const un = Mk(new THREE.ConeGeometry(12.5, 22, 8), dm, 0, -12.2, 0);
  un.rotation.x = Math.PI;
  const er = Mk(new THREE.TorusGeometry(11.6, 0.12, 8, 80), addMat(f.def.accent, 0.9), 0, 0.03, 0);
  er.rotation.x = Math.PI / 2;
  c.bag.dr1 = Mk(new THREE.TorusGeometry(7.2, 0.06, 6, 6), addMat(f.def.accent, 0.85), 0, 0.05, 0);
  c.bag.dr1.rotation.x = Math.PI / 2;
  c.bag.dr2 = Mk(new THREE.TorusGeometry(4.2, 0.06, 6, 3), addMat(f.def.color, 0.9), 0, 0.06, 0);
  c.bag.dr2.rotation.x = Math.PI / 2;

  c.bag.vr = [];
  for (let i = 0; i < 30; i++) {
    const m = Mk(
      new THREE.DodecahedronGeometry(1 + Math.random() * 4, 0),
      dm,
      (Math.random() - 0.5) * 120,
      -6 + Math.random() * 32,
      -20 - Math.random() * 75,
    );
    m.userData.y = m.position.y;
    c.bag.vr.push(m);
  }
  c.bag.vrg = [0, 1, 2].map((i) =>
    Mk(new THREE.TorusGeometry(40 + i * 14, 0.7, 6, 6 + i * 2), addMat(i % 2 ? f.def.color : f.def.accent, 0.7), 0, 30, -80),
  );

  const eye = new THREE.Group();
  eye.position.set(0, 38, -75);
  vg.add(eye);
  const ew = new THREE.MeshBasicMaterial({ color: 0xb6ffcf, fog: false });
  Mk(new THREE.SphereGeometry(16, 32, 24), ew, 0, 0, 0, eye);
  c.bag.ir = Mk(new THREE.TorusGeometry(9, 1.3, 8, 40), new THREE.MeshBasicMaterial({ color: f.def.accent, fog: false }), 0, 0, 16.2, eye);
  c.bag.pu = Mk(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0, fog: false }), 0, 0, 15.5, eye);
  c.bag.pu.scale.z = 0.2;

  c.bag.cn = Array.from({ length: 8 }, () => {
    const m = Mk(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(f.def.accent, 0.9), 0, 0, 0);
    m.visible = false;
    return m;
  });
  c.bag.cgr = Array.from({ length: 4 }, (_, j) => {
    const m = Mk(new THREE.TorusGeometry(1, 0.055, 6, j % 2 ? 6 : 8), addMat(j % 2 ? f.def.color : f.def.accent, 0.95), 0, 0, 0);
    m.visible = false;
    return m;
  });
  c.bag.bolts = Array.from({ length: 8 }, () => {
    const b = makeBolt(f.def.accent);
    b.visible = false;
    vg.add(b);
    return b;
  });
  c.bag.bl = Array.from({ length: 72 }, (_, i) => {
    const m = Mk(new THREE.ConeGeometry(0.15, 3, 6), addMat(i % 3 ? f.def.accent : '#ffffff', 0.95), 0, 0, 0);
    m.userData = {
      S: V(f.x - f.face * (2 + Math.random() * 8), 3 + Math.random() * 10, (Math.random() - 0.5) * 11),
      T: V(o.x + (((i % 5) - 2) * 0.22), 1.2 + (i % 4) * 0.48, (((i % 3) - 1) * 0.2)),
      d: false,
    };
    m.visible = false;
    return m;
  });

  const h2 = mkHand(f.def.color, f.def.accent);
  h2.scale.setScalar(2.6);
  h2.rotation.x = Math.PI;
  h2.visible = false;
  vg.add(h2);
  c.bag.h2 = h2;

  // Orbiting emerald meteor ring around the crushing Titan fist
  c.bag.fistHalo = Array.from({ length: 8 }, (_, i) => {
    const m = Mk(new THREE.IcosahedronGeometry(0.55, 0), addMat(f.def.accent, 0.95), 0, 0, 0);
    m.userData.a = (i / 8) * Math.PI * 2;
    m.visible = false;
    return m;
  });
}

function tickDoom(
  c: CinematicContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
  state: { fov: number; roll: number; shake: number; flash: number; hitstop: number },
  overlay: CinematicOverlayState,
): void {
  const t = c.t; // 0..20
  const rt = t * 2.0; // 0..40 seconds
  const { f, fRig, o, oRig } = c;
  const mx = (f.x + o.x) / 2;
  const dw = rt >= 15.5 && rt < 35.8;
  const fa = f.face;
  const ox = o.x;
  const A = fRig.arms;
  const EL = fRig.elbows;

  c.bag.ag.visible = rt < 15.5;
  c.bag.vg.visible = dw;

  if (dw && !c.dw) {
    hideArenaForRealm(c, world);
    state.flash = 1;
    soundEngine.playCinematicSurge(90, 0.85);
    oRig.root.position.set(ox, 0, 0);
    oRig.root.rotation.set(0, o.face * (Math.PI / 2), 0);
    oRig.root.scale.setScalar(o.def.scale * 0.92);
  }
  if (rt >= 35.8 && c.dw && !c.rs) {
    restoreArenaFromRealm(c);
  }

  const g = clamp01(rt, 4.5, 15.5) * (1 - clamp01(rt, 36, 40));
  const dim = rt < 1.8 ? rt / 1.8 : rt > 38 ? (40 - rt) / 2.0 : 1;
  world.amb.intensity = 0.85 - 0.45 * dim;
  world.sun.intensity = 1.05 - 0.55 * dim;
  const th: THREE.Color = c.bag.th;
  world.amb.color.setRGB(0.5 + (th.r - 0.5) * g, 0.56 + (th.g - 0.56) * g, 0.75 + (th.b - 0.75) * g);
  world.scene.fog = new THREE.FogExp2(new THREE.Color(th.r * 0.3 * g, th.g * 0.3 * g, th.b * 0.3 * g), 0.008);
  world.scene.background = new THREE.Color(th.r * 0.3 * g, th.g * 0.3 * g, th.b * 0.3 * g);
  world.dimMeshes.forEach((m) =>
    (m.material as THREE.MeshBasicMaterial).color.setRGB(
      (1 - 0.8 * dim) * (1 - 0.9 * g * (1 - th.r)),
      (1 - 0.8 * dim) * (1 - 0.9 * g * (1 - th.g)),
      (1 - 0.8 * dim) * (1 - 0.9 * g * (1 - th.b)),
    ),
  );
  c.bag.lt.intensity = dim * (1.6 + g * 3.5);

  overlay.tintColor = f.def.accent;
  overlay.tintOpacity = Math.min(0.7, g * 0.75) * (rt > 38 ? (40 - rt) / 2.0 : 1) * (dw ? 0.85 + 0.15 * Math.sin(elapsed * 9) : 1);
  overlay.vignetteOpacity = dim * 0.8;
  overlay.letterboxPct = Math.min(1, t / 1.4) * (t > 18.6 ? Math.max(0, (20 - t) / 1.4) : 1) * 9;

  if (rt < 7) {
    const s = Math.sin(rt * 2.4);
    const q = Math.cos(rt * 2.4);
    A[0].rotation.x = -1.5 + s * 0.5;
    A[1].rotation.x = -1.5 + q * 0.5;
    A[0].rotation.z = -0.5 + q * 0.3;
    A[1].rotation.z = 0.5 - s * 0.3;
    EL[0].rotation.x = -0.9 + q * 0.4;
    EL[1].rotation.x = -0.9 + s * 0.4;
    fRig.torso.rotation.y = s * 0.25;
  } else if (rt < 15.5) {
    const tq = clamp01(rt, 7, 7.6);
    A[0].rotation.x = A[1].rotation.x = -0.5 - 1.15 * tq;
    A[0].rotation.z = -0.12;
    A[1].rotation.z = 0.12;
    EL[0].rotation.x = EL[1].rotation.x = -0.3 + Math.sin(rt * 25) * 0.05 * tq;
    fRig.torso.rotation.y = 0;
  } else if (rt < 35.8) {
    const cp = clamp01(rt, 32.5, 35.0);
    A[0].rotation.x = A[1].rotation.x = -1.2 - 0.35 * (1 - cp) + Math.sin(rt * 2) * 0.2;
    A[0].rotation.z = -(0.9 - 0.7 * cp);
    A[1].rotation.z = 0.9 - 0.7 * cp;
    EL[0].rotation.x = EL[1].rotation.x = -0.6 - cp * 1.4;
    fRig.torso.rotation.y = 0;
  }

  fRig.root.position.y =
    rt < 15.5 ? Math.min(1.2, rt * 0.18) + Math.sin(elapsed * 2) * 0.08 : rt < 35.8 ? 0.7 + Math.sin(elapsed * 1.7) * 0.15 : Math.max(0, fRig.root.position.y - dt * 3);

  c.bag.whips.forEach((b: THREE.Mesh, idx: number) => {
    b.visible = rt >= 3.2 && rt < 8.6;
    if (b.visible) {
      const wp = V();
      fRig.fists[idx].getWorldPosition(wp);
      const q = smooth(clamp01(rt, 3.2, 5.2));
      orientBeam(b, wp, wp.clone().lerp(V(ox, 1.5 + idx * 0.8, 0), q), 0.08);
    }
  });

  if (rt < 15.5) {
    fRig.fists.forEach((fi) => {
      const w = V();
      fi.getWorldPosition(w);
      world.particles.emit(w.x, w.y, w.z, rt < 7 ? 4 : 2, f.def.accent, 1.6, 0);
    });
  }

  const gq = smooth(clamp01(rt, 1.4, 4.0));
  const mv = smooth(clamp01(rt, 6.8, 8.8));
  const fxp = f.x + fa * 1.9;
  c.bag.gg.visible = rt >= 1.4 && rt < 15.5;
  c.bag.gg.position.set(fxp + (ox - fxp) * mv, 2.6 - 2.48 * mv, 0);
  c.bag.gg.rotation.x = (-mv * Math.PI) / 2;
  c.bag.gg.scale.setScalar((gq + mv * 1.25) * (1 - clamp01(rt, 14.3, 15.5)) + 0.001);
  (c.bag.gg.children as THREE.Object3D[]).forEach((r, j) => {
    r.rotation.z += dt * (j % 2 ? -1 : 1) * (1 + j * 0.7);
  });
  c.bag.pd.scale.setScalar(smooth(clamp01(rt, 8.4, 9.6)) * (1 - clamp01(rt, 14.3, 15.5)) + 0.001);
  c.bag.ck.forEach((m: THREE.Mesh) => {
    const L = smooth(clamp01(rt, 8.5, 10.2)) * 7.5 * (1 - clamp01(rt, 14.3, 15.5));
    m.scale.x = L + 0.01;
    m.position.set(ox + Math.cos(m.userData.a) * (L / 2), 0.07, -Math.sin(m.userData.a) * (L / 2));
    m.rotation.y = m.userData.a;
  });

  const h1: THREE.Group = c.bag.h1;
  h1.visible = rt >= 8.8 && rt < 15.5;
  const y0 = rt < 12.2 ? -8 + 6.6 * smooth(clamp01(rt, 8.8, 10.8)) : -1.4 - 6.8 * smooth(clamp01(rt, 12.2, 14.8));
  h1.position.set(ox, y0, -1.2);
  setHandCurl(h1, smooth(clamp01(rt, 10.8, 11.7)) * 1.15);
  if (rt >= 8.8 && rt < 15.0) {
    world.particles.emit(ox + (Math.random() - 0.5) * 5, 0.15, (Math.random() - 0.5) * 5, 3, f.def.accent, 3, 2, 0, 3, 0, 1);
  }
  if (rt < 15.5) {
    const gr = clamp01(rt, 10.8, 12.2);
    oRig.root.position.y = rt > 12.2 ? y0 + 1.4 : 0;
    oRig.root.rotation.z = Math.sin(rt * 18) * 0.14 * gr;
    oRig.root.position.x = ox + Math.sin(rt * 40) * 0.08 * gr;
  }

  if (dw) {
    c.bag.sky.rotation.y += dt * 0.02;
    c.bag.vr.forEach((m: THREE.Mesh, i: number) => {
      m.position.y = m.userData.y + Math.sin(elapsed * 0.6 + i) * 1.2;
      m.rotation.x += dt * 0.2;
      m.rotation.y += dt * 0.1;
    });
    c.bag.vrg.forEach((r: THREE.Mesh, i: number) => (r.rotation.z += dt * (i % 2 ? -1 : 1) * (0.1 + i * 0.04)));
    c.bag.ir.rotation.z += dt * 0.5;
    c.bag.pu.scale.x = c.bag.pu.scale.y = 1 + Math.sin(elapsed * 2) * 0.08;
    c.bag.pu.position.x = Math.sin(elapsed * 0.7) * 2.5;
    c.bag.dr1.rotation.z += dt * 0.3;
    c.bag.dr2.rotation.z -= dt * 0.4;
    world.particles.emit(mx + (Math.random() - 0.5) * 30, Math.random() * 12, (Math.random() - 0.5) * 14, 2, f.def.accent, 1, 0.5, 0, 1.5, 0, 2);

    const lift = smooth(clamp01(rt, 19.8, 23.0));
    oRig.root.position.set(ox, 2.5 * lift, 0);
    oRig.root.rotation.y = o.face * (Math.PI / 2) + lift * (rt - 19.8) * 0.7;
    oRig.root.rotation.z = Math.sin(rt * 9) * 0.1 * lift;

    c.bag.bolts.forEach((b: THREE.Line) => {
      if (rt >= 17 && rt < 35) {
        updateBolt(b, V(ox + (Math.random() - 0.5) * 16, 22, (Math.random() - 0.5) * 10), V(ox, oRig.root.position.y + 1.5, 0));
        b.visible = Math.random() < 0.38;
      } else b.visible = false;
    });

    c.bag.cn.forEach((m: THREE.Mesh, i: number) => {
      const an = i * 0.785;
      const a = V(ox + Math.cos(an) * 10, 13 + (i % 3) * 2, Math.sin(an) * 7 - 4);
      const b = V(ox + (i % 2 ? 0.3 : -0.3), oRig.root.position.y + 0.4 + (i % 4) * 0.85, 0);
      const q = smooth(clamp01(rt, 19.0 + i * 0.1, 20.2 + i * 0.1));
      m.visible = q > 0 && rt < 31;
      if (m.visible) orientBeam(m, a, a.clone().lerp(b, q), 0.11);
    });
    c.bag.cgr.forEach((r: THREE.Mesh, j: number) => {
      r.visible = rt >= 20.5 && rt < 31.5;
      r.scale.setScalar((1 + 3 * (1 - smooth(clamp01(rt, 20.5, 23.5))) + Math.sin(elapsed * 3 + j) * 0.05) * (1.4 + j * 0.45));
      r.position.set(ox, oRig.root.position.y + 0.7 + j * 0.9, 0);
      r.rotation.x = Math.PI / 2 + Math.sin(elapsed * 2 + j) * 0.3;
      r.rotation.y += dt * (j % 2 ? -2 : 2);
    });

    c.bag.bl.forEach((b: THREE.Mesh, i: number) => {
      const d = b.userData;
      const tl = 24.5 + i * 0.08;
      const q = clamp01(rt, tl, tl + 0.55);
      const sp = smooth(clamp01(rt, 22.8 + i * 0.01, 24.0 + i * 0.01));
      if (d.d || rt < 22.8 || rt >= 31.2) {
        b.visible = false;
        return;
      }
      const tgt = (d.T as THREE.Vector3).clone();
      tgt.y += 2.4;
      b.visible = true;
      b.position.copy(d.S).lerp(tgt, q * q);
      b.position.y += Math.sin(elapsed * 3 + i) * 0.15 * (1 - q);
      b.quaternion.setFromUnitVectors(V(0, 1, 0), tgt.clone().sub(d.S).normalize());
      b.scale.setScalar(sp * 1.01 + 0.001);
      if (q >= 1) {
        d.d = true;
        b.visible = false;
        world.particles.emit(tgt.x, tgt.y, tgt.z, 14, f.def.accent, 8);
        world.particles.emit(tgt.x, tgt.y, tgt.z, 4, '#ffffff', 10);
        state.shake = Math.max(state.shake, 0.45);
        if (i % 6 === 0) {
          o.hp = Math.max(1, o.hp - 18);
          o.hit = 0.12;
          c.onDamagePop(ox, 3.6 + Math.random(), 18, '#86efac');
          soundEngine.playHit(false, false);
        }
      }
    });

    const h2: THREE.Group = c.bag.h2;
    h2.visible = rt >= 30.2;
    const fistDrop = smooth(clamp01(rt, 30.4, 32.8));
    h2.position.set(ox, 19 - 10.5 * fistDrop, 1.4);
    const sq = smooth(clamp01(rt, 32.8, 35.0));
    setHandCurl(h2, sq * 1.3);
    c.bag.fistHalo.forEach((m: THREE.Mesh) => {
      m.visible = rt >= 30.6;
      const a = m.userData.a + elapsed * 3.2;
      m.position.set(ox + Math.cos(a) * (4.2 - sq * 2.4), h2.position.y - 1.5, Math.sin(a) * (4.2 - sq * 2.4));
      m.rotation.x += dt * 4;
      m.rotation.y += dt * 3;
    });
    oRig.root.scale.set(o.def.scale * 0.92 * (1 + 0.12 * sq), o.def.scale * 0.92 * (1 - 0.3 * sq), o.def.scale * 0.92 * (1 + 0.12 * sq));
    if (rt > 32.8) state.shake = Math.max(state.shake, 0.9);
  }

  if (rt >= 35.4 && !c.f2) {
    c.f2 = true;
    state.flash = 1;
    state.shake = 3;
    soundEngine.playShatter();
  }
  if (rt >= 36.2 && !c.done) {
    c.done = true;
    c.onHurt(o, 460, f, true);
    state.flash = 1;
    state.shake = 3.5;
    state.hitstop = 0.85;
    world.camera.fov = 100;
    oRig.body.rotation.x = -0.5;
    world.particles.emit(ox, 2, 0, 500, '#00ff66', 46, -4);
    world.particles.emit(ox, 2, 0, 200, '#ffffff', 32, -2);
    for (let k = 0; k < 6; k++) {
      const w = addObj(c, world, new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), addMat(f.def.accent, 0.9)));
      w.position.set(ox, 0.1, 0);
      w.rotation.x = -Math.PI / 2;
      c.bag.rings.push({ m: w, d: k * 0.22 });
    }
    for (let i = 0; i < 72; i++) {
      const s = addObj(c, world, new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.06), addMat(i % 2 ? f.def.accent : f.def.color, 0.8)));
      s.position.set(mx + (Math.random() - 0.5) * 24, Math.random() * 12, (Math.random() - 0.5) * 8);
      s.userData.v = V((Math.random() - 0.5) * 14, Math.random() * 8, 6 + Math.random() * 14);
      c.bag.sh.push(s);
    }
  }

  c.bag.rings.forEach((r: { m: THREE.Mesh; d: number }) => {
    r.d -= dt;
    if (r.d > 0) return;
    r.m.scale.setScalar(r.m.scale.x + dt * 36);
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - (rt - 36.2) * 0.35);
  });
  c.bag.sh.forEach((s: THREE.Mesh) => {
    s.position.addScaledVector(s.userData.v, dt);
    s.rotation.x += dt * 3;
    s.rotation.y += dt * 2;
  });
  if (rt > 1 && rt < 35.6) state.shake = Math.max(state.shake, 0.06 + 0.2 * clamp01(rt, 1, 15) + (dw ? 0.14 : 0));

  let cp: THREE.Vector3;
  let lk: THREE.Vector3;
  let fv = 48;
  state.roll = 0;
  if (rt < 2.4) {
    cp = V(f.x + fa * 1.8, 2.7, 4.4);
    lk = V(f.x, 2.4, 0);
    fv = 36;
  } else if (rt < 8.0) {
    cp = V(f.x + fa * 3.5 + Math.sin(rt * 0.25) * 1.5, 2.4 + Math.sin(rt) * 0.2, 6.2 - clamp01(rt, 2.4, 8.0) * 1.4);
    lk = V(f.x + fa, 2.5, 0);
    fv = 46 - clamp01(rt, 3.5, 8.0) * 10;
    state.roll = Math.sin(rt * 1.3) * 0.03;
  } else if (rt < 12.2) {
    cp = V(ox + Math.sin(rt) * 0.6, 0.8 + clamp01(rt, 8.0, 12.0) * 0.9, 6.6 - clamp01(rt, 10, 12.2) * 2.2);
    lk = V(ox, 1.3 + clamp01(rt, 9, 12) * 0.4, 0);
    fv = 44 - clamp01(rt, 10, 12.2) * 12;
  } else if (rt < 15.5) {
    cp = V(ox, 1.4, 3.6);
    lk = V(ox, -2.5, 0);
    fv = 46 + clamp01(rt, 14.5, 15.5) * 55;
    state.roll = (rt - 14.5) * 1.1;
  } else if (rt < 19.8) {
    const q = clamp01(rt, 15.5, 19.8);
    const a = -0.9 + q * 1.6;
    cp = V(mx + Math.sin(a) * 16, 4 + q * 2, Math.cos(a) * 16);
    lk = V(mx, 5 + q * 2, -10);
    fv = 62;
  } else if (rt < 24.5) {
    const q = clamp01(rt, 19.8, 24.5);
    cp = V(ox - 4 + q * 2, 3.2, 8.8 - q * 3);
    lk = V(ox, 3.2, 0);
    fv = 46 - q * 10;
  } else if (rt < 30.8) {
    cp = V(f.x - fa * 2.4, 3.5, 3.2);
    lk = V(ox, 3.2, 0);
    fv = 42;
    state.roll = Math.sin(rt * 11) * 0.025;
  } else if (rt < 32.8) {
    const q = clamp01(rt, 30.8, 32.8);
    cp = V(mx, 4.2 + q * 2, 17 - q * 3);
    lk = V(ox, 7, 0);
    fv = 52;
  } else if (rt < 35.8) {
    cp = V(ox + Math.sin(rt) * 0.5, 4.2, 6.5 - clamp01(rt, 32.8, 35.6) * 2.5);
    lk = V(ox, 4, 0);
    fv = 40 - clamp01(rt, 32.8, 35.6) * 16;
    state.roll = Math.sin(rt * 25) * 0.05;
  } else {
    cp = V(mx, 5.2, 21);
    lk = V(ox, 2, 0);
    fv = 52;
  }
  [12.2, 15.5, 24.5, 30.8, 35.8].forEach((X) => {
    if (c.lr < X && rt >= X) {
      world.camera.position.copy(cp);
      camTargetLook.copy(lk);
    }
  });
  c.lr = rt;
  camTargetPos.copy(cp);
  camTargetLook.copy(lk);
  state.fov = fv;
  applyCaptions(c, rt, overlay);
}

/* ============================================================================
 *  2. WANDA (40s) — HEX DOME & CHAOS RUNES, REALITY THREAD YANK INTO SCARLET RIFT, 14 MIRRORS & 60 HELICAL LANCES, SINGULARITY
 * ========================================================================== */
function setupWanda(c: CinematicContext, world: ArenaWorld): void {
  const { f, o } = c;
  const ad = <T extends THREE.Object3D>(x: T) => addObj(c, world, x);
  c.bag.lt = ad(new THREE.PointLight(f.def.accent, 0, 80));
  c.bag.lt.position.set((f.x + o.x) / 2, 7, 6);
  c.bag.rings = [];
  c.bag.shards = [];

  const ag = ad(new THREE.Group());
  c.bag.ag = ag;

  // Expanding Crimson Hex Dome Wave in Act 1
  const hexDome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 18, 12),
    new THREE.MeshBasicMaterial({
      color: f.def.color,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  hexDome.position.set(f.x, 2, 0);
  hexDome.scale.setScalar(0.01);
  ag.add(hexDome);
  c.bag.hexDome = hexDome;

  // 6 Orbiting Hex Runes around Wanda
  c.bag.runes = Array.from({ length: 6 }, (_, i) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.04, 6, 6), addMat(i % 2 ? '#ffffff' : f.def.accent, 0.95));
    r.userData.a = (i / 6) * Math.PI * 2;
    r.scale.setScalar(0.01);
    ag.add(r);
    return r;
  });

  // Vertical jagged scarlet reality tear behind opponent
  const riftGroup = new THREE.Group();
  riftGroup.position.set(o.x + f.face * 4.0, 3.0, -0.5);
  const riftCore = new THREE.Mesh(
    new THREE.ConeGeometry(2.8, 9.0, 4),
    new THREE.MeshBasicMaterial({ color: 0x050008, side: THREE.DoubleSide }),
  );
  riftCore.scale.set(0.55, 1, 0.25);
  const riftRim = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.15, 6, 4), addMat(f.def.accent, 0.95));
  riftRim.scale.set(0.55, 1.5, 1);
  const riftOuter = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.08, 6, 6), addMat(f.def.color, 0.85));
  riftOuter.scale.set(0.6, 1.55, 1);
  riftGroup.add(riftCore, riftRim, riftOuter);
  riftGroup.scale.setScalar(0.01);
  ag.add(riftGroup);
  c.bag.rift = riftGroup;

  c.bag.castMirrors = Array.from({ length: 4 }, (_, i) => {
    const m = mkDiamondMirror(f.def.color, f.def.accent, 1.3, 2.2);
    m.position.set(f.x - f.face * (1.2 + i * 0.5), 2.2 + (i - 1.5) * 0.9, (i - 1.5) * 1.4);
    m.scale.setScalar(0.01);
    ag.add(m);
    return m;
  });

  c.bag.threadMirrors = Array.from({ length: 8 }, (_, i) => {
    const ang = (i / 8) * Math.PI * 2;
    const m = mkDiamondMirror(f.def.color, '#ffffff', 0.9, 1.6);
    m.position.set(o.x + f.face * 3.8 + Math.cos(ang) * 2.8, 2.8 + Math.sin(ang) * 2.4, Math.sin(ang * 2) * 1.6);
    m.lookAt(o.x, 2.0, 0);
    m.scale.setScalar(0.01);
    ag.add(m);
    return m;
  });
  c.bag.threads = Array.from({ length: 8 }, () => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(f.def.accent, 0.95));
    m.visible = false;
    ag.add(m);
    return m;
  });

  // Phase 3-5: The Unwritten Scarlet Labyrinth
  const vg = ad(new THREE.Group());
  vg.visible = false;
  c.bag.vg = vg;

  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#090006';
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 180; i++) {
    const px = Math.random() * 1024;
    const py = Math.random() * 512;
    const rr = 60 + Math.random() * 110;
    const gr = ctx.createRadialGradient(px, py, 0, px, py, rr);
    gr.addColorStop(0, i % 2 ? 'rgba(225,29,72,0.18)' : 'rgba(253,164,175,0.12)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = `rgba(253,164,175,${0.3 + Math.random() * 0.7})`;
    ctx.fillRect(Math.random() * 1024, Math.random() * 512, 2, 2);
  }
  const vSkyTex = new THREE.CanvasTexture(cv);
  vSkyTex.colorSpace = THREE.SRGBColorSpace;
  const vSky = new THREE.Mesh(
    new THREE.SphereGeometry(250, 32, 16),
    new THREE.MeshBasicMaterial({ map: vSkyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  vg.add(vSky);
  c.bag.vSky = vSky;

  const obMat = new THREE.MeshStandardMaterial({
    color: 0x260612,
    emissive: 0xe11d48,
    emissiveIntensity: 0.28,
    roughness: 0.35,
    metalness: 0.7,
    flatShading: true,
  });
  c.bag.obelisks = Array.from({ length: 28 }, (_, i) => {
    const h = 6 + Math.random() * 12;
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.1 + Math.random() * 1.4, h, 4), obMat);
    const angle = (i / 28) * Math.PI * 2;
    const rad = 18 + (i % 3) * 14;
    m.position.set(Math.cos(angle) * rad, (i % 2 ? 12 : -6) + Math.sin(i) * 4, Math.sin(angle) * rad - 12);
    if (i % 2 === 0) m.rotation.x = Math.PI;
    m.userData = { baseY: m.position.y, speed: 0.4 + (i % 5) * 0.15, phase: i * 0.7 };
    vg.add(m);
    return m;
  });

  const eclipse = new THREE.Group();
  eclipse.position.set(0, 14, -46);
  const darkCore = new THREE.Mesh(new THREE.CircleGeometry(14, 6), new THREE.MeshBasicMaterial({ color: 0x050004, fog: false }));
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(15, 0.35, 6, 6), addMat(f.def.accent, 0.95));
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(19, 0.25, 6, 3), addMat(f.def.color, 0.9));
  const r3 = new THREE.Mesh(new THREE.TorusGeometry(19, 0.25, 6, 3), addMat(f.def.color, 0.9));
  r3.rotation.z = Math.PI / 3;
  eclipse.add(darkCore, r1, r2, r3);
  vg.add(eclipse);
  c.bag.eclipse = eclipse;

  const cage = new THREE.Group();
  cage.position.set(o.x, 3.2, 0);
  const cageGlass = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.6, 0),
    new THREE.MeshBasicMaterial({
      color: f.def.color,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const cageWire = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.65, 0),
    new THREE.MeshBasicMaterial({ color: f.def.accent, wireframe: true, transparent: true, opacity: 0.95 }),
  );
  const cageRing1 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.06, 6, 6), addMat('#ffffff', 0.85));
  cageRing1.rotation.x = Math.PI / 2;
  const cageRing2 = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.05, 6, 6), addMat(f.def.accent, 0.9));
  cage.add(cageGlass, cageWire, cageRing1, cageRing2);
  vg.add(cage);
  c.bag.cage = cage;

  c.bag.ringMirrors = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    const m = mkDiamondMirror(f.def.color, f.def.accent, 1.3, 2.3);
    m.userData.ang = a;
    m.position.set(o.x + Math.cos(a) * 8.8, 3.2 + Math.sin(a * 2) * 1.4, Math.sin(a) * 8.8);
    m.lookAt(o.x, 3.2, 0);
    vg.add(m);
    return m;
  });

  c.bag.lances = Array.from({ length: 60 }, (_, i) => {
    const a = (i % 14) * ((Math.PI * 2) / 14);
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.14, 2.8, 4), addMat(i % 2 ? f.def.accent : '#ffffff', 0.95));
    m.userData = {
      ang: a,
      done: false,
      swirl: (i % 2 ? 1 : -1) * (1.2 + (i % 4) * 0.3),
      tgtY: ((i % 5) - 2) * 0.22,
    };
    m.visible = false;
    vg.add(m);
    return m;
  });

  const singGroup = new THREE.Group();
  const sing = new THREE.Mesh(new THREE.OctahedronGeometry(1.2, 0), new THREE.MeshBasicMaterial({ color: 0x050004 }));
  const singHalo = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.14, 8, 6), addMat(f.def.accent, 0.95));
  const singHalo2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.08, 8, 6), addMat('#ffffff', 0.9));
  singHalo2.rotation.x = Math.PI / 2;
  singGroup.add(sing, singHalo, singHalo2);
  singGroup.position.set(o.x, 3.2, 0);
  singGroup.visible = false;
  vg.add(singGroup);
  c.bag.sing = singGroup;
}

function tickWanda(
  c: CinematicContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
  state: { fov: number; roll: number; shake: number; flash: number; hitstop: number },
  overlay: CinematicOverlayState,
): void {
  const t = c.t;
  const rt = t * 2.0; // 0..40s
  const { f, fRig, o, oRig } = c;
  const mx = (f.x + o.x) / 2;
  const fa = f.face;
  const ox = o.x;
  const dw = rt >= 15.5 && rt < 35.8;

  c.bag.ag.visible = rt < 15.5;
  c.bag.vg.visible = dw;

  if (dw && !c.dw) {
    hideArenaForRealm(c, world);
    state.flash = 1;
    soundEngine.playCinematicSurge(190, 0.75);
    oRig.root.position.set(ox, 0, 0);
    oRig.root.rotation.set(0, o.face * (Math.PI / 2), 0);
    oRig.root.scale.setScalar(o.def.scale * 0.92);
  }
  if (rt >= 35.8 && c.dw && !c.rs) {
    restoreArenaFromRealm(c);
  }

  const g = clamp01(rt, 4.0, 15.5) * (1 - clamp01(rt, 36, 40));
  const dim = rt < 1.8 ? rt / 1.8 : rt > 38 ? (40 - rt) / 2.0 : 1;
  world.amb.intensity = 0.85 - 0.5 * dim;
  world.sun.intensity = 1.05 - 0.65 * dim;
  world.amb.color.setRGB(0.5 + 0.4 * g, 0.35 * (1 - g), 0.55 - 0.3 * g);
  world.scene.fog = new THREE.FogExp2(new THREE.Color(0.28 * g, 0.02 * g, 0.08 * g), 0.0085);
  world.scene.background = new THREE.Color(0.18 * g, 0.01 * g, 0.05 * g);
  world.dimMeshes.forEach((m) =>
    (m.material as THREE.MeshBasicMaterial).color.setRGB(1 - 0.4 * dim, (1 - 0.8 * dim) * (1 - 0.8 * g), (1 - 0.7 * dim) * (1 - 0.6 * g)),
  );
  c.bag.lt.intensity = dim * (1.8 + g * 3.5);

  overlay.tintColor = '#e11d48';
  overlay.tintOpacity = Math.min(0.45, g * 0.45) * (dw ? 0.85 + 0.15 * Math.sin(elapsed * 8) : 1);
  overlay.vignetteOpacity = dim * 0.82;
  overlay.letterboxPct = Math.min(1, t / 1.4) * (t > 18.6 ? Math.max(0, (20 - t) / 1.4) : 1) * 9;

  const A = fRig.arms;
  const EL = fRig.elbows;
  if (rt < 8.0) {
    A[0].rotation.x = -1.2 + Math.sin(rt * 2.8) * 0.7;
    A[1].rotation.x = -1.2 - Math.sin(rt * 2.8) * 0.7;
    A[0].rotation.z = -0.6 - Math.cos(rt * 2.2) * 0.45;
    A[1].rotation.z = 0.6 + Math.cos(rt * 2.2) * 0.45;
    EL[0].rotation.x = -0.4 + Math.cos(rt * 2.8) * 0.3;
    EL[1].rotation.x = -0.4 - Math.cos(rt * 2.8) * 0.3;
    fRig.torso.rotation.y = Math.sin(rt * 1.8) * 0.35;
    fRig.torso.rotation.z = Math.cos(rt * 1.8) * 0.1;
  } else if (rt < 15.5) {
    const pull = smooth(clamp01(rt, 9.8, 13.0));
    A[0].rotation.x = -1.8 + pull * 1.1;
    A[1].rotation.x = -1.8 + pull * 1.1;
    A[0].rotation.z = -0.4 - pull * 0.65;
    A[1].rotation.z = 0.4 + pull * 0.65;
    EL[0].rotation.x = EL[1].rotation.x = -0.3 - pull * 1.3;
    fRig.torso.rotation.x = -pull * 0.28;
    fRig.torso.rotation.y = 0;
  } else if (rt < 35.8) {
    const clasp = smooth(clamp01(rt, 31.5, 34.5));
    A[0].rotation.x = -1.35 - 0.35 * Math.sin(rt * 3) * (1 - clasp);
    A[1].rotation.x = -1.35 + 0.35 * Math.sin(rt * 3) * (1 - clasp);
    A[0].rotation.z = -(0.85 - 0.78 * clasp);
    A[1].rotation.z = 0.85 - 0.78 * clasp;
    EL[0].rotation.x = EL[1].rotation.x = -0.5 - clasp * 1.1;
    fRig.torso.rotation.y = Math.sin(rt * 1.4) * 0.25 * (1 - clasp);
  }

  fRig.root.position.y =
    rt < 15.5
      ? 0.5 + Math.min(1.2, rt * 0.18) + Math.sin(elapsed * 2.5) * 0.12
      : rt < 35.8
        ? 1.5 + Math.sin(elapsed * 2.1) * 0.18
        : Math.max(0, fRig.root.position.y - dt * 3);

  // Hex dome wave + orbiting runes in Act 1
  const domeWave = smooth(clamp01(rt, 2.2, 7.0));
  c.bag.hexDome.scale.setScalar(0.01 + domeWave * 16 * (1 - clamp01(rt, 6.5, 8.2)));
  (c.bag.hexDome.material as THREE.MeshBasicMaterial).opacity = 0.38 * (1 - clamp01(rt, 5.5, 7.5));
  c.bag.runes.forEach((r: THREE.Mesh, i: number) => {
    const a = r.userData.a + elapsed * 1.6;
    const sc = smooth(clamp01(rt, 1.2 + i * 0.25, 3.0 + i * 0.25)) * (1 - clamp01(rt, 14.2, 15.5));
    r.scale.setScalar(sc + 0.001);
    r.position.set(f.x + Math.cos(a) * 2.4, fRig.root.position.y + 2.2 + Math.sin(elapsed * 2 + i) * 0.5, Math.sin(a) * 2.4);
    r.rotation.y = -a;
  });

  if (rt < 15.5) {
    fRig.fists.forEach((fi) => {
      const w = V();
      fi.getWorldPosition(w);
      world.particles.emit(w.x, w.y, w.z, 3, f.def.accent, 1.8, 0);
    });
  }

  c.bag.castMirrors.forEach((m: THREE.Group, i: number) => {
    const q = smooth(clamp01(rt, 1.2 + i * 0.4, 3.4 + i * 0.4)) * (1 - clamp01(rt, 14.2, 15.5));
    m.scale.setScalar(q + 0.001);
    m.rotation.y = Math.sin(elapsed * 1.2 + i) * 0.4;
    m.rotation.z += dt * (i % 2 ? 0.8 : -0.8);
  });

  const riftScale = smooth(clamp01(rt, 6.8, 9.2)) * (1 - clamp01(rt, 14.5, 15.5));
  c.bag.rift.scale.setScalar(riftScale + 0.001);
  c.bag.rift.rotation.z = Math.sin(elapsed * 4) * 0.08;
  if (rt >= 7.0 && rt < 15.2) {
    world.particles.emit(
      c.bag.rift.position.x + (Math.random() - 0.5) * 2,
      3 + (Math.random() - 0.5) * 5,
      (Math.random() - 0.5) * 1.5,
      4,
      f.def.accent,
      3.5,
      0,
    );
  }

  const threadGrow = smooth(clamp01(rt, 8.0, 9.8));
  const dragPhase = smooth(clamp01(rt, 10.2, 14.5));
  const targetDragX = ox + (c.bag.rift.position.x - ox) * dragPhase;
  const targetDragY = 0.65 * Math.sin(dragPhase * Math.PI) + 1.5 * dragPhase;

  c.bag.threadMirrors.forEach((m: THREE.Group, i: number) => {
    const q = smooth(clamp01(rt, 7.2 + i * 0.15, 8.6 + i * 0.15)) * (1 - clamp01(rt, 14.5, 15.5));
    m.scale.setScalar(q + 0.001);
    m.lookAt(targetDragX, targetDragY + 1.5, 0);
  });
  c.bag.threads.forEach((beamMesh: THREE.Mesh, i: number) => {
    const m: THREE.Group = c.bag.threadMirrors[i];
    beamMesh.visible = rt >= 8.0 && rt < 14.8;
    if (beamMesh.visible) {
      const dst = V(targetDragX, targetDragY + 1.1 + (i % 3) * 0.45, 0);
      orientBeam(beamMesh, m.position, m.position.clone().lerp(dst, threadGrow), 0.075);
    }
  });

  if (rt >= 8.4 && rt < 15.5) {
    oRig.root.position.set(targetDragX + Math.sin(rt * 35) * 0.06 * (1 - dragPhase), targetDragY, 0);
    oRig.root.rotation.z = -fa * (0.35 * dragPhase + Math.sin(rt * 18) * 0.08);
    oRig.root.scale.setScalar(o.def.scale * 0.92 * (1 - clamp01(rt, 13.8, 15.0) * 0.75));
  }

  if (dw) {
    c.bag.vSky.rotation.y -= dt * 0.035;
    c.bag.eclipse.rotation.z += dt * 0.25;
    c.bag.obelisks.forEach((ob: THREE.Mesh) => {
      ob.position.y = ob.userData.baseY + Math.sin(elapsed * ob.userData.speed + ob.userData.phase) * 1.4;
      ob.rotation.y += dt * 0.35;
    });

    const lift = smooth(clamp01(rt, 15.8, 19.0));
    const compress = smooth(clamp01(rt, 31.2, 34.8));
    const cageX = ox;
    const cageY = 3.2;

    oRig.root.position.set(cageX, cageY - 1.3 * lift, 0);
    oRig.root.rotation.y = o.face * (Math.PI / 2) + (rt - 15.5) * 0.6;
    oRig.root.rotation.z = Math.sin(rt * 5) * 0.12;
    oRig.root.scale.setScalar(o.def.scale * 0.92 * (1 - compress * 0.55));

    c.bag.cage.position.set(cageX, cageY, 0);
    c.bag.cage.scale.setScalar((0.2 + 0.85 * lift) * (1 - compress * 0.82));
    c.bag.cage.rotation.y += dt * (1.2 + compress * 6);
    c.bag.cage.rotation.x += dt * 0.6;

    const mirRad = 8.8 * (1 - compress * 0.85);
    c.bag.ringMirrors.forEach((m: THREE.Group, i: number) => {
      const a = m.userData.ang + elapsed * (0.45 + compress * 2.5);
      m.position.set(cageX + Math.cos(a) * mirRad, cageY + Math.sin(a * 2 + i) * 1.6 * (1 - compress), Math.sin(a) * mirRad);
      m.lookAt(cageX, cageY, 0);
      m.scale.setScalar(smooth(clamp01(rt, 18.0 + i * 0.14, 20.0 + i * 0.14)) * (1 - compress * 0.5) + 0.001);
    });

    c.bag.lances.forEach((l: THREE.Mesh, i: number) => {
      const d = l.userData;
      const tFire = 22.8 + i * 0.13;
      const q = clamp01(rt, tFire, tFire + 0.7);
      if (d.done || rt < tFire - 0.5 || rt >= 31.5) {
        l.visible = false;
        return;
      }
      const mir: THREE.Group = c.bag.ringMirrors[i % 14];
      const start = mir.position.clone();
      const target = V(cageX, cageY + d.tgtY, 0);
      const pos = start.clone().lerp(target, q);
      const spiral = (1 - q) * 1.4;
      const sa = q * Math.PI * 3 * d.swirl;
      pos.x += Math.cos(sa) * spiral;
      pos.y += Math.sin(sa) * spiral;
      l.visible = true;
      l.position.copy(pos);
      l.quaternion.setFromUnitVectors(V(0, 1, 0), target.clone().sub(pos).normalize());
      l.scale.setScalar(0.95);
      if (q >= 1) {
        d.done = true;
        l.visible = false;
        world.particles.emit(cageX, cageY, 0, 16, f.def.accent, 9);
        world.particles.emit(cageX, cageY, 0, 5, '#ffffff', 11);
        state.shake = Math.max(state.shake, 0.45);
        if (i % 5 === 0) {
          o.hp = Math.max(1, o.hp - 20);
          o.hit = 0.12;
          c.onDamagePop(cageX, cageY + 1.2 + Math.random(), 20, '#fda4af');
          soundEngine.playHit(false, false);
        }
      }
    });

    c.bag.sing.visible = rt >= 31.0;
    if (c.bag.sing.visible) {
      const sq = smooth(clamp01(rt, 31.0, 34.8));
      c.bag.sing.scale.setScalar(0.2 + sq * 3.0);
      c.bag.sing.rotation.z += dt * 8;
      c.bag.sing.rotation.x += dt * 3;
      world.particles.emit(cageX + (Math.random() - 0.5) * 4, cageY + (Math.random() - 0.5) * 4, 0, 5, f.def.accent, 4, 0);
      state.shake = Math.max(state.shake, 0.7 * sq);
    }
  }

  if (rt >= 35.4 && !c.f2) {
    c.f2 = true;
    state.flash = 1;
    state.shake = 3.2;
    soundEngine.playShatter();
  }
  if (rt >= 36.2 && !c.done) {
    c.done = true;
    c.onHurt(o, 460, f, true);
    state.flash = 1;
    state.shake = 3.6;
    state.hitstop = 0.85;
    world.camera.fov = 102;
    oRig.body.rotation.x = -0.5;
    world.particles.emit(ox, 2, 0, 500, '#e11d48', 46, -4);
    world.particles.emit(ox, 2, 0, 220, '#fda4af', 32, -2);
    for (let k = 0; k < 6; k++) {
      const w = addObj(c, world, new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 6), addMat(f.def.accent, 0.9)));
      w.position.set(ox, 0.12, 0);
      w.rotation.x = -Math.PI / 2;
      c.bag.rings.push({ m: w, d: k * 0.2 });
    }
    for (let i = 0; i < 72; i++) {
      const sh = mkDiamondMirror(f.def.color, f.def.accent, 1.1, 1.7);
      sh.position.set(mx + (Math.random() - 0.5) * 22, 1 + Math.random() * 12, (Math.random() - 0.5) * 8);
      sh.userData.v = V((Math.random() - 0.5) * 16, Math.random() * 9, 6 + Math.random() * 14);
      addObj(c, world, sh);
      c.bag.shards.push(sh);
    }
  }

  c.bag.rings.forEach((r: { m: THREE.Mesh; d: number }) => {
    r.d -= dt;
    if (r.d > 0) return;
    r.m.scale.setScalar(r.m.scale.x + dt * 36);
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - (rt - 36.2) * 0.35);
  });
  c.bag.shards.forEach((s: THREE.Group) => {
    s.position.addScaledVector(s.userData.v, dt);
    s.rotation.x += dt * 3.5;
    s.rotation.z += dt * 2.5;
  });
  if (rt > 1 && rt < 35.6) state.shake = Math.max(state.shake, 0.05 + 0.18 * clamp01(rt, 1, 15) + (dw ? 0.14 : 0));

  let cp: THREE.Vector3;
  let lk: THREE.Vector3;
  let fv = 48;
  state.roll = 0;
  if (rt < 2.8) {
    cp = V(f.x + fa * 1.6, 2.8, 4.8);
    lk = V(f.x, 2.5, 0);
    fv = 38;
  } else if (rt < 8.2) {
    const q = clamp01(rt, 2.8, 8.2);
    cp = V(f.x + fa * 3.8, 2.6 + q * 0.6, 6.4 - q * 1.2);
    lk = V(mx, 2.5, 0);
    fv = 46 - q * 6;
    state.roll = -0.05 + q * 0.08;
  } else if (rt < 15.5) {
    const q = clamp01(rt, 8.2, 15.5);
    cp = V(ox + fa * 1.5, 1.4 + q * 1.4, 7.6 - q * 2.4);
    lk = V(targetDragX, targetDragY + 1.4, 0);
    fv = 44 + q * 22;
    state.roll = Math.sin(rt * 7) * 0.04;
  } else if (rt < 22.8) {
    const q = clamp01(rt, 15.5, 22.8);
    const a = -0.8 + q * 2.1;
    cp = V(ox + Math.sin(a) * 14, 4.5 + Math.sin(q * 3) * 1.5, Math.cos(a) * 14);
    lk = V(ox, 3.4, -4);
    fv = 58;
    state.roll = 0.05;
  } else if (rt < 31.2) {
    cp = V(f.x - fa * 2.6, 3.9, 3.8);
    lk = V(ox, 3.2, 0);
    fv = 44;
    state.roll = Math.sin(rt * 9) * 0.025;
  } else if (rt < 35.8) {
    const q = clamp01(rt, 31.2, 35.8);
    cp = V(ox, 3.3, 9.2 - q * 4.8);
    lk = V(ox, 3.2, 0);
    fv = 42 - q * 18;
    state.roll = q * 0.14;
  } else {
    cp = V(mx, 5.2, 21);
    lk = V(ox, 2.1, 0);
    fv = 52;
  }
  [15.5, 22.8, 31.2, 35.8].forEach((X) => {
    if (c.lr < X && rt >= X) {
      world.camera.position.copy(cp);
      camTargetLook.copy(lk);
    }
  });
  c.lr = rt;
  camTargetPos.copy(cp);
  camTargetLook.copy(lk);
  state.fov = fv;
  applyCaptions(c, rt, overlay);
}

/* ============================================================================
 *  3. DOCTOR STRANGE (40s) — WRIST MANDALAS, EYE OF AGAMOTTO, ASTRAL SOUL-PALM, 14-RING WORMHOLE, MIRROR DIMENSION, 8 CLONES & SHATTER
 * ========================================================================== */
function setupStrange(c: CinematicContext, world: ArenaWorld): void {
  const { f, o } = c;
  const ad = <T extends THREE.Object3D>(x: T) => addObj(c, world, x);
  c.bag.lt = ad(new THREE.PointLight(f.def.accent, 0, 80));
  c.bag.lt.position.set((f.x + o.x) / 2, 8, 6);
  c.bag.rings = [];
  c.bag.shards = [];

  const ag = ad(new THREE.Group());
  c.bag.ag = ag;

  c.bag.wristShields = [0, 1].map(() => {
    const g = new THREE.Group();
    g.add(
      new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 6, 8), addMat(f.def.accent, 0.95)),
      new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.03, 6, 4), addMat(f.def.color, 0.9)),
      new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 8), addMat('#ffffff', 0.85)),
    );
    g.visible = false;
    ag.add(g);
    return g;
  });

  const orrery = new THREE.Group();
  orrery.position.set(f.x, 3.0, -1.6);
  [2.0, 2.8, 3.7, 4.6].forEach((r, idx) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, idx % 2 ? 8 : 16), addMat(idx === 2 ? '#4ade80' : idx % 2 ? '#ffffff' : f.def.accent, 0.88));
    ring.rotation.x = idx * 0.4;
    orrery.add(ring);
  });
  orrery.scale.setScalar(0.01);
  ag.add(orrery);
  c.bag.orrery = orrery;

  // Eye of Agamotto emerald time glyph
  const eyeGlyph = new THREE.Group();
  eyeGlyph.position.set(f.x + f.face * 1.4, 2.6, 0.2);
  eyeGlyph.add(
    new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.045, 6, 8), addMat('#4ade80', 0.95)),
    new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 6, 4), addMat('#fde68a', 0.95)),
  );
  eyeGlyph.scale.setScalar(0.01);
  ag.add(eyeGlyph);
  c.bag.eyeGlyph = eyeGlyph;

  const soul = mkAstralSilhouette('#67e8f9');
  soul.position.set(o.x, 0, 0);
  soul.rotation.y = o.face * (Math.PI / 2);
  soul.visible = false;
  ag.add(soul);
  c.bag.soul = soul;

  // 14-Ring Wormhole Tunnel
  c.bag.tunnel = Array.from({ length: 14 }, (_, i) => {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(2.6 + i * 0.22, 0.07, 6, 8),
      addMat(i % 2 ? f.def.accent : '#38bdf8', 0.9),
    );
    r.position.set(o.x + f.face * (2.5 + i * 2.0), 2.5 + i * 0.8, -i * 1.3);
    r.rotation.y = (Math.PI / 4) * f.face;
    r.scale.setScalar(0.01);
    ag.add(r);
    return r;
  });

  // Phase 3-5: The Mirror Dimension Kaleidoscope
  const vg = ad(new THREE.Group());
  vg.visible = false;
  c.bag.vg = vg;

  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, '#0c0716');
  grad.addColorStop(0.5, '#2b1906');
  grad.addColorStop(1, '#091526');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 200; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(253,230,138,0.18)' : 'rgba(56,189,248,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.random() * 980, Math.random() * 480, 40 + Math.random() * 80, 40 + Math.random() * 80);
  }
  const mSkyTex = new THREE.CanvasTexture(cv);
  mSkyTex.colorSpace = THREE.SRGBColorSpace;
  const mSky = new THREE.Mesh(
    new THREE.SphereGeometry(250, 32, 16),
    new THREE.MeshBasicMaterial({ map: mSkyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  vg.add(mSky);
  c.bag.mSky = mSky;

  const cubeMat = new THREE.MeshStandardMaterial({
    color: 0x3b2608,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.32,
    roughness: 0.2,
    metalness: 0.85,
  });
  c.bag.cubes = Array.from({ length: 42 }, (_, i) => {
    const w = 1.6 + (i % 3) * 0.9;
    const h = 4 + (i % 5) * 2.5;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), cubeMat);
    const a = (i / 42) * Math.PI * 2;
    const rad = 14 + (i % 4) * 7;
    m.position.set(o.x + Math.cos(a) * rad, ((i % 6) - 2.5) * 4.5, Math.sin(a) * rad - 8);
    m.rotation.set(i * 0.3, i * 0.5, i * 0.2);
    m.userData = { a, rad, baseY: m.position.y, spd: 0.35 + (i % 4) * 0.15 };
    vg.add(m);
    return m;
  });

  const gyro = new THREE.Group();
  gyro.position.set(o.x, 3.2, 0);
  [3.0, 3.7, 4.4].forEach((r, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 6, 8 + i * 4), addMat(i === 1 ? '#38bdf8' : f.def.accent, 0.95));
    ring.rotation.x = i * 0.7;
    ring.rotation.y = i * 0.9;
    gyro.add(ring);
  });
  vg.add(gyro);
  c.bag.gyro = gyro;

  // 8 Astral Mirror Clones + 8 Crimson Bands of Cyttorak
  c.bag.clones = Array.from({ length: 8 }, (_, i) => {
    const cl = mkAstralSilhouette(i % 2 ? f.def.accent : '#fbbf24');
    const a = (i / 8) * Math.PI * 2;
    cl.position.set(o.x + Math.cos(a) * 6.8, 2.2, Math.sin(a) * 6.8);
    cl.lookAt(o.x, 2.2, 0);
    vg.add(cl);
    return cl;
  });

  c.bag.bands = Array.from({ length: 8 }, (_, i) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(i % 2 ? '#ef4444' : f.def.accent, 0.95));
    b.visible = false;
    vg.add(b);
    return b;
  });

  c.bag.bolts = Array.from({ length: 6 }, () => {
    const b = makeBolt('#fde68a');
    b.visible = false;
    vg.add(b);
    return b;
  });
}

function tickStrange(
  c: CinematicContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
  state: { fov: number; roll: number; shake: number; flash: number; hitstop: number },
  overlay: CinematicOverlayState,
): void {
  const t = c.t;
  const rt = t * 2.0; // 0..40s
  const { f, fRig, o, oRig } = c;
  const mx = (f.x + o.x) / 2;
  const fa = f.face;
  const ox = o.x;
  const dw = rt >= 15.5 && rt < 35.8;

  c.bag.ag.visible = rt < 15.5;
  c.bag.vg.visible = dw;

  if (dw && !c.dw) {
    hideArenaForRealm(c, world);
    state.flash = 1;
    soundEngine.playCinematicSurge(230, 0.75);
    oRig.root.position.set(ox, 0, 0);
    oRig.root.rotation.set(0, o.face * (Math.PI / 2), 0);
    oRig.root.scale.setScalar(o.def.scale * 0.92);
  }
  if (rt >= 35.8 && c.dw && !c.rs) {
    restoreArenaFromRealm(c);
  }

  const g = clamp01(rt, 4.0, 15.5) * (1 - clamp01(rt, 36, 40));
  const dim = rt < 1.8 ? rt / 1.8 : rt > 38 ? (40 - rt) / 2.0 : 1;
  world.amb.intensity = 0.85 - 0.45 * dim;
  world.sun.intensity = 1.05 - 0.55 * dim;
  world.amb.color.setRGB(0.5 + 0.45 * g, 0.56 + 0.2 * g, 0.75 - 0.45 * g);
  world.scene.fog = new THREE.FogExp2(new THREE.Color(0.24 * g, 0.14 * g, 0.04 * g), 0.008);
  world.scene.background = new THREE.Color(0.14 * g, 0.08 * g, 0.02 * g);
  world.dimMeshes.forEach((m) =>
    (m.material as THREE.MeshBasicMaterial).color.setRGB(1 - 0.35 * dim, 1 - 0.55 * dim, (1 - 0.85 * dim) * (1 - 0.7 * g)),
  );
  c.bag.lt.intensity = dim * (1.8 + g * 3.5);

  overlay.tintColor = '#f59e0b';
  overlay.tintOpacity = Math.min(0.4, g * 0.4) * (dw ? 0.85 + 0.15 * Math.sin(elapsed * 7) : 1);
  overlay.vignetteOpacity = dim * 0.8;
  overlay.letterboxPct = Math.min(1, t / 1.4) * (t > 18.6 ? Math.max(0, (20 - t) / 1.4) : 1) * 9;

  const A = fRig.arms;
  const EL = fRig.elbows;
  if (rt < 7.2) {
    A[0].rotation.x = -1.2 + Math.cos(rt * 2.5) * 0.3;
    A[1].rotation.x = -1.2 - Math.cos(rt * 2.5) * 0.3;
    A[0].rotation.z = -0.7;
    A[1].rotation.z = 0.7;
    EL[0].rotation.x = EL[1].rotation.x = -1.3;
    fRig.root.position.set(f.x, 0.4 + Math.sin(elapsed * 2.4) * 0.12, 0);
  } else if (rt < 15.5) {
    const dash = smooth(clamp01(rt, 7.2, 8.6));
    const strike = smooth(clamp01(rt, 8.4, 9.4));
    fRig.root.position.set(f.x + (ox - fa * 1.9 - f.x) * dash, 0.4, 0);
    A[1].rotation.x = -1.55 * strike - 0.6 * (1 - strike);
    EL[1].rotation.x = -0.2 * strike - 1.4 * (1 - strike);
    fRig.torso.rotation.y = strike * 0.85;
  } else if (rt < 35.8) {
    const fold = smooth(clamp01(rt, 31.2, 34.8));
    fRig.root.position.set(f.x, 1.4 + Math.sin(elapsed * 2) * 0.18, 0);
    A[0].rotation.x = A[1].rotation.x = -1.45;
    A[0].rotation.z = -(0.95 - 0.88 * fold);
    A[1].rotation.z = 0.95 - 0.88 * fold;
    EL[0].rotation.x = EL[1].rotation.x = -0.4 - fold * 1.2;
    fRig.torso.rotation.y = 0;
  } else {
    fRig.root.position.set(f.x, Math.max(0, fRig.root.position.y - dt * 3), 0);
  }

  c.bag.wristShields.forEach((sh: THREE.Group, i: number) => {
    sh.visible = rt >= 1.0 && rt < 35.8;
    if (sh.visible) {
      const wp = V();
      fRig.fists[i].getWorldPosition(wp);
      sh.position.copy(wp);
      sh.lookAt(world.camera.position);
      sh.rotation.z += dt * (i ? 2.5 : -2.5);
      sh.scale.setScalar(smooth(clamp01(rt, 1.0, 2.4)));
    }
  });

  c.bag.orrery.visible = rt >= 1.5 && rt < 15.5;
  c.bag.orrery.scale.setScalar(smooth(clamp01(rt, 1.5, 4.5)) * (1 - clamp01(rt, 14.3, 15.5)) + 0.001);
  (c.bag.orrery.children as THREE.Mesh[]).forEach((r, idx) => {
    r.rotation.z += dt * (idx % 2 ? 1.2 : -0.9);
    r.rotation.x += dt * 0.4;
  });

  c.bag.eyeGlyph.visible = rt >= 2.8 && rt < 7.5;
  c.bag.eyeGlyph.scale.setScalar(smooth(clamp01(rt, 2.8, 4.5)) * (1 - clamp01(rt, 6.5, 7.5)) + 0.001);
  c.bag.eyeGlyph.rotation.z += dt * 2.2;

  const soulOut = smooth(clamp01(rt, 8.8, 9.8));
  c.bag.soul.visible = rt >= 8.8 && rt < 15.5;
  if (c.bag.soul.visible) {
    c.bag.soul.position.set(ox + fa * (1.2 + soulOut * 2.4), soulOut * 0.6, -0.4);
    c.bag.soul.rotation.z = -fa * 0.35 * soulOut;
  }

  const tunnelScale = smooth(clamp01(rt, 9.2, 11.2)) * (1 - clamp01(rt, 14.8, 15.5));
  c.bag.tunnel.forEach((ring: THREE.Mesh, i: number) => {
    ring.scale.setScalar(tunnelScale + 0.001);
    ring.rotation.z += dt * (i % 2 ? 2.2 : -2.2);
  });

  if (rt >= 10.2 && rt < 15.5) {
    const tumble = smooth(clamp01(rt, 10.2, 15.0));
    const idxFloat = tumble * 13;
    oRig.root.position.set(ox + fa * (2.5 + idxFloat * 1.9), 2.2 + idxFloat * 0.75, -idxFloat * 1.25);
    oRig.root.rotation.x = tumble * Math.PI * 3.5;
    oRig.root.rotation.z = tumble * Math.PI * 2.5;
    world.particles.emit(oRig.root.position.x, oRig.root.position.y, oRig.root.position.z, 5, f.def.accent, 4, 0);
  }

  if (dw) {
    c.bag.mSky.rotation.y += dt * 0.04;
    const compress = smooth(clamp01(rt, 31.2, 34.8));
    const lift = smooth(clamp01(rt, 15.8, 19.0));

    oRig.root.position.set(ox, 3.2 - 1.3 * lift, 0);
    oRig.root.rotation.set(Math.sin(rt * 2) * 0.15, o.face * (Math.PI / 2) + (rt - 15.5) * 0.5, Math.cos(rt * 2) * 0.1);
    oRig.root.scale.setScalar(o.def.scale * 0.92 * (1 - compress * 0.45));

    c.bag.gyro.position.set(ox, 3.2, 0);
    c.bag.gyro.scale.setScalar((0.2 + 0.85 * lift) * (1 - compress * 0.78));
    (c.bag.gyro.children as THREE.Mesh[]).forEach((r, idx) => {
      r.rotation.x += dt * (1.2 + compress * 4) * (idx % 2 ? 1 : -1);
      r.rotation.y += dt * (1.5 + compress * 3);
    });

    c.bag.cubes.forEach((cube: THREE.Mesh) => {
      const d = cube.userData;
      const a = d.a + elapsed * (d.spd + compress * 1.8);
      const rad = d.rad * (1 - compress * 0.78);
      cube.position.set(ox + Math.cos(a) * rad, d.baseY * (1 - compress * 0.75) + 3.2 * compress, Math.sin(a) * rad - 8 * (1 - compress));
      cube.rotation.x += dt * (0.4 + compress * 2);
      cube.rotation.y += dt * (0.5 + compress * 2);
    });

    const bandGrow = smooth(clamp01(rt, 21.5, 25.5));
    c.bag.clones.forEach((cl: THREE.Group, i: number) => {
      const a = (i / 8) * Math.PI * 2 + elapsed * 0.45;
      const rad = 6.8 * (1 - compress * 0.7);
      cl.position.set(ox + Math.cos(a) * rad, 2.2 + Math.sin(elapsed * 2 + i) * 0.35, Math.sin(a) * rad);
      cl.lookAt(ox, 2.5, 0);
      cl.scale.setScalar(smooth(clamp01(rt, 18.8 + i * 0.2, 20.8 + i * 0.2)));
    });
    c.bag.bands.forEach((b: THREE.Mesh, i: number) => {
      const cl: THREE.Group = c.bag.clones[i];
      b.visible = rt >= 21.5 && rt < 34.8;
      if (b.visible) {
        const start = V(cl.position.x, cl.position.y + 1.6, cl.position.z);
        const dst = V(ox, 2.6 + (i % 3) * 0.45, 0);
        orientBeam(b, start, start.clone().lerp(dst, bandGrow), 0.08 + 0.04 * Math.sin(elapsed * 12 + i));
      }
    });

    c.bag.bolts.forEach((b: THREE.Line) => {
      if (rt >= 25 && rt < 35) {
        updateBolt(b, V(ox + (Math.random() - 0.5) * 14, 18, (Math.random() - 0.5) * 10), V(ox, 3.2, 0));
        b.visible = Math.random() < 0.35;
      } else b.visible = false;
    });

    if (rt >= 24.0 && rt < 31.5 && Math.floor((rt - dt) * 2.0) !== Math.floor(rt * 2.0)) {
      o.hp = Math.max(1, o.hp - 22);
      o.hit = 0.12;
      c.onDamagePop(ox, 3.8 + Math.random(), 22, '#fde68a');
      world.particles.emit(ox, 3.2, 0, 18, f.def.accent, 8);
      soundEngine.playHit(false, false);
    }
    if (compress > 0.1) state.shake = Math.max(state.shake, compress * 0.85);
  }

  if (rt >= 35.4 && !c.f2) {
    c.f2 = true;
    state.flash = 1;
    state.shake = 3.2;
    soundEngine.playShatter();
  }
  if (rt >= 36.2 && !c.done) {
    c.done = true;
    c.onHurt(o, 460, f, true);
    state.flash = 1;
    state.shake = 3.6;
    state.hitstop = 0.85;
    world.camera.fov = 102;
    oRig.body.rotation.x = -0.5;
    world.particles.emit(ox, 2, 0, 500, '#f59e0b', 46, -4);
    world.particles.emit(ox, 2, 0, 220, '#38bdf8', 35, -2);
    for (let k = 0; k < 6; k++) {
      const w = addObj(c, world, new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 8), addMat(f.def.accent, 0.9)));
      w.position.set(ox, 0.12, 0);
      w.rotation.x = -Math.PI / 2;
      c.bag.rings.push({ m: w, d: k * 0.2 });
    }
    for (let i = 0; i < 80; i++) {
      const sh = mkDiamondMirror(i % 2 ? f.def.accent : '#38bdf8', '#ffffff', 1.2, 1.8);
      sh.position.set(mx + (Math.random() - 0.5) * 22, 1 + Math.random() * 12, (Math.random() - 0.5) * 8);
      sh.userData.v = V((Math.random() - 0.5) * 16, Math.random() * 9, 6 + Math.random() * 14);
      addObj(c, world, sh);
      c.bag.shards.push(sh);
    }
  }

  c.bag.rings.forEach((r: { m: THREE.Mesh; d: number }) => {
    r.d -= dt;
    if (r.d > 0) return;
    r.m.scale.setScalar(r.m.scale.x + dt * 36);
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - (rt - 36.2) * 0.35);
  });
  c.bag.shards.forEach((s: THREE.Group) => {
    s.position.addScaledVector(s.userData.v, dt);
    s.rotation.x += dt * 4;
    s.rotation.y += dt * 3;
  });
  if (rt > 1 && rt < 35.6) state.shake = Math.max(state.shake, 0.05 + 0.18 * clamp01(rt, 1, 15) + (dw ? 0.14 : 0));

  let cp: THREE.Vector3;
  let lk: THREE.Vector3;
  let fv = 48;
  state.roll = 0;
  if (rt < 3.2) {
    cp = V(f.x + fa * 1.8, 2.7, 5.0);
    lk = V(f.x, 2.5, 0);
    fv = 38;
  } else if (rt < 7.2) {
    cp = V(f.x + fa * 3.5, 2.5, 6.0);
    lk = V(f.x, 2.6, -1);
    fv = 46;
  } else if (rt < 10.2) {
    cp = V(ox - fa * 0.6, 2.3, 4.4);
    lk = V(ox, 2.1, 0);
    fv = 34;
    state.roll = 0.06;
  } else if (rt < 15.5) {
    cp = V(oRig.root.position.x - fa * 4.5, oRig.root.position.y + 1.4, oRig.root.position.z + 6.8);
    lk = oRig.root.position.clone().add(V(0, 1.5, 0));
    fv = 66;
    state.roll = (rt - 10.2) * 0.4;
  } else if (rt < 24.0) {
    const q = clamp01(rt, 15.5, 24.0);
    const a = 0.9 - q * 2.0;
    cp = V(ox + Math.sin(a) * 15, 5.2 - q * 1.2, Math.cos(a) * 15);
    lk = V(ox, 3.2, -2);
    fv = 60;
    state.roll = 0.14 * Math.sin(q * Math.PI);
  } else if (rt < 31.2) {
    cp = V(ox + Math.sin(rt * 0.9) * 10, 4.0, 9.8);
    lk = V(ox, 3.0, 0);
    fv = 50;
  } else if (rt < 35.8) {
    const q = clamp01(rt, 31.2, 35.8);
    cp = V(mx, 3.4, 11 - q * 5.2);
    lk = V(ox, 3.2, 0);
    fv = 48 - q * 20;
    state.roll = -q * 0.18;
  } else {
    cp = V(mx, 5.2, 21);
    lk = V(ox, 2.1, 0);
    fv = 52;
  }
  [7.2, 10.2, 15.5, 24.0, 35.8].forEach((X) => {
    if (c.lr < X && rt >= X) {
      world.camera.position.copy(cp);
      camTargetLook.copy(lk);
    }
  });
  c.lr = rt;
  camTargetPos.copy(cp);
  camTargetLook.copy(lk);
  state.fov = fv;
  applyCaptions(c, rt, overlay);
}

/* ============================================================================
 *  4. ULTRON (40s) — NEURAL AWAKENING, SUB-ULTRON GRAVITY CAPTURE, HIVE MATRIX, 60 RAILGUN SALVOS & SOKOVIA METEOR DROP
 * ========================================================================== */
function setupUltron(c: CinematicContext, world: ArenaWorld): void {
  const { f, o } = c;
  const ad = <T extends THREE.Object3D>(x: T) => addObj(c, world, x);
  c.bag.lt = ad(new THREE.PointLight(f.def.accent, 0, 80));
  c.bag.lt.position.set((f.x + o.x) / 2, 8, 6);
  c.bag.rings = [];
  c.bag.shards = [];

  // Phase 1-2: Holographic Red Targeting Reticles, Cyber-Crown & 6 Sub-Ultron Sentries firing Tractor Beams
  const ag = ad(new THREE.Group());
  c.bag.ag = ag;

  const crown = new THREE.Group();
  crown.position.set(f.x, 3.1, -1.5);
  [1.6, 2.5, 3.5].forEach((r, idx) => {
    crown.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 6, 6), addMat(idx % 2 ? '#ffffff' : f.def.accent, 0.92)));
  });
  crown.scale.setScalar(0.01);
  ag.add(crown);
  c.bag.crown = crown;

  c.bag.arcBolts = Array.from({ length: 6 }, () => {
    const b = makeBolt(f.def.accent);
    b.visible = false;
    ag.add(b);
    return b;
  });

  // 6 Sub-Ultron Sentries circling above the opponent
  c.bag.sentries = Array.from({ length: 6 }, (_, i) => {
    const d = mkSubUltronDrone(f.def.color, f.def.accent);
    const a = (i / 6) * Math.PI * 2;
    d.position.set(o.x + Math.cos(a) * 5.2, 5.5 + (i % 2) * 1.4, Math.sin(a) * 5.2);
    d.lookAt(o.x, 2.0, 0);
    d.scale.setScalar(0.01);
    ag.add(d);
    return d;
  });
  c.bag.tractorBeams = Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(f.def.accent, 0.95));
    m.visible = false;
    ag.add(m);
    return m;
  });

  // Orbital crimson Warp Gate high above opponent
  const warpGate = new THREE.Group();
  warpGate.position.set(o.x, 9.5, 0);
  warpGate.add(
    new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.16, 6, 6), addMat(f.def.accent, 0.95)),
    new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.1, 6, 6), addMat('#ffffff', 0.9)),
    new THREE.Mesh(new THREE.CircleGeometry(3.6, 6), new THREE.MeshBasicMaterial({ color: 0x0a0002, side: THREE.DoubleSide })),
  );
  warpGate.rotation.x = Math.PI / 2;
  warpGate.scale.setScalar(0.01);
  ag.add(warpGate);
  c.bag.warpGate = warpGate;

  // Phase 3-5: Age of Iron Hive Matrix
  const vg = ad(new THREE.Group());
  vg.visible = false;
  c.bag.vg = vg;

  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#080102';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.16)';
  ctx.lineWidth = 2;
  for (let gx = 0; gx < 1024; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 512);
    ctx.stroke();
  }
  for (let gy = 0; gy < 512; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(1024, gy);
    ctx.stroke();
  }
  const uSkyTex = new THREE.CanvasTexture(cv);
  uSkyTex.colorSpace = THREE.SRGBColorSpace;
  const uSky = new THREE.Mesh(
    new THREE.SphereGeometry(250, 32, 16),
    new THREE.MeshBasicMaterial({ map: uSkyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  vg.add(uSky);
  c.bag.uSky = uSky;

  // Pulsing Red Ultron Hive Eye in background
  const hiveEye = new THREE.Group();
  hiveEye.position.set(0, 26, -68);
  hiveEye.add(
    new THREE.Mesh(new THREE.OctahedronGeometry(12, 1), new THREE.MeshBasicMaterial({ color: 0x1a0305, fog: false })),
    new THREE.Mesh(new THREE.TorusGeometry(14, 0.7, 6, 6), addMat(f.def.accent, 0.95)),
    new THREE.Mesh(new THREE.TorusGeometry(18, 0.45, 6, 6), addMat(f.def.color, 0.9)),
    new THREE.Mesh(new THREE.SphereGeometry(4.5, 18, 14), new THREE.MeshBasicMaterial({ color: 0xef4444, fog: false })),
  );
  vg.add(hiveEye);
  c.bag.hiveEye = hiveEye;

  // 24 Floating Vibranium Monolith Shards
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xdc2626,
    emissiveIntensity: 0.35,
    metalness: 0.92,
    roughness: 0.18,
  });
  c.bag.monoliths = Array.from({ length: 24 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(1.5 + (i % 3) * 0.9, 0), shardMat);
    const a = (i / 24) * Math.PI * 2;
    const rad = 17 + (i % 4) * 8;
    m.position.set(o.x + Math.cos(a) * rad, ((i % 5) - 2) * 5, Math.sin(a) * rad - 8);
    m.userData = { a, rad, baseY: m.position.y, spd: 0.4 + (i % 4) * 0.15 };
    vg.add(m);
    return m;
  });

  // Hexagonal Laser Containment Cage around Opponent
  const laserCage = new THREE.Group();
  laserCage.position.set(o.x, 3.2, 0);
  const lcRing1 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.08, 6, 6), addMat(f.def.accent, 0.95));
  lcRing1.rotation.x = Math.PI / 2;
  const lcRing2 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.08, 6, 6), addMat(f.def.accent, 0.95));
  lcRing2.rotation.x = Math.PI / 2;
  lcRing2.position.y = 2.4;
  const lcRing3 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.08, 6, 6), addMat('#ffffff', 0.9));
  lcRing3.rotation.x = Math.PI / 2;
  lcRing3.position.y = -2.4;
  laserCage.add(lcRing1, lcRing2, lcRing3);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.2, 6), addMat(f.def.color, 0.92));
    bar.position.set(Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1);
    laserCage.add(bar);
  }
  vg.add(laserCage);
  c.bag.laserCage = laserCage;

  // 10 Orbiting Sub-Ultron Drones + 60 Railgun Bolts + 3 Orbital Satellite Ion Beams
  c.bag.hiveDrones = Array.from({ length: 10 }, (_, i) => {
    const d = mkSubUltronDrone(f.def.color, f.def.accent);
    d.userData.ang = (i / 10) * Math.PI * 2;
    vg.add(d);
    return d;
  });

  c.bag.railBolts = Array.from({ length: 60 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 6), addMat(i % 2 ? '#ffffff' : f.def.accent, 0.95));
    m.userData = { done: false, tgtY: ((i % 5) - 2) * 0.25 };
    m.visible = false;
    vg.add(m);
    return m;
  });

  c.bag.orbitalBeams = Array.from({ length: 3 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), addMat(i === 1 ? '#ffffff' : f.def.accent, 0.92));
    m.visible = false;
    vg.add(m);
    return m;
  });

  // Colossal Sokovia Molten Vibranium Asteroid Meteor (Act 5)
  const meteor = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(4.8, 1),
    new THREE.MeshStandardMaterial({ color: 0x2a1414, emissive: 0xdc2626, emissiveIntensity: 0.95, roughness: 0.55, flatShading: true }),
  );
  const thrRing = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.25, 6, 6), addMat('#ffffff', 0.95));
  thrRing.rotation.x = Math.PI / 2;
  meteor.add(rock, thrRing);
  meteor.position.set(o.x, 34, 0);
  meteor.visible = false;
  vg.add(meteor);
  c.bag.meteor = meteor;
}

function tickUltron(
  c: CinematicContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
  state: { fov: number; roll: number; shake: number; flash: number; hitstop: number },
  overlay: CinematicOverlayState,
): void {
  const t = c.t;
  const rt = t * 2.0; // 0..40s
  const { f, fRig, o, oRig } = c;
  const mx = (f.x + o.x) / 2;
  const fa = f.face;
  const ox = o.x;
  const dw = rt >= 15.5 && rt < 35.8;

  c.bag.ag.visible = rt < 15.5;
  c.bag.vg.visible = dw;

  if (dw && !c.dw) {
    hideArenaForRealm(c, world);
    state.flash = 1;
    soundEngine.playCinematicSurge(130, 0.85);
    oRig.root.position.set(ox, 0, 0);
    oRig.root.rotation.set(0, o.face * (Math.PI / 2), 0);
    oRig.root.scale.setScalar(o.def.scale * 0.92);
  }
  if (rt >= 35.8 && c.dw && !c.rs) {
    restoreArenaFromRealm(c);
  }

  const g = clamp01(rt, 4.0, 15.5) * (1 - clamp01(rt, 36, 40));
  const dim = rt < 1.8 ? rt / 1.8 : rt > 38 ? (40 - rt) / 2.0 : 1;
  world.amb.intensity = 0.85 - 0.5 * dim;
  world.sun.intensity = 1.05 - 0.65 * dim;
  world.amb.color.setRGB(0.55 + 0.38 * g, 0.35 * (1 - g), 0.35 * (1 - g));
  world.scene.fog = new THREE.FogExp2(new THREE.Color(0.28 * g, 0.02 * g, 0.02 * g), 0.008);
  world.scene.background = new THREE.Color(0.16 * g, 0.01 * g, 0.01 * g);
  world.dimMeshes.forEach((m) =>
    (m.material as THREE.MeshBasicMaterial).color.setRGB(1 - 0.35 * dim, (1 - 0.8 * dim) * (1 - 0.85 * g), (1 - 0.8 * dim) * (1 - 0.85 * g)),
  );
  c.bag.lt.intensity = dim * (1.8 + g * 3.8);

  overlay.tintColor = '#dc2626';
  overlay.tintOpacity = Math.min(0.45, g * 0.45) * (dw ? 0.85 + 0.15 * Math.sin(elapsed * 9) : 1);
  overlay.vignetteOpacity = dim * 0.82;
  overlay.letterboxPct = Math.min(1, t / 1.4) * (t > 18.6 ? Math.max(0, (20 - t) / 1.4) : 1) * 9;

  // Ultron cold robotic ascension choreography
  const A = fRig.arms;
  const EL = fRig.elbows;
  if (rt < 8.0) {
    A[0].rotation.x = A[1].rotation.x = -1.35;
    A[0].rotation.z = -0.65 - Math.sin(rt * 2) * 0.25;
    A[1].rotation.z = 0.65 + Math.sin(rt * 2) * 0.25;
    EL[0].rotation.x = EL[1].rotation.x = -0.35;
  } else if (rt < 15.5) {
    A[0].rotation.x = A[1].rotation.x = -1.65;
    A[0].rotation.z = -0.45;
    A[1].rotation.z = 0.45;
    EL[0].rotation.x = EL[1].rotation.x = -0.2;
  } else if (rt < 35.8) {
    const dropCmd = smooth(clamp01(rt, 31.0, 34.5));
    A[0].rotation.x = A[1].rotation.x = -1.5 + dropCmd * 0.9;
    A[0].rotation.z = -0.85 + dropCmd * 0.4;
    A[1].rotation.z = 0.85 - dropCmd * 0.4;
    EL[0].rotation.x = EL[1].rotation.x = -0.3;
  }

  fRig.root.position.y =
    rt < 15.5
      ? Math.min(1.4, rt * 0.25) + Math.sin(elapsed * 2.5) * 0.06
      : rt < 35.8
        ? 1.6 + Math.sin(elapsed * 2.2) * 0.08
        : Math.max(0, fRig.root.position.y - dt * 3);

  c.bag.crown.visible = rt >= 1.2 && rt < 15.5;
  c.bag.crown.scale.setScalar(smooth(clamp01(rt, 1.2, 3.6)) * (1 - clamp01(rt, 14.3, 15.5)) + 0.001);
  (c.bag.crown.children as THREE.Mesh[]).forEach((r, idx) => {
    r.rotation.z += dt * (idx % 2 ? 1.8 : -1.4);
  });

  c.bag.arcBolts.forEach((b: THREE.Line) => {
    if (rt >= 1.8 && rt < 8.5) {
      const p1 = V(f.x - 0.8, fRig.root.position.y + 2.2, 0);
      const p2 = V(f.x + 0.8, fRig.root.position.y + 2.2, 0);
      updateBolt(b, p1, p2);
      b.visible = Math.random() < 0.55;
    } else b.visible = false;
  });

  // Act 2: Sub-Ultron Sentries lift opponent skyward into Orbital Red Warp Gate
  const liftPhase = smooth(clamp01(rt, 9.6, 14.8));
  const dragY = liftPhase * 8.8;
  c.bag.warpGate.scale.setScalar(smooth(clamp01(rt, 7.6, 9.5)) * (1 - clamp01(rt, 14.6, 15.5)) + 0.001);
  c.bag.warpGate.rotation.z += dt * 2.5;

  c.bag.sentries.forEach((d: THREE.Group, i: number) => {
    const a = (i / 6) * Math.PI * 2 + elapsed * 0.9;
    const sc = smooth(clamp01(rt, 6.2 + i * 0.2, 7.8 + i * 0.2)) * (1 - clamp01(rt, 14.4, 15.5));
    d.scale.setScalar(sc + 0.001);
    d.position.set(ox + Math.cos(a) * 5.0, 4.8 + liftPhase * 2.2 + Math.sin(elapsed * 2 + i) * 0.5, Math.sin(a) * 5.0);
    d.lookAt(ox, dragY + 1.5, 0);
  });

  const beamGrow = smooth(clamp01(rt, 7.8, 9.4));
  c.bag.tractorBeams.forEach((b: THREE.Mesh, i: number) => {
    const d: THREE.Group = c.bag.sentries[i];
    b.visible = rt >= 7.8 && rt < 15.0;
    if (b.visible) {
      const dst = V(ox, dragY + 1.6, 0);
      orientBeam(b, d.position, d.position.clone().lerp(dst, beamGrow), 0.085);
    }
  });

  if (rt >= 8.4 && rt < 15.5) {
    oRig.root.position.set(ox + Math.sin(rt * 28) * 0.06, dragY, 0);
    oRig.root.rotation.y = o.face * (Math.PI / 2) + liftPhase * 4.2;
    oRig.root.scale.setScalar(o.def.scale * 0.92 * (1 - clamp01(rt, 13.8, 15.0) * 0.72));
  }

  // Act 3-5: Cybernetic Hive Matrix
  if (dw) {
    c.bag.uSky.rotation.y += dt * 0.035;
    c.bag.hiveEye.rotation.z += dt * 0.35;
    c.bag.monoliths.forEach((m: THREE.Mesh) => {
      const d = m.userData;
      const a = d.a + elapsed * d.spd;
      m.position.set(ox + Math.cos(a) * d.rad, d.baseY + Math.sin(elapsed * 1.4 + d.a) * 1.2, Math.sin(a) * d.rad - 8);
      m.rotation.x += dt * 0.4;
      m.rotation.y += dt * 0.5;
    });

    const meteorDrop = smooth(clamp01(rt, 31.2, 35.2));
    const lift = smooth(clamp01(rt, 15.8, 18.8));
    oRig.root.position.set(ox, 3.2 - 1.2 * lift, 0);
    oRig.root.rotation.y = o.face * (Math.PI / 2) + (rt - 15.5) * 0.5;
    oRig.root.scale.setScalar(o.def.scale * 0.92 * (1 - meteorDrop * 0.45));

    c.bag.laserCage.position.set(ox, 3.2, 0);
    c.bag.laserCage.scale.setScalar((0.2 + 0.85 * lift) * (1 - meteorDrop * 0.6));
    c.bag.laserCage.rotation.y += dt * 1.8;

    c.bag.hiveDrones.forEach((d: THREE.Group, i: number) => {
      const a = d.userData.ang + elapsed * 0.65;
      const rad = 8.4 * (1 - meteorDrop * 0.45);
      d.position.set(ox + Math.cos(a) * rad, 3.5 + Math.sin(a * 2 + i) * 1.6, Math.sin(a) * rad);
      d.lookAt(ox, 3.2, 0);
      d.scale.setScalar(smooth(clamp01(rt, 17.5 + i * 0.15, 19.5 + i * 0.15)));
    });

    // 60 Railgun Bolts from 10 Hive Drones + 3 Orbital Satellite Beams
    c.bag.railBolts.forEach((b: THREE.Mesh, i: number) => {
      const d = b.userData;
      const tFire = 22.0 + i * 0.14;
      const q = clamp01(rt, tFire, tFire + 0.45);
      if (d.done || rt < tFire - 0.3 || rt >= 31.5) {
        b.visible = false;
        return;
      }
      const drone: THREE.Group = c.bag.hiveDrones[i % 10];
      const start = drone.position.clone();
      const tgt = V(ox, 3.2 + d.tgtY, 0);
      b.visible = true;
      b.position.copy(start).lerp(tgt, q);
      b.quaternion.setFromUnitVectors(V(0, 1, 0), tgt.clone().sub(start).normalize());
      if (q >= 1) {
        d.done = true;
        b.visible = false;
        world.particles.emit(tgt.x, tgt.y, tgt.z, 12, f.def.accent, 8);
        state.shake = Math.max(state.shake, 0.42);
        if (i % 5 === 0) {
          o.hp = Math.max(1, o.hp - 18);
          o.hit = 0.12;
          c.onDamagePop(ox, 3.6 + Math.random(), 18, '#fca5a5');
          soundEngine.playHit(false, false);
        }
      }
    });

    const beamOn = rt >= 25.0 && rt < 31.5;
    c.bag.orbitalBeams.forEach((bm: THREE.Mesh, idx: number) => {
      bm.visible = beamOn;
      if (beamOn) {
        const bw = 0.28 + 0.22 * Math.sin(elapsed * 16 + idx);
        orientBeam(bm, V(ox + (idx - 1) * 3.5, 32, (idx - 1) * 2), V(ox, 2.2, 0), bw);
      }
    });

    // Act 5: Sokovia Meteor Drop
    c.bag.meteor.visible = rt >= 30.8;
    if (c.bag.meteor.visible) {
      c.bag.meteor.position.set(ox, 34 - meteorDrop * 29.0, 0);
      c.bag.meteor.rotation.y += dt * 1.4;
      world.particles.emit(ox + (Math.random() - 0.5) * 6, c.bag.meteor.position.y + 3, (Math.random() - 0.5) * 6, 6, f.def.accent, 5, 1);
      state.shake = Math.max(state.shake, 0.85 * meteorDrop);
    }
  }

  if (rt >= 35.4 && !c.f2) {
    c.f2 = true;
    state.flash = 1;
    state.shake = 3.2;
    soundEngine.playShatter();
  }
  if (rt >= 36.2 && !c.done) {
    c.done = true;
    c.onHurt(o, 460, f, true);
    state.flash = 1;
    state.shake = 3.6;
    state.hitstop = 0.85;
    world.camera.fov = 102;
    oRig.body.rotation.x = -0.5;
    world.particles.emit(ox, 2, 0, 500, '#ef4444', 46, -4);
    world.particles.emit(ox, 2, 0, 220, '#ffffff', 34, -2);
    for (let k = 0; k < 6; k++) {
      const w = addObj(c, world, new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 6), addMat(f.def.accent, 0.9)));
      w.position.set(ox, 0.12, 0);
      w.rotation.x = -Math.PI / 2;
      c.bag.rings.push({ m: w, d: k * 0.2 });
    }
    for (let i = 0; i < 76; i++) {
      const sh = addObj(c, world, new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), addMat(i % 2 ? f.def.accent : f.def.color, 0.85)));
      sh.position.set(mx + (Math.random() - 0.5) * 22, 1 + Math.random() * 12, (Math.random() - 0.5) * 8);
      sh.userData.v = V((Math.random() - 0.5) * 16, Math.random() * 9, 6 + Math.random() * 14);
      c.bag.shards.push(sh);
    }
  }

  c.bag.rings.forEach((r: { m: THREE.Mesh; d: number }) => {
    r.d -= dt;
    if (r.d > 0) return;
    r.m.scale.setScalar(r.m.scale.x + dt * 36);
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - (rt - 36.2) * 0.35);
  });
  c.bag.shards.forEach((s: THREE.Mesh) => {
    s.position.addScaledVector(s.userData.v, dt);
    s.rotation.x += dt * 4;
    s.rotation.y += dt * 3;
  });
  if (rt > 1 && rt < 35.6) state.shake = Math.max(state.shake, 0.05 + 0.18 * clamp01(rt, 1, 15) + (dw ? 0.14 : 0));

  let cp: THREE.Vector3;
  let lk: THREE.Vector3;
  let fv = 48;
  state.roll = 0;
  if (rt < 3.0) {
    cp = V(f.x + fa * 1.8, 2.7, 4.8);
    lk = V(f.x, 2.5, 0);
    fv = 38;
  } else if (rt < 7.8) {
    cp = V(f.x + fa * 3.6, 2.6, 6.4);
    lk = V(mx, 2.6, 0);
    fv = 46;
  } else if (rt < 15.5) {
    const q = clamp01(rt, 7.8, 15.5);
    cp = V(ox - fa * 2.5, 1.8 + q * 4.5, 8.2);
    lk = V(ox, dragY + 1.5, 0);
    fv = 56;
    state.roll = Math.sin(rt * 3) * 0.04;
  } else if (rt < 22.0) {
    const q = clamp01(rt, 15.5, 22.0);
    const a = -0.9 + q * 2.0;
    cp = V(ox + Math.sin(a) * 15, 4.8, Math.cos(a) * 15);
    lk = V(ox, 3.2, -3);
    fv = 60;
  } else if (rt < 31.0) {
    cp = V(f.x - fa * 2.5, 4.0, 4.2);
    lk = V(ox, 3.2, 0);
    fv = 46;
    state.roll = Math.sin(rt * 9) * 0.025;
  } else if (rt < 35.8) {
    const q = clamp01(rt, 31.0, 35.8);
    cp = V(mx, 5.5 + q * 2, 16 - q * 5);
    lk = V(ox, 6.0 - q * 3, 0);
    fv = 52 - q * 10;
  } else {
    cp = V(mx, 5.2, 21);
    lk = V(ox, 2.1, 0);
    fv = 52;
  }
  [7.8, 15.5, 22.0, 31.0, 35.8].forEach((X) => {
    if (c.lr < X && rt >= X) {
      world.camera.position.copy(cp);
      camTargetLook.copy(lk);
    }
  });
  c.lr = rt;
  camTargetPos.copy(cp);
  camTargetLook.copy(lk);
  state.fov = fv;
  applyCaptions(c, rt, overlay);
}

/* ============================================================================
 *  5. VOID (50s) — ABYSSAL TENDRILS, BLACK HOLE SINGULARITY & TOTAL ERASURE
 * ========================================================================== */
function setupVoid(c: CinematicContext, world: ArenaWorld): void {
  const { f, o } = c;
  const ad = <T extends THREE.Object3D>(x: T) => addObj(c, world, x);
  c.bag.lt = ad(new THREE.PointLight('#f8fafc', 0, 90));
  c.bag.lt.position.set((f.x + o.x) / 2, 10, 7);
  c.bag.rings = [];

  const ag = ad(new THREE.Group());
  const vg = ad(new THREE.Group());
  vg.visible = false;
  c.bag.ag = ag;
  c.bag.vg = vg;

  const voidBlackMat = new THREE.MeshBasicMaterial({ color: 0x020204 });

  // Act 1: Event Horizon Glyph + 8 Abyssal Tendrils + Void Rift Portal
  const glyph = new THREE.Group();
  ag.add(glyph);
  [1.2, 2.1, 3.0, 3.9].forEach((r, idx) => {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.05, 6, idx % 2 ? 12 : 24),
      addMat(idx % 2 ? '#f8fafc' : '#71717a', 0.95),
    );
    glyph.add(m);
  });
  glyph.scale.setScalar(0.01);
  c.bag.glyph = glyph;

  c.bag.tendrils1 = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.42, 7.5, 5), voidBlackMat);
    m.position.set(o.x + Math.cos(a) * 4.5, -4, Math.sin(a) * 4.5);
    m.rotation.z = Math.cos(a) * 0.4;
    m.rotation.x = -Math.sin(a) * 0.4;
    ag.add(m);
    return m;
  });

  c.bag.blackPortal = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 18), voidBlackMat);
  c.bag.blackPortal.position.set(o.x, 8.5, 0);
  c.bag.blackPortal.scale.setScalar(0.01);
  ag.add(c.bag.blackPortal);

  c.bag.portalRing = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.12, 8, 32), addMat('#f8fafc', 0.95));
  c.bag.portalRing.position.set(o.x, 8.5, 0);
  c.bag.portalRing.rotation.x = Math.PI / 2;
  c.bag.portalRing.scale.setScalar(0.01);
  ag.add(c.bag.portalRing);

  // Act 2: Eternal Singularity Realm
  const Mk = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = vg) => {
    const q = new THREE.Mesh(g, m);
    q.position.set(x, y, z);
    p.add(q);
    return q;
  };

  c.bag.voidSky = Mk(
    new THREE.SphereGeometry(250, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x030307, side: THREE.BackSide, fog: false, depthWrite: false }),
    0,
    0,
    0,
  );

  // Obsidian broken disk + stark white Event Horizon boundary ring
  Mk(
    new THREE.CylinderGeometry(12, 13, 1.0, 48),
    new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.7, metalness: 0.4, flatShading: true }),
    0,
    -0.5,
    0,
  );
  const floorRim = Mk(new THREE.TorusGeometry(12.2, 0.11, 8, 48), addMat('#f8fafc', 0.95), 0, 0.04, 0);
  floorRim.rotation.x = Math.PI / 2;

  // Colossal Singularity Black Hole Sphere + 10 Glowing Accretion Rings
  c.bag.singularity = Mk(new THREE.SphereGeometry(14, 32, 24), voidBlackMat, 0, 32, -62);
  c.bag.accretion = Array.from({ length: 10 }, (_, i) => {
    const ring = Mk(
      new THREE.TorusGeometry(17 + i * 2.4, 0.25 + (i % 2) * 0.15, 6, 36),
      addMat(i % 2 ? '#f8fafc' : '#94a3b8', 0.9),
      0,
      32,
      -62,
    );
    ring.rotation.x = i * 0.35;
    ring.rotation.y = i * 0.5;
    return ring;
  });

  // 42 Orbiting Obsidian Shards
  const shardMat = new THREE.MeshStandardMaterial({ color: 0x0a0a10, emissive: 0x18181b, roughness: 0.5, flatShading: true });
  c.bag.voidRocks = Array.from({ length: 42 }, (_, i) => {
    const a = (i / 42) * Math.PI * 2;
    const rad = 18 + (i % 5) * 9;
    const m = Mk(new THREE.OctahedronGeometry(0.8 + (i % 3) * 0.7, 0), shardMat, Math.cos(a) * rad, 1 + (i % 6) * 4, Math.sin(a) * rad);
    m.userData = { a, rad, y: m.position.y };
    return m;
  });

  // 10 Dark Matter Gravity Beams + Event Horizon Bolts
  c.bag.voidBeams = Array.from({ length: 10 }, (_, i) => {
    const b = Mk(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(i % 2 ? '#f8fafc' : '#94a3b8', 0.9), 0, 0, 0);
    b.visible = false;
    return b;
  });
  c.bag.voidBolts = Array.from({ length: 8 }, () => {
    const b = makeBolt('#f8fafc');
    b.visible = false;
    vg.add(b);
    return b;
  });

  // 64 Oblivion Void Shards spiraling into target
  c.bag.voidShards = Array.from({ length: 64 }, (_, i) => {
    const m = Mk(new THREE.ConeGeometry(0.22, 2.8, 4), i % 3 ? voidBlackMat : addMat('#f8fafc', 0.95), 0, 0, 0);
    m.userData = {
      a: (i / 64) * Math.PI * 4,
      r: 7 + (i % 4) * 2.5,
      h: 2 + (i % 8) * 1.4,
      d: false,
    };
    m.visible = false;
    return m;
  });

  // Giant Collapsing Oblivion Sphere & Erasure Halo
  c.bag.crushVoid = Mk(new THREE.SphereGeometry(2.6, 24, 18), voidBlackMat, o.x, 12, 0);
  c.bag.crushVoid.visible = false;
  c.bag.crushRim = Mk(new THREE.TorusGeometry(3.2, 0.14, 8, 32), addMat('#f8fafc', 0.95), o.x, 12, 0);
  c.bag.crushRim.visible = false;
}

function tickVoid(
  c: CinematicContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
  state: { fov: number; roll: number; shake: number; flash: number; hitstop: number },
  overlay: CinematicOverlayState,
): void {
  const t = c.t; // 0..20
  const rt = t * 2.0; // Normalized 0..40 progress mapped over 50s real time
  const { f, fRig, o, oRig } = c;
  const mx = (f.x + o.x) / 2;
  const ox = o.x;
  const fa = f.face;
  const dw = rt >= 15.5 && rt < 35.8;

  c.bag.ag.visible = rt < 15.5;
  c.bag.vg.visible = dw;

  if (dw && !c.dw) {
    hideArenaForRealm(c, world);
    state.flash = 1;
    soundEngine.playCinematicSurge(75, 0.9);
  }
  if (rt >= 35.8 && c.dw && !c.rs) {
    restoreArenaFromRealm(c);
  }

  const dim = rt < 1.8 ? rt / 1.8 : rt > 38 ? (40 - rt) / 2.0 : 1;
  world.amb.intensity = 0.85 - 0.65 * dim;
  world.sun.intensity = 1.05 - 0.8 * dim;
  world.dimMeshes.forEach((m) => (m.material as THREE.MeshBasicMaterial).color.setScalar(1 - 0.88 * dim));
  if (dw) {
    world.scene.fog = new THREE.FogExp2(0x020205, 0.009);
    world.scene.background = new THREE.Color(0x020205);
  }
  c.bag.lt.intensity = dim * (dw ? 4.5 : 2.2);

  overlay.tintColor = '#09090b';
  overlay.tintOpacity = dim * (dw ? 0.55 : 0.35);
  overlay.vignetteOpacity = dim * 0.92;
  overlay.letterboxPct = Math.min(1, t / 1.4) * (t > 18.6 ? Math.max(0, (20 - t) / 1.4) : 1) * 9;

  // Void Caster levitation & dramatic arm choreography
  fRig.root.position.y =
    rt < 15.5 ? Math.min(1.6, rt * 0.22) + Math.sin(elapsed * 2) * 0.1 : dw ? 1.2 + Math.sin(elapsed * 1.8) * 0.18 : Math.max(0, fRig.root.position.y - dt * 3);
  fRig.arms[0].rotation.x = fRig.arms[1].rotation.x = rt < 30 ? -1.6 + Math.sin(elapsed * 3) * 0.15 : -2.35;
  fRig.arms[0].rotation.z = -0.75;
  fRig.arms[1].rotation.z = 0.75;
  fRig.elbows[0].rotation.x = fRig.elbows[1].rotation.x = -0.35;

  if (rt < 15.5) {
    const gq = smooth(clamp01(rt, 1.0, 4.5));
    const mv = smooth(clamp01(rt, 5.5, 8.2));
    c.bag.glyph.position.set(f.x + fa * 2.0 + (ox - f.x - fa * 2.0) * mv, 2.5 - 2.38 * mv, 0);
    c.bag.glyph.rotation.x = (-mv * Math.PI) / 2;
    c.bag.glyph.scale.setScalar((gq + mv * 1.2) * (1 - clamp01(rt, 14.5, 15.5)) + 0.001);
    (c.bag.glyph.children as THREE.Object3D[]).forEach((r, idx) => (r.rotation.z += dt * (idx % 2 ? -2.2 : 2.2)));

    c.bag.tendrils1.forEach((m: THREE.Mesh, i: number) => {
      const emerge = smooth(clamp01(rt, 7.2 + i * 0.2, 10.2 + i * 0.2)) * (1 - clamp01(rt, 14.4, 15.5));
      m.position.y = -4 + emerge * 6.8;
      m.scale.setScalar(0.01 + emerge);
    });
    const lift = smooth(clamp01(rt, 9.5, 14.8));
    c.bag.blackPortal.scale.setScalar(smooth(clamp01(rt, 8.5, 11.0)) + 0.01);
    c.bag.portalRing.scale.setScalar(smooth(clamp01(rt, 8.5, 11.0)) + 0.01);
    c.bag.portalRing.rotation.z += dt * 3.5;
    oRig.root.position.set(ox + Math.sin(rt * 35) * 0.08 * lift, lift * 7.8, 0);
    oRig.root.rotation.y += dt * 4 * lift;
    oRig.root.scale.setScalar(Math.max(0.05, 1 - clamp01(rt, 13.0, 15.2)) * o.def.scale * 0.92);
  }

  if (dw) {
    c.bag.accretion.forEach((r: THREE.Mesh, i: number) => {
      r.rotation.x += dt * (0.4 + i * 0.12) * (i % 2 ? 1 : -1);
      r.rotation.y += dt * (0.5 + i * 0.1);
    });
    c.bag.voidRocks.forEach((r: THREE.Mesh) => {
      r.userData.a += dt * 0.28;
      r.position.set(Math.cos(r.userData.a) * r.userData.rad, r.userData.y + Math.sin(elapsed + r.userData.a) * 1.2, Math.sin(r.userData.a) * r.userData.rad);
      r.rotation.x += dt * 0.5;
      r.rotation.y += dt * 0.4;
    });

    const lock = smooth(clamp01(rt, 16.5, 20.5));
    oRig.root.position.set(ox, 2.8 * lock, 0);
    oRig.root.scale.setScalar(o.def.scale * 0.92);
    oRig.body.rotation.x = lock * 0.35;

    const chainsOn = rt >= 19.5 && rt < 26.5;
    c.bag.voidBeams.forEach((b: THREE.Mesh, i: number) => {
      b.visible = chainsOn;
      if (b.visible) {
        const a = (i / 10) * Math.PI * 2 + elapsed * 1.5;
        orientBeam(b, V(ox + Math.cos(a) * 9, 10, Math.sin(a) * 8), V(ox, 2.8 + Math.sin(elapsed * 4 + i) * 0.5, 0), 0.14);
      }
    });
    c.bag.voidBolts.forEach((b: THREE.Line, i: number) => {
      b.visible = rt >= 20.5 && rt < 31.0;
      if (b.visible) {
        const a = (i / 8) * Math.PI * 2 + elapsed * 2;
        updateBolt(b, V(ox + Math.cos(a) * 11, 14, Math.sin(a) * 9), V(ox, 2.8, 0));
      }
    });

    // Shards wave 24.5 .. 31.5
    c.bag.voidShards.forEach((sh: THREE.Mesh, i: number) => {
      const start = 24.2 + i * 0.085;
      if (rt < start || rt >= 32.5) {
        sh.visible = false;
        return;
      }
      const prog = smooth(clamp01(rt, start, start + 1.4));
      sh.visible = prog < 0.98;
      if (sh.visible) {
        const a = sh.userData.a + elapsed * 3.5;
        const rad = sh.userData.r * (1 - prog);
        const startPos = V(ox + Math.cos(a) * rad, sh.userData.h * (1 - prog) + 2.8 * prog, Math.sin(a) * rad);
        sh.position.copy(startPos);
        sh.lookAt(ox, 2.8, 0);
        sh.rotateX(Math.PI / 2);
      } else if (!sh.userData.d) {
        sh.userData.d = true;
        c.onHurt(o, 4.5, f, true);
        state.shake = Math.max(state.shake, 0.35);
        world.particles.emit(ox, 2.8, 0, 10, '#f8fafc', 7, 0);
      }
    });

    // Oblivion Collapse Sphere 30.8 .. 35.8
    const crush = rt >= 30.5;
    c.bag.crushVoid.visible = crush;
    c.bag.crushRim.visible = crush;
    if (crush) {
      const p = smooth(clamp01(rt, 30.5, 34.8));
      const dropY = 12 - p * 9.5;
      const sc = 0.6 + p * 2.2;
      c.bag.crushVoid.position.set(ox, dropY, 0);
      c.bag.crushVoid.scale.setScalar(sc);
      c.bag.crushRim.position.set(ox, dropY, 0);
      c.bag.crushRim.scale.setScalar(sc);
      c.bag.crushRim.rotation.x += dt * 4;
      c.bag.crushRim.rotation.y += dt * 3;
      if (rt >= 34.8 && !c.f2) {
        c.f2 = true;
        c.onHurt(o, 390, f, true);
        state.flash = 1.0;
        state.shake = 2.6;
        state.hitstop = 0.7;
        soundEngine.playShatter();
        world.particles.emit(ox, 2.5, 0, 320, '#f8fafc', 22, -4);
      }
    }
  }

  if (rt >= 35.8 && !c.done) {
    c.done = true;
    state.flash = 1.0;
    state.shake = 2.4;
    soundEngine.playShatter();
    for (let k = 0; k < 4; k++) {
      const w = addObj(c, world, new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), addMat('#f8fafc', 0.95)));
      w.position.set(ox, 0.12, 0);
      w.rotation.x = -Math.PI / 2;
      c.bag.rings.push({ m: w, d: k * 0.25 });
    }
  }

  c.bag.rings.forEach((r: { m: THREE.Mesh; d: number }) => {
    r.d -= dt;
    if (r.d > 0) return;
    r.m.scale.setScalar(r.m.scale.x + dt * 30);
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 - (r.m.scale.x - 1) / 36);
  });

  let cp = V(mx, 4.5, 13.5);
  let lk = V(mx, 2.4, 0);
  let fv = 48;
  if (rt < 8.0) {
    cp = V(f.x + fa * 3, 2.6, 5.2);
    lk = V(f.x, 2.4, 0);
    fv = 36;
  } else if (rt < 15.5) {
    cp = V(ox - fa * 4, 3.8, 9.5);
    lk = V(ox, 4.0, 0);
    fv = 54;
  } else if (rt < 26.0) {
    const a = (rt - 15.5) * 0.25;
    cp = V(ox + Math.sin(a) * 14, 5.0, Math.cos(a) * 14);
    lk = V(ox, 3.2, -3);
    fv = 60;
  } else if (rt < 35.8) {
    cp = V(mx, 5.2, 13.5 - clamp01(rt, 26, 35.8) * 4);
    lk = V(ox, 3.2, 0);
    fv = 46;
  } else {
    cp = V(mx, 5.2, 20);
    lk = V(ox, 2.1, 0);
    fv = 52;
  }
  camTargetPos.copy(cp);
  camTargetLook.copy(lk);
  state.fov = fv;
  applyCaptions(c, rt, overlay);
}

/* ============================================================================
 *  6. MID-TIER SPECIAL POWERS (SLOTS 4-7, 50s EXTENDED CINEMATICS FOR ALL 5 CHAMPIONS)
 * ========================================================================== */
function setupMidPower(c: CinematicContext, world: ArenaWorld): void {
  const { f, o, powerIndex } = c;
  const ad = <T extends THREE.Object3D>(x: T) => addObj(c, world, x);
  c.bag.lt = ad(new THREE.PointLight(f.def.color, 0, 55));
  c.bag.rings = [];
  c.bag.orb = ad(makeSprite(world.glowTex, f.def.accent, 0.1));
  c.bag.orb.position.set(f.x, 2.2, 0);

  if (f.def.kind === 'hex') {
    if (powerIndex === 3) {
      c.bag.threads = Array.from({ length: 6 }, () => {
        const m = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(f.def.accent, 0.92)));
        m.visible = false;
        return m;
      });
    } else if (powerIndex === 4) {
      c.bag.mirrors = Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        const m = ad(mkDiamondMirror(f.def.color, f.def.accent, 1.3, 2.1));
        m.position.set(o.x + Math.cos(a) * 5.2, 2.5 + (i % 2 ? 1.2 : 0), Math.sin(a) * 5.2);
        m.lookAt(o.x, 2.0, 0);
        m.scale.setScalar(0.01);
        return m;
      });
      c.bag.beams = Array.from({ length: 5 }, () => {
        const b = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), addMat(f.def.accent, 0.95)));
        b.visible = false;
        return b;
      });
    } else if (powerIndex === 5) {
      c.bag.crown = ad(new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.14, 6, 6), addMat(f.def.accent, 0.95)));
      c.bag.crown.rotation.x = Math.PI / 2;
      c.bag.crown.position.set(o.x, 12, 0);
      c.bag.spears = [];
    } else {
      // Chaos Singularity (slot 7)
      c.bag.singDome = ad(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), addMat(f.def.color, 0.35)));
      c.bag.singDome.position.set(o.x, 2.4, 0);
      c.bag.singDome.scale.setScalar(0.01);
      c.bag.hexRings = Array.from({ length: 4 }, (_, i) => {
        const r = ad(new THREE.Mesh(new THREE.TorusGeometry(2.0 + i * 0.65, 0.08, 6, 6), addMat(i % 2 ? '#ffffff' : f.def.accent, 0.95)));
        r.position.set(o.x, 2.4, 0);
        r.scale.setScalar(0.01);
        return r;
      });
    }
  } else if (f.def.kind === 'mandala') {
    if (powerIndex === 3) {
      const seal = ad(new THREE.Group());
      [3.2, 4.4, 5.8].forEach((r, idx) =>
        seal.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 6, idx === 1 ? 8 : 16), addMat(idx === 1 ? '#ffffff' : f.def.accent, 0.95))),
      );
      seal.rotation.x = Math.PI / 2;
      seal.position.set(o.x, 16, 0);
      seal.scale.setScalar(0.01);
      c.bag.seal = seal;
    } else if (powerIndex === 4) {
      c.bag.coils = Array.from({ length: 6 }, (_, i) => {
        const m = ad(new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.25, 0.09, 6, 24), addMat(i % 2 ? '#ef4444' : f.def.accent, 0.95)));
        m.position.set(o.x, 0.8 + i * 0.45, 0);
        m.scale.setScalar(0.01);
        return m;
      });
    } else if (powerIndex === 5) {
      c.bag.mirrors = Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        const m = ad(mkDiamondMirror(f.def.color, f.def.accent, 1.5, 2.8));
        m.position.set(o.x + Math.cos(a) * 5.6, 2.4, Math.sin(a) * 5.6);
        m.lookAt(o.x, 2.0, 0);
        m.scale.setScalar(0.01);
        return m;
      });
      c.bag.beams = Array.from({ length: 6 }, () => {
        const b = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), addMat(f.def.accent, 0.95)));
        b.visible = false;
        return b;
      });
    } else {
      // Eye of Agamotto (slot 7)
      c.bag.clock = ad(new THREE.Group());
      c.bag.clock.position.set(o.x, 5.5, -3);
      c.bag.clock.add(
        new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.14, 6, 8), addMat('#4ade80', 0.95)),
        new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.1, 6, 4), addMat(f.def.accent, 0.95)),
      );
      c.bag.clock.scale.setScalar(0.01);
      c.bag.slashes = Array.from({ length: 6 }, (_, i) => {
        const m = ad(new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.14, 0.14), addMat(i % 2 ? '#4ade80' : f.def.accent, 0.95)));
        m.position.set(o.x, 2.2 + (i % 3) * 0.5, 0);
        m.rotation.z = (i - 2.5) * 0.55;
        m.visible = false;
        return m;
      });
    }
  } else if (f.def.kind === 'doom') {
    if (powerIndex === 3) {
      c.bag.beams = Array.from({ length: 3 }, () => {
        const b = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), addMat(f.def.accent, 0.9)));
        b.visible = false;
        return b;
      });
    } else if (powerIndex === 4) {
      c.bag.gears = Array.from({ length: 4 }, (_, i) => {
        const g = ad(new THREE.Mesh(new THREE.TorusGeometry(2.2 + i * 0.5, 0.14, 6, 8), addMat(i % 2 ? f.def.color : f.def.accent, 0.92)));
        g.position.set(o.x, 2.2, 0);
        g.scale.setScalar(0.01);
        return g;
      });
      c.bag.pil = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 40, 16, 1, true), addMat(f.def.accent, 0)));
      c.bag.pil.position.set(o.x, 20, 0);
      c.bag.pil.scale.set(0.01, 1, 0.01);
    } else if (powerIndex === 5) {
      c.bag.mt = [];
    } else {
      c.bag.chains = Array.from({ length: 6 }, () => {
        const b = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(f.def.accent, 0.92)));
        b.visible = false;
        return b;
      });
      c.bag.dome = ad(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), addMat(f.def.color, 0.4)));
      c.bag.dome.position.set(o.x, 2.0, 0);
      c.bag.dome.scale.setScalar(0.01);
    }
  } else if (f.def.kind === 'cyber') {
    // Ultron mid-tier powers (slots 4-7)
    if (powerIndex === 3) {
      c.bag.beams = Array.from({ length: 2 }, () => {
        const b = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), addMat(f.def.accent, 0.94)));
        b.visible = false;
        return b;
      });
    } else if (powerIndex === 4) {
      c.bag.coils = Array.from({ length: 4 }, (_, i) => {
        const g = ad(new THREE.Mesh(new THREE.TorusGeometry(2.0 + i * 0.55, 0.12, 6, 6), addMat(i % 2 ? '#ffffff' : f.def.accent, 0.95)));
        g.position.set(o.x, 2.2, 0);
        g.scale.setScalar(0.01);
        return g;
      });
    } else if (powerIndex === 5) {
      c.bag.sentries = Array.from({ length: 5 }, (_, i) => {
        const d = ad(mkSubUltronDrone(f.def.color, f.def.accent));
        d.position.set(f.x - f.face * 2, 4.5 + i * 0.7, (i - 2) * 1.8);
        d.scale.setScalar(0.01);
        return d;
      });
      c.bag.beams = Array.from({ length: 5 }, () => {
        const b = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat(f.def.accent, 0.95)));
        b.visible = false;
        return b;
      });
    } else {
      c.bag.meteor = ad(
        new THREE.Mesh(
          new THREE.DodecahedronGeometry(3.4, 1),
          new THREE.MeshStandardMaterial({ color: 0x261212, emissive: 0xdc2626, emissiveIntensity: 0.9, flatShading: true }),
        ),
      );
      c.bag.meteor.position.set(o.x, 22, 0);
      c.bag.meteor.scale.setScalar(0.01);
    }
  } else {
    // Void mid-tier powers (slots 4-7)
    const vMat = new THREE.MeshBasicMaterial({ color: 0x030305 });
    if (powerIndex === 3) {
      c.bag.tendrils = Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        const m = ad(new THREE.Mesh(new THREE.ConeGeometry(0.42, 6.5, 5), vMat));
        m.position.set(o.x + Math.cos(a) * 3.8, -4, Math.sin(a) * 3.8);
        m.rotation.z = Math.cos(a) * 0.35;
        return m;
      });
    } else if (powerIndex === 4) {
      c.bag.eclipse = ad(new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 16), vMat));
      c.bag.eclipse.position.set(o.x, 3.0, 0);
      c.bag.eclipse.scale.setScalar(0.01);
      c.bag.rings4 = [0, 1, 2].map((i) => {
        const r = ad(new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * 0.8, 0.08, 6, 24), addMat('#f8fafc', 0.92)));
        r.position.set(o.x, 3.0, 0);
        r.scale.setScalar(0.01);
        return r;
      });
    } else if (powerIndex === 5) {
      c.bag.prison = Array.from({ length: 6 }, () => {
        const b = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), addMat('#f8fafc', 0.92)));
        b.visible = false;
        return b;
      });
    } else {
      c.bag.collapse = ad(new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 18), vMat));
      c.bag.collapse.position.set(o.x, 18, 0);
      c.bag.collapse.scale.setScalar(0.01);
    }
  }
}

export function tickCinematic(
  c: CinematicContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
  state: { fov: number; roll: number; shake: number; flash: number; hitstop: number },
  overlay: CinematicOverlayState,
): boolean {
  c.t += (dt * 20) / c.len;

  if (c.big) {
    if (c.f.def.ultimateStyle === 'doom_void_hand') tickDoom(c, world, dt, elapsed, camTargetPos, camTargetLook, state, overlay);
    else if (c.f.def.ultimateStyle === 'vexara_scarlet_labyrinth') tickWanda(c, world, dt, elapsed, camTargetPos, camTargetLook, state, overlay);
    else if (c.f.def.ultimateStyle === 'illuvia_mirror_dimension') tickStrange(c, world, dt, elapsed, camTargetPos, camTargetLook, state, overlay);
    else if (c.f.def.ultimateStyle === 'ultron_age_of_iron') tickUltron(c, world, dt, elapsed, camTargetPos, camTargetLook, state, overlay);
    else tickVoid(c, world, dt, elapsed, camTargetPos, camTargetLook, state, overlay);
    return c.t >= 20;
  }

  const t = c.t; // 0..20 mapped over 24s
  const { f, fRig, o, oRig } = c;
  const p = clamp01(t, 1, 10);
  const u = clamp01(t, 11.5, 17);
  const v = clamp01(t, 17, 20);
  const dim = t < 1.5 ? t / 1.5 : t > 18 ? Math.max(0, (20 - t) / 2) : 1;

  world.amb.intensity = 0.85 - 0.55 * dim;
  world.sun.intensity = 1.05 - 0.65 * dim;
  world.dimMeshes.forEach((m) => (m.material as THREE.MeshBasicMaterial).color.setScalar(1 - 0.78 * dim));
  world.scene.background = new THREE.Color(0.03 * (1 - dim), 0.03 * (1 - dim), 0.1 * (1 - dim) + 0.01);

  overlay.vignetteOpacity = dim * 0.85;
  overlay.speedlinesOpacity = t >= 11.5 && t < 17 ? 0.5 + u * 0.4 : 0;
  overlay.speedlinesTransform = `rotate(${elapsed * 20}deg) scale(${1 + u * 0.3})`;
  overlay.letterboxPct = Math.min(1, t / 1.5) * (t > 18.5 ? Math.max(0, (20 - t) / 1.5) : 1) * 9;

  tickMidPower(c, world, dt, elapsed, t, p, u, v, state, camTargetPos, camTargetLook);

  c.bag.rings.forEach((r: { m: THREE.Mesh; d: number }) => {
    r.d -= dt;
    if (r.d > 0) return;
    r.m.scale.setScalar(r.m.scale.x + dt * 32);
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - v);
  });

  overlay.caption = f.def.powers[c.powerIndex].toUpperCase();
  overlay.captionColor = f.def.accent;
  overlay.captionOpacity = t < 4 ? Math.min(1, t) : Math.max(0, 1 - (t - 4) / 1.5);
  overlay.progressPct = (t / 20) * 100;
  overlay.subtitle = '';
  overlay.subtitleOpacity = 0;

  return t >= 20;
}

function tickMidPower(
  c: CinematicContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  t: number,
  p: number,
  u: number,
  _v: number,
  state: { fov: number; roll: number; shake: number; flash: number; hitstop: number },
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
): void {
  const { f, fRig, o, oRig, powerIndex } = c;
  const mx = (f.x + o.x) / 2;
  const on = t >= 11.5 && t < 17;

  fRig.arms[0].rotation.x = fRig.arms[1].rotation.x = -2.4 + Math.sin(elapsed * 8) * 0.1;
  fRig.elbows[0].rotation.x = fRig.elbows[1].rotation.x = -0.5;
  fRig.root.position.y = t < 17 ? Math.min(1.2, t * 0.2) + Math.sin(elapsed * 2) * 0.1 : Math.max(0, fRig.root.position.y - dt * 3);

  c.bag.orb.position.set(f.x + f.face * 1.2, fRig.root.position.y + 2.2, 0);
  c.bag.orb.scale.setScalar(t < 11.5 ? 0.3 + t * 0.5 : 6 + Math.sin(elapsed * 25) * 0.4);
  if (t > 17) c.bag.orb.visible = false;

  if (f.def.kind === 'hex') {
    if (powerIndex === 3) {
      c.bag.threads.forEach((b: THREE.Mesh, i: number) => {
        b.visible = t > 3 && t < 17;
        if (b.visible) {
          const src = V(f.x + f.face * 1.2, fRig.root.position.y + 2.2, (i - 2.5) * 0.7);
          const dst = V(o.x, 1.5 + (i % 3) * 0.6, 0);
          orientBeam(b, src, src.clone().lerp(dst, Math.min(1, p * 1.4)), 0.08 + u * 0.12);
        }
      });
      if (on) oRig.root.position.y = u * 1.8;
    } else if (powerIndex === 4) {
      c.bag.mirrors.forEach((m: THREE.Group, i: number) => {
        m.scale.setScalar(smooth(clamp01(t, 2 + i * 0.4, 5 + i * 0.4)) * (t > 17 ? 0 : 1) + 0.001);
        c.bag.beams[i].visible = on;
        if (on) orientBeam(c.bag.beams[i], m.position, V(o.x, 2.0, 0), 0.18 + u * 0.2);
      });
    } else if (powerIndex === 5) {
      c.bag.crown.scale.setScalar(p + 0.001);
      c.bag.crown.rotation.z += dt * 2;
      if (on) {
        c.bag.ms = (c.bag.ms || 0) - dt;
        if (c.bag.ms <= 0) {
          c.bag.ms = 0.09;
          const sp = addObj(c, world, new THREE.Mesh(new THREE.ConeGeometry(0.25, 2.4, 4), addMat(f.def.accent, 0.95)));
          sp.position.set(o.x + (Math.random() - 0.5) * 4, 14, (Math.random() - 0.5) * 2);
          sp.rotation.x = Math.PI;
          c.bag.spears.push(sp);
        }
      }
      c.bag.spears.forEach((sp: THREE.Mesh) => {
        sp.position.y -= dt * 26;
        if (sp.position.y < 0.8 && sp.visible) {
          sp.visible = false;
          world.particles.emit(sp.position.x, 0.8, sp.position.z, 18, f.def.accent, 7);
          state.shake = Math.max(state.shake, 0.6);
        }
      });
    } else {
      c.bag.singDome.scale.setScalar(on ? 0.8 + u * 2.8 : p * 0.9 + 0.001);
      c.bag.hexRings.forEach((r: THREE.Mesh, i: number) => {
        r.scale.setScalar(p + u * 0.4 + 0.001);
        r.rotation.x += dt * (i % 2 ? 2.5 : -2.5);
        r.rotation.y += dt * 2;
        if (t > 17) r.visible = false;
      });
    }
  } else if (f.def.kind === 'mandala') {
    if (powerIndex === 3) {
      c.bag.seal.scale.setScalar(p * 1.15 + 0.001);
      c.bag.seal.rotation.z += dt * 1.5;
      c.bag.seal.position.y = on ? 16 - smooth(u) * 14.5 : t >= 17 ? 1.5 : 16;
    } else if (powerIndex === 4) {
      c.bag.coils.forEach((co: THREE.Mesh, i: number) => {
        co.scale.setScalar(smooth(clamp01(t, 2 + i * 0.5, 8)) * (1 - u * 0.35) + 0.001);
        co.rotation.x = Math.PI / 2 + Math.sin(elapsed * 3 + i) * 0.35;
        co.rotation.y += dt * (i % 2 ? 3 : -3);
      });
    } else if (powerIndex === 5) {
      c.bag.mirrors.forEach((m: THREE.Group, i: number) => {
        m.scale.setScalar(smooth(clamp01(t, 2 + i * 0.4, 5 + i * 0.4)) * (t > 17 ? 0 : 1) + 0.001);
        c.bag.beams[i].visible = on;
        if (on) orientBeam(c.bag.beams[i], m.position, V(o.x, 2.0, 0), 0.16 + u * 0.18);
      });
    } else {
      c.bag.clock.scale.setScalar(p * 1.1 + 0.001);
      c.bag.clock.rotation.z -= dt * (1.2 + u * 6);
      c.bag.clock.visible = t < 17.5;
      if (t > 6 && t < 17) oRig.root.position.y = 1.6;
      c.bag.slashes.forEach((s: THREE.Mesh, i: number) => {
        s.visible = t >= 11.5 + i * 0.7 && t < 17.3;
      });
    }
  } else if (f.def.kind === 'doom') {
    if (powerIndex === 3) {
      c.bag.beams.forEach((b: THREE.Mesh, i: number) => {
        b.visible = on;
        if (on) orientBeam(b, V(o.x + (i - 1) * 4, 24, (i - 1) * 2), V(o.x, 1.8, 0), 0.28 + u * 0.3);
      });
    } else if (powerIndex === 4) {
      c.bag.gears.forEach((g: THREE.Mesh, i: number) => {
        g.scale.setScalar(p + 0.001);
        g.rotation.z += dt * (i % 2 ? 2 : -2);
        g.rotation.x = i * 0.4;
      });
      const pq = on ? Math.min(1, u * 3) : 0;
      c.bag.pil.scale.set(0.01 + pq * 3.2, 1, 0.01 + pq * 3.2);
      c.bag.pil.material.opacity = 0.65 * pq;
    } else if (powerIndex === 5) {
      if (on) {
        c.bag.ms = (c.bag.ms || 0) - dt;
        if (c.bag.ms <= 0) {
          c.bag.ms = 0.08;
          const m = addObj(c, world, new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + Math.random() * 0.6, 0), addMat(f.def.accent, 1)));
          m.position.set(o.x + (Math.random() - 0.5) * 6 + 6, 36, (Math.random() - 0.5) * 4);
          m.userData.v = V(-7, -34, 0);
          c.bag.mt.push(m);
        }
      }
      c.bag.mt.forEach((m: THREE.Mesh) => {
        if (m.userData.d) return;
        m.position.addScaledVector(m.userData.v, dt);
        world.particles.emit(m.position.x, m.position.y, m.position.z, 2, f.def.accent, 1, 0);
        if (m.position.y < 0.6) {
          m.userData.d = true;
          m.visible = false;
          world.particles.emit(m.position.x, 0.6, m.position.z, 22, f.def.accent, 8);
          state.shake = Math.max(state.shake, 0.8);
        }
      });
    } else {
      c.bag.chains.forEach((b: THREE.Mesh, i: number) => {
        b.visible = t > 3 && t < 17;
        if (b.visible) {
          const a = (i / 6) * Math.PI * 2;
          orientBeam(b, V(o.x + Math.cos(a) * 6, 9, Math.sin(a) * 5), V(o.x, 1.8, 0), 0.14);
        }
      });
      c.bag.dome.scale.setScalar(on ? 0.5 + u * 2.8 : p * 0.6 + 0.001);
    }
  } else if (f.def.kind === 'cyber') {
    // Ultron mid-tier powers
    if (powerIndex === 3) {
      c.bag.beams.forEach((b: THREE.Mesh, i: number) => {
        b.visible = on;
        if (on) orientBeam(b, V(o.x + (i ? 2.5 : -2.5), 26, 0), V(o.x, 1.8, 0), 0.3 + u * 0.35);
      });
    } else if (powerIndex === 4) {
      c.bag.coils.forEach((g: THREE.Mesh, i: number) => {
        g.scale.setScalar(p + u * 0.3 + 0.001);
        g.rotation.z += dt * (i % 2 ? 3 : -3);
        g.rotation.x = i * 0.45;
        if (t > 17) g.visible = false;
      });
    } else if (powerIndex === 5) {
      c.bag.sentries.forEach((d: THREE.Group, i: number) => {
        d.scale.setScalar(p * 1.1 + 0.001);
        const a = (i / 5) * Math.PI * 2 + elapsed * 1.2;
        d.position.set(o.x + Math.cos(a) * 5.2, 4.2 + Math.sin(elapsed * 2 + i) * 0.5, Math.sin(a) * 5.2);
        d.lookAt(o.x, 2.0, 0);
        c.bag.beams[i].visible = on;
        if (on) orientBeam(c.bag.beams[i], d.position, V(o.x, 2.0, 0), 0.12 + u * 0.12);
      });
    } else {
      c.bag.meteor.visible = t < 17.4;
      c.bag.meteor.scale.setScalar(p + 0.001);
      c.bag.meteor.position.set(o.x, 22 - smooth(u) * 19.5, 0);
      c.bag.meteor.rotation.y += dt * 1.8;
    }
  } else {
    // Void mid-tier powers
    if (powerIndex === 3) {
      c.bag.tendrils.forEach((m: THREE.Mesh, i: number) => {
        const up = smooth(clamp01(t, 2 + i * 0.4, 12 + i * 0.4)) * (t > 17 ? 0 : 1);
        m.position.y = -4 + up * 6.5;
        m.scale.setScalar(0.01 + up);
      });
      if (on) oRig.root.position.y = u * 1.8;
    } else if (powerIndex === 4) {
      c.bag.eclipse.scale.setScalar((p + u * 0.4) * (t > 17 ? 0 : 1) + 0.001);
      c.bag.rings4.forEach((r: THREE.Mesh, i: number) => {
        r.scale.setScalar((p + u * 0.5) * (t > 17 ? 0 : 1) + 0.001);
        r.rotation.x += dt * (2 + i);
        r.rotation.y += dt * 1.5;
      });
    } else if (powerIndex === 5) {
      c.bag.prison.forEach((b: THREE.Mesh, i: number) => {
        b.visible = t > 3 && t < 17;
        if (b.visible) {
          const a = (i / 6) * Math.PI * 2 + elapsed;
          orientBeam(b, V(o.x + Math.cos(a) * 6, 10, Math.sin(a) * 6), V(o.x, 1.8, 0), 0.14);
        }
      });
      if (on) oRig.root.position.y = 1.6;
    } else {
      c.bag.collapse.visible = t < 17.4;
      c.bag.collapse.scale.setScalar(p + u * 0.6 + 0.001);
      c.bag.collapse.position.set(o.x, 18 - smooth(u) * 15.5, 0);
    }
  }

  if (t >= 17 && !c.done) {
    c.done = true;
    c.onHurt(o, 420 + powerIndex * 45, f, true);
    state.shake = 2.2;
    state.flash = 0.9;
    state.hitstop = 0.55;
    oRig.root.position.y = 0;
    oRig.body.rotation.x = -0.45;
    soundEngine.playShatter();
    world.particles.emit(o.x, 2, 0, 280, f.def.accent, 20, -4);
    for (let k = 0; k < 3; k++) {
      const w = addObj(c, world, new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 36), addMat(f.def.accent, 0.9)));
      w.position.set(o.x, 0.1, 0);
      w.rotation.x = -Math.PI / 2;
      c.bag.rings.push({ m: w, d: k * 0.2 });
    }
  }

  camTargetPos.set(t < 10 ? mx : o.x - f.face * 2, 3.6, t < 11.5 ? 14 - p * 4 : 9.5);
  camTargetLook.set(t < 10 ? mx : o.x, 2.4, 0);
  state.fov = t < 11.5 ? 52 - p * 10 : 44;
  state.roll = on ? Math.sin(t * 7) * 0.025 : 0;
}

function applyCaptions(c: CinematicContext, _rt: number, overlay: CinematicOverlayState): void {
  const rtReal = (c.t / 20) * c.len; // Real seconds 0..50
  let sub = '';
  c.f.def.cinematicLines.forEach(([ts, text]) => {
    if (rtReal >= ts) sub = text;
  });
  overlay.subtitle = sub;
  overlay.subtitleOpacity = sub && rtReal < c.len - 1.0 ? 1 : 0;
  overlay.subtitleShadowColor = c.f.def.color;
  overlay.caption = c.f.def.powers[c.powerIndex].toUpperCase();
  overlay.captionColor = c.f.def.accent;
  overlay.captionOpacity = rtReal < 4.5 ? Math.min(1, rtReal) : Math.max(0, 1 - (rtReal - 4.5) / 1.8);
  overlay.progressPct = (c.t / 20) * 100;
}
