import { clampToPlayableWorld, isDeepWaterAt } from './terrainMath';
import type {
  BoxCollider,
  DriveInputState,
  FarmerPose,
  ImplementKind,
  VehicleKind,
  VehiclePose,
} from './types';

export interface DriveHandlingSpec {
  id: VehicleKind;
  maxForwardSpeed: number; // m/s
  maxReverseSpeed: number; // m/s
  accel: number; // m/s^2
  brakeDecel: number; // m/s^2
  drag: number; // passive roll resistance
  maxSteerRad: number; // max front wheel turn
  wheelbase: number; // m
  wheelRadius: number; // m
  collisionRadius: number; // m
  visualLength: number;
  /** Distance (m) behind vehicle origin (0,0,0) to the non-steering rear axle / tandem bogie pivot. */
  rearPivotOffset?: number;
}

export const DRIVE_SPECS: Record<VehicleKind, DriveHandlingSpec> = {
  niva: {
    id: 'niva',
    maxForwardSpeed: 22.8, // ~82 km/h snappy 4x4 farm SUV
    maxReverseSpeed: 7.8,
    accel: 11.2,
    brakeDecel: 23.0,
    drag: 2.5,
    maxSteerRad: 0.56,
    wheelbase: 2.2,
    wheelRadius: 0.345,
    collisionRadius: 1.35,
    visualLength: 3.74,
    rearPivotOffset: 1.08,
  },
  uaz452: {
    id: 'uaz452',
    maxForwardSpeed: 21.1, // ~76 km/h classic 4x4 farm van ("Bukhanka")
    maxReverseSpeed: 7.2,
    accel: 9.6,
    brakeDecel: 20.5,
    drag: 2.4,
    maxSteerRad: 0.54,
    wheelbase: 2.35,
    wheelRadius: 0.345,
    collisionRadius: 1.55,
    visualLength: 4.36,
    rearPivotOffset: 1.18,
  },
  zil130: {
    id: 'zil130',
    maxForwardSpeed: 17.2, // ~62 km/h heavy farm truck
    maxReverseSpeed: 5.8,
    accel: 6.8,
    brakeDecel: 16.0,
    drag: 2.0,
    maxSteerRad: 0.54,
    wheelbase: 3.3,
    wheelRadius: 0.49,
    collisionRadius: 2.05,
    visualLength: 6.1,
    rearPivotOffset: 1.52,
  },
  kamaz: {
    id: 'kamaz',
    maxForwardSpeed: 21.1, // ~76 km/h heavy 6x4 grain tipper
    maxReverseSpeed: 6.0,
    accel: 6.4,
    brakeDecel: 15.5,
    drag: 1.9,
    maxSteerRad: 0.52,
    wheelbase: 3.8,
    wheelRadius: 0.54,
    collisionRadius: 2.35,
    visualLength: 7.25,
    rearPivotOffset: 2.0,
  },
  t25: {
    id: 't25',
    maxForwardSpeed: 10.6, // ~38 km/h nimble tractor
    maxReverseSpeed: 5.2,
    accel: 7.8,
    brakeDecel: 18.0,
    drag: 2.4,
    maxSteerRad: 0.62,
    wheelbase: 1.82,
    wheelRadius: 0.59,
    collisionRadius: 1.25,
    visualLength: 3.15,
    rearPivotOffset: 0.7,
  },
  mtz82: {
    id: 'mtz82',
    maxForwardSpeed: 11.7, // ~42 km/h classic Belarus 4x4
    maxReverseSpeed: 5.2,
    accel: 7.6,
    brakeDecel: 18.0,
    drag: 2.35,
    maxSteerRad: 0.54,
    wheelbase: 2.42,
    wheelRadius: 0.72,
    collisionRadius: 1.55,
    visualLength: 4.15,
    rearPivotOffset: 1.1,
  },
  yumz6: {
    id: 'yumz6',
    maxForwardSpeed: 10.6, // ~38 km/h classic YuMZ-6AKL
    maxReverseSpeed: 4.8,
    accel: 7.2,
    brakeDecel: 18.0,
    drag: 2.4,
    maxSteerRad: 0.56,
    wheelbase: 2.45,
    wheelRadius: 0.78,
    collisionRadius: 1.52,
    visualLength: 4.1,
    rearPivotOffset: 1.12,
  },
  t150k: {
    id: 't150k',
    maxForwardSpeed: 12.2, // ~44 km/h heavy articulated tractor
    maxReverseSpeed: 5.2,
    accel: 6.6,
    brakeDecel: 17.5,
    drag: 2.4,
    maxSteerRad: 0.45,
    wheelbase: 2.86,
    wheelRadius: 0.78,
    collisionRadius: 1.95,
    visualLength: 5.4,
  },
  k700: { id: 'k700', maxForwardSpeed: 12.8, maxReverseSpeed: 5.2, accel: 6.2, brakeDecel: 17, drag: 2.5, maxSteerRad: 0.42, wheelbase: 2.9, wheelRadius: 0.84, collisionRadius: 2.1, visualLength: 5.8 },
  johnDeere: { id: 'johnDeere', maxForwardSpeed: 15.3, maxReverseSpeed: 5.4, accel: 7.2, brakeDecel: 18, drag: 2.3, maxSteerRad: 0.5, wheelbase: 2.65, wheelRadius: 0.76, collisionRadius: 1.75, visualLength: 4.8, rearPivotOffset: 1.2 },
  fendt942: { id: 'fendt942', maxForwardSpeed: 16.7, maxReverseSpeed: 5.8, accel: 7.8, brakeDecel: 19, drag: 2.2, maxSteerRad: 0.52, wheelbase: 2.85, wheelRadius: 0.82, collisionRadius: 1.85, visualLength: 5.2, rearPivotOffset: 1.3 },
  case380: { id: 'case380', maxForwardSpeed: 15.6, maxReverseSpeed: 5.5, accel: 7.4, brakeDecel: 18.5, drag: 2.25, maxSteerRad: 0.5, wheelbase: 2.8, wheelRadius: 0.82, collisionRadius: 1.85, visualLength: 5.15, rearPivotOffset: 1.28 },
  man: { id: 'man', maxForwardSpeed: 23.3, maxReverseSpeed: 6.8, accel: 6.8, brakeDecel: 16.5, drag: 1.9, maxSteerRad: 0.58, wheelbase: 3.68, wheelRadius: 0.52, collisionRadius: 2.05, visualLength: 6.5, rearPivotOffset: 1.82 },
  combine: { id: 'combine', maxForwardSpeed: 9.7, maxReverseSpeed: 4.0, accel: 4.8, brakeDecel: 15, drag: 2.7, maxSteerRad: 0.42, wheelbase: 2.8, wheelRadius: 0.74, collisionRadius: 2.6, visualLength: 6.2 },
  combine_claas: { id: 'combine_claas', maxForwardSpeed: 11.1, maxReverseSpeed: 4.4, accel: 5.4, brakeDecel: 16, drag: 2.6, maxSteerRad: 0.44, wheelbase: 2.9, wheelRadius: 0.78, collisionRadius: 2.6, visualLength: 6.4 },
  combine_nh: { id: 'combine_nh', maxForwardSpeed: 10.6, maxReverseSpeed: 4.2, accel: 5.2, brakeDecel: 15.5, drag: 2.6, maxSteerRad: 0.43, wheelbase: 2.85, wheelRadius: 0.76, collisionRadius: 2.6, visualLength: 6.3 },
  forestry_harvester: { id: 'forestry_harvester', maxForwardSpeed: 10.2, maxReverseSpeed: 4.5, accel: 5.8, brakeDecel: 16.5, drag: 2.5, maxSteerRad: 0.46, wheelbase: 3.1, wheelRadius: 0.68, collisionRadius: 2.2, visualLength: 6.4 },
  forestry_forwarder: { id: 'forestry_forwarder', maxForwardSpeed: 12.4, maxReverseSpeed: 5.0, accel: 6.4, brakeDecel: 17.0, drag: 2.4, maxSteerRad: 0.48, wheelbase: 3.2, wheelRadius: 0.56, collisionRadius: 2.1, visualLength: 6.6 },
  bogdan_a092: { id: 'bogdan_a092', maxForwardSpeed: 20.8, maxReverseSpeed: 6.0, accel: 6.5, brakeDecel: 17.0, drag: 1.9, maxSteerRad: 0.56, wheelbase: 3.65, wheelRadius: 0.447, collisionRadius: 2.25, visualLength: 7.05, rearPivotOffset: 1.18 },
  laz_695: { id: 'laz_695', maxForwardSpeed: 19.8, maxReverseSpeed: 5.6, accel: 5.8, brakeDecel: 16.0, drag: 1.9, maxSteerRad: 0.54, wheelbase: 4.30, wheelRadius: 0.46, collisionRadius: 2.40, visualLength: 8.75, rearPivotOffset: 2.05 },
  paz_3205: { id: 'paz_3205', maxForwardSpeed: 21.0, maxReverseSpeed: 6.2, accel: 6.8, brakeDecel: 17.2, drag: 1.95, maxSteerRad: 0.58, wheelbase: 3.55, wheelRadius: 0.41, collisionRadius: 2.15, visualLength: 7.00, rearPivotOffset: 1.70 },
  vaz_2101: { id: 'vaz_2101', maxForwardSpeed: 26.8, maxReverseSpeed: 8.0, accel: 11.8, brakeDecel: 24.0, drag: 2.25, maxSteerRad: 0.58, wheelbase: 2.52, wheelRadius: 0.298, collisionRadius: 1.38, visualLength: 4.23, rearPivotOffset: 1.03 },
  vaz_2103: { id: 'vaz_2103', maxForwardSpeed: 27.2, maxReverseSpeed: 8.2, accel: 12.2, brakeDecel: 24.5, drag: 2.25, maxSteerRad: 0.58, wheelbase: 2.42, wheelRadius: 0.275, collisionRadius: 1.38, visualLength: 4.12, rearPivotOffset: 1.18 },
  vaz_2104: { id: 'vaz_2104', maxForwardSpeed: 26.4, maxReverseSpeed: 8.0, accel: 11.6, brakeDecel: 24.0, drag: 2.28, maxSteerRad: 0.58, wheelbase: 2.42, wheelRadius: 0.275, collisionRadius: 1.38, visualLength: 4.04, rearPivotOffset: 1.18 },
  vaz_2105: { id: 'vaz_2105', maxForwardSpeed: 26.8, maxReverseSpeed: 8.0, accel: 12.0, brakeDecel: 24.2, drag: 2.25, maxSteerRad: 0.58, wheelbase: 2.42, wheelRadius: 0.275, collisionRadius: 1.38, visualLength: 4.04, rearPivotOffset: 1.18 },
  vaz_2106: { id: 'vaz_2106', maxForwardSpeed: 27.8, maxReverseSpeed: 8.4, accel: 12.6, brakeDecel: 24.6, drag: 2.22, maxSteerRad: 0.58, wheelbase: 2.42, wheelRadius: 0.275, collisionRadius: 1.38, visualLength: 4.11, rearPivotOffset: 1.18 },
  vaz_2107: { id: 'vaz_2107', maxForwardSpeed: 28.0, maxReverseSpeed: 8.4, accel: 12.8, brakeDecel: 24.8, drag: 2.20, maxSteerRad: 0.58, wheelbase: 2.42, wheelRadius: 0.275, collisionRadius: 1.38, visualLength: 4.06, rearPivotOffset: 1.18 },
  vis_2345: { id: 'vis_2345', maxForwardSpeed: 24.8, maxReverseSpeed: 7.4, accel: 10.6, brakeDecel: 23.0, drag: 2.35, maxSteerRad: 0.56, wheelbase: 2.61, wheelRadius: 0.275, collisionRadius: 1.44, visualLength: 4.25, rearPivotOffset: 1.24 },
  luaz_969: { id: 'luaz_969', maxForwardSpeed: 23.5, maxReverseSpeed: 7.5, accel: 10.6, brakeDecel: 22.5, drag: 2.35, maxSteerRad: 0.58, wheelbase: 2.48, wheelRadius: 0.404, collisionRadius: 1.38, visualLength: 4.10, rearPivotOffset: 1.12 },
  kraz_255: { id: 'kraz_255', maxForwardSpeed: 19.7, maxReverseSpeed: 5.8, accel: 6.0, brakeDecel: 15.5, drag: 2.0, maxSteerRad: 0.50, wheelbase: 4.45, wheelRadius: 0.62, collisionRadius: 2.45, visualLength: 8.45, rearPivotOffset: 2.20 },
  gaz_66: { id: 'gaz_66', maxForwardSpeed: 21.8, maxReverseSpeed: 6.4, accel: 7.4, brakeDecel: 17.5, drag: 2.1, maxSteerRad: 0.54, wheelbase: 3.30, wheelRadius: 0.54, collisionRadius: 2.05, visualLength: 5.80, rearPivotOffset: 1.68 },
  gaz_66_kung: { id: 'gaz_66_kung', maxForwardSpeed: 20.6, maxReverseSpeed: 6.0, accel: 6.9, brakeDecel: 17.0, drag: 2.15, maxSteerRad: 0.53, wheelbase: 3.30, wheelRadius: 0.54, collisionRadius: 2.15, visualLength: 6.05, rearPivotOffset: 1.68 },
  gaz_66_open: { id: 'gaz_66_open', maxForwardSpeed: 22.4, maxReverseSpeed: 6.5, accel: 7.8, brakeDecel: 17.8, drag: 2.05, maxSteerRad: 0.55, wheelbase: 3.30, wheelRadius: 0.54, collisionRadius: 2.05, visualLength: 5.80, rearPivotOffset: 1.68 },
  gaz_52: { id: 'gaz_52', maxForwardSpeed: 21.2, maxReverseSpeed: 6.2, accel: 7.2, brakeDecel: 17.5, drag: 2.05, maxSteerRad: 0.56, wheelbase: 3.30, wheelRadius: 0.45, collisionRadius: 1.98, visualLength: 5.75, rearPivotOffset: 1.58 },
  ural_tractor: { id: 'ural_tractor', maxForwardSpeed: 21.4, maxReverseSpeed: 6.2, accel: 6.8, brakeDecel: 16.5, drag: 2.0, maxSteerRad: 0.54, wheelbase: 4.10, wheelRadius: 0.57, collisionRadius: 2.25, visualLength: 7.45, rearPivotOffset: 1.75 },
  ural_tipper: { id: 'ural_tipper', maxForwardSpeed: 21.0, maxReverseSpeed: 6.0, accel: 6.5, brakeDecel: 16.5, drag: 2.0, maxSteerRad: 0.54, wheelbase: 4.10, wheelRadius: 0.57, collisionRadius: 2.25, visualLength: 7.45, rearPivotOffset: 1.75 },
  zil131_tractor: { id: 'zil131_tractor', maxForwardSpeed: 20.8, maxReverseSpeed: 6.0, accel: 6.6, brakeDecel: 16.5, drag: 2.0, maxSteerRad: 0.54, wheelbase: 3.85, wheelRadius: 0.54, collisionRadius: 2.15, visualLength: 7.04, rearPivotOffset: 1.72 },
  kamaz_tractor: { id: 'kamaz_tractor', maxForwardSpeed: 23.0, maxReverseSpeed: 6.6, accel: 7.0, brakeDecel: 17.0, drag: 1.9, maxSteerRad: 0.58, wheelbase: 3.55, wheelRadius: 0.50, collisionRadius: 2.05, visualLength: 6.18, rearPivotOffset: 1.78 },
  zil131_tanker: { id: 'zil131_tanker', maxForwardSpeed: 20.2, maxReverseSpeed: 5.8, accel: 6.2, brakeDecel: 16.0, drag: 2.05, maxSteerRad: 0.52, wheelbase: 3.85, wheelRadius: 0.54, collisionRadius: 2.20, visualLength: 7.15, rearPivotOffset: 1.72 },
  zil130_tanker: { id: 'zil130_tanker', maxForwardSpeed: 21.6, maxReverseSpeed: 6.2, accel: 6.8, brakeDecel: 17.0, drag: 2.0, maxSteerRad: 0.55, wheelbase: 3.68, wheelRadius: 0.48, collisionRadius: 2.10, visualLength: 6.65, rearPivotOffset: 1.72 },
  maz_500: { id: 'maz_500', maxForwardSpeed: 22.2, maxReverseSpeed: 6.4, accel: 6.6, brakeDecel: 16.8, drag: 1.95, maxSteerRad: 0.56, wheelbase: 3.95, wheelRadius: 0.51, collisionRadius: 2.15, visualLength: 7.14, rearPivotOffset: 1.80 },
  maz_503: { id: 'maz_503', maxForwardSpeed: 21.0, maxReverseSpeed: 6.2, accel: 6.8, brakeDecel: 17.2, drag: 2.0, maxSteerRad: 0.58, wheelbase: 3.40, wheelRadius: 0.51, collisionRadius: 2.05, visualLength: 5.85, rearPivotOffset: 1.78 },
  maz_504: { id: 'maz_504', maxForwardSpeed: 23.4, maxReverseSpeed: 6.6, accel: 7.2, brakeDecel: 17.4, drag: 1.9, maxSteerRad: 0.58, wheelbase: 3.40, wheelRadius: 0.51, collisionRadius: 2.02, visualLength: 5.65, rearPivotOffset: 1.78 },
};

export interface VehicleObstacle {
  x: number;
  z: number;
  radius: number;
  yaw?: number;
  kind?: VehicleKind;
}

/**
 * Multi-sphere bumper circles along a vehicle's chassis so
 * front/rear/side collisions never allow meshes or textures to overlap.
 */
export function getVehicleBumperCircles(
  x: number,
  z: number,
  yaw: number,
  kind: VehicleKind,
): { x: number; z: number; r: number }[] {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  if (kind === 'kamaz') {
    const r = 1.32;
    return [
      { x: x + sinY * 2.25, z: z + cosY * 2.25, r },
      { x, z, r },
      { x: x - sinY * 2.25, z: z - cosY * 2.25, r },
    ];
  }
  if (kind === 'zil130') {
    const r = 1.24;
    return [
      { x: x + sinY * 1.88, z: z + cosY * 1.88, r },
      { x, z, r },
      { x: x - sinY * 1.88, z: z - cosY * 1.88, r },
    ];
  }
  if (kind === 'man') {
    const r = 1.28;
    return [
      { x: x + sinY * 1.95, z: z + cosY * 1.95, r },
      { x, z, r },
      { x: x - sinY * 1.95, z: z - cosY * 1.95, r },
    ];
  }
  if (kind === 'combine' || kind === 'combine_claas' || kind === 'combine_nh') {
    const r = 1.55;
    return [
      { x: x + sinY * 2.1, z: z + cosY * 2.1, r },
      { x, z, r },
      { x: x - sinY * 1.8, z: z - cosY * 1.8, r },
    ];
  }
  if (kind === 'forestry_harvester' || kind === 'forestry_forwarder') {
    const r = 1.28;
    return [
      { x: x + sinY * 2.0, z: z + cosY * 2.0, r },
      { x, z, r },
      { x: x - sinY * 2.1, z: z - cosY * 2.1, r },
    ];
  }
  if (kind === 't150k' || kind === 'k700') {
    const r = 1.28;
    return [
      { x: x + sinY * 1.45, z: z + cosY * 1.45, r },
      { x: x - sinY * 1.45, z: z - cosY * 1.45, r },
    ];
  }
  if (kind === 'johnDeere' || kind === 'fendt942' || kind === 'case380') {
    const r = 1.2;
    return [
      { x: x + sinY * 1.35, z: z + cosY * 1.35, r },
      { x: x - sinY * 1.35, z: z - cosY * 1.35, r },
    ];
  }
  if (kind === 'mtz82' || kind === 'yumz6') {
    const r = 1.05;
    return [
      { x: x + sinY * 1.1, z: z + cosY * 1.1, r },
      { x: x - sinY * 1.1, z: z - cosY * 1.1, r },
    ];
  }
  if (kind === 'bogdan_a092' || kind === 'paz_3205') {
    const r = 1.24;
    return [
      { x: x + sinY * 2.45, z: z + cosY * 2.45, r },
      { x, z, r },
      { x: x - sinY * 2.45, z: z - cosY * 2.45, r },
    ];
  }
  if (kind === 'laz_695') {
    const r = 1.28;
    return [
      { x: x + sinY * 2.95, z: z + cosY * 2.95, r },
      { x, z, r },
      { x: x - sinY * 2.95, z: z - cosY * 2.95, r },
    ];
  }
  if (kind === 'kraz_255') {
    const r = 1.38;
    return [
      { x: x + sinY * 2.75, z: z + cosY * 2.75, r },
      { x, z, r },
      { x: x - sinY * 2.75, z: z - cosY * 2.75, r },
    ];
  }
  if (kind === 'ural_tractor' || kind === 'ural_tipper' || kind === 'zil131_tractor' || kind === 'zil131_tanker' || kind === 'zil130_tanker' || kind === 'maz_500') {
    const r = 1.28;
    return [
      { x: x + sinY * 2.25, z: z + cosY * 2.25, r },
      { x, z, r },
      { x: x - sinY * 2.25, z: z - cosY * 2.25, r },
    ];
  }
  if (kind === 'kamaz_tractor' || kind === 'maz_503' || kind === 'maz_504') {
    const r = 1.26;
    return [
      { x: x + sinY * 1.95, z: z + cosY * 1.95, r },
      { x, z, r },
      { x: x - sinY * 1.95, z: z - cosY * 1.95, r },
    ];
  }
  if (kind === 'gaz_66' || kind === 'gaz_66_kung' || kind === 'gaz_66_open' || kind === 'gaz_52') {
    const r = 1.20;
    return [
      { x: x + sinY * 1.75, z: z + cosY * 1.75, r },
      { x, z, r },
      { x: x - sinY * 1.75, z: z - cosY * 1.75, r },
    ];
  }
  if (
    kind === 'luaz_969' ||
    kind === 'vaz_2101' ||
    kind === 'vaz_2103' ||
    kind === 'vaz_2104' ||
    kind === 'vaz_2105' ||
    kind === 'vaz_2106' ||
    kind === 'vaz_2107' ||
    kind === 'vis_2345'
  ) {
    const r = 0.88;
    return [
      { x: x + sinY * 0.94, z: z + cosY * 0.94, r },
      { x: x - sinY * 0.94, z: z - cosY * 0.94, r },
    ];
  }
  if (kind === 'uaz452') {
    const r = 1.05;
    return [
      { x: x + sinY * 1.18, z: z + cosY * 1.18, r },
      { x: x - sinY * 1.18, z: z - cosY * 1.18, r },
    ];
  }
  if (kind === 't25') {
    const r = 0.88;
    return [
      { x: x + sinY * 0.78, z: z + cosY * 0.78, r },
      { x: x - sinY * 0.72, z: z - cosY * 0.72, r },
    ];
  }
  const r = 0.96;
  return [
    { x: x + sinY * 0.94, z: z + cosY * 0.94, r },
    { x: x - sinY * 0.94, z: z - cosY * 0.94, r },
  ];
}

export function resolveCircleAabb(
  cx: number,
  cz: number,
  r: number,
  box: BoxCollider,
): { x: number; z: number; collided: boolean } {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= r * r) {
    return { x: cx, z: cz, collided: false };
  }

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    return {
      x: cx + (dx / dist) * push,
      z: cz + (dz / dist) * push,
      collided: true,
    };
  }

  const leftPen = cx - box.minX;
  const rightPen = box.maxX - cx;
  const backPen = cz - box.minZ;
  const frontPen = box.maxZ - cz;
  const minPen = Math.min(leftPen, rightPen, backPen, frontPen);

  if (minPen === leftPen) return { x: box.minX - r, z: cz, collided: true };
  if (minPen === rightPen) return { x: box.maxX + r, z: cz, collided: true };
  if (minPen === backPen) return { x: cx, z: box.minZ - r, collided: true };
  return { x: cx, z: box.maxZ + r, collided: true };
}

/**
 * Steps vehicle bicycle kinematics + multi-bumper vehicle/building collisions + water safety.
 */
export function stepVehiclePhysics(
  pose: VehiclePose,
  input: DriveInputState,
  spec: DriveHandlingSpec,
  colliders: readonly BoxCollider[],
  otherVehicles: readonly VehicleObstacle[],
  dt: number,
  slopePitchRad = 0,
  massRatio = 1.0,
): { next: VehiclePose; collided: boolean } {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  let { x, z, yaw, speed, steerAngle, wheelSpinRad, pitchLean, rollLean } = pose;
  const prevX = x;
  const prevZ = z;

  // 1. Speed-sensitive steering (even smoother progressive turn-in at high speed!)
  const absSpeed = Math.abs(speed);
  const speedSteerFactor = 1 / (1 + absSpeed * 0.062 + absSpeed * absSpeed * 0.0048);
  const targetSteer = input.steer * spec.maxSteerRad * speedSteerFactor;
  const isReturningOrCountering =
    Math.abs(input.steer) < 0.05 || (input.steer * steerAngle < -0.01);
  const steerRate = isReturningOrCountering
    ? 9.2 + absSpeed * 0.22 // crisp self-centering & fast counter-steer recovery
    : 4.8 / (1 + absSpeed * 0.055); // smooth progressive turn-in without twitching
  const steerAlpha = 1 - Math.exp(-steerRate * clampedDt);
  steerAngle += (targetSteer - steerAngle) * steerAlpha;

  // 2. Weight-aware longitudinal acceleration / braking / drag + slope resistance
  const clampedMass = Math.max(1.0, Math.min(2.8, massRatio));
  const effMaxForward = spec.maxForwardSpeed / Math.pow(clampedMass, 0.16);
  const effAccel = spec.accel / Math.pow(clampedMass, 0.58);
  const effBrake = spec.brakeDecel / Math.pow(clampedMass, 0.28);
  const slopeAccel = Math.sin(slopePitchRad) * (3.4 + (clampedMass - 1) * 2.2);
  let targetPitchLean = 0;
  if (input.handbrake) {
    const decel = effBrake * 1.25 * clampedDt;
    if (Math.abs(speed) <= decel) speed = 0;
    else speed -= Math.sign(speed) * decel;
    targetPitchLean = Math.sign(speed) * 0.035;
  } else if (input.throttle > 0.05) {
    if (speed < -0.5) {
      speed += effBrake * clampedDt;
      targetPitchLean = -0.025;
    } else {
      const speedRatio = Math.max(0, Math.min(1, speed / Math.max(1, effMaxForward)));
      const torqueCurve = 1.32 - 0.52 * speedRatio * speedRatio;
      speed = Math.min(
        effMaxForward,
        speed + (input.throttle * effAccel * torqueCurve + slopeAccel) * clampedDt,
      );
      targetPitchLean = -0.024 * input.throttle * (1 - speedRatio * 0.45);
    }
  } else if (input.throttle < -0.05) {
    if (speed > 0.5) {
      speed -= effBrake * clampedDt;
      targetPitchLean = 0.032;
    } else {
      speed = Math.max(
        -spec.maxReverseSpeed,
        speed + (input.throttle * effAccel * 0.72 + slopeAccel) * clampedDt,
      );
      targetPitchLean = 0.018;
    }
  } else {
    const rollDrop = spec.drag * clampedDt;
    if (Math.abs(speed) <= rollDrop) speed = 0;
    else speed -= Math.sign(speed) * rollDrop;
  }

  // 3. True Rear-Axle Bicycle Kinematics (+Z local forward):
  // The non-steering rear axle / rear tandem bogie rolls purely tangent to its tires
  // with ZERO sideways slip, so semi-truck fifth-wheels never kick outward when steering!
  const prevYaw = yaw;
  if (Math.abs(speed) > 0.02) {
    const angularVel = (speed / spec.wheelbase) * Math.tan(steerAngle);
    yaw += angularVel * clampedDt;
    wheelSpinRad = (wheelSpinRad + (speed * clampedDt) / spec.wheelRadius) % (Math.PI * 2);
  }

  const pivotBack = spec.rearPivotOffset ?? 0;
  const midYaw = (prevYaw + yaw) * 0.5;
  const rearX = x - Math.sin(prevYaw) * pivotBack + Math.sin(midYaw) * speed * clampedDt;
  const rearZ = z - Math.cos(prevYaw) * pivotBack + Math.cos(midYaw) * speed * clampedDt;
  x = rearX + Math.sin(yaw) * pivotBack;
  z = rearZ + Math.cos(yaw) * pivotBack;

  let collided = false;
  if (isDeepWaterAt(x, z)) {
    x = prevX;
    z = prevZ;
    speed *= -0.25;
    collided = true;
  }

  // 4. Body roll & pitch suspension damping
  const targetRollLean =
    Math.max(-0.06, Math.min(0.06, speed * Math.sin(steerAngle) * 0.0045));
  const leanAlpha = 1 - Math.exp(-8 * clampedDt);
  pitchLean += (targetPitchLean - pitchLean) * leanAlpha;
  rollLean += (targetRollLean - rollLean) * leanAlpha;

  // 5. Collisions against buildings/trees/fences/bridge rails
  for (let i = 0; i < colliders.length; i++) {
    const res = resolveCircleAabb(x, z, spec.collisionRadius, colliders[i]);
    if (res.collided) {
      x = res.x;
      z = res.z;
      speed *= 0.35;
      collided = true;
    }
  }

  // 6. Multi-bumper vehicle-to-vehicle collisions
  for (let i = 0; i < otherVehicles.length; i++) {
    const ov = otherVehicles[i];
    const myCircles = getVehicleBumperCircles(x, z, yaw, spec.id);
    const ovCircles =
      ov.kind !== undefined && ov.yaw !== undefined
        ? getVehicleBumperCircles(ov.x, ov.z, ov.yaw, ov.kind)
        : [{ x: ov.x, z: ov.z, r: ov.radius }];

    let vehicleHit = false;
    for (let a = 0; a < myCircles.length; a++) {
      const mc = myCircles[a];
      for (let b = 0; b < ovCircles.length; b++) {
        const oc = ovCircles[b];
        const dx = mc.x - oc.x;
        const dz = mc.z - oc.z;
        const minD = mc.r + oc.r;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          const d = Math.sqrt(Math.max(dSq, 1e-6));
          const push = minD - d;
          const nx = dSq > 1e-6 ? dx / d : Math.sin(yaw);
          const nz = dSq > 1e-6 ? dz / d : Math.cos(yaw);
          x += nx * push;
          z += nz * push;
          mc.x += nx * push;
          mc.z += nz * push;
          for (let k = a + 1; k < myCircles.length; k++) {
            myCircles[k].x += nx * push;
            myCircles[k].z += nz * push;
          }
          vehicleHit = true;
        }
      }
    }
    if (vehicleHit) {
      speed *= 0.3;
      collided = true;
    }
  }

  for (let i = 0; i < colliders.length; i++) {
    const res = resolveCircleAabb(x, z, spec.collisionRadius, colliders[i]);
    if (res.collided) {
      x = res.x;
      z = res.z;
      collided = true;
    }
  }

  const bound = clampToPlayableWorld(x, z);
  if (bound.hitBoundary) {
    x = bound.x;
    z = bound.z;
    speed *= 0.5;
    collided = true;
  }

  return {
    next: {
      x,
      z,
      yaw,
      speed,
      steerAngle,
      wheelSpinRad,
      pitchLean,
      rollLean,
    },
    collided,
  };
}

function getVehicleHalfLen(kind: VehicleKind): number {
  if (kind === 'kamaz') return 3.8;
  if (kind === 'zil130') return 3.3;
  if (kind === 'man') return 3.5;
  if (kind === 'combine' || kind === 'combine_claas' || kind === 'combine_nh') return 3.3;
  if (kind === 't150k') return 2.85;
  if (kind === 'k700') return 3.0;
  if (kind === 'fendt942' || kind === 'case380') return 2.7;
  if (kind === 'johnDeere') return 2.55;
  if (kind === 'mtz82' || kind === 'yumz6') return 2.2;
  if (kind === 'uaz452') return 2.25;
  if (kind === 't25') return 1.8;
  return 2.1;
}

/**
 * Determines whether an AI traffic vehicle should brake smoothly to avoid
 * colliding with a parked/player vehicle, another traffic car ahead, or the farmer.
 */
export function shouldTrafficVehicleYield(
  actor: {
    x: number;
    z: number;
    yaw: number;
    distMeters: number;
    kind: VehicleKind;
    routeMode?: 'loop' | 'linear';
  },
  otherTraffic: readonly {
    x: number;
    z: number;
    distMeters: number;
    kind: VehicleKind;
    routeMode?: 'loop' | 'linear';
  }[],
  fleetObstacles: readonly { x: number; z: number; kind: VehicleKind }[],
  farmer: { x: number; z: number },
  routeTotalLen: number,
): boolean {
  const fwdX = Math.sin(actor.yaw);
  const fwdZ = Math.cos(actor.yaw);
  const selfHalfLen = getVehicleHalfLen(actor.kind);

  // 1. Check farmer directly in front or very close
  const dfx = farmer.x - actor.x;
  const dfz = farmer.z - actor.z;
  const distFarmer = Math.hypot(dfx, dfz);
  const farmerForwardDot = distFarmer > 1e-4 ? (dfx * fwdX + dfz * fwdZ) / distFarmer : 1;
  if (distFarmer < 3.4 || (distFarmer < 6.5 && farmerForwardDot > 0.55)) {
    return true;
  }

  // 2. Check ALL fleet vehicles (active player + parked cars)
  for (let i = 0; i < fleetObstacles.length; i++) {
    const fv = fleetObstacles[i];
    const ox = fv.x - actor.x;
    const oz = fv.z - actor.z;
    const dist = Math.hypot(ox, oz);
    const minStop = selfHalfLen + getVehicleHalfLen(fv.kind) + 3.2;
    if (dist < minStop * 0.72) return true;
    if (dist < minStop + 3.2) {
      const forwardProj = ox * fwdX + oz * fwdZ;
      const sideOffset = Math.abs(ox * fwdZ - oz * fwdX);
      if (forwardProj > 0 && sideOffset < 3.4) {
        return true;
      }
    }
  }

  // 3. Check other AI traffic vehicles ahead
  for (let i = 0; i < otherTraffic.length; i++) {
    const ot = otherTraffic[i];
    const minGap = selfHalfLen + getVehicleHalfLen(ot.kind) + 3.8;
    if (actor.routeMode !== 'linear' && ot.routeMode !== 'linear') {
      const aheadLoop =
        (((ot.distMeters - actor.distMeters) % routeTotalLen) + routeTotalLen) % routeTotalLen;
      if (aheadLoop > 0.05 && aheadLoop < minGap) {
        return true;
      }
    }
    const ox = ot.x - actor.x;
    const oz = ot.z - actor.z;
    const dist = Math.hypot(ox, oz);
    if (dist > 0.05 && dist < minGap + 2.0) {
      const forwardProj = ox * fwdX + oz * fwdZ;
      const sideOffset = Math.abs(ox * fwdZ - oz * fwdX);
      if (forwardProj > 0 && sideOffset < 3.2) return true;
    }
  }

  return false;
}

/**
 * Steps GTA-style on-foot farmer movement relative to 360 camera yaw.
 */
export function stepFarmerPhysics(
  pose: FarmerPose,
  moveForward: number,
  moveRight: number,
  cameraYaw: number,
  sprinting: boolean,
  colliders: readonly BoxCollider[],
  vehicles: readonly { x: number; z: number; radius: number }[],
  dt: number,
): FarmerPose {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  let { x, z, yaw, speed, walkDist } = pose;
  const prevX = x;
  const prevZ = z;

  const mag = Math.hypot(moveForward, moveRight);
  const targetMaxSpeed = sprinting ? 7.6 : 4.4;

  if (mag > 0.05) {
    const nf = moveForward / mag;
    const nr = moveRight / mag;
    const dirX = Math.sin(cameraYaw) * nf - Math.cos(cameraYaw) * nr;
    const dirZ = Math.cos(cameraYaw) * nf + Math.sin(cameraYaw) * nr;
    const desiredYaw = Math.atan2(dirX, dirZ);

    let deltaYaw = desiredYaw - yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    yaw += deltaYaw * (1 - Math.exp(-12 * clampedDt));

    speed += (targetMaxSpeed - speed) * (1 - Math.exp(-10 * clampedDt));
    x += dirX * speed * clampedDt;
    z += dirZ * speed * clampedDt;
    walkDist += speed * clampedDt;
  } else {
    speed *= Math.exp(-14 * clampedDt);
    if (speed < 0.05) speed = 0;
  }

  if (isDeepWaterAt(x, z)) {
    x = prevX;
    z = prevZ;
    speed = 0;
  }

  const farmerRadius = 0.42;
  for (let i = 0; i < colliders.length; i++) {
    const res = resolveCircleAabb(x, z, farmerRadius, colliders[i]);
    if (res.collided) {
      x = res.x;
      z = res.z;
    }
  }

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const dx = x - v.x;
    const dz = z - v.z;
    const minD = farmerRadius + v.radius * 0.88;
    const dSq = dx * dx + dz * dz;
    if (dSq < minD * minD && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const push = minD - d;
      x += (dx / d) * push;
      z += (dz / d) * push;
    }
  }

  const bound = clampToPlayableWorld(x, z);
  return {
    x: bound.x,
    z: bound.z,
    yaw,
    speed,
    walkDist,
    sprinting: sprinting && mag > 0.05,
  };
}

/**
 * Computes closed highway loop pose for AI traffic at progress distance s (meters).
 */
export function sampleHighwayLoop(
  waypoints: readonly { x: number; z: number }[],
  distanceMeters: number,
): { x: number; z: number; yaw: number; totalLength: number } {
  if (waypoints.length < 2) {
    return { x: 0, z: 0, yaw: 0, totalLength: 1 };
  }
  const segLens: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < waypoints.length; i++) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % waypoints.length];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    segLens.push(l);
    totalLength += l;
  }

  let rem = ((distanceMeters % totalLength) + totalLength) % totalLength;
  for (let i = 0; i < waypoints.length; i++) {
    const segL = segLens[i];
    if (rem <= segL || i === waypoints.length - 1) {
      const a = waypoints[i];
      const b = waypoints[(i + 1) % waypoints.length];
      const t = segL > 1e-5 ? rem / segL : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
        totalLength,
      };
    }
    rem -= segL;
  }
  return { x: waypoints[0].x, z: waypoints[0].z, yaw: 0, totalLength };
}

/**
 * Samples an open linear route (e.g. N↔S Expressway entering & vanishing inside mountain tunnels).
 */
export function sampleLinearRoute(
  waypoints: readonly { x: number; z: number }[],
  distanceMeters: number,
): { x: number; z: number; yaw: number; totalLength: number; finished: boolean } {
  if (waypoints.length < 2) {
    return { x: 0, z: 0, yaw: 0, totalLength: 1, finished: false };
  }
  const segLens: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    segLens.push(l);
    totalLength += l;
  }

  if (distanceMeters >= totalLength) {
    const a = waypoints[waypoints.length - 2];
    const b = waypoints[waypoints.length - 1];
    return {
      x: b.x,
      z: b.z,
      yaw: Math.atan2(b.x - a.x, b.z - a.z),
      totalLength,
      finished: true,
    };
  }

  let rem = Math.max(0, distanceMeters);
  for (let i = 0; i < waypoints.length - 1; i++) {
    const segL = segLens[i];
    if (rem <= segL || i === waypoints.length - 2) {
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const t = segL > 1e-5 ? rem / segL : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
        totalLength,
        finished: false,
      };
    }
    rem -= segL;
  }
  return { x: waypoints[0].x, z: waypoints[0].z, yaw: 0, totalLength, finished: false };
}

export interface BoardableVehicleCandidate {
  source: 'fleet' | 'traffic';
  id: string;
  name: string;
  kind: VehicleKind;
  x: number;
  z: number;
  yaw: number;
  isMoving: boolean;
  doorX?: number;
  doorZ?: number;
  impX?: number;
  impZ?: number;
}

export interface BoardableMatch extends BoardableVehicleCandidate {
  dist: number;
}

/**
 * Finds the nearest parked fleet vehicle or moving AI traffic/field vehicle within boarding range
 * (checking vehicle center, cab door, and any attached trailer/implement).
 */
export function findNearestBoardableTarget(
  farmerX: number,
  farmerZ: number,
  candidates: readonly BoardableVehicleCandidate[],
  maxDist = 6.5,
): BoardableMatch | null {
  let best: BoardableMatch | null = null;
  let bestDist = maxDist;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    let d = Math.hypot(c.x - farmerX, c.z - farmerZ);
    if (c.doorX !== undefined && c.doorZ !== undefined) {
      d = Math.min(d, Math.hypot(c.doorX - farmerX, c.doorZ - farmerZ));
    }
    if (c.impX !== undefined && c.impZ !== undefined) {
      d = Math.min(d, Math.hypot(c.impX - farmerX, c.impZ - farmerZ) + 0.5);
    }
    if (d < bestDist) {
      bestDist = d;
      best = { ...c, dist: d };
    }
  }
  return best;
}

function wrapAnglePi(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Exact distance (m) from kingpin / hitch eye (local z = 0) back to the rear axle bogie center
 * for every semi-trailer and drawbar implement in the game.
 */
export function getImplementAxleLength(kind: ImplementKind): number {
  if (kind === 'semi_trailer_lowloader') return 8.1;
  if (kind === 'semi_trailer_timber') return 7.4;
  if (kind === 'semi_trailer_grain') return 6.65;
  if (kind === 'bale_collector_round') return 5.95;
  if (kind === 'bale_collector_square') return 5.75;
  if (kind === 'tanker_milk') return 4.2;
  if (kind === 'livestock_trailer' || kind === 'tanker_manure' || kind === 'tanker_water') return 3.5;
  if (
    kind === 'baler_round_silage' ||
    kind === 'baler_square_wheat' ||
    kind === 'seeder_amazone_6m' ||
    kind === 'cultivator_wide_8m'
  ) {
    return 3.6;
  }
  if (kind === 'trailer_2pts4') return 3.1;
  return 2.6;
}

export function getImplementWheelRadius(kind: ImplementKind): number {
  if (kind === 'semi_trailer_grain') return 0.51;
  if (kind === 'semi_trailer_timber') return 0.5;
  if (kind === 'semi_trailer_lowloader') return 0.42;
  if (kind === 'seeder_sz36') return 0.54;
  if (kind === 'bale_collector_square') return 0.46;
  if (kind === 'bale_collector_round') return 0.44;
  if (kind === 'trailer_2pts4') return 0.37;
  return 0.38;
}

/**
 * Exact RK2 Non-Holonomic Kingpin-to-Bogie Tractrix Kinematics for ALL semi-trailers & trailers:
 * - Zero rotation when stopped (`moveDist === 0` -> trailer never slides sideways at rest!)
 * - True inner corner off-tracking with zero lateral rear-bogie slip when driving forward
 * - Authentic opposite-sense trailer articulation when backing up (`speed < 0`)
 * - Physical fifth-wheel / drawbar jackknife stop (`maxArticulationRad`)
 */
export function stepArticulatedTrailer(opts: {
  prevHitchX: number;
  prevHitchZ: number;
  nextHitchX: number;
  nextHitchZ: number;
  tractorYaw: number;
  trailerYaw: number;
  wheelSpinRad: number;
  axleLength: number;
  wheelRadius: number;
  maxArticulationRad?: number;
}): { x: number; z: number; yaw: number; wheelSpinRad: number } {
  const {
    prevHitchX,
    prevHitchZ,
    nextHitchX,
    nextHitchZ,
    tractorYaw,
    axleLength,
    wheelRadius,
    maxArticulationRad = 1.28, // ~73.3° fifth-wheel articulation stop
  } = opts;

  const dx = nextHitchX - prevHitchX;
  const dz = nextHitchZ - prevHitchZ;
  const moveDist = Math.hypot(dx, dz);

  // Completely stationary -> preserve exact articulation angle (zero dry-pavement drift!)
  if (moveDist < 1e-6) {
    let yaw = opts.trailerYaw;
    const diff = wrapAnglePi(tractorYaw - yaw);
    if (diff > maxArticulationRad) yaw = wrapAnglePi(tractorYaw - maxArticulationRad);
    else if (diff < -maxArticulationRad) yaw = wrapAnglePi(tractorYaw + maxArticulationRad);
    return { x: nextHitchX, z: nextHitchZ, yaw, wheelSpinRad: opts.wheelSpinRad };
  }

  // Teleport / reset guard -> align cleanly behind tractor
  if (moveDist > 3.5) {
    return {
      x: nextHitchX,
      z: nextHitchZ,
      yaw: tractorYaw,
      wheelSpinRad: opts.wheelSpinRad,
    };
  }

  const L = Math.max(1.2, axleLength);
  const wr = Math.max(0.15, wheelRadius);
  const steps = Math.max(1, Math.ceil(moveDist / 0.2));
  const sx = dx / steps;
  const sz = dz / steps;

  let yaw = opts.trailerYaw;
  let spin = opts.wheelSpinRad;

  for (let i = 0; i < steps; i++) {
    // RK2 midpoint integration of d(yaw) = d_lat / L where left-normal n = (cos(yaw), -sin(yaw))
    const lat1 = sx * Math.cos(yaw) - sz * Math.sin(yaw);
    const midYaw = yaw + 0.5 * (lat1 / L);
    const lat = sx * Math.cos(midYaw) - sz * Math.sin(midYaw);
    const long = sx * Math.sin(midYaw) + sz * Math.cos(midYaw);
    yaw = wrapAnglePi(yaw + lat / L);
    spin = (spin + long / wr) % (Math.PI * 2);
  }

  // Enforce physical fifth-wheel / drawbar jackknife stop
  const diff = wrapAnglePi(tractorYaw - yaw);
  if (diff > maxArticulationRad) {
    yaw = wrapAnglePi(tractorYaw - maxArticulationRad);
  } else if (diff < -maxArticulationRad) {
    yaw = wrapAnglePi(tractorYaw + maxArticulationRad);
  }

  return {
    x: nextHitchX,
    z: nextHitchZ,
    yaw,
    wheelSpinRad: spin,
  };
}
