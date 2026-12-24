import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/T150K_Optimized.glb`;

const HINGE_Z = -0.30;
const FRONT_AXLE_Z = 1.50;
const REAR_AXLE_Z = -1.35;
const TRACK_HALF = 0.98;
const WHEEL_RADIUS = 0.723;
const LEFT_DOOR_HINGE = new THREE.Vector3(0.91, 0, 0.05);
const RIGHT_DOOR_Z_SHIFT = 0.96;
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.91, 0, 0.05 + RIGHT_DOOR_Z_SHIFT);

interface T150KTemplate {
  parts: Record<string, THREE.BufferGeometry>;
}

let cachedTemplate: T150KTemplate | null = null;
let templatePromise: Promise<T150KTemplate> | null = null;

function loadT150KTemplate(): Promise<T150KTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<T150KTemplate>((resolve, reject) => {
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

export function buildT150KFromGlb(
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

  // Paintable KhTZ material (recolored live by FarmSceneManager via paintMaterial.color.set(...))
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.40,
      metalness: 0.16,
      clearcoat: 0.35,
      clearcoatRoughness: 0.26,
      side: THREE.DoubleSide,
    }),
  );
  const roofWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xecece4,
      roughness: 0.48,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  const rimCreamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe5e2d5,
      roughness: 0.46,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  const darkMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.62,
      metalness: 0.48,
      side: THREE.DoubleSide,
    }),
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c1f,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  const interiorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c3036,
      roughness: 0.82,
      metalness: 0.1,
    }),
  );
  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3a2f28,
      roughness: 0.86,
      metalness: 0.05,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ec5d8),
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Emissive lamp materials (headLensMat uses FrontSide so headlights are NEVER visible from inside cab!)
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
  const beaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 1.6,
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

  // Door pivots (rear-hinged inside frontHalf)
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.copy(LEFT_DOOR_HINGE);
  frontHalf.add(doorLeftPivot);
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.copy(RIGHT_DOOR_HINGE);
  frontHalf.add(doorRightPivot);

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

  // Cab interior (seat, dashboard, gear levers, steering wheel) inside frontHalf
  addBox(frontHalf, 0.56, 0.14, 0.52, seatMat, 0.22, 1.84, 0.36);
  addBox(frontHalf, 0.54, 0.56, 0.12, seatMat, 0.22, 2.16, 0.14, -0.1);
  addBox(frontHalf, 1.48, 0.52, 0.34, interiorMat, 0, 1.92, 1.12);
  // Steering column + wheel
  const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.042, 0.58, 10)), darkMetal);
  col.position.set(0.22, 2.12, 0.90);
  col.rotation.x = 0.52;
  frontHalf.add(col);
  const wheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.025, 8, 20)), rubberMat);
  wheel.position.set(0.22, 2.34, 0.76);
  wheel.rotation.x = 0.52 + Math.PI / 2;
  frontHalf.add(wheel);
  // Gear levers
  for (const lx of [-0.08, -0.22]) {
    const lever = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.48, 8)), darkMetal);
    lever.position.set(lx, 1.88, 0.62);
    lever.rotation.x = -0.15;
    frontHalf.add(lever);
  }

  // Cab windows: tilted windshield, flush rear window, fitted door windows & front side quarter-windows
  addBox(frontHalf, 1.56, 0.92, 0.02, glassMat, 0, 2.42, 1.16, -0.374);
  addBox(frontHalf, 1.50, 0.74, 0.02, glassMat, 0, 2.47, -0.095);
  addBox(doorLeftPivot, 0.02, 0.72, 0.60, glassMat, -0.06, 2.48, 0.378);
  addBox(doorRightPivot, 0.02, 0.72, 0.60, glassMat, 0.06, 2.48, 0.378 - RIGHT_DOOR_Z_SHIFT);

  // Front sloped side quarter-windows tucked flush edge-to-edge inside the A-pillar frame
  const qTriShape = new THREE.Shape();
  qTriShape.moveTo(0.86, 2.14);
  qTriShape.lineTo(1.29, 1.96);
  qTriShape.lineTo(1.00, 2.84);
  qTriShape.lineTo(0.86, 2.84);
  qTriShape.closePath();
  const qTriGeo = track(new THREE.ShapeGeometry(qTriShape));
  qTriGeo.rotateY(-Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const qm = new THREE.Mesh(qTriGeo, glassMat);
    qm.position.set(side * 0.815, 0, 0);
    frontHalf.add(qm);
  }

  // Pure matte-black lamp backing material (zero bright rear glare!)
  const lampBackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.1,
    }),
  );

  // Front headlights & cab roof work lights (matte-black domes/housings behind FrontSide white lenses)
  for (const side of [-1, 1] as const) {
    const rearDome = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.102, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2)).rotateX(-Math.PI / 2),
      lampBackMat,
    );
    rearDome.position.set(side * 0.58, 1.56, 3.34);
    frontHalf.add(rearDome);
    const bezel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.102, 0.102, 0.04, 16)).rotateX(Math.PI / 2),
      lampBackMat,
    );
    bezel.position.set(side * 0.58, 1.56, 3.36);
    frontHalf.add(bezel);
    const rearCap = new THREE.Mesh(track(new THREE.CircleGeometry(0.102, 18)), lampBackMat);
    rearCap.rotation.y = Math.PI;
    rearCap.position.set(side * 0.58, 1.56, 3.379);
    frontHalf.add(rearCap);
    const hl = new THREE.Mesh(track(new THREE.CircleGeometry(0.088, 18)), headLensMat);
    hl.position.set(side * 0.58, 1.56, 3.382);
    frontHalf.add(hl);

    // Small bracket + white parking / amber turn-signal lamp beneath each front headlight
    addBox(frontHalf, 0.032, 0.11, 0.032, lampBackMat, side * 0.58, 1.42, 3.34);
    addBox(frontHalf, 0.09, 0.03, 0.035, lampBackMat, side * 0.555, 1.38, 3.34);
    addBox(frontHalf, 0.16, 0.062, 0.06, lampBackMat, side * 0.58, 1.345, 3.34);
    const parkLens = new THREE.Mesh(track(new THREE.PlaneGeometry(0.068, 0.044)), headLensMat);
    parkLens.position.set(side * 0.542, 1.345, 3.372);
    frontHalf.add(parkLens);
    const turnLens = new THREE.Mesh(track(new THREE.PlaneGeometry(0.068, 0.044)), amberFrontMat);
    turnLens.position.set(side * 0.618, 1.345, 3.372);
    frontHalf.add(turnLens);

    // Roof work lights with solid matte-black rear housing
    addBox(frontHalf, 0.16, 0.11, 0.06, lampBackMat, side * 0.42, 2.86, 1.08);
    const wl = new THREE.Mesh(track(new THREE.PlaneGeometry(0.13, 0.08)), headLensMat);
    wl.position.set(side * 0.42, 2.86, 1.115);
    frontHalf.add(wl);

    // Rear taillight + turn cluster mounted flush ON the outer surface of the sloped rear fender
    const tailGroup = new THREE.Group();
    tailGroup.position.set(side * 0.72, 1.30, -2.285);
    tailGroup.rotation.x = 0.55;
    rearHalf.add(tailGroup);
    addBox(tailGroup, 0.26, 0.09, 0.055, lampBackMat, 0, 0, -0.022);
    addBox(tailGroup, 0.13, 0.065, 0.014, tailRedMat, -side * 0.04, 0, -0.052);
    addBox(tailGroup, 0.085, 0.065, 0.014, amberMat, side * 0.075, 0, -0.052);
  }

  // Rotating amber roof beacon seated flush onto the cab roof with black base
  const beaconBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.12, 0.05, 16)), lampBackMat);
  beaconBase.position.set(0, 3.11, 0.65);
  frontHalf.add(beaconBase);
  const beaconMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.10, 0.18, 14)), beaconMat);
  beaconMesh.position.set(0, 3.21, 0.65);
  frontHalf.add(beaconMesh);

  // Detailed rear 3-point hydraulic hitch & trailer clevis drawbar on rearHalf
  for (const side of [-1, 1] as const) {
    // Lower draft arms
    addBox(rearHalf, 0.08, 0.10, 0.68, darkMetal, side * 0.44, 0.78, -2.22);
    // Vertical lift rods
    addBox(rearHalf, 0.05, 0.52, 0.05, darkMetal, side * 0.44, 1.06, -2.24);
  }
  // Central upper top-link turnbuckle
  const topLink = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 10)).rotateX(Math.PI / 2),
    darkMetal,
  );
  topLink.position.set(0, 1.24, -2.28);
  rearHalf.add(topLink);
  // Heavy transverse drawbar crossbeam
  addBox(rearHalf, 1.04, 0.09, 0.12, darkMetal, 0, 0.78, -2.48);
  // Central steel clevis tow jaw (upper & lower plates + vertical hitch tow pin)
  addBox(rearHalf, 0.18, 0.035, 0.22, darkMetal, 0, 0.83, -2.58);
  addBox(rearHalf, 0.18, 0.035, 0.22, darkMetal, 0, 0.73, -2.58);
  const towPin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 10)), darkMetal);
  towPin.position.set(0, 0.79, -2.62);
  rearHalf.add(towPin);

  // Wheel spinning groups (2 front on frontHalf, 2 rear on rearHalf)
  const wheels: THREE.Group[] = [];
  const wheelConfigs: Array<{ parent: THREE.Group; x: number; z: number; mirror: boolean }> = [
    { parent: frontHalf, x: TRACK_HALF, z: FRONT_AXLE_Z, mirror: false },
    { parent: frontHalf, x: -TRACK_HALF, z: FRONT_AXLE_Z, mirror: true },
    { parent: rearHalf, x: TRACK_HALF, z: REAR_AXLE_Z, mirror: false },
    { parent: rearHalf, x: -TRACK_HALF, z: REAR_AXLE_Z, mirror: true },
  ];
  for (const wc of wheelConfigs) {
    const wg = new THREE.Group();
    wg.position.set(wc.x, WHEEL_RADIUS, wc.z);
    if (wc.mirror) wg.scale.x = -1;
    wc.parent.add(wg);
    wheels.push(wg);
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 52, Math.PI / 5.2, 0.54, 1.35);
      spot.position.set(side * 0.58, 1.56, 3.42);
      spot.target.position.set(side * 0.65, 0.1, 20);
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
  void loadT150KTemplate()
    .then(({ parts }) => {
      if (disposed) return;

      const addPart = (name: string, parent: THREE.Object3D, mat: THREE.Material, zOffset = 0) => {
        const g = parts[name];
        if (!g) return;
        const m = new THREE.Mesh(g, mat);
        m.name = name;
        if (zOffset !== 0) m.position.z = zOffset;
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
      };

      addPart('T150K_FrontBody_Paint', frontHalf, paintMaterial);
      addPart('T150K_FrontChassis_Dark', frontHalf, darkMetal);
      addPart('T150K_Cab_Paint', frontHalf, paintMaterial);
      addPart('T150K_CabRoof_White', frontHalf, roofWhiteMat);
      addPart('T150K_DoorLeft', doorLeftPivot, paintMaterial);
      addPart('T150K_DoorRight', doorRightPivot, paintMaterial, -RIGHT_DOOR_Z_SHIFT);
      addPart('T150K_RearFrame_Dark', rearHalf, darkMetal);
      addPart('T150K_RearFenders_Paint', rearHalf, paintMaterial);

      const tireGeo = parts['T150K_WheelTire'];
      const rimGeo = parts['T150K_WheelRim'];
      for (const wg of wheels) {
        if (tireGeo) {
          const tm = new THREE.Mesh(tireGeo, rubberMat);
          tm.castShadow = true;
          tm.receiveShadow = true;
          wg.add(tm);
        }
        if (rimGeo) {
          const rm = new THREE.Mesh(rimGeo, rimCreamMat);
          // Recess cream rim cleanly inside tire sidewall (tire X=[-0.278,0.278], rim X=[-0.341,0.409])
          rm.scale.set(0.64, 0.96, 0.96);
          rm.position.x = -0.02;
          rm.castShadow = true;
          rm.receiveShadow = true;
          wg.add(rm);
        }
      }
    })
    .catch((err) => {
      console.warn('[T-150K] Failed to load T150K_Optimized.glb:', err);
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
export function preloadT150KGlb(): Promise<unknown> {
  return loadT150KTemplate().catch(() => {});
}
