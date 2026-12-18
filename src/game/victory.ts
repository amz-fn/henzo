import * as THREE from 'three';
import { ArenaWorld, addMat } from './arena';
import { FighterState } from './combat';
import { FighterRig } from './fighters';
import { soundEngine } from './audio';

export const VICTORY_DURATION_SEC = 50;

export interface VictoryShowContext {
  f: FighterState;
  rig: FighterRig;
  t: number;
  ri: number;
  nx: number;
  objs: THREE.Object3D[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  bag: Record<string, any>;
  lt: THREE.PointLight;
  rg: THREE.Mesh[];
}

const clamp01 = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const smooth = (x: number) => x * x * (3 - 2 * x);

function mkMirrorShard(col: THREE.ColorRepresentation, accent: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, 1.0);
  s.lineTo(0.55, 0);
  s.lineTo(0, -1.0);
  s.lineTo(-0.55, 0);
  s.closePath();
  const plane = new THREE.Mesh(
    new THREE.ShapeGeometry(s),
    new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(plane.geometry),
    new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.95 }),
  );
  g.add(plane, edge);
  return g;
}

export function startVictoryShow(
  world: ArenaWorld,
  f: FighterState,
  rig: FighterRig,
): VictoryShowContext {
  soundEngine.playVictoryFanfare();
  const objs: THREE.Object3D[] = [];
  const ad = <T extends THREE.Object3D>(x: T): T => {
    world.scene.add(x);
    objs.push(x);
    return x;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bag: Record<string, any> = {};
  const kind = f.def.kind;
  const wx = f.x;

  const lt = ad(new THREE.PointLight(f.def.accent, 0, 55));
  const rg = Array.from({ length: 6 }, () => {
    const m = ad(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), addMat(f.def.accent, 0.9)));
    m.rotation.x = -Math.PI / 2;
    m.position.set(wx, 0.1, 0);
    m.visible = false;
    m.userData.a = 9;
    return m;
  });

  if (kind === 'hex') {
    // WANDA: Crimson Hex Dome + 12 Floating Reality Mirrors + Hexagram Floor Bloom
    bag.dome = ad(
      new THREE.Mesh(
        new THREE.SphereGeometry(8.5, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshBasicMaterial({
          color: f.def.color,
          wireframe: true,
          transparent: true,
          opacity: 0.35,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    bag.dome.position.set(wx, 0, 0);
    bag.dome.scale.setScalar(0.01);

    bag.mirrors = Array.from({ length: 12 }, (_, i) => {
      const m = ad(mkMirrorShard(f.def.color, f.def.accent));
      m.userData = { a: (i / 12) * Math.PI * 2, y: 1.5 + (i % 3) * 1.4 };
      m.visible = false;
      return m;
    });

    bag.floorHex = [4.5, 7.2, 9.8].map((r, idx) => {
      const m = ad(new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 6, 6), addMat(idx % 2 ? '#ffffff' : f.def.accent, 0.95)));
      m.rotation.x = Math.PI / 2;
      m.position.set(wx, 0.08 + idx * 0.02, 0);
      m.scale.setScalar(0.01);
      return m;
    });

    bag.palmOrbs = [0, 1].map(() => {
      const s = ad(new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 16), addMat(f.def.accent, 0.95)));
      s.visible = false;
      return s;
    });
  } else if (kind === 'doom') {
    // DOOM: Latverian Obsidian Throne + 6 Rising Emerald Monoliths + Dominion Crown Rings
    const throne = ad(new THREE.Group());
    throne.position.set(wx - f.face * 1.6, -7, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x0f1f14,
      emissive: 0x16a34a,
      emissiveIntensity: 0.25,
      roughness: 0.55,
      metalness: 0.65,
      flatShading: true,
    });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 1.4, 6), rockMat);
    dais.position.y = 0.7;
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.5, 0.8), rockMat);
    seatBack.position.set(0, 3.4, 0);
    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 6, 6), addMat(f.def.accent, 0.95));
    emblem.position.set(0, 5.1, 0.5);
    throne.add(dais, seatBack, emblem);
    bag.throne = throne;

    bag.monoliths = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      const col = ad(new THREE.Mesh(new THREE.ConeGeometry(0.7, 7.5, 5), rockMat));
      col.position.set(wx + Math.cos(a) * 6.5, -6, Math.sin(a) * 6.5);
      return col;
    });

    bag.crowns = [0, 1, 2].map((i) => {
      const m = ad(new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.75, 0.06, 6, 6), addMat(f.def.accent, 0.95)));
      m.rotation.x = Math.PI / 2;
      m.position.set(wx, 5.2 + i * 0.4, 0);
      m.scale.setScalar(0.01);
      return m;
    });
  } else if (kind === 'mandala') {
    // DOCTOR STRANGE: Concentric Golden Tao Mandalas + Astrolabe Orrery + 4 Astral Echo Clones
    bag.orrery = Array.from({ length: 5 }, (_, i) => {
      const r = ad(new THREE.Mesh(new THREE.TorusGeometry(1.8 + i * 0.8, 0.05, 6, i % 2 ? 8 : 16), addMat(i === 2 ? '#4ade80' : f.def.accent, 0.95)));
      r.position.set(wx, 3.6, 0);
      r.scale.setScalar(0.01);
      return r;
    });

    bag.mandalaFloor = [4.0, 6.2, 8.4].map((r, i) => {
      const m = ad(new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 6, i === 1 ? 4 : 8), addMat(i === 1 ? '#ffffff' : f.def.accent, 0.92)));
      m.rotation.x = Math.PI / 2;
      m.position.set(wx, 0.08, 0);
      m.scale.setScalar(0.01);
      return m;
    });

    bag.clones = Array.from({ length: 4 }, (_, i) => {
      const cg = ad(new THREE.Group());
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 ? '#fde68a' : '#38bdf8',
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.25, 1.3, 8), mat);
      body.position.y = 1.6;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), mat);
      head.position.y = 2.5;
      cg.add(body, head);
      cg.visible = false;
      return cg;
    });
  } else if (kind === 'cyber') {
    // ULTRON: Crimson Cyber-Grid Floor + Orbital Uplink Beam + 6 Flying Sub-Ultron Sentries
    bag.cyberGrid = [3.5, 6.0, 8.5, 11.0].map((r, i) => {
      const m = ad(new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 6), addMat(i % 2 ? '#ffffff' : f.def.accent, 0.92)));
      m.rotation.x = Math.PI / 2;
      m.position.set(wx, 0.08, 0);
      m.scale.setScalar(0.01);
      return m;
    });

    bag.uplink = ad(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60, 12, 1, true), addMat(f.def.accent, 0.45)));
    bag.uplink.position.set(wx, 30, 0);
    bag.uplink.scale.set(0.01, 1, 0.01);

    bag.sentries = Array.from({ length: 6 }, () => {
      const dg = ad(new THREE.Group());
      const hull = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.9, roughness: 0.2 }),
      );
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), addMat(f.def.accent, 0.95));
      eye.position.z = 0.42;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 6, 6), addMat(f.def.color, 0.95));
      dg.add(hull, eye, halo);
      dg.visible = false;
      return dg;
    });

    bag.scanRing = ad(new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.08, 6, 6), addMat('#ffffff', 0.9)));
    bag.scanRing.rotation.x = Math.PI / 2;
    bag.scanRing.position.set(wx, 1.5, 0);
    bag.scanRing.scale.setScalar(0.01);
  } else {
    // VOID: Colossal Pitch-Black Event Horizon Black Hole + 8 Shadow Tendrils + 6 Accretion Rings
    const voidMat = new THREE.MeshBasicMaterial({ color: 0x020203 });
    bag.blackHole = ad(new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 18), voidMat));
    bag.blackHole.position.set(wx, 6.2, -3.5);
    bag.blackHole.scale.setScalar(0.01);

    bag.horizonRings = Array.from({ length: 6 }, (_, i) => {
      const r = ad(new THREE.Mesh(new THREE.TorusGeometry(3.8 + i * 0.9, 0.07, 6, 24), addMat(i % 2 ? '#ffffff' : '#94a3b8', 0.9)));
      r.position.set(wx, 6.2, -3.5);
      r.scale.setScalar(0.01);
      return r;
    });

    bag.tendrils = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      const m = ad(new THREE.Mesh(new THREE.ConeGeometry(0.55, 8.5, 5), voidMat));
      m.position.set(wx + Math.cos(a) * 6.2, -5, Math.sin(a) * 6.2);
      m.rotation.z = Math.cos(a) * 0.25;
      m.rotation.x = -Math.sin(a) * 0.25;
      return m;
    });

    bag.eclipseFloor = [3.8, 6.5, 9.2].map((r) => {
      const m = ad(new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 6, 24), addMat('#f8fafc', 0.85)));
      m.rotation.x = Math.PI / 2;
      m.position.set(wx, 0.08, 0);
      m.scale.setScalar(0.01);
      return m;
    });
  }

  return { f, rig, t: 0, ri: 0, nx: 0, objs, bag, lt, rg };
}

export function tickVictoryShow(
  c: VictoryShowContext,
  world: ArenaWorld,
  dt: number,
  elapsed: number,
  camTargetPos: THREE.Vector3,
  camTargetLook: THREE.Vector3,
  state: { fov: number; roll: number; shake: number; flash: number },
): {
  done: boolean;
  caption: string;
  captionOpacity: number;
  subtitle: string;
  subtitleOpacity: number;
  speedlinesOpacity: number;
  speedlinesTransform: string;
  vignetteOpacity: number;
  letterboxPct: number;
} {
  c.t += dt;
  const t = c.t;
  const f = c.f;
  const u = c.rig;
  const kind = f.def.kind;
  const up = smooth(clamp01(t, 2.5, 7.0));
  const ms = smooth(clamp01(t, 6.5, 13.5));
  const fd = clamp01(VICTORY_DURATION_SEC - t, 0, 2.5);
  const dim = clamp01(t, 0, 1.8) * fd;
  const wx = f.x;

  world.amb.intensity = 0.85 - 0.56 * dim;
  world.sun.intensity = 1.05 - 0.64 * dim;
  world.dimMeshes.forEach((m) => (m.material as THREE.MeshBasicMaterial).color.setScalar(1 - 0.76 * dim));
  u.armorMat.emissive.set(kind === 'void' ? '#3f3f46' : f.def.color);
  u.armorMat.emissiveIntensity = (kind === 'void' ? 0.08 : 0.15) + ms * (kind === 'void' ? 0.6 : 1.8);

  let focusY = 2.6;
  if (kind === 'hex') {
    u.root.position.y = ms * 2.6 + Math.sin(elapsed * 2.4) * 0.2 * ms;
    focusY = u.root.position.y + 2.2;
    u.headPivot.rotation.x = -0.3 * up;
    u.torso.rotation.x = -0.18 * up;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      u.arms[i].rotation.x = -1.4 * up;
      u.arms[i].rotation.z = s * (0.3 + 0.95 * up);
      u.elbows[i].rotation.x = -0.4;
      const orb: THREE.Mesh = c.bag.palmOrbs[i];
      orb.visible = up > 0.2;
      if (orb.visible) {
        const wp = new THREE.Vector3();
        u.fists[i].getWorldPosition(wp);
        orb.position.copy(wp);
        orb.scale.setScalar(up * (0.8 + Math.sin(elapsed * 8 + i) * 0.18));
      }
    }
    c.bag.dome.scale.setScalar(ms * 1.15 + 0.01);
    c.bag.dome.rotation.y += dt * 0.45;
    c.bag.floorHex.forEach((m: THREE.Mesh, idx: number) => {
      m.scale.setScalar(ms + 0.01);
      m.rotation.z += dt * (idx % 2 ? -0.7 : 0.7);
    });
    c.bag.mirrors.forEach((m: THREE.Group, i: number) => {
      m.visible = ms > 0.05;
      const a = m.userData.a + elapsed * 0.75;
      const r = 4.8 * ms;
      m.position.set(wx + Math.cos(a) * r, focusY - 0.8 + Math.sin(elapsed * 1.8 + i) * 0.8, Math.sin(a) * r);
      m.lookAt(wx, focusY, 0);
      m.scale.setScalar(ms * 0.95);
    });
  } else if (kind === 'doom') {
    const rise = smooth(clamp01(t, 4.0, 11.0));
    u.root.position.y = rise * 1.45;
    focusY = u.root.position.y + 2.4;
    u.headPivot.rotation.x = -0.15 * up;
    u.torso.rotation.x = 0.08 * up;
    u.arms[0].rotation.x = -0.7 * up;
    u.arms[1].rotation.x = -2.2 * up;
    u.arms[0].rotation.z = -0.35;
    u.arms[1].rotation.z = 0.45 * up;
    u.elbows[0].rotation.x = -1.6;
    u.elbows[1].rotation.x = -0.35 * up - 1.5 * (1 - up);

    c.bag.throne.position.y = -7 + rise * 7.0;
    c.bag.monoliths.forEach((col: THREE.Mesh, idx: number) => {
      col.position.y = -6 + smooth(clamp01(t, 4.2 + idx * 0.4, 10.5 + idx * 0.4)) * 9.2;
    });
    c.bag.crowns.forEach((cr: THREE.Mesh, i: number) => {
      cr.scale.setScalar(ms + 0.01);
      cr.position.y = focusY + 1.6 + i * 0.45;
      cr.rotation.z += dt * (i % 2 ? -1.4 : 1.4);
    });
  } else if (kind === 'mandala') {
    u.root.position.y = ms * 2.2 + Math.sin(elapsed * 2) * 0.14 * ms;
    focusY = u.root.position.y + 2.2;
    u.thighs.forEach((h, i) => {
      h.rotation.x = -0.9 * ms;
      h.rotation.z = (i ? 0.55 : -0.55) * ms;
      u.shins[i].rotation.x = 1.65 * ms;
    });
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      u.arms[i].rotation.x = -1.1 * up;
      u.arms[i].rotation.z = s * 0.55 * up;
      u.elbows[i].rotation.x = -1.45;
    }
    c.bag.orrery.forEach((r: THREE.Mesh, i: number) => {
      r.scale.setScalar(ms * 1.15 + 0.01);
      r.position.set(wx, focusY, 0);
      r.rotation.x += dt * (0.6 + i * 0.25) * (i % 2 ? 1 : -1);
      r.rotation.y += dt * (0.8 + i * 0.2);
    });
    c.bag.mandalaFloor.forEach((m: THREE.Mesh, i: number) => {
      m.scale.setScalar(ms + 0.01);
      m.rotation.z += dt * (i % 2 ? -0.9 : 0.9);
    });
    c.bag.clones.forEach((cl: THREE.Group, i: number) => {
      cl.visible = ms > 0.15;
      const a = (i / 4) * Math.PI * 2 + elapsed * 0.45;
      const rad = 5.4 * ms;
      cl.position.set(wx + Math.cos(a) * rad, 0.2 + Math.sin(elapsed * 2 + i) * 0.3, Math.sin(a) * rad);
      cl.lookAt(wx, focusY, 0);
    });
  } else if (kind === 'cyber') {
    u.root.position.y = ms * 2.4 + Math.sin(elapsed * 2.8) * 0.1 * ms;
    focusY = u.root.position.y + 2.3;
    u.headPivot.rotation.x = -0.25 * up;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      u.arms[i].rotation.x = -1.65 * up;
      u.arms[i].rotation.z = s * (0.2 + 1.05 * up);
      u.elbows[i].rotation.x = -0.3;
    }
    c.bag.cyberGrid.forEach((m: THREE.Mesh, i: number) => {
      m.scale.setScalar(ms + 0.01);
      m.rotation.z += dt * (i % 2 ? 1.2 : -1.2);
    });
    const bw = ms * (1.8 + Math.sin(elapsed * 18) * 0.25) + 0.01;
    c.bag.uplink.scale.set(bw, 1, bw);
    (c.bag.uplink.material as THREE.MeshBasicMaterial).opacity = 0.42 * ms * fd;
    c.bag.scanRing.scale.setScalar(ms * 1.15 + 0.01);
    c.bag.scanRing.position.y = 1.2 + Math.abs(Math.sin(elapsed * 1.8)) * 4.5;
    c.bag.scanRing.rotation.z += dt * 2.2;
    c.bag.sentries.forEach((dg: THREE.Group, i: number) => {
      dg.visible = ms > 0.1;
      const side = i < 3 ? -1 : 1;
      const tier = i % 3;
      const targetPos = new THREE.Vector3(
        wx + side * (2.6 + tier * 1.7),
        focusY + 0.4 + tier * 0.9 + Math.sin(elapsed * 3 + i) * 0.25,
        -1.5 - tier * 1.1,
      );
      dg.position.lerp(targetPos, Math.min(1, dt * 4));
      dg.lookAt(wx, focusY, 8);
    });
  } else {
    // VOID: Abyssal Ascension beneath spinning Pitch-Black Singularity & rising Shadow Tendrils
    u.root.position.y = ms * 2.5 + Math.sin(elapsed * 1.9) * 0.16 * ms;
    focusY = u.root.position.y + 2.3;
    u.headPivot.rotation.x = -0.25 * up;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      u.arms[i].rotation.x = -1.55 * up;
      u.arms[i].rotation.z = s * (0.4 + 0.85 * up);
      u.elbows[i].rotation.x = -0.35;
    }
    c.bag.blackHole.scale.setScalar(ms * (1.2 + Math.sin(elapsed * 5) * 0.05) + 0.01);
    c.bag.horizonRings.forEach((r: THREE.Mesh, i: number) => {
      r.scale.setScalar(ms * 1.2 + 0.01);
      r.rotation.x += dt * (0.5 + i * 0.2) * (i % 2 ? 1 : -1);
      r.rotation.y += dt * (0.7 + i * 0.15);
    });
    c.bag.tendrils.forEach((m: THREE.Mesh, i: number) => {
      m.position.y = -5 + smooth(clamp01(t, 4.5 + i * 0.3, 12 + i * 0.3)) * 9.0 + Math.sin(elapsed * 2 + i) * 0.4;
    });
    c.bag.eclipseFloor.forEach((m: THREE.Mesh, i: number) => {
      m.scale.setScalar(ms + 0.01);
      m.rotation.z += dt * (i % 2 ? -0.9 : 0.9);
    });
  }

  c.nx -= dt;
  if (ms > 0.18 && c.nx <= 0) {
    c.nx = 1.15;
    const r = c.rg[c.ri++ % 6];
    r.visible = true;
    r.userData.a = 0;
    state.flash = Math.max(state.flash, 0.26);
    state.shake = Math.max(state.shake, 0.42);
  }
  c.rg.forEach((r) => {
    if (!r.visible) return;
    r.userData.a += dt;
    r.scale.setScalar(1 + r.userData.a * 22);
    (r.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.88 - r.userData.a * 0.5);
    if (r.userData.a > 1.8) r.visible = false;
  });

  for (let k = 0; k < (ms > 0 ? 8 : 3); k++) {
    const a = Math.random() * Math.PI * 2;
    const r = (1 + Math.random() * 6.5) * Math.max(0.3, ms);
    world.particles.emit(
      wx + Math.cos(a) * r,
      Math.random() * (0.5 + ms * 8),
      Math.sin(a) * r,
      1,
      k % 2 ? f.def.accent : f.def.color,
      0.5,
      0,
      0,
      3 + ms * 6,
      0,
      1.3,
    );
  }

  c.lt.position.set(wx, focusY + 1, 3.5);
  c.lt.intensity = (up * 3 + ms * 8) * fd;
  state.shake = Math.max(state.shake, 0.03 + ms * 0.14);

  if (t < 6.0) {
    const q = t / 6.0;
    camTargetPos.set(wx + f.face * (1.8 - 0.3 * q), 2.4, 3.6 - 0.6 * q);
    camTargetLook.set(wx, 2.3, 0);
    state.fov = 34 - q * 5;
    state.roll = 0;
  } else if (t < 13.0) {
    const q = clamp01(t, 6.0, 13.0);
    camTargetPos.set(wx + f.face * 2.6, 1.2 + q * 1.1, 5.6);
    camTargetLook.set(wx, focusY, 0);
    state.fov = 42 + q * 9;
    state.roll = Math.sin(t * 3) * 0.02;
  } else {
    const a = (t - 13.0) * (kind === 'cyber' || kind === 'void' ? 0.34 : 0.28);
    const d = 12.6 - Math.sin(t * 0.25) * 1.8;
    camTargetPos.set(wx + Math.sin(a) * d, 2.4 + Math.sin(t * 0.5) * 0.8, Math.cos(a) * d);
    camTargetLook.set(wx, focusY + 0.4, 0);
    state.fov = 56 - clamp01(t, 13.0, 48.0) * 8;
    state.roll = kind === 'hex' || kind === 'void' ? Math.sin(t * 0.9) * 0.04 : 0;
  }

  return {
    done: t >= VICTORY_DURATION_SEC,
    caption: f.def.name.toUpperCase(),
    captionOpacity: clamp01(t, 13.0, 15.0) * fd,
    subtitle: t >= 22.0 ? f.def.victoryLines[1] : f.def.victoryLines[0],
    subtitleOpacity: t < 22.0 ? clamp01(t, 2.0, 4.0) * (1 - clamp01(t, 19.5, 21.5)) : clamp01(t, 22.0, 24.0) * fd,
    speedlinesOpacity: ms * 0.42 * fd,
    speedlinesTransform: `rotate(${elapsed * 25}deg) scale(${1 + ms * 0.3})`,
    vignetteOpacity: dim * 0.72,
    letterboxPct: Math.min(1, t / 1.5) * fd * 9,
  };
}

export function endVictoryShow(c: VictoryShowContext, world: ArenaWorld): void {
  c.objs.forEach((x) => world.scene.remove(x));
  c.rig.root.position.y = 0;
  world.restoreAtmosphere();
}
