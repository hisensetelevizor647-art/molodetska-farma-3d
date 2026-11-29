import * as THREE from 'three';

export interface CityPedestrian {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  route: readonly { x: number; z: number }[];
  segIdx: number;
  segT: number;
  speed: number;
  walkPhase: number;
  x: number;
  z: number;
  yaw: number;
  waitTimer: number;
  fleeTimer: number;
  fleeDx: number;
  fleeDz: number;
  isBusWaiter: boolean;
}

export interface CityPedestrianSystem {
  group: THREE.Group;
  pedestrians: CityPedestrian[];
  update: (
    dt: number,
    elapsedSec: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    hornActive: boolean,
  ) => void;
  dispose: () => void;
}

const SIDEWALK_ROUTES: readonly (readonly { x: number; z: number }[])[] = [
  // Main City Boulevard North Sidewalk (past Bus Station, Supermarkets & Panelkas)
  [
    { x: -1460, z: -22 },
    { x: -814, z: -22 },
    { x: -814, z: -94 },
    { x: -1460, z: -94 },
  ],
  // Central City Park Perimeter & Fountain Stroll
  [
    { x: -1066, z: 14 },
    { x: -1002, z: 14 },
    { x: -1002, z: 96 },
    { x: -1066, z: 96 },
  ],
  // South Microdistrict Sidewalk Loop
  [
    { x: -1460, z: 122 },
    { x: -814, z: 122 },
    { x: -814, z: 228 },
    { x: -1460, z: 228 },
  ],
  // East City Prospekt Walk
  [
    { x: -928, z: -326 },
    { x: -814, z: -326 },
    { x: -814, z: 365 },
    { x: -928, z: 365 },
  ],
  // West Industrial & Bread Factory Sidewalk Walk
  [
    { x: -1466, z: -326 },
    { x: -1364, z: -326 },
    { x: -1364, z: 228 },
    { x: -1466, z: 228 },
  ],
];

const BUS_WAIT_SPOTS: readonly { x: number; z: number; yaw: number }[] = [
  { x: -1042, z: -22, yaw: 0 },
  { x: -1040, z: -22.5, yaw: 0.25 },
  { x: -1012, z: 229, yaw: Math.PI },
  { x: -1009, z: 229, yaw: Math.PI - 0.2 },
  { x: -898, z: -115, yaw: 0 },
  { x: -1208, z: -2, yaw: Math.PI * 0.5 },
];

type CitizenArchetype = 'suit' | 'worker' | 'student' | 'shopper' | 'police' | 'coat';
const ARCHETYPES: readonly CitizenArchetype[] = ['suit', 'worker', 'student', 'shopper', 'police', 'coat'];
const PANTS_COLORS = [0x1e293b, 0x374151, 0x1e3a5f, 0x3f3f46, 0x2c2a29];
const HAIR_COLORS = [0x291d14, 0x4a3520, 0x1c1917, 0x785a3a, 0xa8a29e];

function makeFaceTexture(skinHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 64, 64);
  // Eyes & eyebrows
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(16, 24, 8, 8);
  ctx.fillRect(40, 24, 8, 8);
  ctx.fillStyle = '#4b3621';
  ctx.fillRect(14, 18, 12, 3);
  ctx.fillRect(38, 18, 12, 3);
  // Subtle smile
  ctx.fillStyle = '#b95c4b';
  ctx.fillRect(24, 44, 16, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeOutfitTexture(arch: CitizenArchetype, variant: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  if (arch === 'suit') {
    ctx.fillStyle = variant % 2 === 0 ? '#1e293b' : '#334155';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(42, 0);
    ctx.lineTo(32, 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = variant % 2 === 0 ? '#dc2626' : '#0284c7';
    ctx.fillRect(29, 4, 6, 30);
  } else if (arch === 'worker') {
    // High-vis orange vest with bright neon reflective stripes
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 36, 64, 7);
    ctx.fillRect(0, 50, 64, 7);
    ctx.fillRect(12, 0, 7, 64);
    ctx.fillRect(45, 0, 7, 64);
  } else if (arch === 'student') {
    const colors = ['#2563eb', '#16a34a', '#7c3aed', '#e11d48'];
    ctx.fillStyle = colors[variant % colors.length];
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(14, 38, 36, 18); // hoodie kangaroo pocket
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(27, 4, 3, 18);
    ctx.fillRect(34, 4, 3, 18);
  } else if (arch === 'shopper') {
    const base = variant % 2 === 0 ? '#f43f5e' : '#0891b2';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#f8fafc';
    for (let y = 8; y < 64; y += 12) {
      ctx.fillRect(0, y, 64, 4);
    }
  } else if (arch === 'police') {
    ctx.fillStyle = '#0f294a';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(40, 14, 9, 10); // chest badge
    ctx.fillRect(6, 4, 14, 5); // shoulder epaulettes
    ctx.fillRect(44, 4, 14, 5);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 54, 64, 8); // utility belt
  } else {
    const coat = variant % 2 === 0 ? '#92400e' : '#475569';
    ctx.fillStyle = coat;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(30, 8, 4, 56);
    for (let y = 16; y <= 48; y += 12) {
      ctx.fillRect(24, y, 4, 4);
      ctx.fillRect(36, y, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds 28 detailed, animated Ukrainian City NPC citizens with varied textured outfits,
 * facial features, hard hats, backpacks, shopping bags, police caps & sidewalk behavior!
 */
export function buildCityPedestrians(): CityPedestrianSystem {
  const group = new THREE.Group();
  group.name = 'CityPedestrians';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const headGeo = track(new THREE.BoxGeometry(0.24, 0.25, 0.24));
  const hairGeo = track(new THREE.BoxGeometry(0.26, 0.09, 0.26));
  const torsoGeo = track(new THREE.BoxGeometry(0.38, 0.54, 0.22));
  const limbGeo = track(new THREE.BoxGeometry(0.13, 0.50, 0.13));
  const legGeo = track(new THREE.BoxGeometry(0.15, 0.62, 0.16));
  const shoeGeo = track(new THREE.BoxGeometry(0.16, 0.09, 0.24));
  const bagGeo = track(new THREE.BoxGeometry(0.12, 0.28, 0.24));
  const packGeo = track(new THREE.BoxGeometry(0.30, 0.36, 0.16));
  const hatGeo = track(new THREE.CylinderGeometry(0.16, 0.18, 0.11, 10));

  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 }));
  const faceTex = track(makeFaceTexture('#f1c29b'));
  const faceMat = track(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.72 }));
  const headMats = [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat];

  const shoeMat = track(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }));
  const hardHatMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }));
  const policeCapMat = track(new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.6 }));
  const backpackMat = track(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 }));
  const bagMat = track(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 }));
  const pantsMats = PANTS_COLORS.map((c) => track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 })));
  const hairMats = HAIR_COLORS.map((c) => track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })));

  const outfitMats = ARCHETYPES.flatMap((arch) =>
    [0, 1].map((v) => {
      const tex = track(makeOutfitTexture(arch, v));
      return { arch, mat: track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })) };
    }),
  );

  const buildCitizenRig = (idx: number) => {
    const root = new THREE.Group();
    const outfit = outfitMats[idx % outfitMats.length];
    const pantsMat = pantsMats[idx % pantsMats.length];
    const hairMat = hairMats[idx % hairMats.length];

    const torso = new THREE.Mesh(torsoGeo, outfit.mat);
    torso.position.y = 1.02;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(headGeo, headMats);
    head.position.y = 1.44;
    head.castShadow = true;
    root.add(head);

    if (outfit.arch === 'worker') {
      const helmet = new THREE.Mesh(hatGeo, hardHatMat);
      helmet.position.y = 1.60;
      root.add(helmet);
    } else if (outfit.arch === 'police') {
      const cap = new THREE.Mesh(hatGeo, policeCapMat);
      cap.position.y = 1.60;
      root.add(cap);
    } else {
      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.y = 1.56;
      root.add(hair);
    }

    if (outfit.arch === 'student') {
      const pack = new THREE.Mesh(packGeo, backpackMat);
      pack.position.set(0, 1.04, -0.18);
      root.add(pack);
    }

    const leftArm = new THREE.Group();
    leftArm.position.set(0.26, 1.24, 0);
    const lArmMesh = new THREE.Mesh(limbGeo, outfit.mat);
    lArmMesh.position.y = -0.22;
    leftArm.add(lArmMesh);
    root.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(-0.26, 1.24, 0);
    const rArmMesh = new THREE.Mesh(limbGeo, outfit.mat);
    rArmMesh.position.y = -0.22;
    rightArm.add(rArmMesh);
    if (outfit.arch === 'shopper') {
      const bag = new THREE.Mesh(bagGeo, bagMat);
      bag.position.set(-0.04, -0.54, 0);
      rightArm.add(bag);
    }
    root.add(rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(0.10, 0.72, 0);
    const lLegMesh = new THREE.Mesh(legGeo, pantsMat);
    lLegMesh.position.y = -0.31;
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.66, 0.04);
    leftLeg.add(lLegMesh, lShoe);
    root.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(-0.10, 0.72, 0);
    const rLegMesh = new THREE.Mesh(legGeo, pantsMat);
    rLegMesh.position.y = -0.31;
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rShoe.position.set(0, -0.66, 0.04);
    rightLeg.add(rLegMesh, rShoe);
    root.add(rightLeg);

    const heightScale = 0.92 + ((idx * 17) % 16) * 0.01;
    root.scale.setScalar(heightScale);
    group.add(root);
    return { root, leftLeg, rightLeg, leftArm, rightArm };
  };

  const pedestrians: CityPedestrian[] = [];

  // 22 Walking Sidewalk, Park & Bread Factory Citizens
  for (let i = 0; i < 22; i++) {
    const route = SIDEWALK_ROUTES[i % SIDEWALK_ROUTES.length];
    const segIdx = i % route.length;
    const segT = (i * 0.37) % 1;
    const a = route[segIdx];
    const b = route[(segIdx + 1) % route.length];
    const x = a.x + (b.x - a.x) * segT;
    const z = a.z + (b.z - a.z) * segT;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const rig = buildCitizenRig(i);
    rig.root.position.set(x, 0.04, z);
    rig.root.rotation.y = yaw;

    pedestrians.push({
      ...rig,
      route,
      segIdx,
      segT,
      speed: 1.35 + ((i * 13) % 7) * 0.14,
      walkPhase: i * 1.1,
      x,
      z,
      yaw,
      waitTimer: 0,
      fleeTimer: 0,
      fleeDx: 0,
      fleeDz: 0,
      isBusWaiter: false,
    });
  }

  // 6 Waiting Bus Stop Passengers
  BUS_WAIT_SPOTS.forEach((spot, idx) => {
    const rig = buildCitizenRig(22 + idx);
    rig.root.position.set(spot.x, 0.04, spot.z);
    rig.root.rotation.y = spot.yaw;
    pedestrians.push({
      ...rig,
      route: [spot],
      segIdx: 0,
      segT: 0,
      speed: 0,
      walkPhase: idx * 0.8,
      x: spot.x,
      z: spot.z,
      yaw: spot.yaw,
      waitTimer: 0,
      fleeTimer: 0,
      fleeDx: 0,
      fleeDz: 0,
      isBusWaiter: true,
    });
  });

  const update = (
    dt: number,
    elapsedSec: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    hornActive: boolean,
  ) => {
    if (Math.hypot(playerX - -1140, playerZ - 20) > 640) return;

    for (const p of pedestrians) {
      const dxP = p.x - playerX;
      const dzP = p.z - playerZ;
      const distP = Math.hypot(dxP, dzP);

      if (distP < (hornActive ? 14 : 6.2) && (hornActive || Math.abs(playerSpeed) > 3.5)) {
        const inv = 1 / Math.max(0.2, distP);
        p.fleeDx = dxP * inv;
        p.fleeDz = dzP * inv;
        p.fleeTimer = 1.4;
      }

      if (p.fleeTimer > 0) {
        p.fleeTimer = Math.max(0, p.fleeTimer - dt);
        const dodgeSpeed = 3.2;
        p.x += p.fleeDx * dodgeSpeed * dt;
        p.z += p.fleeDz * dodgeSpeed * dt;
        p.yaw = Math.atan2(p.fleeDx, p.fleeDz);
        p.walkPhase += dt * 11.0;
      } else if (p.isBusWaiter) {
        const sway = Math.sin(elapsedSec * 1.6 + p.walkPhase) * 0.08;
        p.leftArm.rotation.x = sway;
        p.rightArm.rotation.x = -sway;
        p.leftLeg.rotation.x = 0;
        p.rightLeg.rotation.x = 0;
        p.root.position.set(p.x, 0.04, p.z);
        p.root.rotation.y = p.yaw + Math.sin(elapsedSec * 0.7 + p.walkPhase) * 0.22;
        continue;
      } else {
        const a = p.route[p.segIdx];
        const b = p.route[(p.segIdx + 1) % p.route.length];
        const segLen = Math.max(1, Math.hypot(b.x - a.x, b.z - a.z));
        p.segT += (p.speed * dt) / segLen;
        if (p.segT >= 1) {
          p.segT -= 1;
          p.segIdx = (p.segIdx + 1) % p.route.length;
        }
        const na = p.route[p.segIdx];
        const nb = p.route[(p.segIdx + 1) % p.route.length];
        p.x = na.x + (nb.x - na.x) * p.segT;
        p.z = na.z + (nb.z - na.z) * p.segT;
        p.yaw = Math.atan2(nb.x - na.x, nb.z - na.z);
        p.walkPhase += dt * p.speed * 4.4;
      }

      const swing = Math.sin(p.walkPhase) * 0.55;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.75;
      p.rightArm.rotation.x = swing * 0.75;
      p.root.position.set(p.x, 0.04 + Math.abs(Math.sin(p.walkPhase)) * 0.04, p.z);
      p.root.rotation.y = p.yaw;
    }
  };

  return {
    group,
    pedestrians,
    update,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
