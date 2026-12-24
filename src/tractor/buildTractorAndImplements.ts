import * as THREE from 'three';
import { T25_SPECS } from '../game/config';
import type { CargoType } from '../game/types';
import { getPaintPreset } from '../niva/config';
import type { NivaMaterials } from '../niva/materials';
import { buildTractorT25FromGlb } from './loadTractorT25Glb';

export interface TractorT25Rig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  frontPivotL: THREE.Group;
  frontPivotR: THREE.Group;
  frontWheelL: THREE.Group;
  frontWheelR: THREE.Group;
  rearWheelL: THREE.Group;
  rearWheelR: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  hoodPivot: THREE.Group;
  blowerGroup: THREE.Group;
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  setPaintHex: (hex: string) => void;
  setLightingState: (headlightsOn: boolean, blinkOn: boolean) => void;
  dispose: () => void;
}

export interface Trailer2Pts4Rig {
  root: THREE.Group;
  wheels: THREE.Group[];
  dumpPivot: THREE.Group;
  rightBoardPivot: THREE.Group;
  hydPiston: THREE.Mesh;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  cargoGrainMesh: THREE.Mesh;
  cargoHayGroup: THREE.Group;
  cargoSunflowerGroup: THREE.Group;
  setCargo: (cargo: CargoType, fillPct?: number) => void;
  setDumpProgress: (progress01: number) => void;
  dispose: () => void;
}

export interface SeederSz36Rig {
  root: THREE.Group;
  wheels: THREE.Group[];
  lidPivot: THREE.Group;
  discBarPivot: THREE.Group;
  hydPiston: THREE.Mesh;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  grainMesh: THREE.Mesh;
  setLidProgress: (open01: number) => void;
  setDropProgress: (lowered01: number) => void;
  dispose: () => void;
}

function makeHelper(disposables: { dispose: () => void }[]) {
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addBeam = (
    parent: THREE.Object3D,
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    w: number,
    d: number,
    mat: THREE.Material,
  ) => {
    const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
    const geo = track(new THREE.BoxGeometry(w, v1.distanceTo(v2), d));
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(v1).add(v2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const createQuadGeo = (
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    p3: readonly [number, number, number],
  ) => {
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
          p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2],
        ]),
        3,
      ),
    );
    geo.computeVertexNormals();
    return geo;
  };

  const addWindowWithGasket = (
    parent: THREE.Object3D,
    b0: readonly [number, number, number],
    b1: readonly [number, number, number],
    t1: readonly [number, number, number],
    t0: readonly [number, number, number],
    gasketMat: THREE.Material,
    glassMat: THREE.Material,
  ) => {
    const inset = 0.015;
    const lerp3 = (
      a: readonly [number, number, number],
      b: readonly [number, number, number],
      t: number,
    ): [number, number, number] => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
    const c: [number, number, number] = [
      (b0[0] + b1[0] + t1[0] + t0[0]) / 4,
      (b0[1] + b1[1] + t1[1] + t0[1]) / 4,
      (b0[2] + b1[2] + t1[2] + t0[2]) / 4,
    ];
    const gB0 = lerp3(b0, c, inset);
    const gB1 = lerp3(b1, c, inset);
    const gT1 = lerp3(t1, c, inset);
    const gT0 = lerp3(t0, c, inset);
    addBeam(parent, gB0, gB1, 0.016, 0.016, gasketMat);
    addBeam(parent, gB1, gT1, 0.016, 0.016, gasketMat);
    addBeam(parent, gT1, gT0, 0.016, 0.016, gasketMat);
    addBeam(parent, gT0, gB0, 0.016, 0.016, gasketMat);
    const glassMesh = new THREE.Mesh(createQuadGeo(gB0, gB1, gT1, gT0), glassMat);
    glassMesh.renderOrder = 2;
    parent.add(glassMesh);
  };

  return { track, addMesh, addBeam, addWindowWithGasket };
}

/**
 * Compact T-25A front-style wheel (outerR = 0.37, rimR = 0.205, width = 0.175,
 * cream dished Lathe rim, 5 lug bolts, 3-rib tire) shared between T-25A front axle and 2PTS-4 trailer!
 */
function buildT25CompactFrontWheel(
  track: <T extends { dispose: () => void }>(d: T) => T,
  addMesh: (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x?: number,
    y?: number,
    z?: number,
    rx?: number,
    ry?: number,
    rz?: number,
  ) => THREE.Mesh,
  mats: NivaMaterials,
  rimMat: THREE.Material,
  hubMat: THREE.Material,
  capMat: THREE.Material,
  boltMat: THREE.Material,
  side: 1 | -1,
): THREE.Group {
  const wheel = new THREE.Group();
  const outerR = T25_SPECS.frontWheelRadius; // 0.37
  const rimR = 0.205;
  const width = 0.175;
  const tirePts = [
    new THREE.Vector2(rimR - 0.008, -width * 0.42),
    new THREE.Vector2(rimR + 0.048, -width * 0.48),
    new THREE.Vector2(outerR - 0.028, -width * 0.46),
    new THREE.Vector2(outerR - 0.012, -width * 0.33),
    new THREE.Vector2(outerR - 0.012, width * 0.33),
    new THREE.Vector2(outerR - 0.028, width * 0.46),
    new THREE.Vector2(rimR + 0.048, width * 0.48),
    new THREE.Vector2(rimR - 0.008, width * 0.42),
  ];
  const carcassGeo = track(new THREE.LatheGeometry(tirePts, 32));
  carcassGeo.rotateZ(Math.PI / 2);
  addMesh(wheel, carcassGeo, mats.tireSidewallRubber);

  for (const [offsetX, idx] of [[-0.044, 0], [0, 1], [0.044, 2]] as const) {
    const ribGeo = track(
      new THREE.TorusGeometry(outerR - 0.007, idx === 1 ? 0.013 : 0.01, 8, 32),
    );
    ribGeo.rotateY(Math.PI / 2);
    addMesh(wheel, ribGeo, mats.rubberTrim, offsetX, 0, 0);
  }

  const halfFW = width * 0.44;
  const frontRimProfile = [
    new THREE.Vector2(0.055, -0.018),
    new THREE.Vector2(0.105, -0.018),
    new THREE.Vector2(0.148, -0.062),
    new THREE.Vector2(rimR - 0.012, -0.062),
    new THREE.Vector2(rimR - 0.012, -halfFW),
    new THREE.Vector2(rimR + 0.012, -halfFW),
    new THREE.Vector2(rimR + 0.012, -halfFW + 0.016),
    new THREE.Vector2(rimR - 0.002, -halfFW + 0.016),
    new THREE.Vector2(rimR - 0.002, halfFW - 0.016),
    new THREE.Vector2(rimR + 0.012, halfFW - 0.016),
    new THREE.Vector2(rimR + 0.012, halfFW),
    new THREE.Vector2(rimR - 0.012, halfFW),
    new THREE.Vector2(rimR - 0.012, -0.042),
    new THREE.Vector2(0.155, -0.042),
    new THREE.Vector2(0.115, 0.005),
    new THREE.Vector2(0.055, 0.005),
    new THREE.Vector2(0.055, -0.018),
  ];
  const fullFrontRimGeo = track(new THREE.LatheGeometry(frontRimProfile, 28));
  fullFrontRimGeo.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  addMesh(wheel, fullFrontRimGeo, rimMat);

  const hubGeo = track(new THREE.CylinderGeometry(0.076, 0.082, 0.075, 16)).rotateZ(Math.PI / 2);
  addMesh(wheel, hubGeo, hubMat, side * 0.02, 0, 0);
  const capGeo = track(new THREE.CylinderGeometry(0.034, 0.04, 0.095, 14)).rotateZ(Math.PI / 2);
  addMesh(wheel, capGeo, capMat, side * 0.04, 0, 0);
  const fBoltGeo = track(new THREE.CylinderGeometry(0.008, 0.009, 0.024, 6)).rotateZ(Math.PI / 2);
  for (let b = 0; b < 5; b++) {
    const ba = (b / 5) * Math.PI * 2;
    addMesh(wheel, fBoltGeo, boltMat, side * 0.052, Math.cos(ba) * 0.062, Math.sin(ba) * 0.062);
  }
  return wheel;
}

/**
 * Tractor T-25A ("Володимирець") loaded from `public/models/T25_Molodetske_Final.glb`
 * with hinged cab doors, working lights, and dynamic paint recoloring.
 */
export function buildTractorT25(
  mats: NivaMaterials,
  opts?: { paintHex?: string; includeHeadlightSpots?: boolean },
): TractorT25Rig {
  return buildTractorT25FromGlb(mats, opts);
}

/**
 * Detailed procedural 3D Dump Trailer 2ПТС-4 (right-side dumping + dynamic cargo).
 */
export function buildTrailer2Pts4(
  mats: NivaMaterials,
  opts?: { paintHex?: string },
): Trailer2Pts4Rig {
  const disposables: { dispose: () => void }[] = [];
  const { track, addMesh, addBeam } = makeHelper(disposables);

  const root = new THREE.Group();
  root.name = 'Trailer_2PTS4';

  const bodyPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(opts?.paintHex ?? getPaintPreset('taiga').hex),
      roughness: 0.44,
      metalness: 0.22,
      clearcoat: 0.4,
    }),
  );
  const matDarkMetal = mats.chassisSteel;
  const matCastIron = mats.engineBlock;
  const matChrome = mats.chrome;
  const matRedOrange = track(new THREE.MeshStandardMaterial({ color: 0xd1421f, roughness: 0.4 }));
  const matTailRed = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25 }));
  const matTailAmber = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25 }));

  const Z_FRONT = -0.85;
  const Z_REAR = -3.85;
  const Z_MID = -2.35;
  const AXLE_F = -1.40;
  const AXLE_R = -3.30;

  addMesh(root, track(new THREE.BoxGeometry(0.08, 0.11, 3.00)), matDarkMetal, -0.44, 0.62, Z_MID);
  addMesh(root, track(new THREE.BoxGeometry(0.08, 0.11, 3.00)), matDarkMetal, 0.44, 0.62, Z_MID);
  addMesh(root, track(new THREE.BoxGeometry(0.96, 0.08, 0.09)), matDarkMetal, 0, 0.62, Z_FRONT + 0.05);
  addMesh(root, track(new THREE.BoxGeometry(0.96, 0.08, 0.09)), matDarkMetal, 0, 0.62, Z_REAR + 0.05);
  addMesh(root, track(new THREE.BoxGeometry(0.96, 0.08, 0.12)), matDarkMetal, 0, 0.60, Z_MID);

  // Drawbar A-frame + hitch ring at (0, 0.42, 0)
  addMesh(root, track(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 16)), matCastIron, 0, 0.53, AXLE_F);
  addBeam(root, [0.36, 0.48, AXLE_F], [0, 0.42, 0], 0.06, 0.06, matDarkMetal);
  addBeam(root, [-0.36, 0.48, AXLE_F], [0, 0.42, 0], 0.06, 0.06, matDarkMetal);
  addMesh(root, track(new THREE.TorusGeometry(0.045, 0.014, 8, 16)), matCastIron, 0, 0.42, 0, Math.PI / 2, 0, 0);

  for (const az of [AXLE_F, AXLE_R]) {
    addMesh(root, track(new THREE.CylinderGeometry(0.042, 0.042, 1.68, 12)).rotateZ(Math.PI / 2), matDarkMetal, 0, 0.37, az);
    addMesh(root, track(new THREE.BoxGeometry(0.09, 0.18, 0.22)), matCastIron, -0.44, 0.48, az);
    addMesh(root, track(new THREE.BoxGeometry(0.09, 0.18, 0.22)), matCastIron, 0.44, 0.48, az);
  }

  const matCream = track(
    new THREE.MeshStandardMaterial({ color: 0xf0eadb, roughness: 0.3, metalness: 0.12 }),
  );
  const wheels: THREE.Group[] = [];
  for (const [wx, wz, side] of [
    [-0.82, AXLE_F, -1],
    [0.82, AXLE_F, 1],
    [-0.82, AXLE_R, -1],
    [0.82, AXLE_R, 1],
  ] as const) {
    const tw = buildT25CompactFrontWheel(
      track,
      addMesh,
      mats,
      matCream,
      bodyPaintMat,
      matRedOrange,
      matCastIron,
      side,
    );
    tw.position.set(wx, T25_SPECS.frontWheelRadius, wz);
    root.add(tw);
    wheels.push(tw);
  }

  addMesh(root, track(new THREE.BoxGeometry(1.64, 0.08, 0.06)), matDarkMetal, 0, 0.56, Z_REAR - 0.02);
  for (const side of [-1, 1] as const) {
    addMesh(root, track(new THREE.BoxGeometry(0.28, 0.075, 0.05)), matDarkMetal, side * 0.64, 0.56, Z_REAR - 0.05);
    addMesh(root, track(new THREE.BoxGeometry(0.08, 0.055, 0.015)), matTailRed, side * 0.56, 0.56, Z_REAR - 0.08);
    addMesh(root, track(new THREE.BoxGeometry(0.08, 0.055, 0.015)), matTailAmber, side * 0.72, 0.56, Z_REAR - 0.08);
  }

  const trailerHydGroup = new THREE.Group();
  trailerHydGroup.position.set(0, 0.58, Z_MID);
  addMesh(trailerHydGroup, track(new THREE.CylinderGeometry(0.055, 0.062, 0.22, 12)).rotateZ(Math.PI / 2), matCastIron, 0, 0.04, 0);
  const hydPiston = addMesh(trailerHydGroup, track(new THREE.CylinderGeometry(0.036, 0.040, 0.26, 12)).rotateZ(Math.PI / 2), matChrome, 0.06, 0.04, 0);
  root.add(trailerHydGroup);

  const dumpPivot = new THREE.Group();
  dumpPivot.position.set(-0.46, 0.76, Z_MID);
  root.add(dumpPivot);

  for (const hz of [-1.0, 0, 1.0]) {
    addMesh(root, track(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 10)).rotateX(Math.PI / 2), matRedOrange, -0.46, 0.74, Z_MID + hz);
  }

  addMesh(dumpPivot, track(new THREE.BoxGeometry(1.82, 0.08, 3.04)), matDarkMetal, 0.46, 0.04, 0);
  addMesh(dumpPivot, track(new THREE.BoxGeometry(1.82, 0.62, 0.055)), bodyPaintMat, 0.46, 0.39, 1.49);
  addMesh(dumpPivot, track(new THREE.BoxGeometry(1.82, 0.62, 0.055)), bodyPaintMat, 0.46, 0.39, -1.49);
  addMesh(dumpPivot, track(new THREE.BoxGeometry(0.055, 0.62, 2.98)), bodyPaintMat, 1.34, 0.39, 0);
  for (const rz of [-1.1, 0, 1.1]) {
    addMesh(dumpPivot, track(new THREE.BoxGeometry(0.03, 0.62, 0.05)), matDarkMetal, 1.375, 0.39, rz);
  }

  const rightBoardPivot = new THREE.Group();
  rightBoardPivot.position.set(-0.42, 0.70, 0);
  addMesh(rightBoardPivot, track(new THREE.BoxGeometry(0.055, 0.62, 2.98)), bodyPaintMat, 0, -0.31, 0);
  for (const rz of [-1.1, 0, 1.1]) {
    addMesh(rightBoardPivot, track(new THREE.BoxGeometry(0.03, 0.62, 0.05)), matDarkMetal, -0.035, -0.31, rz);
  }
  dumpPivot.add(rightBoardPivot);

  // Dynamic Cargo inside 2PTS-4 Bed
  const cargoGrainMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.66, 0.44, 2.84)),
    mats.grainGold,
  );
  cargoGrainMesh.position.set(0.46, 0.32, 0);
  cargoGrainMesh.visible = false;
  dumpPivot.add(cargoGrainMesh);

  const cargoHayGroup = new THREE.Group();
  cargoHayGroup.visible = false;
  const hayMat = track(new THREE.MeshStandardMaterial({ color: 0xd9ad3c, roughness: 0.94 }));
  const baleGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.76, 12)).rotateZ(Math.PI / 2);
  for (const [bx, bz] of [
    [0.08, 0.82],
    [0.84, 0.82],
    [0.08, -0.05],
    [0.84, -0.05],
    [0.08, -0.92],
    [0.84, -0.92],
  ]) {
    const bale = new THREE.Mesh(baleGeo, hayMat);
    bale.position.set(bx, 0.48, bz);
    bale.castShadow = true;
    cargoHayGroup.add(bale);
  }
  dumpPivot.add(cargoHayGroup);

  const cargoSunflowerGroup = new THREE.Group();
  cargoSunflowerGroup.visible = false;
  const sfMat = track(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.92 }));
  const sfMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.66, 0.46, 2.84)), sfMat);
  sfMesh.position.set(0.46, 0.33, 0);
  cargoSunflowerGroup.add(sfMesh);
  dumpPivot.add(cargoSunflowerGroup);

  return {
    root,
    wheels,
    dumpPivot,
    rightBoardPivot,
    hydPiston,
    bodyPaintMat,
    cargoGrainMesh,
    cargoHayGroup,
    cargoSunflowerGroup,
    setCargo: (cargo: CargoType, fillPct = 100) => {
      const f = Math.max(0.14, Math.min(1, fillPct / 100));
      cargoGrainMesh.visible = cargo === 'grain';
      cargoGrainMesh.scale.y = f;
      cargoHayGroup.visible = cargo === 'hay';
      cargoSunflowerGroup.visible = cargo === 'sunflower';
      cargoSunflowerGroup.scale.y = f;
    },
    setDumpProgress: (p: number) => {
      const clamped = Math.max(0, Math.min(1, p));
      dumpPivot.rotation.z = clamped * 0.62;
      rightBoardPivot.rotation.z = -clamped * 0.88;
      hydPiston.position.y = 0.04 + clamped * 0.34;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Detailed procedural 3D Grain Seeder СЗ-3.6 (hydraulic disc drop [V] & hopper lid [N]).
 */
export function buildSeederSz36(
  mats: NivaMaterials,
  opts?: { paintHex?: string },
): SeederSz36Rig {
  const disposables: { dispose: () => void }[] = [];
  const { track, addMesh, addBeam } = makeHelper(disposables);

  const root = new THREE.Group();
  root.name = 'Seeder_SZ36';

  const bodyPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(opts?.paintHex ?? '#6B4423'),
      roughness: 0.48,
      metalness: 0.22,
      clearcoat: 0.35,
    }),
  );
  const matBrownDark = track(
    new THREE.MeshStandardMaterial({ color: 0x4a2e16, roughness: 0.56, metalness: 0.28 }),
  );
  const matDarkMetal = mats.chassisSteel;
  const matCastIron = mats.engineBlock;
  const matChrome = mats.chrome;

  addMesh(root, track(new THREE.BoxGeometry(2.70, 0.09, 0.12)), matBrownDark, 0, 0.62, -1.35);
  addMesh(root, track(new THREE.CylinderGeometry(0.045, 0.045, 3.04, 12)).rotateZ(Math.PI / 2), matDarkMetal, 0, 0.54, -1.35);

  addBeam(root, [0.55, 0.62, -1.30], [0, 0.42, 0], 0.06, 0.06, matBrownDark);
  addBeam(root, [-0.55, 0.62, -1.30], [0, 0.42, 0], 0.06, 0.06, matBrownDark);
  addMesh(root, track(new THREE.TorusGeometry(0.045, 0.014, 8, 16)), matCastIron, 0, 0.42, 0, Math.PI / 2, 0, 0);

  const wheels: THREE.Group[] = [];
  const createSeederWheel = (side: 1 | -1) => {
    const w = new THREE.Group();
    const outerR = 0.54;
    const rimR = 0.30;
    const width = 0.24;
    const tirePts = [
      new THREE.Vector2(rimR - 0.01, -width * 0.44),
      new THREE.Vector2(rimR + 0.065, -width * 0.50),
      new THREE.Vector2(outerR - 0.04, -width * 0.48),
      new THREE.Vector2(outerR - 0.012, -width * 0.35),
      new THREE.Vector2(outerR - 0.012, width * 0.35),
      new THREE.Vector2(outerR - 0.04, width * 0.48),
      new THREE.Vector2(rimR + 0.065, width * 0.50),
      new THREE.Vector2(rimR - 0.01, width * 0.44),
    ];
    const cGeo = track(new THREE.LatheGeometry(tirePts, 28));
    cGeo.rotateZ(Math.PI / 2);
    addMesh(w, cGeo, mats.tireSidewallRubber);

    const lugGeo = track(new THREE.BoxGeometry(0.11, 0.032, 0.038));
    for (let i = 0; i < 14; i++) {
      const a1 = (i / 14) * Math.PI * 2;
      const a2 = a1 + Math.PI / 14;
      const rLug = outerR - 0.009;
      addMesh(w, lugGeo, mats.rubberTrim, -0.05, Math.cos(a1) * rLug, Math.sin(a1) * rLug, -a1, 0.46, 0);
      addMesh(w, lugGeo, mats.rubberTrim, 0.05, Math.cos(a2) * rLug, Math.sin(a2) * rLug, -a2, -0.46, 0);
    }

    const rimGeo = track(new THREE.CylinderGeometry(rimR, rimR, width * 0.72, 22)).rotateZ(Math.PI / 2);
    addMesh(w, rimGeo, bodyPaintMat);
    const hubG = track(new THREE.CylinderGeometry(0.09, 0.10, 0.10, 14)).rotateZ(Math.PI / 2);
    addMesh(w, hubG, matBrownDark, side * 0.03, 0, 0);
    const sBoltGeo = track(new THREE.CylinderGeometry(0.011, 0.012, 0.14, 6)).rotateZ(Math.PI / 2);
    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2;
      addMesh(w, sBoltGeo, matChrome, side * 0.03, Math.cos(ba) * 0.16, Math.sin(ba) * 0.16);
    }
    return w;
  };
  for (const [wx, side] of [
    [-1.50, -1],
    [1.50, 1],
  ] as const) {
    const sw = createSeederWheel(side);
    sw.position.set(wx, 0.54, -1.35);
    root.add(sw);
    wheels.push(sw);
  }

  // Grain Hopper Box & Golden Wheat inside
  addMesh(root, track(new THREE.BoxGeometry(2.56, 0.06, 0.72)), matBrownDark, 0, 0.69, -1.35);
  addMesh(root, track(new THREE.BoxGeometry(2.56, 0.52, 0.05)), bodyPaintMat, 0, 0.96, -1.01);
  addMesh(root, track(new THREE.BoxGeometry(2.56, 0.52, 0.05)), bodyPaintMat, 0, 0.96, -1.69);
  addMesh(root, track(new THREE.BoxGeometry(0.05, 0.52, 0.68)), bodyPaintMat, -1.255, 0.96, -1.35);
  addMesh(root, track(new THREE.BoxGeometry(0.05, 0.52, 0.68)), bodyPaintMat, 1.255, 0.96, -1.35);
  const grainMesh = addMesh(root, track(new THREE.BoxGeometry(2.44, 0.34, 0.60)), mats.grainGold, 0, 0.88, -1.35);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 1.23, -1.01);
  addMesh(lidPivot, track(new THREE.BoxGeometry(2.60, 0.045, 0.74)), bodyPaintMat, 0, 0.02, -0.35);
  addMesh(lidPivot, track(new THREE.BoxGeometry(0.32, 0.035, 0.06)), matDarkMetal, 0, 0.055, -0.68);
  root.add(lidPivot);

  // Rear Platform & Handrails
  addMesh(root, track(new THREE.BoxGeometry(2.50, 0.04, 0.30)), matDarkMetal, 0, 0.50, -1.86);
  addBeam(root, [-1.20, 0.52, -1.98], [-1.20, 0.96, -1.98], 0.03, 0.03, matBrownDark);
  addBeam(root, [1.20, 0.52, -1.98], [1.20, 0.96, -1.98], 0.03, 0.03, matBrownDark);
  addBeam(root, [-1.20, 0.96, -1.98], [1.20, 0.96, -1.98], 0.03, 0.03, matBrownDark);

  // Hydraulic Ram + Lowerable Disc Furrow Openers
  addMesh(root, track(new THREE.BoxGeometry(0.14, 0.28, 0.14)), matBrownDark, 0, 0.78, -0.88);
  addMesh(root, track(new THREE.CylinderGeometry(0.048, 0.052, 0.32, 12)), matCastIron, 0, 0.72, -0.82, 0.35, 0, 0);
  const hydPiston = addMesh(root, track(new THREE.CylinderGeometry(0.028, 0.030, 0.30, 10)), matChrome, 0, 0.58, -0.90, 0.35, 0, 0);

  const discBarPivot = new THREE.Group();
  discBarPivot.position.set(0, 0.36, -1.35);
  addMesh(discBarPivot, track(new THREE.BoxGeometry(2.52, 0.06, 0.06)), matBrownDark, 0, 0.08, 0);
  for (let d = -4; d <= 4; d++) {
    const dx = d * 0.28;
    addBeam(discBarPivot, [dx, 0.34, 0], [dx, 0.05, -0.05], 0.025, 0.025, matDarkMetal);
    const dg = track(new THREE.CylinderGeometry(0.17, 0.17, 0.022, 14)).rotateZ(Math.PI / 2);
    addMesh(discBarPivot, dg, matCastIron, dx, -0.06, -0.06);
  }
  root.add(discBarPivot);

  return {
    root,
    wheels,
    lidPivot,
    discBarPivot,
    hydPiston,
    bodyPaintMat,
    grainMesh,
    setLidProgress: (open01: number) => {
      const clamped = Math.max(0, Math.min(1, open01));
      lidPivot.rotation.x = clamped * 1.15;
    },
    setDropProgress: (lowered01: number) => {
      const clamped = Math.max(0, Math.min(1, lowered01));
      discBarPivot.position.y = 0.36 - clamped * 0.20;
      hydPiston.position.y = 0.58 - clamped * 0.14;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
