import * as THREE from 'three';
import { ChampionDef } from './roster';
import { FighterState } from './combat';
import { addMat, makeSprite, PooledParticles } from './arena';

export interface FighterRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  headInner: THREE.Group;
  arms: THREE.Group[];
  elbows: THREE.Group[];
  fists: THREE.Group[];
  fistGlows: THREE.Sprite[];
  attackVfx: THREE.Group[];
  thighs: THREE.Group[];
  shins: THREE.Group[];
  capeGeo: THREE.PlaneGeometry;
  capeBasePos: Float32Array;
  armorMat: THREE.MeshPhysicalMaterial;
  shield: THREE.Group;
  halo?: THREE.Group;
  shadowDisc: THREE.Mesh;
}

function makeCapeTexture(def: ChampionDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, def.color);
  g.addColorStop(1, '#0b0b14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  ctx.strokeStyle = def.accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, 60, 124);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 24);
  ctx.lineTo(50, 60);
  ctx.lineTo(32, 96);
  ctx.lineTo(14, 60);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = def.accent;
  ctx.beginPath();
  ctx.arc(32, 60, 6, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const shadowTex = makeContactShadowTexture();

export function buildFighterMesh(def: ChampionDef, glowTex: THREE.Texture): {
  root: THREE.Group;
  rig: FighterRig;
} {
  const k = def.kind;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.2;
  root.add(body);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 2.3),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const ms = (
    c: THREE.ColorRepresentation,
    r: number,
    m: number,
    e?: THREE.ColorRepresentation,
    ei = 0,
  ) =>
    new THREE.MeshStandardMaterial({
      color: c,
      roughness: r,
      metalness: m,
      emissive: e ?? 0,
      emissiveIntensity: ei,
    });

  const isArmored = k === 'doom' || k === 'cyber' || k === 'void';
  const armorBaseColor = k === 'cyber' ? 0x64748b : k === 'void' ? 0x050507 : def.color;
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: armorBaseColor,
    roughness: k === 'cyber' ? 0.16 : k === 'void' ? 0.35 : 0.24,
    metalness: k === 'cyber' ? 0.92 : k === 'void' ? 0.6 : 0.72,
    clearcoat: k === 'void' ? 0.9 : 0.65,
    clearcoatRoughness: 0.16,
    emissive: k === 'void' ? 0x09090b : def.color,
    emissiveIntensity: k === 'cyber' ? 0.22 : k === 'void' ? 0.08 : 0.15,
  });
  const dark = ms(k === 'cyber' ? 0x0f172a : k === 'void' ? 0x020203 : 0x15161f, 0.55, 0.45);
  const trim = ms(def.accent, 0.2, 0.35, k === 'void' ? 0xe2e8f0 : def.color, k === 'void' ? 1.8 : 1.5);
  const skin = ms(k === 'void' ? 0x040406 : isArmored ? 0x4b5563 : 0xd9b99b, 0.58, isArmored ? 0.85 : 0);
  const gold = ms(k === 'cyber' ? 0x94a3b8 : k === 'void' ? 0x18181b : 0xcaa24a, 0.24, 0.92);

  const G = (x: number, y: number, z: number, p: THREE.Object3D) => {
    const o = new THREE.Group();
    o.position.set(x, y, z);
    p.add(o);
    return o;
  };
  const mm = (
    g: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    p: THREE.Object3D,
    sx = 1,
    sy = 1,
    sz = 1,
    rx = 0,
    rz = 0,
  ) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.rotation.set(rx, 0, rz);
    p.add(o);
    return o;
  };

  const cy = (a: number, c: number, h: number, n = 10) => new THREE.CylinderGeometry(a, c, h, n);
  const sp = (r: number) => new THREE.SphereGeometry(r, 14, 12);
  const bx = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const cn = (r: number, h: number, n = 8) => new THREE.ConeGeometry(r, h, n);

  mm(bx(0.7, 0.26, 0.42), dark, 0, 0, 0, body);
  mm(bx(0.74, 0.1, 0.46), gold, 0, 0.14, 0, body);
  mm(bx(0.18, 0.18, 0.06), trim, 0, 0.14, 0.25, body);

  const thighs: THREE.Group[] = [];
  const shins: THREE.Group[] = [];
  [-1, 1].forEach((s) => {
    const hp = G(s * 0.22, -0.05, 0, body);
    mm(cy(0.17, 0.13, 0.6), dark, 0, -0.3, 0, hp);
    mm(sp(0.17), armorMat, 0, 0, 0, hp);
    mm(cy(0.19, 0.16, 0.3), armorMat, 0, -0.2, 0, hp);
    const kn = G(0, -0.6, 0, hp);
    mm(sp(0.15), armorMat, 0, 0, 0.04, kn);
    mm(cy(0.13, 0.1, 0.58), dark, 0, -0.3, 0, kn);
    mm(cy(0.15, 0.13, 0.34), armorMat, 0, -0.32, 0, kn);
    mm(bx(0.24, 0.14, 0.46), armorMat, 0, -0.62, 0.09, kn);
    mm(bx(0.2, 0.05, 0.3), trim, 0, -0.55, 0.2, kn);
    thighs.push(hp);
    shins.push(kn);
  });

  const torso = G(0, 0.18, 0, body);
  mm(cy(0.3, 0.27, 0.4), dark, 0, 0.15, 0, torso, 1, 1, 0.7);
  mm(cy(0.52, 0.36, 0.8, 10), armorMat, 0, 0.7, 0, torso, 1, 1, 0.62);
  mm(bx(0.62, 0.12, 0.1), gold, 0, 1.02, 0.26, torso);
  mm(bx(0.46, 0.3, 0.1), dark, 0, 0.6, 0.3, torso);

  if (k === 'cyber') {
    // Glowing crimson vibranium chest reactor core
    mm(new THREE.TorusGeometry(0.14, 0.035, 8, 12), trim, 0, 0.78, 0.34, torso);
    mm(sp(0.09), trim, 0, 0.78, 0.34, torso);
    // Wing-like cybernetic back thruster fins
    [-1, 1].forEach((s) => {
      mm(bx(0.12, 0.95, 0.32), armorMat, s * 0.42, 0.85, -0.36, torso, 1, 1, 1, 0.25, -s * 0.45);
      mm(bx(0.04, 0.85, 0.12), trim, s * 0.48, 0.85, -0.45, torso, 1, 1, 1, 0.25, -s * 0.45);
    });
  } else if (k === 'mandala') {
    // Eye of Agamotto chest amulet + high collar of Cloak of Levitation
    mm(new THREE.TorusGeometry(0.12, 0.03, 6, 8), gold, 0, 0.78, 0.35, torso);
    mm(sp(0.06), ms(0x4ade80, 0.2, 0.3, 0x22c55e, 1.8), 0, 0.78, 0.36, torso);
    mm(bx(0.75, 0.34, 0.1), armorMat, 0, 1.15, -0.22, torso);
  } else if (k === 'void') {
    // Pitch-black Singularity Void Core + 6 Shadow Tendril Wings
    mm(sp(0.16), dark, 0, 0.78, 0.34, torso);
    mm(new THREE.TorusGeometry(0.19, 0.028, 6, 12), trim, 0, 0.78, 0.34, torso);
    [-1, 1].forEach((s) => {
      for (let tIdx = 0; tIdx < 3; tIdx++) {
        mm(
          cn(0.065, 1.05 + tIdx * 0.2, 5),
          dark,
          s * (0.36 + tIdx * 0.18),
          0.95 + tIdx * 0.22,
          -0.34,
          torso,
          1,
          1,
          1,
          0.25,
          -s * (0.55 + tIdx * 0.25),
        );
      }
    });
  } else {
    mm(sp(0.1), trim, 0, 0.78, 0.34, torso);
  }

  const headPivot = G(0, 1.35, 0, torso);
  mm(cy(0.1, 0.12, 0.2), skin, 0, -0.05, 0, headPivot);
  const headInner = G(0, 0.18, 0, headPivot);
  mm(sp(0.26), skin, 0, 0, 0, headInner, 0.95, 1.08, 1);
  mm(bx(0.3, 0.05, 0.06), trim, 0, 0.03, 0.24, headInner);

  let halo: THREE.Group | undefined;
  const crown = () =>
    mm(new THREE.TorusGeometry(0.22, 0.035, 6, 16), gold, 0, 0.2, 0, headInner, 1, 1, 1, Math.PI / 2);

  switch (k) {
    case 'hex': {
      // Wanda: Iconic Scarlet Witch M-shaped scarlet tiara + floating hex halo
      crown();
      [-1, 1].forEach((s) => mm(cn(0.075, 0.65), armorMat, s * 0.2, 0.45, 0.04, headInner, 1, 1, 1, 0, -s * 0.42));
      mm(bx(0.52, 0.85, 0.1), dark, 0, -0.35, -0.22, headInner);
      const ha = G(0, 0.12, -0.32, headInner);
      mm(new THREE.TorusGeometry(0.58, 0.032, 6, 6), trim, 0, 0, 0, ha);
      halo = ha;
      break;
    }
    case 'doom':
      // Doom: Armored hood & sculpted metallic faceplate with piercing emerald optics
      mm(cn(0.38, 0.75, 10), armorMat, 0, 0.18, -0.02, headInner);
      mm(bx(0.36, 0.42, 0.08), gold, 0, -0.02, 0.26, headInner);
      mm(bx(0.26, 0.045, 0.04), trim, 0, 0.05, 0.31, headInner);
      break;
    case 'mandala': {
      // Doctor Strange: High collar / mystic crown + concentric Eldritch halo behind head
      mm(cn(0.34, 0.55, 10), armorMat, 0, 0.12, -0.05, headInner);
      [-1, 1].forEach((s) => mm(bx(0.06, 0.62, 0.36), armorMat, s * 0.29, -0.22, -0.1, headInner, 1, 1, 1, 0, s * 0.3));
      mm(sp(0.06), trim, 0, 0.17, 0.27, headInner);
      const ha = G(0, 0.1, -0.3, headInner);
      mm(new THREE.TorusGeometry(0.64, 0.035, 6, 8), trim, 0, 0, 0, ha);
      mm(new THREE.TorusGeometry(0.44, 0.03, 6, 8), trim, 0, 0, 0, ha);
      halo = ha;
      break;
    }
    case 'cyber': {
      // Ultron: Titanium skull, swept-back metallic antenna horns, glowing red optic visor & jaw grille
      mm(sp(0.29), armorMat, 0, 0.02, 0, headInner, 0.96, 1.08, 1.08);
      mm(bx(0.38, 0.07, 0.1), trim, 0, 0.05, 0.28, headInner);
      mm(bx(0.28, 0.13, 0.12), dark, 0, -0.13, 0.24, headInner);
      mm(bx(0.22, 0.03, 0.04), trim, 0, -0.13, 0.31, headInner);
      [-1, 1].forEach((s) => {
        mm(cn(0.07, 0.56, 6), armorMat, s * 0.26, 0.26, -0.05, headInner, 1, 1, 1, -0.3, -s * 0.65);
        mm(bx(0.04, 0.32, 0.12), trim, s * 0.24, 0.06, 0.05, headInner);
      });
      const ha = G(0, 0.1, -0.3, headInner);
      mm(new THREE.TorusGeometry(0.56, 0.028, 6, 6), trim, 0, 0, 0, ha);
      halo = ha;
      break;
    }
    case 'void': {
      // Void: Pitch-black faceless Abyssal Crown + glowing white slit visor + Eclipse Halo
      mm(sp(0.28), dark, 0, 0.02, 0, headInner, 0.94, 1.14, 1.02);
      mm(bx(0.32, 0.035, 0.06), trim, 0, 0.04, 0.28, headInner);
      [-1, 1].forEach((s) => {
        mm(cn(0.08, 0.72, 5), dark, s * 0.18, 0.42, -0.04, headInner, 1, 1, 1, -0.2, -s * 0.35);
      });
      const ha = G(0, 0.14, -0.32, headInner);
      mm(new THREE.CircleGeometry(0.45, 24), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }), 0, 0, -0.01, ha);
      mm(new THREE.TorusGeometry(0.58, 0.032, 6, 12), trim, 0, 0, 0, ha);
      halo = ha;
      break;
    }
  }

  const arms: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  const fists: THREE.Group[] = [];
  const fistGlows: THREE.Sprite[] = [];
  const attackVfx: THREE.Group[] = [];

  [-1, 1].forEach((s) => {
    const S = G(s * 0.64, 0.98, 0, torso);
    mm(sp(0.27), armorMat, 0, 0.02, 0, S, 1, 0.85, 1);
    mm(sp(0.12), trim, s * 0.08, 0.15, 0.05, S);
    if (k === 'doom' || k === 'cyber') {
      for (let i = 0; i < 3; i++) {
        mm(cn(0.055, 0.32), k === 'cyber' ? armorMat : gold, s * (0.1 + i * 0.09), 0.18, 0, S, 1, 1, 1, 0, -s * (0.7 + i * 0.3));
      }
    }
    mm(cy(0.14, 0.12, 0.55), dark, 0, -0.28, 0, S);
    mm(cy(0.16, 0.14, 0.3), armorMat, 0, -0.2, 0, S);

    const e = G(0, -0.55, 0, S);
    mm(sp(0.13), armorMat, 0, 0, 0, e);
    mm(cy(0.12, 0.1, 0.5), dark, 0, -0.27, 0, e);
    mm(cy(0.15, 0.13, 0.3), armorMat, 0, -0.25, 0, e);

    const fi = G(0, -0.58, 0, e);
    mm(sp(0.17), armorMat, 0, 0, 0, fi);
    mm(bx(0.2, 0.1, 0.2), trim, 0, 0, 0.12, fi);

    // Character-specific melee attack VFX attached to each fist/forearm!
    const av = G(0, 0, 0.16, fi);
    if (k === 'hex') {
      av.add(
        new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 6), addMat(def.accent, 0.92)),
        new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 6, 6), addMat(def.color, 0.9)),
      );
    } else if (k === 'doom') {
      av.add(
        new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), addMat(def.accent, 0.7)),
        new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 6, 6), addMat(def.color, 0.95)),
      );
    } else if (k === 'mandala') {
      av.add(
        new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 8), addMat(def.accent, 0.95)),
        new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 4), addMat('#ffffff', 0.9)),
      );
    } else if (k === 'cyber') {
      // Ultron extendable crimson plasma forearm energy blade
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.35, 4), addMat(def.accent, 0.95));
      blade.rotation.x = Math.PI / 2;
      blade.position.z = 0.55;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 6), addMat(def.color, 0.9));
      av.add(blade, ring);
    } else {
      // Void dark-matter claw crescent + blinding event horizon slash ring
      const claw = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 1.25, 4),
        new THREE.MeshBasicMaterial({ color: 0x030305, transparent: true, opacity: 0.95 }),
      );
      claw.rotation.x = Math.PI / 2;
      claw.position.z = 0.52;
      const slash = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.038, 6, 12), addMat('#f8fafc', 0.95));
      av.add(claw, slash);
    }
    av.visible = false;
    attackVfx.push(av);

    const gl = makeSprite(glowTex, def.accent, 0.01);
    gl.position.set(0, -0.05, 0.1);
    fi.add(gl);
    gl.material.opacity = 0;

    arms.push(S);
    elbows.push(e);
    fists.push(fi);
    fistGlows.push(gl);
  });

  const capeGeo = new THREE.PlaneGeometry(1.25 * (k === 'cyber' ? 0.45 : 1), k === 'cyber' ? 1.4 : 1.9, 6, 12);
  capeGeo.translate(0, k === 'cyber' ? -0.7 : -0.95, 0);
  const cape = new THREE.Mesh(
    capeGeo,
    new THREE.MeshStandardMaterial({
      map: makeCapeTexture(def),
      side: THREE.DoubleSide,
      roughness: k === 'cyber' ? 0.25 : 0.7,
      metalness: k === 'cyber' ? 0.85 : 0.1,
    }),
  );
  G(0, 1, -0.3, torso).add(cape);

  // Character-Specific Defend Shield Geometry
  const shield = new THREE.Group();
  shield.position.y = 1.65;
  if (k === 'hex') {
    // Wanda: Spinning Scarlet Hexagonal Reality Wall in front of her
    const hexPlane = new THREE.Mesh(new THREE.CircleGeometry(1.7, 6), addMat(def.color, 0.22));
    hexPlane.rotation.y = Math.PI / 2;
    hexPlane.position.z = 1.15;
    const hexFrame1 = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.06, 6, 6), addMat(def.accent, 0.95));
    hexFrame1.position.z = 1.16;
    const hexFrame2 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 6, 6), addMat('#ffffff', 0.88));
    hexFrame2.position.z = 1.18;
    // Rotate plane around Y=0 to face +z (+X in world after root rotation)
    hexPlane.rotation.y = 0;
    shield.add(hexPlane, hexFrame1, hexFrame2);
  } else if (k === 'doom') {
    // Doom: Faceted Latverian Emerald Force-Field Aegis Dome
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1.85, 1), addMat(def.color, 0.18));
    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.88, 1),
      new THREE.MeshBasicMaterial({
        color: def.accent,
        wireframe: true,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const belt = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.055, 6, 6), addMat(def.accent, 0.95));
    belt.rotation.x = Math.PI / 2;
    shield.add(dome, wire, belt);
  } else if (k === 'mandala') {
    // Doctor Strange: Twin Golden Sacred Eldritch Mandala Discs
    const outerDisc = new THREE.Mesh(new THREE.CircleGeometry(1.75, 8), addMat(def.color, 0.18));
    outerDisc.position.z = 1.18;
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.06, 6, 8), addMat(def.accent, 0.95));
    r1.position.z = 1.18;
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.045, 6, 4), addMat('#ffffff', 0.92));
    r2.position.z = 1.2;
    const r3 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 6, 8), addMat(def.accent, 0.95));
    r3.position.z = 1.22;
    shield.add(outerDisc, r1, r2, r3);
  } else if (k === 'cyber') {
    // Ultron: Curved Crimson Vibranium Energy Matrix Wall
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 2.7, 6, 1, true, -0.95, 1.9),
      addMat(def.color, 0.25),
    );
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 1.78, 2.72, 6, 2, true, -0.95, 1.9),
      new THREE.MeshBasicMaterial({
        color: def.accent,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.055, 6, 6), addMat(def.accent, 0.92));
    haloRing.position.z = 1.12;
    shield.add(wall, wire, haloRing);
  } else {
    // Void: Pitch-Black Event Horizon Singularity Sphere with Bright Accretion Ring
    const voidSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0x020204, transparent: true, opacity: 0.78 }),
    );
    const horizon1 = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.055, 6, 24), addMat('#f8fafc', 0.95));
    const horizon2 = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.04, 6, 12), addMat('#94a3b8', 0.85));
    horizon2.rotation.x = Math.PI / 2;
    shield.add(voidSphere, horizon1, horizon2);
  }
  shield.visible = false;
  root.add(shield);

  const light = new THREE.PointLight(def.color, 0.75, 9);
  light.position.y = 2.2;
  root.add(light);

  root.scale.setScalar(def.scale * 0.92);

  const rig: FighterRig = {
    root,
    body,
    torso,
    headPivot,
    headInner,
    arms,
    elbows,
    fists,
    fistGlows,
    attackVfx,
    thighs,
    shins,
    capeGeo,
    capeBasePos: Float32Array.from(capeGeo.attributes.position.array),
    armorMat,
    shield,
    halo,
    shadowDisc,
  };
  return { root, rig };
}

const _fistWorld = new THREE.Vector3();

export function animateFighter(
  f: FighterState,
  rig: FighterRig,
  dt: number,
  elapsed: number,
  particles: PooledParticles,
  isInCinematic: boolean,
): void {
  const kind = f.def.kind;
  const dd = f.tx - f.x;
  const at = f.atT > 0 && f.hp > 0;
  const k = f.atK;
  let v = Math.abs(dd) < 0.02 ? 0 : Math.max(-4.8, Math.min(4.8, dd * 8));
  if (f.hp <= 0 || (at && k < 3)) v *= 0.25;
  f.x += v * dt;

  f.lv += (v * f.face - f.lv) * Math.min(1, dt * 12);
  f.ph += f.lv * dt * 2.4;
  const wk = Math.min(1, Math.abs(f.lv) / 2.2);
  const S = Math.sin(f.ph);

  f.bb += ((f.blk > 0 && f.hp > 0 ? 1 : 0) - f.bb) * Math.min(1, dt * 18);
  const bb = f.bb;
  const hq = Math.max(0, f.hit / 0.2);
  f.bh = Math.max(0, f.bh - dt);
  const bh = Math.max(0, f.bh / 0.25);

  // Snappy attack envelope (quick wind-up 15%, fast snap hit 45%, crisp recovery)
  let env = 0;
  if (at) {
    const q = 1 - f.atT / f.atD;
    env = q < 0.16 ? -q * 2.2 : q < 0.45 ? -0.35 + (q - 0.16) * 4.6 : 1 - (q - 0.45) * 1.8;
  }
  const pr = at && k < 3;
  const cast = at && k === 3;
  const act2 = pr || cast;

  if (Math.sign(S) !== f.sg) {
    f.sg = Math.sign(S);
    if (wk > 0.4 && !isInCinematic) {
      particles.emit(rig.root.position.x, 0.1, 0, 6, '#8a7aa8', 1.5, 0.5, 0, 0.8, 0, 0.6);
    }
  }

  rig.thighs.forEach((h, i) => {
    const ph = f.ph + (i ? Math.PI : 0);
    h.rotation.x =
      (i ? 0.3 : -0.25) * (1 - wk) -
      Math.sin(ph) * 0.8 * wk -
      bb * (kind === 'hex' ? 0.2 : 0.55) +
      (act2 ? (i ? 0.25 : -0.35) * env : 0);
    h.rotation.z = (i ? 1 : -1) * 0.06 * (1 + bb);
    rig.shins[i].rotation.x =
      0.14 +
      Math.max(0, Math.cos(ph)) * 0.95 * wk +
      bb * (kind === 'hex' ? 0.2 : 0.85) +
      (act2 && !i ? Math.max(0, env) * 0.3 : 0);
  });

  // Wanda levitates slightly on defend; Void hovers eerily; Doom & Ultron brace low; Strange stays poised
  const defendLift = kind === 'hex' ? bb * 0.38 : kind === 'void' ? bb * 0.32 : kind === 'mandala' ? -bb * 0.1 : -bb * 0.28;
  rig.body.position.y =
    1.2 +
    Math.sin(elapsed * 2.2 + f.face) * 0.02 -
    Math.abs(S) * 0.07 * wk +
    defendLift -
    (pr ? Math.max(0, env) * 0.08 : 0);
  rig.body.rotation.x *= 0.9;

  if (!isInCinematic) {
    rig.root.position.x =
      f.x +
      f.face * ((act2 ? (env > 0 ? env * 0.55 : env * 0.1) : 0) - hq * 0.35 - bh * 0.15 - f.ko * 1.2);
  }

  rig.torso.rotation.x =
    wk * 0.06 * Math.sign(f.lv) +
    bb * (kind === 'hex' || kind === 'void' ? -0.18 : 0.22) +
    (pr ? (k === 2 ? (env < 0 ? env * 0.6 : env * 0.55) : env * 0.12) : 0) +
    (cast ? env * 0.15 : 0) -
    hq * 0.5;
  rig.torso.rotation.y =
    S * 0.18 * wk +
    (pr && k < 2 ? (k ? 1 : -1) * env * (kind === 'hex' || kind === 'void' ? 0.85 : 0.72) : 0);
  rig.headPivot.rotation.x = -rig.torso.rotation.x * 0.5 - hq * 0.3;
  rig.headPivot.rotation.y = -rig.torso.rotation.y * 0.6;

  if (!isInCinematic) {
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const act = cast || (pr && (k === 2 || (k === 0 && i === 1) || (k === 1 && i === 0)));
      let sh = -0.55 + Math.sin(elapsed * 3 + i) * 0.03 + (i ? S : -S) * 0.25 * wk;
      let shZ = s * 0.08;
      let el = -1.95;

      // Distinct character defending stances
      if (bb > 0.01) {
        if (kind === 'hex') {
          sh += (-1.45 - sh) * bb;
          shZ += (-s * 0.65 - shZ) * bb;
          el += (-0.45 - el) * bb;
        } else if (kind === 'doom') {
          sh += (-1.55 - sh) * bb;
          shZ += (-s * 0.75 - shZ) * bb;
          el += (-2.25 - el) * bb;
        } else if (kind === 'mandala') {
          sh += (-1.35 - sh) * bb;
          shZ += (s * 0.35 - shZ) * bb;
          el += (-1.15 - el) * bb;
        } else if (kind === 'cyber') {
          sh += (-1.2 - sh) * bb;
          shZ += (-s * 0.55 - shZ) * bb;
          el += (-2.4 - el) * bb;
        } else {
          // Void: Open abyssal embrace summoning the black Event Horizon sphere
          sh += (-1.3 - sh) * bb;
          shZ += (s * 0.85 - shZ) * bb;
          el += (-0.55 - el) * bb;
        }
      }

      // Distinct character melee attack styles
      if (act) {
        if (kind === 'hex') {
          if (pr && k === 2) {
            sh = -1.55;
            shZ = s * (0.6 - env * 0.45);
            el = -0.15;
          } else {
            sh = -1.1 - 0.55 * env;
            shZ = s * (0.1 + 0.85 * Math.max(0, env));
            el = -0.6 + 0.45 * env;
          }
        } else if (kind === 'doom') {
          if (pr && k === 2) {
            sh = env < 0 ? -2.6 : -0.65 - env * 0.8;
            el = -0.35;
          } else {
            sh = -0.75 - 1.25 * env;
            el = -1.7 + (env > 0 ? 1.5 * env : 0.7 * env);
          }
        } else if (kind === 'mandala') {
          if (pr && k === 2) {
            sh = -1.45 - 0.2 * env;
            shZ = s * 0.25;
            el = -0.25;
          } else {
            sh = -1.0 - 0.9 * env;
            shZ = s * (0.55 - 0.65 * Math.max(0, env));
            el = -1.2 + 1.0 * Math.max(0, env);
          }
        } else if (kind === 'cyber') {
          if (pr && k === 2) {
            sh = -1.4 - 0.35 * env;
            shZ = -s * (0.5 * env);
            el = -0.2;
          } else {
            sh = -1.35 - 0.45 * env;
            el = -1.9 + (env > 0 ? 1.85 * env : 0.8 * env);
          }
        } else {
          // Void: Deep abyssal shadow-claw rip + crushing dark-matter double sweep
          if (pr && k === 2) {
            sh = -1.8 + 0.65 * env;
            shZ = s * (0.85 - env * 0.9);
            el = -0.3;
          } else {
            sh = -0.95 - 0.75 * env;
            shZ = -s * (0.2 + 0.65 * Math.max(0, env));
            el = -0.5 + 0.35 * env;
          }
        }
      }

      rig.arms[i].rotation.x = sh;
      rig.arms[i].rotation.z = shZ;
      rig.elbows[i].rotation.x = el;

      const av = rig.attackVfx[i];
      av.visible = pr && act && env > 0.05;
      if (av.visible) {
        av.rotation.z += dt * (kind === 'cyber' ? 2 : 12);
        av.scale.setScalar(0.85 + Math.max(0, env) * 0.55);
      }

      const gl = rig.fistGlows[i];
      gl.material.opacity = cast ? Math.max(0, Math.min(1, 0.4 + env * 0.8)) : pr && act ? 0.65 : 0;
      gl.scale.setScalar(cast ? 0.8 + Math.max(0, env) * 2.2 : pr && act ? 0.95 : 0.01);
      if (act && env > 0.35) {
        rig.fists[i].getWorldPosition(_fistWorld);
        particles.emit(_fistWorld.x, _fistWorld.y, _fistWorld.z, 3, f.def.accent, 2.2, 0);
      }
    }
  } else {
    rig.attackVfx.forEach((av) => (av.visible = false));
  }

  rig.shield.visible = bb > 0.05;
  rig.shield.scale.setScalar(0.6 + 0.4 * bb + Math.sin(elapsed * 8) * 0.02);
  if (kind === 'hex' || kind === 'mandala') {
    rig.shield.children.forEach((ch, idx) => {
      if (idx > 0) ch.rotation.z += dt * (idx % 2 ? 2.4 : -2.4);
    });
  } else if (kind === 'doom') {
    rig.shield.rotation.y += dt * 1.1;
  } else if (kind === 'cyber') {
    rig.shield.children[2].rotation.z += dt * 3.0;
  } else {
    rig.shield.children[1].rotation.z += dt * 2.6;
    rig.shield.children[2].rotation.z -= dt * 2.2;
  }
  const firstMesh = rig.shield.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  if (firstMesh?.material) {
    firstMesh.material.opacity = (kind === 'void' ? 0.72 : 0.16) + bh * 0.25;
  }
  if (rig.halo) rig.halo.rotation.z += dt * 0.8;

  if (f.hp <= 0) {
    f.ko = Math.min(1, f.ko + dt * 1.4);
    rig.root.rotation.z = f.ko * 1.5 * f.face;
    rig.root.position.y = 0.5 * f.ko;
  }

  rig.shadowDisc.visible = rig.root.position.y < 3.5 && f.hp > 0;

  const pa = rig.capeGeo.attributes.position as THREE.BufferAttribute;
  const o0 = rig.capeBasePos;
  const lv = f.lv;
  for (let i = 0; i < pa.count; i++) {
    const y0 = o0[i * 3 + 1];
    const w = -y0 / 1.9;
    pa.setZ(
      i,
      o0[i * 3 + 2] -
        w * (0.12 + Math.max(0, lv) * 0.12 + (act2 ? Math.max(0, env) * 0.3 : 0)) +
        w * Math.max(0, -lv) * 0.08 +
        Math.sin(elapsed * 5 + y0 * 3 + o0[i * 3] * 2) * 0.06 * w,
    );
    pa.setX(i, o0[i * 3] + Math.sin(elapsed * 3 + y0 * 2) * 0.05 * w);
  }
  pa.needsUpdate = true;
  rig.capeGeo.computeVertexNormals();

  rig.armorMat.emissive.set(f.hit > 0 ? '#ffffff' : f.def.color);
  rig.armorMat.emissiveIntensity = f.hit > 0 ? 1 : kind === 'cyber' ? 0.22 : 0.15;
}
