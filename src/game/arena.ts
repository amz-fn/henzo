import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStoneBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 90 + Math.floor(Math.random() * 80);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 5, 2 + Math.random() * 5);
  }
  ctx.strokeStyle = 'rgba(35,35,35,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    let x = Math.random() * 256;
    let y = Math.random() * 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 48;
      y += (Math.random() - 0.5) * 48;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function addMat(color: THREE.ColorRepresentation, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function makeSprite(
  glowTex: THREE.Texture,
  color: THREE.ColorRepresentation,
  scale: number,
): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  s.scale.setScalar(scale);
  return s;
}

export interface PooledParticles {
  points: THREE.Points;
  emit: (
    x: number,
    y: number,
    z: number,
    count: number,
    col: THREE.ColorRepresentation,
    speed: number,
    gravity?: number,
    vx?: number,
    vy?: number,
    vz?: number,
    life?: number,
  ) => void;
  update: (dt: number) => void;
}

export function createParticlePool(glowTex: THREE.Texture, maxParticles = 3200): PooledParticles {
  const positions = new Float32Array(maxParticles * 3).fill(-999);
  const colors = new Float32Array(maxParticles * 3);
  const velocities = new Float32Array(maxParticles * 3);
  const baseColors = new Float32Array(maxParticles * 3);
  const life = new Float32Array(maxParticles);
  const gravities = new Float32Array(maxParticles);
  let cursor = 0;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.56,
    map: glowTex,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const tmpColor = new THREE.Color();

  function emit(
    x: number,
    y: number,
    z: number,
    count: number,
    col: THREE.ColorRepresentation,
    speed: number,
    gravity = -6,
    vx = 0,
    vy = 0,
    vz = 0,
    lifeMult = 1,
  ): void {
    tmpColor.set(col);
    for (let k = 0; k < count; k++) {
      const i = cursor++ % maxParticles;
      const a = Math.random() * Math.PI * 2;
      const b = Math.random() * 2 - 1;
      const s = Math.random() * speed;
      const r = Math.sqrt(Math.max(0, 1 - b * b));
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      velocities[i * 3] = Math.cos(a) * r * s + vx;
      velocities[i * 3 + 1] = b * s + vy;
      velocities[i * 3 + 2] = Math.sin(a) * r * s + vz;
      baseColors[i * 3] = tmpColor.r;
      baseColors[i * 3 + 1] = tmpColor.g;
      baseColors[i * 3 + 2] = tmpColor.b;
      life[i] = (0.5 + Math.random() * 0.7) * lifeMult;
      gravities[i] = gravity;
    }
  }

  function update(dt: number): void {
    for (let i = 0; i < maxParticles; i++) {
      if (life[i] <= 0) {
        positions[i * 3 + 1] = -999;
        continue;
      }
      life[i] -= dt;
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
      velocities[i * 3 + 1] += gravities[i] * dt;
      const l = Math.min(1, Math.max(0, life[i]));
      colors[i * 3] = baseColors[i * 3] * l;
      colors[i * 3 + 1] = baseColors[i * 3 + 1] * l;
      colors[i * 3 + 2] = baseColors[i * 3 + 2] * l;
    }
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  return { points, emit, update };
}

export interface ArenaWorld {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  amb: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  glowTex: THREE.CanvasTexture;
  particles: PooledParticles;
  dimMeshes: THREE.Mesh[];
  rocks: THREE.Mesh[];
  flames: THREE.Sprite[];
  rune: THREE.Mesh;
  runeInner: THREE.Mesh;
  updateEnv: (dt: number, elapsed: number, hideAmbientEmbers: boolean) => void;
  restoreAtmosphere: () => void;
  dispose: () => void;
}

export function createArenaWorld(container: HTMLElement): ArenaWorld {
  const isSoftwareGl = detectSoftwareGl();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07081a);
  scene.fog = new THREE.FogExp2(0x140c2a, 0.0075);

  const w = Math.max(320, container.clientWidth || 1280);
  const h = Math.max(180, container.clientHeight || 720);
  const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 600);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(w, h);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const amb = new THREE.HemisphereLight(0x90a4e8, 0x1a1228, 0.85);
  const sun = new THREE.DirectionalLight(0xfff4e8, 1.05);
  sun.position.set(6, 15, 9);
  if (!isSoftwareGl) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
  }
  scene.add(amb, sun);

  const rl1 = new THREE.PointLight(0x7c5cff, 1.4, 70);
  rl1.position.set(-14, 8, -8);
  const rl2 = new THREE.PointLight(0xff6a8a, 1.2, 70);
  rl2.position.set(14, 8, -8);
  scene.add(rl1, rl2);

  const glowTex = createGlowTexture();
  const stoneBump = createStoneBumpTexture();
  stoneBump.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 140),
    new THREE.MeshStandardMaterial({ color: 0x12101e, roughness: 0.88, metalness: 0.18 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -30;
  scene.add(floor);

  const starPositions: number[] = [];
  for (let i = 0; i < 700; i++) {
    starPositions.push(
      (Math.random() - 0.5) * 420,
      18 + Math.random() * 130,
      -60 - Math.random() * 130,
    );
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.65, color: 0xffffff, fog: false })));

  const dimMeshes: THREE.Mesh[] = [];
  {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#02030a');
    g.addColorStop(0.5, '#160a33');
    g.addColorStop(0.82, '#542669');
    g.addColorStop(1, '#b84f68');
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 14; i++) {
      const px = Math.random() * 1024;
      const py = Math.random() * 300;
      const r = 80 + Math.random() * 150;
      const gr = x.createRadialGradient(px, py, 0, px, py, r);
      const col = ['120,60,200', '60,120,220', '220,70,140'][i % 3];
      gr.addColorStop(0, `rgba(${col},0.28)`);
      gr.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = gr;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    for (let i = 0; i < 500; i++) {
      x.fillStyle = `rgba(255,255,255,${Math.random() * 0.9})`;
      x.fillRect(Math.random() * 1024, Math.random() * 380, 1.5, 1.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(320, 32, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    dome.renderOrder = -2;
    scene.add(dome);
    dimMeshes.push(dome);
  }

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(18, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe9d0, fog: false }),
  );
  moon.position.set(-90, 70, -200);
  scene.add(moon);
  dimMeshes.push(moon);
  const mg = makeSprite(glowTex, '#ffb08a', 150);
  mg.material.fog = false;
  mg.position.copy(moon.position);
  scene.add(mg);

  const stone = new THREE.MeshStandardMaterial({
    color: 0x2a2638,
    roughness: 0.88,
    metalness: 0.12,
    bumpMap: stoneBump,
    bumpScale: 0.08,
  });

  const plat = new THREE.Mesh(new THREE.CylinderGeometry(17, 19, 1.2, 56), stone);
  plat.position.y = -0.6;
  plat.receiveShadow = !isSoftwareGl;
  scene.add(plat);

  const under = new THREE.Mesh(
    new THREE.ConeGeometry(19, 26, 8),
    new THREE.MeshStandardMaterial({ color: 0x1c1a28, roughness: 1, flatShading: true }),
  );
  under.rotation.x = Math.PI;
  under.position.y = -14;
  scene.add(under);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(16.6, 0.12, 8, 80), addMat(0x7c5cff, 0.9));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.03;
  scene.add(rim);

  const rune = new THREE.Mesh(new THREE.TorusGeometry(10, 0.055, 6, 6), addMat(0x5eead4, 0.72));
  rune.rotation.x = Math.PI / 2;
  rune.position.y = 0.05;
  scene.add(rune);

  const runeInner = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.05, 6, 3), addMat(0xf0abfc, 0.62));
  runeInner.rotation.x = Math.PI / 2;
  runeInner.position.y = 0.07;
  scene.add(runeInner);

  const flames: THREE.Sprite[] = [];
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + (i * (Math.PI - 0.7)) / 8;
    const hCol = 7 + ((i * 2.1) % 6.5);
    const px = Math.cos(a) * 15.5;
    const pz = -Math.sin(a) * 14 - 1;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, hCol, 8), stone);
    col.position.set(px, hCol / 2 - 0.5, pz);
    col.rotation.z = ((i % 3) - 1) * 0.05;
    scene.add(col);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 2.4), stone);
    cap.position.set(px, hCol - 0.3, pz);
    scene.add(cap);

    const fm = makeSprite(glowTex, '#ff8a3c', 3.5);
    fm.position.set(px, hCol + 0.8, pz);
    scene.add(fm);
    flames.push(fm);

    if (i % 3 === 0) {
      const l = new THREE.PointLight(0xff8a3c, 0.85, 16);
      l.position.set(px, hCol + 1, pz + 1);
      scene.add(l);
    }
  }

  const rocks: THREE.Mesh[] = [];
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2c2840, roughness: 1, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const s = 2 + Math.random() * 7;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    m.position.set((Math.random() - 0.5) * 160, 5 + Math.random() * 50, -40 - Math.random() * 90);
    m.userData = { y: m.position.y, p: Math.random() * 6, s: 0.2 + Math.random() * 0.4 };
    scene.add(m);
    rocks.push(m);
  }

  const particles = createParticlePool(glowTex, 3200);
  scene.add(particles.points);

  function updateEnv(dt: number, elapsed: number, hideAmbientEmbers: boolean): void {
    rune.rotation.z += dt * 0.2;
    runeInner.rotation.z -= dt * 0.14;
    rocks.forEach((m) => {
      m.position.y = m.userData.y + Math.sin(elapsed * m.userData.s + m.userData.p) * 1.5;
      m.rotation.y += dt * 0.05;
    });
    flames.forEach((f, i) => {
      f.scale.setScalar(3 + Math.sin(elapsed * 13 + i * 2) * 0.45 + Math.random() * 0.35);
    });
    if (Math.random() < 0.75 && !hideAmbientEmbers) {
      particles.emit(
        (Math.random() - 0.5) * 32,
        0.2,
        (Math.random() - 0.5) * 26,
        1,
        '#ff9a3c',
        0.6,
        1.2,
        0,
        1,
        0,
        3.5,
      );
    }
  }

  function restoreAtmosphere(): void {
    amb.intensity = 0.85;
    amb.color.setHex(0x90a4e8);
    amb.groundColor.setHex(0x1a1228);
    sun.intensity = 1.05;
    sun.color.setHex(0xfff4e8);
    scene.fog = new THREE.FogExp2(0x140c2a, 0.0075);
    scene.background = new THREE.Color(0x07081a);
    dimMeshes.forEach((m) => {
      (m.material as THREE.MeshBasicMaterial).color.setScalar(1);
    });
  }

  function dispose(): void {
    renderer.dispose();
    if (renderer.domElement.parentElement === container) {
      container.removeChild(renderer.domElement);
    }
  }

  return {
    scene,
    camera,
    renderer,
    isSoftwareGl,
    amb,
    sun,
    glowTex,
    particles,
    dimMeshes,
    rocks,
    flames,
    rune,
    runeInner,
    updateEnv,
    restoreAtmosphere,
    dispose,
  };
}
