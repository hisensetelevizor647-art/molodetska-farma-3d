export type HatStyle = 'straw' | 'cap' | 'helmet' | 'none';

export type SkinPresetId = 'classic_farmer' | 'tractor_mechanic' | 'pro_agronomist' | 'custom';

export interface PlayerSkinConfig {
  presetId: SkinPresetId;
  hatStyle: HatStyle;
  hatColor: number;
  shirtColor: number;
  overallsColor: number;
  skinColor: number;
  bootsColor: number;
}

export interface SkinPresetOption {
  id: Exclude<SkinPresetId, 'custom'>;
  label: string;
  description: string;
  skin: PlayerSkinConfig;
}

export interface HatStyleOption {
  id: HatStyle;
  label: string;
}

export interface SkinColorOption {
  hex: number;
  label: string;
}

export const PLAYER_SKIN_STORAGE_KEY = 'molodetska_player_skin_v1';

export const HAT_STYLES: readonly HatStyleOption[] = [
  { id: 'straw', label: 'Соломʼяний' },
  { id: 'cap', label: 'Кепка' },
  { id: 'helmet', label: 'Каска' },
  { id: 'none', label: 'Без шапки' },
];

export const HAT_COLORS: readonly SkinColorOption[] = [
  { hex: 0xd9b36c, label: 'Солома' },
  { hex: 0x2e7d32, label: 'Зелений' },
  { hex: 0x1e3a8a, label: 'Синій' },
  { hex: 0xb91c1c, label: 'Червоний' },
  { hex: 0xf59e0b, label: 'Жовтий' },
  { hex: 0x374151, label: 'Графіт' },
];

export const SHIRT_COLORS: readonly SkinColorOption[] = [
  { hex: 0xb8382c, label: 'Червона' },
  { hex: 0x2f6a3b, label: 'Зелена' },
  { hex: 0x2563eb, label: 'Синя' },
  { hex: 0xd97706, label: 'Бурштинова' },
  { hex: 0xf3f4f6, label: 'Біла' },
  { hex: 0x6d28d9, label: 'Фіолетова' },
];

export const PANTS_COLORS: readonly SkinColorOption[] = [
  { hex: 0x284e7d, label: 'Джинс' },
  { hex: 0x374151, label: 'Темно-сірий' },
  { hex: 0x3f6212, label: 'Олива' },
  { hex: 0x5c4033, label: 'Коричневий' },
  { hex: 0x1e293b, label: 'Графіт' },
  { hex: 0x7c2d12, label: 'Теракота' },
];

export const SKIN_TONES: readonly SkinColorOption[] = [
  { hex: 0xf2c9a0, label: 'Світлий' },
  { hex: 0xe6bc96, label: 'Теплий' },
  { hex: 0xd9a77e, label: 'Засмаглий' },
  { hex: 0xb8845a, label: 'Смуглявий' },
  { hex: 0x8d5b3c, label: 'Темний' },
];

export const BOOTS_COLORS: readonly SkinColorOption[] = [
  { hex: 0x3b2a22, label: 'Коричневі' },
  { hex: 0x1f2937, label: 'Чорні' },
  { hex: 0x14532d, label: 'Зелені' },
  { hex: 0x78350f, label: 'Руді' },
  { hex: 0xca8a04, label: 'Жовті' },
];

export const SKIN_PRESETS: readonly SkinPresetOption[] = [
  {
    id: 'classic_farmer',
    label: 'Класичний фермер',
    description: 'Соломʼяний капелюх, червона сорочка, синій комбінезон',
    skin: {
      presetId: 'classic_farmer',
      hatStyle: 'straw',
      hatColor: 0xd9b36c,
      shirtColor: 0xb8382c,
      overallsColor: 0x284e7d,
      skinColor: 0xe6bc96,
      bootsColor: 0x3b2a22,
    },
  },
  {
    id: 'tractor_mechanic',
    label: 'Механік-тракторист',
    description: 'Зелена кепка, графітовий комбінезон, жовті черевики',
    skin: {
      presetId: 'tractor_mechanic',
      hatStyle: 'cap',
      hatColor: 0x2e7d32,
      shirtColor: 0x2f6a3b,
      overallsColor: 0x374151,
      skinColor: 0xd9a77e,
      bootsColor: 0xca8a04,
    },
  },
  {
    id: 'pro_agronomist',
    label: 'Агроном-профі',
    description: 'Жовта каска, біла сорочка, оливковий комбінезон',
    skin: {
      presetId: 'pro_agronomist',
      hatStyle: 'helmet',
      hatColor: 0xf59e0b,
      shirtColor: 0xf3f4f6,
      overallsColor: 0x3f6212,
      skinColor: 0xf2c9a0,
      bootsColor: 0x1f2937,
    },
  },
];

export const DEFAULT_PLAYER_SKIN: PlayerSkinConfig = {
  ...SKIN_PRESETS[0].skin,
};

function normalizeColor(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(0xffffff, Math.floor(value)));
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      return parseInt(cleaned, 16);
    }
  }
  return fallback;
}

function normalizeHatStyle(value: unknown, fallback: HatStyle): HatStyle {
  if (value === 'straw' || value === 'cap' || value === 'helmet' || value === 'none') {
    return value;
  }
  return fallback;
}

function normalizePresetId(value: unknown, fallback: SkinPresetId): SkinPresetId {
  if (
    value === 'classic_farmer' ||
    value === 'tractor_mechanic' ||
    value === 'pro_agronomist' ||
    value === 'custom'
  ) {
    return value;
  }
  return fallback;
}

export function normalizePlayerSkin(raw: unknown): PlayerSkinConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PLAYER_SKIN };
  }
  const obj = raw as Record<string, unknown>;
  const presetId = normalizePresetId(obj.presetId, DEFAULT_PLAYER_SKIN.presetId);
  const presetBase =
    SKIN_PRESETS.find((p) => p.id === presetId)?.skin ?? DEFAULT_PLAYER_SKIN;
  return {
    presetId,
    hatStyle: normalizeHatStyle(obj.hatStyle, presetBase.hatStyle),
    hatColor: normalizeColor(obj.hatColor, presetBase.hatColor),
    shirtColor: normalizeColor(obj.shirtColor, presetBase.shirtColor),
    overallsColor: normalizeColor(obj.overallsColor, presetBase.overallsColor),
    skinColor: normalizeColor(obj.skinColor, presetBase.skinColor),
    bootsColor: normalizeColor(obj.bootsColor, presetBase.bootsColor),
  };
}

export function loadSavedPlayerSkin(): PlayerSkinConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PLAYER_SKIN };
  }
  try {
    const raw = window.localStorage.getItem(PLAYER_SKIN_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_PLAYER_SKIN };
    }
    return normalizePlayerSkin(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PLAYER_SKIN };
  }
}

export function savePlayerSkin(skin: PlayerSkinConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    const normalized = normalizePlayerSkin(skin);
    window.localStorage.setItem(PLAYER_SKIN_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
}
