export type PaintPresetId =
  | 'cherry'
  | 'safari'
  | 'taiga'
  | 'cobalt'
  | 'alpine'
  | 'ochre';

export type LightingPresetId = 'hillside' | 'studio' | 'night';

export type CameraPresetId =
  | 'photo'
  | 'front'
  | 'side'
  | 'rear'
  | 'interior'
  | 'engine'
  | 'underbody';

export interface PaintPreset {
  id: PaintPresetId;
  label: string;
  hex: string;
  clearcoat: number;
  metalness: number;
  roughness: number;
}

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  bgHex: string;
  fogHex: string;
  fogDensity: number;
  exposure: number;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface NivaSpecs {
  /** Overall length in meters */
  length: number;
  /** Overall body width in meters */
  width: number;
  /** Overall height in meters */
  height: number;
  /** Distance between front and rear axle centers */
  wheelbase: number;
  /** Left-right wheel center track width */
  trackWidth: number;
  /** Front axle Z coordinate (+Z is front) */
  frontAxleZ: number;
  /** Rear axle Z coordinate (-Z is rear) */
  rearAxleZ: number;
  /** Outer tire radius in meters */
  wheelRadius: number;
  /** Tire section width in meters */
  tireWidth: number;
  /** Rim radius in meters */
  rimRadius: number;
  /** Floor pan bottom Y height above ground */
  chassisClearanceY: number;
  /** Body beltline Y height */
  beltlineY: number;
  /** Roofline Y height */
  roofY: number;
}

/**
 * Accurate VAZ-2121 Lada Niva proportions in meters.
 * Coordinate convention:
 *   +Y = up (ground plane at Y = 0)
 *   +Z = front of vehicle
 *   +X = driver-right (vehicle's left side when facing +Z; note right-handed: +X is left of car facing +Z, -X is right of car facing +Z)
 */
export const NIVA_SPECS: NivaSpecs = {
  length: 3.74,
  width: 1.68,
  height: 1.64,
  wheelbase: 2.20,
  trackWidth: 1.44,
  frontAxleZ: 1.12,
  rearAxleZ: -1.08,
  wheelRadius: 0.345,
  tireWidth: 0.215,
  rimRadius: 0.205,
  chassisClearanceY: 0.27,
  beltlineY: 1.02,
  roofY: 1.63,
};

export const PAINT_PRESETS: readonly PaintPreset[] = [
  {
    id: 'cherry',
    label: 'Вишнева (Коррида)',
    hex: '#7A1D14',
    clearcoat: 1.0,
    metalness: 0.14,
    roughness: 0.2,
  },
  {
    id: 'safari',
    label: 'Бежевий (Сафарі)',
    hex: '#C4B38E',
    clearcoat: 0.85,
    metalness: 0.08,
    roughness: 0.28,
  },
  {
    id: 'taiga',
    label: 'Тайга (Хакі)',
    hex: '#26402F',
    clearcoat: 0.85,
    metalness: 0.1,
    roughness: 0.28,
  },
  {
    id: 'cobalt',
    label: 'Балтика (Синій)',
    hex: '#1D4273',
    clearcoat: 0.95,
    metalness: 0.16,
    roughness: 0.24,
  },
  {
    id: 'alpine',
    label: 'Білий (Арктика)',
    hex: '#E4E6E1',
    clearcoat: 0.9,
    metalness: 0.05,
    roughness: 0.24,
  },
  {
    id: 'ochre',
    label: 'Охра (Золотиста)',
    hex: '#BF7E1B',
    clearcoat: 0.9,
    metalness: 0.12,
    roughness: 0.25,
  },
];

export const LIGHTING_PRESETS: readonly LightingPreset[] = [
  {
    id: 'hillside',
    label: 'Пагорби',
    bgHex: '#8FA8B8',
    fogHex: '#9EB3BF',
    fogDensity: 0.012,
    exposure: 1.12,
  },
  {
    id: 'studio',
    label: 'Студія',
    bgHex: '#181A1F',
    fogHex: '#181A1F',
    fogDensity: 0.018,
    exposure: 1.18,
  },
  {
    id: 'night',
    label: 'Ніч',
    bgHex: '#0B111E',
    fogHex: '#0D1526',
    fogDensity: 0.018,
    exposure: 1.05,
  },
];

export const CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'photo',
    label: 'Ракурс фото',
    position: [-3.45, 1.38, 3.65],
    target: [0.0, 0.78, 0.05],
  },
  {
    id: 'front',
    label: 'Передок',
    position: [0.0, 1.05, 4.35],
    target: [0.0, 0.78, 0.2],
  },
  {
    id: 'side',
    label: 'Профіль',
    position: [-4.65, 1.05, 0.05],
    target: [0.0, 0.82, 0.0],
  },
  {
    id: 'rear',
    label: 'Задня частина',
    position: [2.85, 1.35, -3.55],
    target: [0.0, 0.80, -0.25],
  },
  {
    id: 'interior',
    label: 'Салон',
    position: [-1.18, 1.48, -0.52],
    target: [0.18, 0.96, 0.55],
  },
  {
    id: 'engine',
    label: 'Двигун',
    position: [-1.38, 1.56, 1.38],
    target: [0.0, 0.76, 1.22],
  },
  {
    id: 'underbody',
    label: 'Підвіска',
    position: [-2.65, 0.42, 2.35],
    target: [0.0, 0.36, 0.2],
  },
];

export function getPaintPreset(id: PaintPresetId): PaintPreset {
  return PAINT_PRESETS.find((p) => p.id === id) ?? PAINT_PRESETS[0];
}

export function getLightingPreset(id: LightingPresetId): LightingPreset {
  return LIGHTING_PRESETS.find((l) => l.id === id) ?? LIGHTING_PRESETS[0];
}

export function getCameraPreset(id: CameraPresetId): CameraPreset {
  return CAMERA_PRESETS.find((c) => c.id === id) ?? CAMERA_PRESETS[0];
}
