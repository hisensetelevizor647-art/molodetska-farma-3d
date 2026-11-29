import * as THREE from 'three';
import { T25_SPECS } from '../game/config';
import type { CargoType } from '../game/types';
import { getPaintPreset } from '../niva/config';
import type { NivaMaterials } from '../niva/materials';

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
  hoodPivot: THREE.Group;
  blowerGroup: THREE.Group;
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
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
 * Detailed procedural 3D Tractor T-25A ("Володимирець") extracted from user artifact.
 */
export function buildTractorT25(
  mats: NivaMaterials,
  opts?: { paintHex?: string; includeHeadlightSpots?: boolean },
): TractorT25Rig {
  const disposables: { dispose: () => void }[] = [];
  const { track, addMesh, addBeam, addWindowWithGasket } = makeHelper(disposables);
  const rearRoofWorkLights: THREE.SpotLight[] = [];

  const root = new THREE.Group();
  root.name = 'Tractor_T25A';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const defaultHex = opts?.paintHex ?? '#D1421F';
  const bodyPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(defaultHex),
      roughness: 0.34,
      metalness: 0.2,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    }),
  );
  const matRedDark = track(
    new THREE.MeshStandardMaterial({ color: 0xa63116, roughness: 0.44, metalness: 0.28 }),
  );
  const matCream = track(
    new THREE.MeshStandardMaterial({ color: 0xf0eadb, roughness: 0.3, metalness: 0.12 }),
  );
  const matDarkMetal = mats.chassisSteel;
  const matCastIron = mats.engineBlock;
  const matExhaust = mats.exhaustManifoldIron;
  const matChrome = mats.chrome;
  const matCopper = mats.copperWire;
  const matSeat = mats.seatMaterial;
  const matGreen = track(
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45, metalness: 0.25 }),
  );
  const matBrown = track(
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.48, metalness: 0.22 }),
  );
  const matHeadlightLens = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      emissive: 0xffe9b0,
      emissiveIntensity: 0.08,
      roughness: 0.1,
    }),
  );
  const matTailRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.08,
      roughness: 0.25,
    }),
  );
  const matWhiteMarker = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.3,
      roughness: 0.15,
    }),
  );
  const matTailAmber = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff7b00,
      emissiveIntensity: 0.08,
      roughness: 0.25,
    }),
  );

  const REAR_AXLE_Z = T25_SPECS.rearAxleZ; // -0.70
  const REAR_WHEEL_R = T25_SPECS.rearWheelRadius; // 0.59
  const REAR_WHEEL_X = 0.74;
  const FRONT_AXLE_Z = T25_SPECS.frontAxleZ; // 1.12
  const FRONT_WHEEL_R = T25_SPECS.frontWheelRadius; // 0.37
  const FRONT_WHEEL_X = 0.68;
  const CAB_FRONT_Z = 0.22;
  const CAB_REAR_Z = -0.80;
  const CAB_FLOOR_Y = 0.89;
  const CAB_SILL_Y = 1.34;
  const CAB_ROOF_Y = 2.32;
  const CAB_HALF_W_BOT = 0.52;
  const CAB_HALF_W_TOP = 0.48;
  const HOOD_REAR_Z = 0.23;

  // 1. Rear & Front Wheels
  const createRearWheel = (side: 1 | -1) => {
    const wheel = new THREE.Group();
    const outerR = REAR_WHEEL_R;
    const rimR = 0.335;
    const width = 0.28;

    const tirePts = [
      new THREE.Vector2(rimR - 0.01, -width * 0.44),
      new THREE.Vector2(rimR + 0.075, -width * 0.50),
      new THREE.Vector2(outerR - 0.045, -width * 0.48),
      new THREE.Vector2(outerR - 0.012, -width * 0.35),
      new THREE.Vector2(outerR - 0.012, width * 0.35),
      new THREE.Vector2(outerR - 0.045, width * 0.48),
      new THREE.Vector2(rimR + 0.075, width * 0.50),
      new THREE.Vector2(rimR - 0.01, width * 0.44),
    ];
    const carcassGeo = track(new THREE.LatheGeometry(tirePts, 36));
    carcassGeo.rotateZ(Math.PI / 2);
    addMesh(wheel, carcassGeo, mats.tireSidewallRubber);

    const lugCount = 16;
    const lugGeo = track(new THREE.BoxGeometry(0.13, 0.034, 0.042));
    for (let i = 0; i < lugCount; i++) {
      const a1 = (i / lugCount) * Math.PI * 2;
      const a2 = a1 + Math.PI / lugCount;
      const rLug = outerR - 0.01;
      addMesh(wheel, lugGeo, mats.rubberTrim, -0.06, Math.cos(a1) * rLug, Math.sin(a1) * rLug, -a1, 0.46, 0);
      addMesh(wheel, lugGeo, mats.rubberTrim, 0.06, Math.cos(a2) * rLug, Math.sin(a2) * rLug, -a2, -0.46, 0);
    }

    const halfW = width * 0.45;
    const rimProfile = [
      new THREE.Vector2(0.085, -0.025),
      new THREE.Vector2(0.175, -0.025),
      new THREE.Vector2(0.24, -0.09),
      new THREE.Vector2(rimR - 0.015, -0.09),
      new THREE.Vector2(rimR - 0.015, -halfW),
      new THREE.Vector2(rimR + 0.016, -halfW),
      new THREE.Vector2(rimR + 0.016, -halfW + 0.022),
      new THREE.Vector2(rimR - 0.002, -halfW + 0.022),
      new THREE.Vector2(rimR - 0.002, halfW - 0.022),
      new THREE.Vector2(rimR + 0.016, halfW - 0.022),
      new THREE.Vector2(rimR + 0.016, halfW),
      new THREE.Vector2(rimR - 0.015, halfW),
      new THREE.Vector2(rimR - 0.015, -0.062),
      new THREE.Vector2(0.245, -0.062),
      new THREE.Vector2(0.185, 0.005),
      new THREE.Vector2(0.085, 0.005),
      new THREE.Vector2(0.085, -0.025),
    ];
    const fullRimGeo = track(new THREE.LatheGeometry(rimProfile, 32));
    fullRimGeo.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
    addMesh(wheel, fullRimGeo, matCream);

    const hubGeo = track(new THREE.CylinderGeometry(0.105, 0.115, 0.09, 18)).rotateZ(Math.PI / 2);
    addMesh(wheel, hubGeo, bodyPaintMat, side * 0.03, 0, 0);
    const capGeo = track(new THREE.CylinderGeometry(0.052, 0.06, 0.12, 16)).rotateZ(Math.PI / 2);
    addMesh(wheel, capGeo, matRedDark, side * 0.055, 0, 0);

    const boltGeo = track(new THREE.CylinderGeometry(0.01, 0.01, 0.028, 6)).rotateZ(Math.PI / 2);
    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2;
      addMesh(wheel, boltGeo, matCastIron, side * 0.078, Math.cos(ba) * 0.08, Math.sin(ba) * 0.08);
    }
    return wheel;
  };

  const rearWheelL = createRearWheel(1);
  rearWheelL.position.set(REAR_WHEEL_X, REAR_WHEEL_R, REAR_AXLE_Z);
  tiltGroup.add(rearWheelL);
  const rearWheelR = createRearWheel(-1);
  rearWheelR.position.set(-REAR_WHEEL_X, REAR_WHEEL_R, REAR_AXLE_Z);
  tiltGroup.add(rearWheelR);

  const createFrontWheel = (side: 1 | -1) =>
    buildT25CompactFrontWheel(track, addMesh, mats, matCream, bodyPaintMat, matRedDark, matCastIron, side);

  const frontPivotL = new THREE.Group();
  frontPivotL.position.set(FRONT_WHEEL_X, FRONT_WHEEL_R, FRONT_AXLE_Z);
  const frontWheelL = createFrontWheel(1);
  frontPivotL.add(frontWheelL);
  tiltGroup.add(frontPivotL);

  const frontPivotR = new THREE.Group();
  frontPivotR.position.set(-FRONT_WHEEL_X, FRONT_WHEEL_R, FRONT_AXLE_Z);
  const frontWheelR = createFrontWheel(-1);
  frontPivotR.add(frontWheelR);
  tiltGroup.add(frontPivotR);

  // 2. Chassis, Axles & Triangular Rear Hitch
  const chassis = new THREE.Group();
  tiltGroup.add(chassis);
  addMesh(chassis, track(new THREE.BoxGeometry(0.34, 0.32, 0.90)), bodyPaintMat, 0, 0.61, -0.23);
  addMesh(chassis, track(new THREE.BoxGeometry(0.70, 0.12, 0.12)), matRedDark, 0, 0.83, -0.62);
  addMesh(chassis, track(new THREE.BoxGeometry(0.70, 0.12, 0.12)), matRedDark, 0, 0.83, 0.05);
  addMesh(chassis, track(new THREE.CylinderGeometry(0.17, 0.19, 0.30, 16)), bodyPaintMat, 0, 0.61, 0.37, Math.PI / 2, 0, 0);
  addMesh(chassis, track(new THREE.BoxGeometry(0.055, 0.10, 0.74)), bodyPaintMat, 0.15, 0.55, 0.89);
  addMesh(chassis, track(new THREE.BoxGeometry(0.055, 0.10, 0.74)), bodyPaintMat, -0.15, 0.55, 0.89);
  addMesh(chassis, track(new THREE.BoxGeometry(0.36, 0.18, 0.22)), bodyPaintMat, 0, 0.55, 1.16);
  addMesh(chassis, track(new THREE.CylinderGeometry(0.11, 0.11, 1.12, 16)), bodyPaintMat, 0, REAR_WHEEL_R, REAR_AXLE_Z, 0, 0, Math.PI / 2);
  addMesh(chassis, track(new THREE.CylinderGeometry(0.052, 0.052, 1.56, 14)), matRedDark, 0, REAR_WHEEL_R, REAR_AXLE_Z, 0, 0, Math.PI / 2);
  for (const side of [-1, 1] as const) {
    addMesh(chassis, track(new THREE.BoxGeometry(0.16, 0.24, 0.26)), matRedDark, side * 0.48, 0.55, REAR_AXLE_Z);
    addMesh(chassis, track(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 14)), bodyPaintMat, side * 0.62, REAR_WHEEL_R, REAR_AXLE_Z, 0, 0, Math.PI / 2);
  }

  // Rear 3-Point Triangular Hitch (z = -1.24)
  const hitchGroup = new THREE.Group();
  tiltGroup.add(hitchGroup);
  addMesh(hitchGroup, track(new THREE.BoxGeometry(0.42, 0.18, 0.16)), matRedDark, 0, 0.78, -0.84);
  addMesh(hitchGroup, track(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 12)), matCastIron, 0, 0.86, -0.86, 0, 0, Math.PI / 2);
  for (const side of [-1, 1] as const) {
    addBeam(hitchGroup, [side * 0.26, 0.86, -0.86], [side * 0.28, 0.82, -1.06], 0.04, 0.04, matDarkMetal);
    addBeam(hitchGroup, [side * 0.28, 0.82, -1.06], [side * 0.30, 0.44, -1.14], 0.024, 0.024, matDarkMetal);
  }
  addBeam(hitchGroup, [0.22, 0.50, -0.80], [0.34, 0.42, -1.24], 0.038, 0.052, matDarkMetal);
  addBeam(hitchGroup, [-0.22, 0.50, -0.80], [-0.34, 0.42, -1.24], 0.038, 0.052, matDarkMetal);
  addBeam(hitchGroup, [0, 0.82, -0.90], [0, 0.92, -1.24], 0.032, 0.032, matDarkMetal);
  addBeam(hitchGroup, [-0.34, 0.42, -1.24], [0.34, 0.42, -1.24], 0.055, 0.055, matDarkMetal);
  addBeam(hitchGroup, [-0.34, 0.42, -1.24], [0, 0.92, -1.24], 0.055, 0.055, matDarkMetal);
  addBeam(hitchGroup, [0.34, 0.42, -1.24], [0, 0.92, -1.24], 0.055, 0.055, matDarkMetal);
  addBeam(hitchGroup, [-0.17, 0.66, -1.24], [0.17, 0.66, -1.24], 0.038, 0.038, matDarkMetal);
  addMesh(hitchGroup, track(new THREE.BoxGeometry(0.08, 0.09, 0.07)), matDarkMetal, 0, 0.92, -1.24);
  addMesh(hitchGroup, track(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 10)), matChrome, 0, 0.92, -1.24, 0, 0, Math.PI / 2);

  // Front beam & ballast weight + curved front mudguards
  addMesh(chassis, track(new THREE.BoxGeometry(1.10, 0.075, 0.08)), bodyPaintMat, 0, 0.45, FRONT_AXLE_Z);
  addMesh(chassis, track(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 12)), matCastIron, 0, 0.47, FRONT_AXLE_Z, Math.PI / 2, 0, 0);
  for (const side of [-1, 1] as const) {
    addMesh(chassis, track(new THREE.CylinderGeometry(0.034, 0.034, 0.17, 12)), matRedDark, side * 0.55, 0.40, FRONT_AXLE_Z);
    addMesh(chassis, track(new THREE.CylinderGeometry(0.032, 0.032, 0.20, 12)), matCastIron, side * 0.63, FRONT_WHEEL_R, FRONT_AXLE_Z, 0, 0, Math.PI / 2);
  }
  addMesh(chassis, track(new THREE.BoxGeometry(0.26, 0.26, 0.20)), bodyPaintMat, 0, 0.45, 1.37);
  addMesh(chassis, track(new THREE.CylinderGeometry(0.026, 0.026, 0.38, 12)).rotateZ(Math.PI / 2), bodyPaintMat, 0, 0.53, 1.28);

  // Curved front mudguards mounted onto steering pivots — zero wheel contact & flaring backward!
  const fgInnerR = FRONT_WHEEL_R + 0.065;
  const fgOuterR = fgInnerR + 0.020;
  const fgShape = new THREE.Shape();
  fgShape.absarc(0, 0, fgOuterR, Math.PI * 0.34, Math.PI * 0.82, false);
  fgShape.absarc(0, 0, fgInnerR, Math.PI * 0.82, Math.PI * 0.34, true);
  fgShape.closePath();
  const fgGeo = track(
    new THREE.ExtrudeGeometry(fgShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
      curveSegments: 18,
    }),
  );
  fgGeo.translate(0, 0, -0.09);
  fgGeo.rotateY(-Math.PI / 2);
  addMesh(frontPivotL, fgGeo, bodyPaintMat, 0, 0, 0);
  addMesh(frontPivotR, fgGeo, bodyPaintMat, 0, 0, 0);
  addMesh(frontPivotL, track(new THREE.BoxGeometry(0.035, 0.28, 0.04)), matRedDark, -0.09, FRONT_WHEEL_R * 0.65, -0.08, -0.32, 0, 0);
  addMesh(frontPivotR, track(new THREE.BoxGeometry(0.035, 0.28, 0.04)), matRedDark, 0.09, FRONT_WHEEL_R * 0.65, -0.08, -0.32, 0, 0);

  // 3. Air-cooled 2-cyl Diesel Engine + Fan Blower + V-Belt + Exhaust Stack
  const engineGroup = new THREE.Group();
  tiltGroup.add(engineGroup);
  addMesh(engineGroup, track(new THREE.BoxGeometry(0.26, 0.22, 0.44)), matCastIron, 0, 0.71, 0.78);
  for (const cz of [0.68, 0.88]) {
    addMesh(engineGroup, track(new THREE.CylinderGeometry(0.078, 0.078, 0.22, 14)), matCastIron, 0, 0.93, cz);
    for (let f = 0; f < 5; f++) {
      addMesh(engineGroup, track(new THREE.CylinderGeometry(0.102, 0.102, 0.006, 14)), matCastIron, 0, 0.83 + f * 0.032, cz);
    }
  }

  const blowerGroup = new THREE.Group();
  blowerGroup.position.set(0.18, 0.90, 0.76);
  addMesh(blowerGroup, track(new THREE.CylinderGeometry(0.125, 0.125, 0.18, 18)).rotateX(Math.PI / 2), bodyPaintMat);
  addMesh(blowerGroup, track(new THREE.TorusGeometry(0.096, 0.013, 8, 18)), matRedDark, 0, 0, 0.092);
  for (let b = 0; b < 8; b++) {
    const ba = (b / 8) * Math.PI * 2;
    addMesh(blowerGroup, track(new THREE.BoxGeometry(0.01, 0.078, 0.008)), matRedDark, Math.cos(ba) * 0.05, Math.sin(ba) * 0.05, 0.088, 0, 0, ba);
  }
  engineGroup.add(blowerGroup);

  const beltCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.04, 0.62, 0.98),
      new THREE.Vector3(0.04, 0.62, 0.98),
      new THREE.Vector3(0.20, 0.68, 0.95),
      new THREE.Vector3(0.20, 0.90, 0.88),
      new THREE.Vector3(0.14, 0.92, 0.88),
      new THREE.Vector3(-0.04, 0.71, 0.98),
    ],
    true,
  );
  addMesh(engineGroup, track(new THREE.TubeGeometry(beltCurve, 24, 0.007, 6, true)), mats.rubberTrim);
  addMesh(engineGroup, track(new THREE.BoxGeometry(0.54, 0.28, 0.26)), bodyPaintMat, 0, 0.94, 0.37);
  addMesh(engineGroup, track(new THREE.BoxGeometry(0.26, 0.14, 0.17)), mats.rubberTrim, -0.08, 1.14, 0.37);
  addMesh(engineGroup, track(new THREE.BoxGeometry(0.08, 0.13, 0.14)), matCopper, -0.16, 0.76, 0.76);

  const exhaustGroup = new THREE.Group();
  addMesh(exhaustGroup, track(new THREE.CylinderGeometry(0.026, 0.026, 0.26, 12)), matExhaust, 0.24, 1.09, 0.35);
  addMesh(exhaustGroup, track(new THREE.CylinderGeometry(0.056, 0.056, 0.36, 14)), matExhaust, 0.24, 1.40, 0.35);
  const stackCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 1.58, 0.35),
    new THREE.Vector3(0.24, 1.88, 0.35),
    new THREE.Vector3(0.26, 1.98, 0.41),
    new THREE.Vector3(0.29, 2.02, 0.48),
  ]);
  addMesh(exhaustGroup, track(new THREE.TubeGeometry(stackCurve, 14, 0.026, 10, false)), matExhaust);
  tiltGroup.add(exhaustGroup);

  // 4. Hood, Cream Grille & Headlights
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, 1.30, HOOD_REAR_Z);
  tiltGroup.add(hoodPivot);

  const hoodProfile = new THREE.Shape();
  hoodProfile.moveTo(-0.26, -0.18);
  hoodProfile.lineTo(-0.26, -0.02);
  hoodProfile.quadraticCurveTo(-0.26, 0.03, -0.21, 0.035);
  hoodProfile.lineTo(0.21, 0.035);
  hoodProfile.quadraticCurveTo(0.26, 0.03, 0.26, -0.02);
  hoodProfile.lineTo(0.26, -0.18);
  hoodProfile.lineTo(0.235, -0.18);
  hoodProfile.lineTo(0.235, -0.01);
  hoodProfile.lineTo(-0.235, -0.01);
  hoodProfile.lineTo(-0.235, -0.18);
  hoodProfile.closePath();
  addMesh(
    hoodPivot,
    track(
      new THREE.ExtrudeGeometry(hoodProfile, {
        depth: 0.78,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
      }),
    ),
    bodyPaintMat,
  );
  addMesh(hoodPivot, track(new THREE.BoxGeometry(0.52, 0.60, 0.27)), bodyPaintMat, 0, -0.265, 0.915);
  addMesh(hoodPivot, track(new THREE.BoxGeometry(0.42, 0.50, 0.022)), matCream, 0, -0.265, 1.055);
  addMesh(hoodPivot, track(new THREE.BoxGeometry(0.36, 0.44, 0.010)), matDarkMetal, 0, -0.265, 1.064);
  for (let row = 0; row < 4; row++) {
    for (const col of [-1, 1] as const) {
      addMesh(hoodPivot, track(new THREE.BoxGeometry(0.145, 0.016, 0.014)), matCream, col * 0.088, -0.08 - row * 0.035, 1.068);
    }
  }
  for (let s = 0; s < 7; s++) {
    addMesh(hoodPivot, track(new THREE.BoxGeometry(0.34, 0.015, 0.014)), matCream, 0, -0.24 - s * 0.035, 1.068);
  }
  for (const side of [-1, 1] as const) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.33, -0.43, 0.96);
    addMesh(hlGroup, track(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 18)).rotateX(Math.PI / 2), matDarkMetal);
    addMesh(hlGroup, track(new THREE.CircleGeometry(0.067, 18)), matHeadlightLens, 0, 0, 0.051);
    hoodPivot.add(hlGroup);
  }

  // Twin rectangular headlamps mounted cleanly on the front radiator grille
  for (const side of [-1, 1] as const) {
    addMesh(hoodPivot, track(new THREE.BoxGeometry(0.165, 0.125, 0.045)), matDarkMetal, side * 0.135, -0.255, 1.078);
    addMesh(hoodPivot, track(new THREE.BoxGeometry(0.145, 0.105, 0.025)), matChrome, side * 0.135, -0.255, 1.096);
    addMesh(hoodPivot, track(new THREE.BoxGeometry(0.128, 0.088, 0.016)), matHeadlightLens, side * 0.135, -0.255, 1.108);
  }

  // Sleek dark-tinted exterior glass (automatically turns crystal-clear when inside 1st-person cab!)
  const cabGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16222c,
      roughness: 0.06,
      metalness: 0.16,
      transparent: true,
      opacity: 0.52,
      clearcoat: 0.95,
      clearcoatRoughness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // 5. Cab, Continuous Glazing (Upper + Lower Leg & Door Glass), Solidly Attached Fenders & Interior
  const cab = new THREE.Group();
  tiltGroup.add(cab);
  const DOOR_FRONT_Z = -0.26;
  // Cab floor pan & lower perimeter sills
  addMesh(cab, track(new THREE.BoxGeometry(1.06, 0.06, 1.04)), bodyPaintMat, 0, CAB_FLOOR_Y, -0.29);
  // Lower front corner A-posts & door latch posts
  addBeam(cab, [-CAB_HALF_W_BOT, 0.90, CAB_FRONT_Z], [-CAB_HALF_W_BOT, CAB_SILL_Y, CAB_FRONT_Z], 0.05, 0.05, bodyPaintMat);
  addBeam(cab, [CAB_HALF_W_BOT, 0.90, CAB_FRONT_Z], [CAB_HALF_W_BOT, CAB_SILL_Y, CAB_FRONT_Z], 0.05, 0.05, bodyPaintMat);
  addBeam(cab, [-CAB_HALF_W_BOT, 0.90, DOOR_FRONT_Z], [-CAB_HALF_W_BOT, CAB_SILL_Y, DOOR_FRONT_Z], 0.046, 0.046, bodyPaintMat);
  addBeam(cab, [CAB_HALF_W_BOT, 0.90, DOOR_FRONT_Z], [CAB_HALF_W_BOT, CAB_SILL_Y, DOOR_FRONT_Z], 0.046, 0.046, bodyPaintMat);
  addBeam(cab, [-CAB_HALF_W_BOT, 0.90, CAB_REAR_Z], [-CAB_HALF_W_BOT, CAB_SILL_Y, CAB_REAR_Z], 0.05, 0.05, bodyPaintMat);
  addBeam(cab, [CAB_HALF_W_BOT, 0.90, CAB_REAR_Z], [CAB_HALF_W_BOT, CAB_SILL_Y, CAB_REAR_Z], 0.05, 0.05, bodyPaintMat);
  // Lower side horizontal waist sills
  addBeam(cab, [-CAB_HALF_W_BOT, CAB_SILL_Y, CAB_FRONT_Z], [-CAB_HALF_W_BOT, CAB_SILL_Y, CAB_REAR_Z], 0.05, 0.05, bodyPaintMat);
  addBeam(cab, [CAB_HALF_W_BOT, CAB_SILL_Y, CAB_FRONT_Z], [CAB_HALF_W_BOT, CAB_SILL_Y, DOOR_FRONT_Z], 0.05, 0.05, bodyPaintMat);

  // Lower front leg windows on BOTH sides (continuously filling space between hood & doors)
  addWindowWithGasket(
    cab,
    [0.505, 0.92, DOOR_FRONT_Z + 0.02],
    [0.505, 0.92, CAB_FRONT_Z - 0.01],
    [0.505, CAB_SILL_Y - 0.02, CAB_FRONT_Z - 0.01],
    [0.505, CAB_SILL_Y - 0.02, DOOR_FRONT_Z + 0.02],
    mats.rubberTrim,
    cabGlassMat,
  );
  addWindowWithGasket(
    cab,
    [-0.505, 0.92, CAB_FRONT_Z - 0.01],
    [-0.505, 0.92, DOOR_FRONT_Z + 0.02],
    [-0.505, CAB_SILL_Y - 0.02, DOOR_FRONT_Z + 0.02],
    [-0.505, CAB_SILL_Y - 0.02, CAB_FRONT_Z - 0.01],
    mats.rubberTrim,
    cabGlassMat,
  );
  // Right-side (-X) lower rear side window matching left door lower glass
  addWindowWithGasket(
    cab,
    [-0.505, 0.92, DOOR_FRONT_Z - 0.02],
    [-0.505, 0.92, CAB_REAR_Z + 0.02],
    [-0.505, CAB_SILL_Y - 0.02, CAB_REAR_Z + 0.02],
    [-0.505, CAB_SILL_Y - 0.02, DOOR_FRONT_Z - 0.02],
    mats.rubberTrim,
    cabGlassMat,
  );
  // Lower rear window
  addWindowWithGasket(
    cab,
    [0.49, 0.92, CAB_REAR_Z],
    [-0.49, 0.92, CAB_REAR_Z],
    [-0.49, CAB_SILL_Y - 0.02, CAB_REAR_Z],
    [0.49, CAB_SILL_Y - 0.02, CAB_REAR_Z],
    mats.rubberTrim,
    cabGlassMat,
  );
  // Center firewall behind hood + lower front leg windows flanking the hood (zero gap!)
  addMesh(cab, track(new THREE.BoxGeometry(0.52, 0.44, 0.18)), bodyPaintMat, 0, 1.12, 0.13);
  addWindowWithGasket(
    cab,
    [-0.50, 0.92, CAB_FRONT_Z],
    [-0.26, 0.92, CAB_FRONT_Z],
    [-0.26, CAB_SILL_Y - 0.02, CAB_FRONT_Z],
    [-0.50, CAB_SILL_Y - 0.02, CAB_FRONT_Z],
    mats.rubberTrim,
    cabGlassMat,
  );
  addWindowWithGasket(
    cab,
    [0.26, 0.92, CAB_FRONT_Z],
    [0.50, 0.92, CAB_FRONT_Z],
    [0.50, CAB_SILL_Y - 0.02, CAB_FRONT_Z],
    [0.26, CAB_SILL_Y - 0.02, CAB_FRONT_Z],
    mats.rubberTrim,
    cabGlassMat,
  );

  for (const side of [-1, 1] as const) {
    addMesh(cab, track(new THREE.BoxGeometry(0.11, 0.055, 0.065)), matDarkMetal, side * 0.59, 1.33, 0.22);
    addMesh(cab, track(new THREE.BoxGeometry(0.052, 0.044, 0.016)), matWhiteMarker, side * 0.562, 1.33, 0.255);
    addMesh(cab, track(new THREE.BoxGeometry(0.052, 0.044, 0.016)), matTailAmber, side * 0.618, 1.33, 0.255);
  }

  // Rear Fenders ("надколесники") solidly welded/attached to the cab — generous clearance & backward-flaring tail!
  const rfShape = new THREE.Shape();
  rfShape.moveTo(0.06, 0.98);
  rfShape.lineTo(0.28, 1.35);
  rfShape.lineTo(1.02, 1.35);
  rfShape.lineTo(1.34, 1.12);
  rfShape.lineTo(1.31, 1.07);
  rfShape.lineTo(0.99, 1.295);
  rfShape.lineTo(0.31, 1.295);
  rfShape.lineTo(0.10, 0.95);
  rfShape.closePath();
  const rfGeo = track(
    new THREE.ExtrudeGeometry(rfShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    }),
  );
  rfGeo.rotateY(Math.PI / 2);

  // Inner solid wheelhouse skirt joining fender arch continuously to the cab lower wall & floor
  const innerSkirtShape = new THREE.Shape();
  innerSkirtShape.moveTo(0.10, 0.89);
  innerSkirtShape.lineTo(0.30, 1.33);
  innerSkirtShape.lineTo(1.00, 1.33);
  innerSkirtShape.lineTo(1.00, 0.89);
  innerSkirtShape.closePath();
  const innerSkirtGeo = track(
    new THREE.ExtrudeGeometry(innerSkirtShape, { depth: 0.05, bevelEnabled: false }),
  );
  innerSkirtGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    // Overlap inner edge directly into cab body at x = ±0.49 so fender & cab are one solid piece
    addMesh(cab, rfGeo, bodyPaintMat, side > 0 ? 0.49 : -0.91, 0, 0);
    addMesh(cab, innerSkirtGeo, bodyPaintMat, side > 0 ? 0.48 : -0.53, 0, 0);
    // Solid front & rear weld gussets connecting fender underside directly to cab floor & sill
    addMesh(cab, track(new THREE.BoxGeometry(0.16, 0.44, 0.14)), bodyPaintMat, side * 0.56, 1.10, -0.22);
    addMesh(cab, track(new THREE.BoxGeometry(0.24, 0.40, 0.12)), bodyPaintMat, side * 0.59, 1.12, -0.80);
    // Rear taillights flush on backward-flaring fenders
    addMesh(cab, track(new THREE.BoxGeometry(0.18, 0.065, 0.045)), matDarkMetal, side * 0.72, 1.18, -1.28, 0.62, 0, 0);
    addMesh(cab, track(new THREE.BoxGeometry(0.08, 0.048, 0.015)), matTailRed, side * 0.68, 1.17, -1.305, 0.62, 0, 0);
    addMesh(cab, track(new THREE.BoxGeometry(0.07, 0.048, 0.015)), matTailAmber, side * 0.77, 1.17, -1.305, 0.62, 0, 0);
  }

  // Round Hydraulic Tank + Green Brackets on Right Rear Fender (-X)
  const hydTankGroup = new THREE.Group();
  hydTankGroup.position.set(-0.69, 1.35, -0.88);
  hydTankGroup.rotation.y = Math.PI / 2;
  for (const bz of [-0.09, 0.09]) {
    addMesh(hydTankGroup, track(new THREE.BoxGeometry(0.18, 0.036, 0.032)), matGreen, 0, 0.018, bz);
    addMesh(hydTankGroup, track(new THREE.TorusGeometry(0.102, 0.013, 8, 20)), matGreen, 0, 0.12, bz);
  }
  addMesh(hydTankGroup, track(new THREE.CylinderGeometry(0.095, 0.095, 0.30, 18)).rotateX(Math.PI / 2), matBrown, 0, 0.12, 0);
  cab.add(hydTankGroup);

  // Classic Round Black Rear Work Spotlight on Left Rear Fender (+X), aimed backward (-Z) onto hitch & implement!
  const rearFenderLamp = new THREE.Group();
  rearFenderLamp.position.set(0.70, 1.37, -0.98);
  addMesh(rearFenderLamp, track(new THREE.CylinderGeometry(0.018, 0.022, 0.07, 10)), matDarkMetal, 0, 0.035, 0);
  const lampHead = new THREE.Group();
  lampHead.position.set(0, 0.095, -0.02);
  lampHead.rotation.x = 0.22; // tilted gently down toward rear implement
  addMesh(lampHead, track(new THREE.CylinderGeometry(0.072, 0.056, 0.09, 18)).rotateX(Math.PI / 2), matDarkMetal);
  addMesh(lampHead, track(new THREE.TorusGeometry(0.071, 0.008, 8, 20)), matChrome, 0, 0, -0.044);
  addMesh(lampHead, track(new THREE.CircleGeometry(0.066, 18)).rotateY(Math.PI), matWhiteMarker, 0, 0, -0.047);
  rearFenderLamp.add(lampHead);
  cab.add(rearFenderLamp);
  const fenderBeam = new THREE.SpotLight(0xfff4d6, 0, 12, Math.PI / 3.4, 0.5, 1.4);
  fenderBeam.position.set(0.70, 1.44, -1.06);
  const fenderTarget = new THREE.Object3D();
  fenderTarget.position.set(0.2, 0.25, -4.6);
  cab.add(fenderBeam, fenderTarget);
  fenderBeam.target = fenderTarget;
  rearRoofWorkLights.push(fenderBeam);

  // Two small rectangular rear work lamps mounted on TOP-REAR of the white cab roof, facing backward (-Z)
  for (const side of [-1, 1] as const) {
    // Mounting bracket stalk on rear roof edge
    addMesh(cab, track(new THREE.BoxGeometry(0.032, 0.055, 0.032)), matDarkMetal, side * 0.34, 2.385, -0.78);
    // Compact rectangular black lamp housing
    addMesh(cab, track(new THREE.BoxGeometry(0.14, 0.082, 0.075)), matDarkMetal, side * 0.34, 2.435, -0.80);
    // Bright white rectangular rear-facing lens visible from behind & side
    addMesh(cab, track(new THREE.BoxGeometry(0.116, 0.062, 0.014)), matWhiteMarker, side * 0.34, 2.435, -0.842);
    const beam = new THREE.SpotLight(0xfff7e6, 0, 14, Math.PI / 3.5, 0.55, 1.4);
    beam.position.set(side * 0.34, 2.43, -0.86);
    const target = new THREE.Object3D();
    target.position.set(side * 0.34, 0.3, -5.8);
    cab.add(beam, target);
    beam.target = target;
    rearRoofWorkLights.push(beam);
  }

  // Cab Upper Pillars & Glass
  const cBFL = [-CAB_HALF_W_BOT, CAB_SILL_Y, CAB_FRONT_Z] as const;
  const cBFR = [CAB_HALF_W_BOT, CAB_SILL_Y, CAB_FRONT_Z] as const;
  const cBRL = [-CAB_HALF_W_BOT, CAB_SILL_Y, CAB_REAR_Z] as const;
  const cBRR = [CAB_HALF_W_BOT, CAB_SILL_Y, CAB_REAR_Z] as const;
  const cTFL = [-CAB_HALF_W_TOP, CAB_ROOF_Y, 0.16] as const;
  const cTFR = [CAB_HALF_W_TOP, CAB_ROOF_Y, 0.16] as const;
  const cTRL = [-CAB_HALF_W_TOP, CAB_ROOF_Y, -0.74] as const;
  const cTRR = [CAB_HALF_W_TOP, CAB_ROOF_Y, -0.74] as const;
  const cDoorPostB = [CAB_HALF_W_BOT, CAB_SILL_Y, DOOR_FRONT_Z] as const;
  const cDoorPostT = [CAB_HALF_W_TOP, CAB_ROOF_Y, DOOR_FRONT_Z] as const;
  addBeam(cab, cBFL, cTFL, 0.048, 0.048, bodyPaintMat);
  addBeam(cab, cBFR, cTFR, 0.048, 0.048, bodyPaintMat);
  addBeam(cab, cBRL, cTRL, 0.048, 0.048, bodyPaintMat);
  addBeam(cab, cBRR, cTRR, 0.048, 0.048, bodyPaintMat);
  addBeam(cab, cDoorPostB, cDoorPostT, 0.044, 0.044, bodyPaintMat);
  addBeam(cab, cBFL, cBFR, 0.05, 0.05, bodyPaintMat);
  addBeam(cab, cBRL, cBRR, 0.05, 0.05, bodyPaintMat);
  addBeam(cab, cTFL, cTFR, 0.05, 0.05, bodyPaintMat);
  addBeam(cab, cTRL, cTRR, 0.05, 0.05, bodyPaintMat);
  addBeam(cab, cTFL, cTRL, 0.05, 0.05, bodyPaintMat);
  addBeam(cab, cTFR, cTRR, 0.05, 0.05, bodyPaintMat);
  // Windshield, Rear Window, Full Right Side Window (-X), and Left Fixed Front Window (+X)
  addWindowWithGasket(cab, cBFL, cBFR, cTFR, cTFL, mats.rubberTrim, cabGlassMat);
  addWindowWithGasket(cab, cBRR, cBRL, cTRL, cTRR, mats.rubberTrim, cabGlassMat);
  addWindowWithGasket(cab, cBRL, cBFL, cTFL, cTRL, mats.rubberTrim, cabGlassMat);
  addWindowWithGasket(cab, cBFR, cDoorPostB, cDoorPostT, cTFR, mats.rubberTrim, cabGlassMat);

  // Left Articulated Door (+X, hinged at rear post z = -0.78, spans z = -0.78..-0.26)
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(CAB_HALF_W_BOT, 0, -0.78);
  cab.add(leftDoorPivot);
  // Lower door frame (y = 0.92..1.34, z_local = 0.01..0.51) with full clear lower glazing!
  for (const z of [0.02, 0.50]) {
    addMesh(leftDoorPivot, track(new THREE.BoxGeometry(0.048, 0.44, 0.04)), bodyPaintMat, -0.02, 1.13, z);
  }
  for (const y of [0.92, 1.33]) {
    addMesh(leftDoorPivot, track(new THREE.BoxGeometry(0.048, 0.045, 0.50)), bodyPaintMat, -0.02, y, 0.26);
  }
  // Door handle
  addMesh(leftDoorPivot, track(new THREE.BoxGeometry(0.022, 0.024, 0.09)), matDarkMetal, 0.018, 1.28, 0.40);
  // Lower door glass pane with rubber gasket (swings with the door!)
  addWindowWithGasket(
    leftDoorPivot,
    [-0.015, 0.94, 0.04],
    [-0.015, 0.94, 0.48],
    [-0.015, 1.31, 0.48],
    [-0.015, 1.31, 0.04],
    mats.rubberTrim,
    cabGlassMat,
  );
  // Upper door frame & glass pane
  const ldB0 = [0, CAB_SILL_Y, 0.0] as const;
  const ldB1 = [0, CAB_SILL_Y, 0.51] as const;
  const ldT1 = [CAB_HALF_W_TOP - CAB_HALF_W_BOT, CAB_ROOF_Y, 0.51] as const;
  const ldT0 = [CAB_HALF_W_TOP - CAB_HALF_W_BOT, CAB_ROOF_Y, 0.04] as const;
  addBeam(leftDoorPivot, ldB0, ldB1, 0.034, 0.034, bodyPaintMat);
  addBeam(leftDoorPivot, ldB1, ldT1, 0.034, 0.034, bodyPaintMat);
  addBeam(leftDoorPivot, ldT1, ldT0, 0.034, 0.034, bodyPaintMat);
  addBeam(leftDoorPivot, ldT0, ldB0, 0.034, 0.034, bodyPaintMat);
  addWindowWithGasket(leftDoorPivot, ldB0, ldB1, ldT1, ldT0, mats.rubberTrim, cabGlassMat);

  // Roof Cap & Vents + Properly Elevated Tractor Seat Pedestal, Seat & Steering Column
  addMesh(cab, track(new THREE.BoxGeometry(1.04, 0.06, 0.98)), matCream, 0, 2.345, -0.29);
  addMesh(cab, track(new THREE.BoxGeometry(0.30, 0.042, 0.22)), matCream, 0.21, 2.39, -0.19);
  addMesh(cab, track(new THREE.BoxGeometry(0.30, 0.042, 0.22)), matCream, -0.21, 2.39, -0.19);
  // Dashboard + steering column shaft + wheel
  addMesh(cab, track(new THREE.BoxGeometry(0.64, 0.18, 0.22)), matDarkMetal, 0.04, 1.30, 0.04);
  addBeam(cab, [0.08, 1.32, 0.0], [0.08, 1.62, -0.17], 0.032, 0.032, matDarkMetal);
  addMesh(cab, track(new THREE.TorusGeometry(0.18, 0.017, 10, 24)), matDarkMetal, 0.08, 1.62, -0.17, -0.58, 0, 0);
  // Elevated spring suspension pedestal + tractor seat cushion & backrest (matches farmer seated height!)
  addMesh(cab, track(new THREE.BoxGeometry(0.24, 0.24, 0.24)), matDarkMetal, 0.08, 1.03, -0.46);
  addMesh(cab, track(new THREE.BoxGeometry(0.42, 0.09, 0.40)), matSeat, 0.08, 1.18, -0.46);
  addMesh(cab, track(new THREE.BoxGeometry(0.40, 0.34, 0.08)), matSeat, 0.08, 1.38, -0.64, -0.14, 0, 0);

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff5d6, 0, 32, Math.PI / 5, 0.45);
      spot.position.set(side * 0.33, 0.87, 1.24);
      const target = new THREE.Object3D();
      target.position.set(side * 0.28, 0.1, 10.5);
      tiltGroup.add(spot, target);
      spot.target = target;
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    return headlightSpots;
  };
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    matHeadlightLens.emissiveIntensity = headlightsOn ? 3.5 : 0.08;
    matTailRed.emissiveIntensity = headlightsOn ? 2.6 : 0.08;
    matTailAmber.emissiveIntensity = blinkOn ? 3.2 : headlightsOn ? 0.35 : 0.08;
    if (headlightSpots) {
      const intensity = headlightsOn ? 3.4 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
    for (const light of rearRoofWorkLights) light.intensity = headlightsOn ? 5.5 : 0;
  };

  return {
    root,
    tiltGroup,
    frontPivotL,
    frontPivotR,
    frontWheelL,
    frontWheelR,
    rearWheelL,
    rearWheelR,
    leftDoorPivot,
    hoodPivot,
    blowerGroup,
    headlightSpots,
    ensureHeadlightSpots,
    bodyPaintMat,
    glassMat: cabGlassMat,
    setLightingState,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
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
