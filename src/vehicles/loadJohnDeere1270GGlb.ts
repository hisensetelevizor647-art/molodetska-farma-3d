import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/JohnDeere_1270G_Optimized.glb`;

const HINGE_Z = -0.32;
const WHEEL_RADIUS = 0.608;
const WHEEL_PLACEMENTS: Array<{ x: number; y: number; z: number; front: boolean; mirror: boolean }> = [
  { x: 1.104, y: 0.608, z: 1.632, front: true, mirror: true },
  { x: -1.097, y: 0.608, z: 1.632, front: true, mirror: false },
  { x: 1.104, y: 0.608, z: 0.298, front: true, mirror: true },
  { x: -1.097, y: 0.608, z: 0.298, front: true, mirror: false },
  { x: 1.104, y: 0.608, z: -1.951, front: false, mirror: true },
  { x: -1.097, y: 0.608, z: -1.951, front: false, mirror: false },
  { x: 1.104, y: 0.608, z: -3.286, front: false, mirror: true },
  { x: -1.097, y: 0.608, z: -3.286, front: false, mirror: false },
];

const FRONT_ROOF_LAMPS: Array<[number, number, number]> = [
  [0.221, 2.865, 1.24],
  [0.074, 2.865, 1.24],
  [-0.074, 2.865, 1.24],
  [-0.226, 2.865, 1.24],
];

const REAR_ROOF_LAMPS: Array<[number, number, number]> = [
  [0.242, 2.749, 0.75],
  [0.146, 2.756, 0.73],
  [0.046, 2.756, 0.715],
  [-0.051, 2.756, 0.715],
  [-0.147, 2.756, 0.73],
  [-0.242, 2.749, 0.75],
];

interface JD1270GTemplate {
  parts: Record<string, THREE.BufferGeometry>;
}

let cachedTemplate: JD1270GTemplate | null = null;
let templatePromise: Promise<JD1270GTemplate> | null = null;

function loadJD1270GTemplate(): Promise<JD1270GTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<JD1270GTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        const parts: Record<string, THREE.BufferGeometry> = {};
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry && obj.name) {
            parts[obj.name] = obj.geometry;
          }
        });
        cachedTemplate = { parts };
        resolve(cachedTemplate);
      },
      undefined,
      (err) => {
        templatePromise = null;
        reject(err);
      },
    );
  });

  return templatePromise;
}

function makeDecalTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#f4c41c';
  ctx.fillRect(0, 14, c.width, 68);
  ctx.fillStyle = '#14171a';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildJohnDeere1270GFromGlb(
  paintHex: string,
  includeHeadlightSpots = true,
): AdditionalVehicleRig {
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    disposables.push(v);
    return v;
  };

  // Paintable John Deere green material (recolored live by FarmSceneManager)
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.38,
      metalness: 0.14,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
      side: THREE.DoubleSide,
    }),
  );
  const jdYellow = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4c41c,
      roughness: 0.42,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
  );
  const cabDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2329,
      roughness: 0.62,
      metalness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const darkMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x262a30,
      roughness: 0.68,
      metalness: 0.34,
      side: THREE.DoubleSide,
    }),
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8dee6,
      roughness: 0.2,
      metalness: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  const lampBackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.1,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8bb6cc),
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Emissive lamp materials
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8fc,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.1,
      roughness: 0.16,
      metalness: 0.05,
      side: THREE.FrontSide,
      toneMapped: false,
    }),
  );
  const amberFrontMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 0.08,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.FrontSide,
      toneMapped: false,
    }),
  );
  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff1e08,
      emissiveIntensity: 0.08,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 0.08,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const beaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.08,
      toneMapped: false,
    }),
  );

  // Articulated center-pivot frames
  const frontFramePivot = new THREE.Group();
  frontFramePivot.position.set(0, 0, HINGE_Z);
  tiltGroup.add(frontFramePivot);
  const frontHalf = new THREE.Group();
  frontHalf.position.set(0, 0, -HINGE_Z);
  frontFramePivot.add(frontHalf);

  const rearFramePivot = new THREE.Group();
  rearFramePivot.position.set(0, 0, HINGE_Z);
  tiltGroup.add(rearFramePivot);
  const rearHalf = new THREE.Group();
  rearHalf.position.set(0, 0, -HINGE_Z);
  rearFramePivot.add(rearHalf);

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // Opening Left & Right Cab Doors (front-hinged, tucked flush onto cab sides)
  // cabBox min: [-0.423, 1.265, 0.602] max: [0.424, 2.830, 1.893]
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(0.425, 1.32, 1.58);
  frontHalf.add(doorLeftPivot);
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(-0.425, 1.32, 1.58);
  frontHalf.add(doorRightPivot);

  for (const [dp, side] of [
    [doorLeftPivot, 1],
    [doorRightPivot, -1],
  ] as const) {
    // Lower door panel + compact frame bars + tinted glass
    addBox(dp, 0.03, 0.36, 0.76, cabDarkMat, 0, 0.20, -0.38);
    addBox(dp, 0.03, 0.96, 0.04, cabDarkMat, 0, 0.86, -0.02);
    addBox(dp, 0.03, 0.96, 0.04, cabDarkMat, 0, 0.86, -0.74);
    addBox(dp, 0.03, 0.04, 0.76, cabDarkMat, 0, 1.34, -0.38);
    addBox(dp, 0.015, 0.92, 0.68, glassMat, 0, 0.86, -0.38);
    // Exterior door handle
    addBox(dp, 0.04, 0.035, 0.14, darkMetal, side * 0.025, 0.44, -0.60);
  }

  // Full tinted panoramic cab glass (windshield, rear window & front/rear fixed side panes)
  addBox(frontHalf, 0.80, 1.18, 0.02, glassMat, 0, 2.14, 1.84, -0.18);
  addBox(frontHalf, 0.78, 1.05, 0.02, glassMat, 0, 2.14, 0.62, 0.08);
  for (const side of [-1, 1] as const) {
    addBox(frontHalf, 0.015, 1.06, 0.28, glassMat, side * 0.422, 2.14, 1.72);
    addBox(frontHalf, 0.015, 1.06, 0.24, glassMat, side * 0.422, 2.14, 0.72);
  }

  // Yellow John Deere side hood stripes + crisp "JOHN DEERE 1210G" decals
  const decalTex = track(makeDecalTexture('JOHN DEERE 1210G'));
  const decalMat = track(
    new THREE.MeshStandardMaterial({
      map: decalTex,
      roughness: 0.42,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  for (const side of [-1, 1] as const) {
    const decal = new THREE.Mesh(track(new THREE.PlaneGeometry(1.72, 0.24)), decalMat);
    decal.position.set(side * 0.832, 1.42, 2.10);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    frontHalf.add(decal);
  }

  // Front bumper headlights (flush onto solid vertical front bumper y=1.14, z=3.165)
  for (const side of [-1, 1] as const) {
    addBox(frontHalf, 0.26, 0.11, 0.07, lampBackMat, side * 0.56, 1.14, 3.165);
    const hl = new THREE.Mesh(track(new THREE.PlaneGeometry(0.14, 0.075)), headLensMat);
    hl.position.set(side * 0.52, 1.14, 3.203);
    frontHalf.add(hl);
    const tl = new THREE.Mesh(track(new THREE.PlaneGeometry(0.075, 0.075)), amberFrontMat);
    tl.position.set(side * 0.64, 1.14, 3.203);
    frontHalf.add(tl);
  }

  // Roof work light emissive lenses flush on the 4 front & 6 rear roof lamp housings
  for (const [lx, ly, lz] of FRONT_ROOF_LAMPS) {
    const wl = new THREE.Mesh(track(new THREE.CircleGeometry(0.052, 12)), headLensMat);
    wl.position.set(lx, ly, lz + 0.048);
    frontHalf.add(wl);
  }
  for (const [lx, ly, lz] of REAR_ROOF_LAMPS) {
    const rl = new THREE.Mesh(track(new THREE.CircleGeometry(0.036, 10)), headLensMat);
    rl.rotation.y = Math.PI;
    rl.position.set(lx, ly, lz - 0.038);
    frontHalf.add(rl);
  }

  // Rotating amber roof beacon seated flush on cab roof cap
  const beaconBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.085, 0.04, 14)), lampBackMat);
  beaconBase.position.set(0, 2.975, 1.04);
  frontHalf.add(beaconBase);
  const beaconMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.072, 0.14, 12)), beaconMat);
  beaconMesh.position.set(0, 3.065, 1.04);
  frontHalf.add(beaconMesh);

  // Rear red/amber taillight clusters flush on solid rear chassis beam
  for (const side of [-1, 1] as const) {
    addBox(rearHalf, 0.24, 0.085, 0.055, lampBackMat, side * 0.38, 0.92, -3.95);
    addBox(rearHalf, 0.12, 0.06, 0.014, tailRedMat, side * 0.34, 0.92, -3.98);
    addBox(rearHalf, 0.075, 0.06, 0.014, amberMat, side * 0.445, 0.92, -3.98);
  }

  // 8 spinning wheel groups (4 on frontHalf, 4 on rearHalf)
  const wheels: THREE.Group[] = [];
  for (const wp of WHEEL_PLACEMENTS) {
    const wg = new THREE.Group();
    wg.position.set(wp.x, wp.y, wp.z);
    if (wp.mirror) wg.scale.x = -1;
    (wp.front ? frontHalf : rearHalf).add(wg);
    wheels.push(wg);
  }

  // Articulated rear log-loader crane pivots inside rearHalf
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 1.45, -0.55);
  rearHalf.add(turretPivot);
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 1.30, -0.05);
  turretPivot.add(boomPivot);
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, 0.30, -2.30);
  boomPivot.add(stickPivot);
  const headPivot = new THREE.Group();
  headPivot.position.set(0, -1.10, -2.30);
  stickPivot.add(headPivot);
  const setHeadAction = (active: boolean, elapsedSec: number) => {
    headPivot.rotation.z = active ? Math.sin(elapsedSec * 16) * 0.14 : 0;
  };

  // Visual stacked pine log load inside rear log stakes (shown when cargo === 'timber')
  const logsGroup = new THREE.Group();
  logsGroup.visible = false;
  rearHalf.add(logsGroup);
  const logBarkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.92 }));
  const logGeo = track(new THREE.CylinderGeometry(0.15, 0.17, 3.6, 8)).rotateX(Math.PI / 2);
  for (let row = 0; row < 3; row++) {
    const cols = row === 2 ? 3 : 4;
    for (let c = 0; c < cols; c++) {
      const lm = new THREE.Mesh(logGeo, logBarkMat);
      lm.position.set((c - (cols - 1) * 0.5) * 0.34, 1.42 + row * 0.28, -2.65);
      logsGroup.add(lm);
    }
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 52, Math.PI / 5.2, 0.54, 1.35);
      spot.position.set(side * 0.56, 1.14, 3.28);
      spot.target.position.set(side * 0.62, 0.1, 20);
      frontHalf.add(spot);
      frontHalf.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    rig.headlightSpots = headlightSpots;
    return headlightSpots;
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headLensMat.emissiveIntensity = headlightsOn ? 2.5 : 0.1;
    tailRedMat.emissiveIntensity = headlightsOn ? 1.85 : 0.08;
    amberMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.3 : 0.08;
    amberFrontMat.emissiveIntensity = amberMat.emissiveIntensity;
    beaconMat.emissiveIntensity = blinkOn ? 2.4 : 0.45;
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 6.0 : 0;
    }
  };

  let disposed = false;
  void loadJD1270GTemplate()
    .then(({ parts }) => {
      if (disposed) return;

      const addPart = (name: string, parent: THREE.Object3D, mat: THREE.Material) => {
        const g = parts[name];
        if (!g) return;
        const m = new THREE.Mesh(g, mat);
        m.name = name;
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
      };

      addPart('JD1270_FrontBody_Paint', frontHalf, paintMaterial);
      addPart('JD1270_Cab_Dark', frontHalf, cabDarkMat);
      addPart('JD1270_FrontDark', frontHalf, darkMetal);
      addPart('JD1270_RearDark', rearHalf, darkMetal);
      addPart('JD1270_Crane_Paint', rearHalf, paintMaterial);
      addPart('JD1270_Crane_Chrome', rearHalf, chromeMat);
      addPart('JD1270_Head_Yellow', rearHalf, jdYellow);
      rearHalf.updateMatrixWorld(true);
      const cp = rearHalf.getObjectByName('JD1270_Crane_Paint');
      const cc = rearHalf.getObjectByName('JD1270_Crane_Chrome');
      const hy = rearHalf.getObjectByName('JD1270_Head_Yellow');
      if (cp) boomPivot.attach(cp);
      if (cc) boomPivot.attach(cc);
      if (hy) headPivot.attach(hy);

      const tireGeo = parts['JD1270_WheelTire'];
      const rimGeo = parts['JD1270_WheelRim'];
      const solidRimGeo = track(new THREE.CylinderGeometry(0.305, 0.305, 0.56, 16)).rotateZ(Math.PI / 2);
      const hubCapGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.60, 12)).rotateZ(Math.PI / 2);
      for (const wg of wheels) {
        if (tireGeo) {
          const tm = new THREE.Mesh(tireGeo, rubberMat);
          tm.castShadow = true;
          tm.receiveShadow = true;
          wg.add(tm);
        }
        if (rimGeo) {
          const rm = new THREE.Mesh(rimGeo, jdYellow);
          rm.castShadow = true;
          rm.receiveShadow = true;
          wg.add(rm);
        }
        // Solid John Deere yellow rim disc + dark lug-cap hub visible on ALL 8 wheels
        wg.add(new THREE.Mesh(solidRimGeo, jdYellow));
        wg.add(new THREE.Mesh(hubCapGeo, darkMetal));
      }
    })
    .catch((err) => {
      console.warn('[JD-1270G] Failed to load JohnDeere_1270G_Optimized.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots: [],
    frontFramePivot,
    rearFramePivot,
    wheelRadius: WHEEL_RADIUS,
    paintMaterial,
    glassMat,
    leftDoorPivot: doorLeftPivot,
    rightDoorPivot: doorRightPivot,
    headlightSpots,
    ensureHeadlightSpots,
    craneRig: { turretPivot, boomPivot, stickPivot, headPivot, setHeadAction },
    setCargo: (cargo) => {
      logsGroup.visible = cargo === 'timber';
    },
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };

  if (includeHeadlightSpots) {
    ensureHeadlightSpots();
  }

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadJohnDeere1270GGlb(): Promise<unknown> {
  return loadJD1270GTemplate().catch(() => {});
}
