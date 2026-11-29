import type {
  BridgeSpec,
  MapBuildingFootprint,
  MapFieldSpec,
  MapLandmarkIcon,
  MapRoadSegment,
} from './types';

export const MAP_SCALE = 3;
export const PLAYABLE_HALF_EXTENT = 240 * MAP_SCALE; // 720m -> 1440x1440m Farm region
/** Separate 1.5x Expanded West City ("Місто" + Хлібозавод) connected by the Grand West Highway Crossing */
export const PLAYABLE_MIN_X = -1580;
export const CITY_BOUNDS = {
  minX: -1510,
  maxX: -770,
  minZ: -375,
  maxZ: 435,
} as const;
export const CITY_BREAD_FACTORY_POS = { x: -1415, z: -265 } as const;
export const CITY_DAIRY_PLANT_POS = { x: -1415, z: 280 } as const;
export const CITY_CONSTRUCTION_POS = { x: -1285, z: 280 } as const;
export const CITY_ENTRANCE_GATE_POS = { x: -750, z: -12 } as const;
export const WATER_LEVEL_Y = -0.95;

const S = MAP_SCALE;
const RW = 2.45; // River width scale factor (wide realistic river without dwarfing bridges)

/**
 * Main winding blue river centerline scaled 3x across the 1440x1440m map:
 * NW Reservoir Dam -> West Bend -> Central Bridge -> Sheep Peninsula Loop -> SE Port Sea.
 */
export const RIVER_POLYLINE: readonly { x: number; z: number; halfW: number }[] = [
  { x: -162 * S, z: -148 * S, halfW: 11.5 * RW },
  { x: -136 * S, z: -108 * S, halfW: 11.5 * RW },
  { x: -116 * S, z: -56 * S, halfW: 11.0 * RW },
  { x: -124 * S, z: -4 * S, halfW: 10.5 * RW },
  { x: -124 * S, z: 34 * S, halfW: 11.5 * RW },
  { x: -86 * S, z: 44 * S, halfW: 10.5 * RW },
  { x: -36 * S, z: 19 * S, halfW: 11.0 * RW },
  { x: -12 * S, z: 16 * S, halfW: 10.5 * RW },
  { x: 12 * S, z: -4 * S, halfW: 11.0 * RW },
  { x: 36 * S, z: -56 * S, halfW: 11.5 * RW },
  { x: 64 * S, z: -76 * S, halfW: 11.0 * RW },
  { x: 100 * S, z: -72 * S, halfW: 11.5 * RW },
  { x: 132 * S, z: -32 * S, halfW: 11.5 * RW },
  { x: 126 * S, z: -4 * S, halfW: 10.5 * RW },
  { x: 120 * S, z: 48 * S, halfW: 12.0 * RW },
  { x: 112 * S, z: 102 * S, halfW: 14.5 * RW },
  { x: 152 * S, z: 174 * S, halfW: 20.0 * RW },
  { x: 210 * S, z: 224 * S, halfW: 34.0 * RW },
];

/**
 * North-East mountain creek draining from the northern ridge into the central river bend.
 */
export const NE_CREEK_POLYLINE: readonly { x: number; z: number; halfW: number }[] = [
  { x: 42 * S, z: -236 * S, halfW: 4.2 * RW },
  { x: 52 * S, z: -182 * S, halfW: 4.0 * RW },
  { x: 48 * S, z: -132 * S, halfW: 3.8 * RW },
  { x: 44 * S, z: -84 * S, halfW: 4.6 * RW },
];

export const FARM_BRIDGES: readonly BridgeSpec[] = [
  {
    id: 'bridge_nw_dam',
    label: 'Гідродамба (Північний Захід)',
    x: -180 * S,
    z: -176 * S,
    width: 12.5,
    length: 234,
    yaw: Math.atan2(-52, 60),
    deckY: 2.6,
  },
  {
    id: 'bridge_ns_center',
    label: 'Центральний 6-смуговий міст головної траси',
    x: -36 * S,
    z: 19 * S,
    width: 25.4,
    length: 114,
    yaw: 0,
    deckY: 1.45,
  },
  {
    id: 'bridge_ew_west',
    label: 'Західний віадук через річку',
    x: -122 * S,
    z: -4 * S,
    width: 11.8,
    length: 126,
    yaw: Math.PI / 2,
    deckY: 1.4,
  },
  {
    id: 'bridge_ew_center',
    label: 'Центральний міст віадука',
    x: 12 * S,
    z: -4 * S,
    width: 11.8,
    length: 142,
    yaw: Math.PI / 2,
    deckY: 1.4,
  },
  {
    id: 'bridge_ew_east',
    label: 'Східний міст (Залізничний напрямок)',
    x: 126 * S,
    z: -4 * S,
    width: 11.8,
    length: 128,
    yaw: Math.PI / 2,
    deckY: 1.4,
  },
  {
    id: 'bridge_peninsula_north',
    label: 'Міст на Овечий півострів',
    x: 64 * S,
    z: -76 * S,
    width: 10.8,
    length: 114,
    yaw: 0,
    deckY: 1.25,
  },
  {
    id: 'bridge_ne_creek',
    label: 'Північний міст через струмок',
    x: 52 * S,
    z: -182 * S,
    width: 10.8,
    length: 76,
    yaw: Math.PI / 2,
    deckY: 0.95,
  },
  {
    id: 'bridge_se_harbor',
    label: 'Портовий міст (Південний Схід)',
    x: 156 * S,
    z: 177.3 * S,
    width: 11.8,
    length: 236,
    yaw: Math.atan2(88, -71),
    deckY: 1.55,
  },
];

/**
 * 3D 6-Lane Mountain Highway Tunnel Portals at North & South map ends (x = -108).
 * Player vehicles cannot enter; AI NPC traffic drives cleanly through both portals.
 */
export const HIGHWAY_TUNNEL_PORTALS = {
  north: { x: -36 * S, z: -229 * S, yaw: 0 },
  south: { x: -36 * S, z: 229 * S, yaw: Math.PI },
} as const;

export const EXPRESSWAY_LANES: readonly {
  id: 'sb_0' | 'sb_1' | 'sb_2' | 'nb_0' | 'nb_1' | 'nb_2';
  direction: 'sb' | 'nb';
  points: readonly { x: number; z: number }[];
}[] = [
  // Right-hand 3 Southbound lanes (+Z, West side of median)
  {
    id: 'sb_0',
    direction: 'sb',
    points: [
      { x: -36 * S - 9.4, z: -242 * S },
      { x: -36 * S - 9.4, z: 242 * S },
    ],
  },
  {
    id: 'sb_1',
    direction: 'sb',
    points: [
      { x: -36 * S - 5.8, z: -242 * S },
      { x: -36 * S - 5.8, z: 242 * S },
    ],
  },
  {
    id: 'sb_2',
    direction: 'sb',
    points: [
      { x: -36 * S - 2.2, z: -242 * S },
      { x: -36 * S - 2.2, z: 242 * S },
    ],
  },
  // Right-hand 3 Northbound lanes (-Z, East side of median)
  {
    id: 'nb_0',
    direction: 'nb',
    points: [
      { x: -36 * S + 9.4, z: 242 * S },
      { x: -36 * S + 9.4, z: -242 * S },
    ],
  },
  {
    id: 'nb_1',
    direction: 'nb',
    points: [
      { x: -36 * S + 5.8, z: 242 * S },
      { x: -36 * S + 5.8, z: -242 * S },
    ],
  },
  {
    id: 'nb_2',
    direction: 'nb',
    points: [
      { x: -36 * S + 2.2, z: 242 * S },
      { x: -36 * S + 2.2, z: -242 * S },
    ],
  },
];

export const EXPRESSWAY_SOUTHBOUND_LINE = EXPRESSWAY_LANES[1].points;
export const EXPRESSWAY_NORTHBOUND_LINE = EXPRESSWAY_LANES[4].points;

/**
 * Complete interconnected paved & dirt road network (central 6-lane highway + 2-lane farm roads).
 */
export const MAP_ROADS: readonly MapRoadSegment[] = [
  // Main 6-lane North-South Expressway entering NPC-only tunnels at North & South ends
  { x1: -36 * S, z1: -238 * S, x2: -36 * S, z2: 238 * S, width: 24.0, surface: 'asphalt', lanes: 6 },

  // Grand East-West Viaduct Highway (z = -12) — full uniform 9.8m width across the entire map!
  { x1: -224 * S, z1: -4 * S, x2: 204 * S, z2: -4 * S, width: 9.8, surface: 'asphalt' },

  // North Perimeter Highway -> East Coast Road -> SE Harbor Beltway
  { x1: -36 * S, z1: -182 * S, x2: 186 * S, z2: -182 * S, width: 8.8, surface: 'asphalt' },
  { x1: 186 * S, z1: -182 * S, x2: 204 * S, z2: -158 * S, width: 8.8, surface: 'asphalt' },
  { x1: 204 * S, z1: -158 * S, x2: 204 * S, z2: 138 * S, width: 8.8, surface: 'asphalt' },
  { x1: 204 * S, z1: 138 * S, x2: 196 * S, z2: 145 * S, width: 8.8, surface: 'asphalt' },
  { x1: 196 * S, z1: 145 * S, x2: 108 * S, z2: 216 * S, width: 8.8, surface: 'asphalt' },
  { x1: 108 * S, z1: 216 * S, x2: -36 * S, z2: 216 * S, width: 8.8, surface: 'asphalt' },

  // North-West Hydro Dam Highway Loop (cleanly clear of dam basin & river bend)
  { x1: -36 * S, z1: -182 * S, x2: -102 * S, z2: -206 * S, width: 8.4, surface: 'asphalt' },
  { x1: -102 * S, z1: -206 * S, x2: -154 * S, z2: -206 * S, width: 8.4, surface: 'asphalt' },
  { x1: -154 * S, z1: -206 * S, x2: -206 * S, z2: -146 * S, width: 8.8, surface: 'asphalt' },
  { x1: -206 * S, z1: -146 * S, x2: -202 * S, z2: -116 * S, width: 8.4, surface: 'asphalt' },
  { x1: -202 * S, z1: -116 * S, x2: -158 * S, z2: -104 * S, width: 8.4, surface: 'asphalt' },
  { x1: -158 * S, z1: -104 * S, x2: -158 * S, z2: -4 * S, width: 8.4, surface: 'asphalt' },
  { x1: -158 * S, z1: -104 * S, x2: -108 * S, z2: -154 * S, width: 7.6, surface: 'asphalt' },
  { x1: -108 * S, z1: -154 * S, x2: -36 * S, z2: -182 * S, width: 7.6, surface: 'asphalt' },

  // North-East Spur & Pig Farm Branch
  { x1: 64 * S, z1: -182 * S, x2: 64 * S, z2: -4 * S, width: 7.8, surface: 'asphalt' },
  { x1: 148 * S, z1: -182 * S, x2: 156 * S, z2: -206 * S, width: 6.5, surface: 'dirt' },

  // Central Home Farmstead Roads, Silo Loop & Village Neighborhood Streets
  { x1: -36 * S, z1: 62 * S, x2: 82 * S, z2: 62 * S, width: 8.2, surface: 'asphalt' },
  { x1: 46 * S, z1: 62 * S, x2: 46 * S, z2: 138 * S, width: 7.6, surface: 'asphalt' },
  { x1: 82 * S, z1: 62 * S, x2: 82 * S, z2: 138 * S, width: 7.2, surface: 'asphalt' },
  { x1: 46 * S, z1: 100 * S, x2: 82 * S, z2: 100 * S, width: 6.8, surface: 'asphalt' },
  { x1: 82 * S, z1: 138 * S, x2: -36 * S, z2: 138 * S, width: 7.6, surface: 'asphalt' },
  { x1: 28 * S, z1: 62 * S, x2: 28 * S, z2: 42.5 * S, width: 6.4, surface: 'dirt' },
  { x1: 64 * S, z1: -4 * S, x2: 106 * S, z2: -34 * S, width: 6.4, surface: 'dirt' },

  // East Railway Village & Depot Loop Streets
  { x1: 204 * S, z1: -42 * S, x2: 226 * S, z2: -42 * S, width: 7.0, surface: 'asphalt' },
  { x1: 226 * S, z1: -42 * S, x2: 226 * S, z2: 22 * S, width: 7.0, surface: 'asphalt' },
  { x1: 204 * S, z1: 22 * S, x2: 226 * S, z2: 22 * S, width: 7.0, surface: 'asphalt' },

  // South-West Town Street Grid (Bakery, Market, Dealership Showroom, Car Wash, Mill, Residential Streets)
  { x1: -36 * S, z1: 138 * S, x2: -214 * S, z2: 138 * S, width: 8.0, surface: 'asphalt' },
  { x1: -214 * S, z1: 138 * S, x2: -214 * S, z2: 216 * S, width: 8.0, surface: 'asphalt' },
  { x1: -214 * S, z1: 216 * S, x2: -36 * S, z2: 216 * S, width: 8.0, surface: 'asphalt' },
  { x1: -138 * S, z1: 138 * S, x2: -138 * S, z2: 216 * S, width: 7.8, surface: 'asphalt' },
  // Clean non-overlapping neighborhood streets connecting homes, bakery, car wash & dealership
  { x1: -214 * S, z1: 176 * S, x2: -62 * S, z2: 176 * S, width: 7.2, surface: 'asphalt' },
  { x1: -180 * S, z1: 138 * S, x2: -180 * S, z2: 216 * S, width: 7.2, surface: 'asphalt' },
  { x1: -108 * S, z1: 176 * S, x2: -108 * S, z2: 216 * S, width: 8.4, surface: 'asphalt' }, // Shop Dealership avenue
  { x1: -62 * S, z1: 138 * S, x2: -62 * S, z2: 216 * S, width: 7.4, surface: 'asphalt' }, // Car Wash & East Town street

  // West Sawmill & Spinnery Links
  { x1: -214 * S, z1: -4 * S, x2: -214 * S, z2: 138 * S, width: 7.0, surface: 'dirt' },
  { x1: -158 * S, z1: 12 * S, x2: -190 * S, z2: 12 * S, width: 6.8, surface: 'dirt' },

  // =========================================================================
  // SEPARATE 1.5x EXPANDED UKRAINIAN CITY ("МІСТО" + ХЛІБОЗАВОД) — Full Urban Grid!
  // =========================================================================
  // Grand Highway Crossing from Farm West Viaduct (-672, -12) straight through City Main Boulevard (-1480, -12)
  { x1: -224 * S, z1: -4 * S, x2: -1480, z2: -12, width: 14.0, surface: 'asphalt' },
  // 6 Major East-West City Avenues (spanning 740m x 810m!)
  { x1: -800, z1: -340, x2: -1480, z2: -340, width: 11.0, surface: 'asphalt' },
  { x1: -800, z1: -210, x2: -1480, z2: -210, width: 11.0, surface: 'asphalt' },
  { x1: -800, z1: -105, x2: -1480, z2: -105, width: 10.5, surface: 'asphalt' },
  { x1: -800, z1: 110, x2: -1480, z2: 110, width: 11.0, surface: 'asphalt' },
  { x1: -800, z1: 240, x2: -1480, z2: 240, width: 11.0, surface: 'asphalt' },
  { x1: -800, z1: 380, x2: -1480, z2: 380, width: 11.0, surface: 'asphalt' },
  // 6 Major North-South City Prospekts
  { x1: -800, z1: -340, x2: -800, z2: 380, width: 11.5, surface: 'asphalt' },
  { x1: -940, z1: -340, x2: -940, z2: 380, width: 11.0, surface: 'asphalt' },
  { x1: -1080, z1: -340, x2: -1080, z2: 380, width: 11.0, surface: 'asphalt' },
  { x1: -1220, z1: -340, x2: -1220, z2: 380, width: 11.0, surface: 'asphalt' },
  { x1: -1350, z1: -340, x2: -1350, z2: 380, width: 11.0, surface: 'asphalt' },
  { x1: -1480, z1: -340, x2: -1480, z2: 380, width: 11.5, surface: 'asphalt' },
];

/**
 * Closed AI traffic perimeter circuit (cars, tractors, trucks cruising in loops).
 */
export const HIGHWAY_LOOP_WAYPOINTS: readonly { x: number; z: number }[] = [
  { x: -36 * S, z: -182 * S },
  { x: 186 * S, z: -182 * S },
  { x: 204 * S, z: -158 * S },
  { x: 204 * S, z: 138 * S },
  { x: 196 * S, z: 145 * S },
  { x: 108 * S, z: 216 * S },
  { x: -36 * S, z: 216 * S },
  { x: -36 * S, z: 62 * S },
  { x: -36 * S, z: -4 * S },
];

/**
 * Center of the separate Ukrainian City ("Місто") on Main Boulevard west of the Farm Highway Crossing.
 */
export const CITY_CENTER_POS = {
  x: -1010,
  z: -12,
} as const;

/**
 * Closed City Boulevard NPC traffic loop circling the 1.5x expanded Ukrainian City ("Місто" & Bread Factory!).
 */
export const CITY_TRAFFIC_LOOP: readonly { x: number; z: number }[] = [
  { x: -1480, z: -340 },
  { x: -800, z: -340 },
  { x: -800, z: 380 },
  { x: -1480, z: 380 },
];

/**
 * Inner City Avenue & Bus Terminal NPC traffic loop (passes Central Park, Bus Station & Supermarkets!).
 */
export const CITY_INNER_LOOP: readonly { x: number; z: number }[] = [
  { x: -1080, z: -105 },
  { x: -940, z: -105 },
  { x: -940, z: 110 },
  { x: -1080, z: 110 },
];

/**
 * 4 City Bus Stops ("Зупинки") where NPC buses pause with flashing blinkers and waiting citizens stand!
 */
export const CITY_BUS_STOPS: readonly { id: string; label: string; x: number; z: number; yaw: number }[] = [
  { id: 'stop_bus_station', label: 'Зупинка «Автовокзал»', x: -1042, z: -22, yaw: 0 },
  { id: 'stop_south', label: 'Зупинка «Південний мкрн»', x: -1010, z: 229, yaw: Math.PI },
  { id: 'stop_market', label: 'Зупинка «Супермаркет»', x: -898, z: -115, yaw: 0 },
  { id: 'stop_west', label: 'Зупинка «Західний пр-т»', x: -1208, z: -2, yaw: Math.PI * 0.5 },
];

/**
 * 16 Brown Plowed Crop Fields + 4 Lush Green Grass Meadows scaled cleanly across the 1440m map.
 */
const FW = 2.45;
export const MAP_FIELDS: readonly MapFieldSpec[] = [
  { id: 'field_nw_plateau', label: 'Північно-Західне поле', x: -186 * S, z: -68 * S, width: 28 * FW, length: 34 * FW, kind: 'crop', cropType: 'grain', price: 3800 },
  { id: 'field_ns_1', label: 'Поле №1 (Центральна траса)', x: -66 * S, z: -142 * S, width: 32 * FW, length: 34 * FW, kind: 'crop', cropType: 'grain', price: 4200 },
  { id: 'field_ns_2', label: 'Поле №2 (Пшениця)', x: -66 * S, z: -96 * S, width: 32 * FW, length: 34 * FW, kind: 'crop', cropType: 'grain', price: 4200 },
  { id: 'field_ns_3', label: 'Поле №3 (Ячмінь)', x: -66 * S, z: -50 * S, width: 30 * FW, length: 30 * FW, kind: 'crop', cropType: 'grain', price: 3400 },
  { id: 'field_west_bend', label: 'Заплавне поле', x: -80 * S, z: 76 * S, width: 26 * FW, length: 24 * FW, kind: 'crop', cropType: 'sunflower', price: 2600 },
  { id: 'field_sw_1', label: 'Південно-Західне поле', x: -178 * S, z: 102 * S, width: 28 * FW, length: 24 * FW, kind: 'crop', cropType: 'grain', price: 2900 },
  { id: 'field_sw_2', label: 'Поле біля Міста', x: -112 * S, z: 102 * S, width: 30 * FW, length: 24 * FW, kind: 'crop', cropType: 'sunflower', price: 3100 },
  { id: 'field_sw_south', label: 'Міське поле', x: -108 * S, z: 158 * S, width: 32 * FW, length: 26 * FW, kind: 'crop', cropType: 'grain', price: 3500 },
  { id: 'field_n_central', label: 'Північне поле', x: 10 * S, z: -142 * S, width: 42 * FW, length: 26 * FW, kind: 'crop', cropType: 'sunflower', price: 4600 },
  { id: 'field_ne_north', label: 'Поле біля Свиноферми', x: 112 * S, z: -206 * S, width: 36 * FW, length: 22 * FW, kind: 'crop', cropType: 'grain', price: 3400 },
  { id: 'field_ne_mid', label: 'Соняшникове поле (Схід)', x: 88 * S, z: -120 * S, width: 28 * FW, length: 36 * FW, kind: 'crop', cropType: 'sunflower', price: 4100 },
  { id: 'field_east_big', label: 'Східне велике поле', x: 148 * S, z: -98 * S, width: 32 * FW, length: 38 * FW, kind: 'crop', cropType: 'sunflower', price: 5600 },
  { id: 'field_home_crop', label: 'Поле №1 (Пшениця)', x: 24 * S, z: 28 * S, width: 28 * FW, length: 26 * FW, kind: 'crop', cropType: 'grain', price: 0, starterOwned: true },
  { id: 'field_south_1', label: 'Поле №2 (Пшениця)', x: 4 * S, z: 176 * S, width: 34 * FW, length: 24 * FW, kind: 'crop', cropType: 'grain', price: 0, starterOwned: true },
  { id: 'field_south_2', label: 'Південне поле Б', x: 64 * S, z: 188 * S, width: 38 * FW, length: 24 * FW, kind: 'crop', cropType: 'sunflower', price: 3600 },
  { id: 'field_se_port', label: 'Приморське поле', x: 156 * S, z: 104 * S, width: 26 * FW, length: 32 * FW, kind: 'crop', cropType: 'grain', price: 3900 },

  // Green grass meadows
  { id: 'grass_west', label: 'Західна зелена лука', x: -188 * S, z: 54 * S, width: 28 * FW, length: 38 * FW, kind: 'grass', cropType: 'hay', price: 3200 },
  { id: 'grass_ne', label: 'Лісовий сінокіс (ПнСх)', x: 148 * S, z: -148 * S, width: 28 * FW, length: 24 * FW, kind: 'grass', cropType: 'hay', price: 2800 },
  { id: 'grass_east', label: 'Східний сінокіс', x: 156 * S, z: 48 * S, width: 28 * FW, length: 40 * FW, kind: 'grass', cropType: 'hay', price: 3500 },
  { id: 'grass_home', label: 'Поле №3 (Трава на силос)', x: 12 * S, z: 96 * S, width: 32 * FW, length: 28 * FW, kind: 'grass', cropType: 'silage', price: 0, starterOwned: true },
];

export const OWN_STORAGE_SILO = {
  id: 'silo_home',
  label: 'Власний елеватор (Сховище)',
  x: 24 * S,
  z: 56 * S,
  radius: 12.0,
} as const;

export const SHOP_DEALERSHIP_POS = {
  x: -108 * S,
  z: 188 * S,
  radius: 16.0,
} as const;

export const ZOO_SHOP_POS = {
  id: 'zoo_shop',
  label: 'Зоомагазин (Ринок тварин)',
  x: -12 * S,
  z: 122 * S,
  radius: 15.0,
} as const;

export const BALE_DEPOT_POS = {
  id: 'bale_depot',
  label: 'Прийом тюків сіна та силосу',
  x: -14 * S,
  z: 46 * S,
  radius: 15.0,
} as const;

export const DAIRY_STATION_POS = {
  id: 'dairy_station',
  label: 'Молокозавод (Прийом молока)',
  x: -12 * S,
  z: 88 * S,
  radius: 14.0,
} as const;

export const MANURE_STATION_POS = {
  id: 'manure_station',
  label: 'Прийом перегною та гною',
  x: 112 * S,
  z: 112 * S,
  radius: 14.0,
} as const;

export const WATER_STATION_POS = {
  id: 'water_station',
  label: 'Водонапірна башта (Вода)',
  x: -8 * S,
  z: 72 * S,
  radius: 11.5,
} as const;

/**
 * GRAND ELEVATED RING RAILWAY VIADUCT ("Піднесена кільцева залізниця над усіма трасами")
 * Circles the entire 1440x1440m region high above ALL car roads, 6-lane expressway & rivers,
 * with 7+ steel-truss railway bridges and 4 Grain Stations linking ALL 4 Regional Elevators!
 */
export const RAIL_TRACK_ZS = [-51, -45, -39, -33] as const;
export const RAIL_BRIDGE_SPAN = {
  minX: -230,
  maxX: 190,
  rampLen: 68,
  deckY: 8.6,
} as const;

export const RAIL_LOOP_WAYPOINTS: readonly { x: number; z: number }[] = [
  // East Corridor (passing East Railway Elevator -> SE Port Elevator, crossing E-W highway on steel bridge!)
  { x: 585, z: -435 },
  { x: 585, z: -45 },   // Station: Східний Залізничний Елеватор
  { x: 585, z: 455 },   // Station: Портовий Елеватор (Гавань ПдС)
  // SE Harbor Curve (crossing SE Port Bay & Coastal Road on elevated steel-truss bridge!)
  { x: 545, z: 545 },
  { x: 455, z: 605 },
  // South Viaduct (crossing 6-Lane N-S Expressway South on steel-truss bridge -> SW City Mill!)
  { x: -108, z: 615 },
  { x: -535, z: 605 },  // Station: Міський Млин (ПдЗ)
  // SW Corner Curve
  { x: -608, z: 545 },
  { x: -628, z: 455 },
  // West Viaduct (crossing West Viaduct Highway & NW River Bend on steel-truss bridges!)
  { x: -628, z: -12 },
  { x: -628, z: -425 },
  // NW Corner Curve -> North Biogas Elevator
  { x: -575, z: -515 },
  { x: -495, z: -560 },
  // North Viaduct (passing NW Biogas Elevator -> crossing 6-Lane Expressway North & NE Creek on steel bridges!)
  { x: -360, z: -560 }, // Station: Біогаз-Елеватор (Дамба ПнЗ)
  { x: -108, z: -560 },
  { x: 150, z: -560 },
  { x: 485, z: -560 },
  // NE Corner Curve back to East Corridor
  { x: 558, z: -515 },
];

export interface RailLoopSample {
  x: number;
  z: number;
  yaw: number; // +Z forward heading angle = atan2(dx, dz)
  nx: number;  // right-hand normal X (perpendicular to travel direction)
  nz: number;  // right-hand normal Z
}

// Precompute cumulative segment lengths along the closed elevated railway ring
const _railSegLens: number[] = [];
const _railCumLens: number[] = [0];
let _railTotalLen = 0;
for (let i = 0; i < RAIL_LOOP_WAYPOINTS.length; i++) {
  const a = RAIL_LOOP_WAYPOINTS[i];
  const b = RAIL_LOOP_WAYPOINTS[(i + 1) % RAIL_LOOP_WAYPOINTS.length];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  _railSegLens.push(len);
  _railTotalLen += len;
  _railCumLens.push(_railTotalLen);
}

export const RAIL_LOOP_TOTAL_LEN = _railTotalLen;

/** Samples position, heading yaw, and lateral offset (outer/inner track) smoothly around the elevated railway ring. */
export function sampleRailLoop(s: number, lateralOffset = 0): RailLoopSample {
  const wrapped = ((s % _railTotalLen) + _railTotalLen) % _railTotalLen;
  let segIdx = 0;
  for (let i = 0; i < _railSegLens.length; i++) {
    if (wrapped <= _railCumLens[i + 1] || i === _railSegLens.length - 1) {
      segIdx = i;
      break;
    }
  }
  const a = RAIL_LOOP_WAYPOINTS[segIdx];
  const b = RAIL_LOOP_WAYPOINTS[(segIdx + 1) % RAIL_LOOP_WAYPOINTS.length];
  const len = Math.max(0.001, _railSegLens[segIdx]);
  const t = (wrapped - _railCumLens[segIdx]) / len;
  const dx = (b.x - a.x) / len;
  const dz = (b.z - a.z) / len;
  // Right-hand perpendicular normal in XZ plane
  const nx = -dz;
  const nz = dx;
  return {
    x: a.x + (b.x - a.x) * t + nx * lateralOffset,
    z: a.z + (b.z - a.z) * t + nz * lateralOffset,
    yaw: Math.atan2(dx, dz),
    nx,
    nz,
  };
}

/** Finds the closest arc-length `s` along the elevated rail loop to any world (x, z) point. */
export function findClosestRailLoopS(px: number, pz: number): number {
  let bestDistSq = Infinity;
  let bestS = 0;
  for (let i = 0; i < RAIL_LOOP_WAYPOINTS.length; i++) {
    const a = RAIL_LOOP_WAYPOINTS[i];
    const b = RAIL_LOOP_WAYPOINTS[(i + 1) % RAIL_LOOP_WAYPOINTS.length];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = Math.max(1e-6, abx * abx + abz * abz);
    const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / lenSq));
    const qx = a.x + abx * t;
    const qz = a.z + abz * t;
    const dSq = (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestS = _railCumLens[i] + t * _railSegLens[i];
    }
  }
  return bestS;
}

/** Distance from any point (x, z) to the elevated railway viaduct centerline. */
export function distToRailLoopAt(px: number, pz: number): number {
  let bestDistSq = Infinity;
  for (let i = 0; i < RAIL_LOOP_WAYPOINTS.length; i++) {
    const a = RAIL_LOOP_WAYPOINTS[i];
    const b = RAIL_LOOP_WAYPOINTS[(i + 1) % RAIL_LOOP_WAYPOINTS.length];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = Math.max(1e-6, abx * abx + abz * abz);
    const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / lenSq));
    const dx = px - (a.x + abx * t);
    const dz = pz - (a.z + abz * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) bestDistSq = dSq;
  }
  return Math.sqrt(bestDistSq);
}

/**
 * Elevated viaduct deck height Y everywhere along the entire railway ring:
 * sits cleanly at least 7.4m above terrain & 9.2m minimum so EVERY car highway, truck & river passes freely underneath!
 */
export function railLoopDeckHeightAt(_x: number, _z: number, groundY: number): number {
  return Math.max(groundY + 7.4, 9.2);
}

export interface RailStationSpec {
  id: string;
  elevatorId: string;
  label: string;
  shortLabel: string;
  s: number;
  x: number;
  z: number;
  yaw: number;
  accentHex: string;
}

const _rawStations: readonly {
  id: string;
  elevatorId: string;
  label: string;
  shortLabel: string;
  x: number;
  z: number;
  accentHex: string;
}[] = [
  {
    id: 'rail_east',
    elevatorId: 'elv_train',
    label: 'Східний Залізничний Елеватор',
    shortLabel: 'Східний елеватор',
    x: 585,
    z: -45,
    accentHex: '#38BDF8',
  },
  {
    id: 'rail_port',
    elevatorId: 'elv_port',
    label: 'Портовий Елеватор (Гавань ПдС)',
    shortLabel: 'Портовий елеватор',
    x: 585,
    z: 455,
    accentHex: '#A855F7',
  },
  {
    id: 'rail_mill',
    elevatorId: 'elv_mill',
    label: 'Міський Млин (ПдЗ)',
    shortLabel: 'Міський млин',
    x: -535,
    z: 605,
    accentHex: '#EC4899',
  },
  {
    id: 'rail_biogas',
    elevatorId: 'elv_biogas',
    label: 'Біогаз-Елеватор (Дамба ПнЗ)',
    shortLabel: 'Біогаз-елеватор',
    x: -360,
    z: -560,
    accentHex: '#F59E0B',
  },
];

export const RAIL_STATIONS: readonly RailStationSpec[] = _rawStations.map((st) => {
  const s = findClosestRailLoopS(st.x, st.z);
  const sample = sampleRailLoop(s, 0);
  return {
    ...st,
    s,
    x: sample.x,
    z: sample.z,
    yaw: sample.yaw,
  };
});

export const RAIL_EAST_ELEVATOR_POS = {
  id: 'rail_east',
  label: 'Східний Залізничний Елеватор',
  x: RAIL_STATIONS[0].x,
  z: RAIL_STATIONS[0].z,
} as const;

export const RAIL_WEST_TERMINAL_POS = {
  id: 'rail_mill',
  label: 'Міський Млин (ПдЗ)',
  x: RAIL_STATIONS[2].x,
  z: RAIL_STATIONS[2].z,
} as const;

/** Smoothly computes rail deck height Y along X: elevated 8.6m steel bridge over river/highway, ramping gently to ground level. */
export function railTrackHeightAt(x: number, groundY: number): number {
  const { minX, maxX, rampLen, deckY } = RAIL_BRIDGE_SPAN;
  const baseH = Math.max(groundY + 0.14, 0.25);
  if (x >= minX && x <= maxX) return deckY;
  if (x >= minX - rampLen && x < minX) {
    const t = (x - (minX - rampLen)) / rampLen;
    const smooth = t * t * (3 - 2 * t);
    return baseH + (deckY - baseH) * smooth;
  }
  if (x > maxX && x <= maxX + rampLen) {
    const t = 1 - (x - maxX) / rampLen;
    const smooth = t * t * (3 - 2 * t);
    return baseH + (deckY - baseH) * smooth;
  }
  return baseH;
}

export const CAR_WASH_POS = {
  id: 'car_wash_town',
  label: 'Автомийка (Місто)',
  x: -62 * S,
  z: 162 * S,
  radius: 10.0,
} as const;

export const FUEL_STATIONS = [
  { id: 'fuel_west', label: 'АЗС «Захід»', x: -100 * S, z: -20 * S, radius: 10.5 },
  { id: 'fuel_north', label: 'АЗС «Північ»', x: 46 * S, z: -130 * S, radius: 10.5 },
] as const;

/**
 * Buildings & industrial/town landmarks at realistic architectural scale inside the 3x region.
 */
export const MAP_BUILDINGS: readonly MapBuildingFootprint[] = [
  // NW Biogas / Factory
  { x: -126 * S, z: -218 * S, w: 16, d: 14, h: 7.5, style: 'biogas' },
  { x: -144 * S, z: -222 * S, w: 14, d: 14, h: 6.5, style: 'biogas' },
  // West Spinnery, Sawmill & Timber Village Cottages
  { x: -142 * S, z: -56 * S, w: 14, d: 28, h: 6.2, style: 'industrial' },
  { x: -188 * S, z: 10 * S, w: 24, d: 16, h: 5.8, style: 'sawmill' },
  { x: -196 * S, z: 24 * S, w: 14, d: 11, h: 5.2, style: 'house' },
  { x: -172 * S, z: 24 * S, w: 13, d: 11, h: 5.0, style: 'house' },
  { x: -172 * S, z: -18 * S, w: 14, d: 12, h: 5.4, style: 'house' },
  { x: -196 * S, z: -18 * S, w: 14, d: 12, h: 5.2, style: 'barn' },
  // 2 Fuel Stations
  { x: -100 * S, z: -28 * S, w: 12, d: 9, h: 4.5, style: 'fuel' },
  { x: 46 * S, z: -136 * S, w: 12, d: 9, h: 4.5, style: 'fuel' },
  // Car Wash in SW Town
  { x: -62 * S, z: 162 * S, w: 12, d: 9, h: 4.6, style: 'wash' },
  // North Highway Hamlet Cottages
  { x: 12 * S, z: -194 * S, w: 14, d: 11, h: 5.2, style: 'house' },
  { x: 30 * S, z: -194 * S, w: 15, d: 12, h: 5.4, style: 'house' },
  { x: 78 * S, z: -194 * S, w: 14, d: 11, h: 5.0, style: 'house' },
  { x: 92 * S, z: -194 * S, w: 15, d: 11, h: 5.2, style: 'barn' },
  { x: 176 * S, z: -194 * S, w: 14, d: 11, h: 5.2, style: 'house' },
  // East Train Station, Depot & Railway Village Houses
  { x: 215 * S, z: -18 * S, w: 16, d: 26, h: 7.2, style: 'station' },
  { x: 215 * S, z: -34 * S, w: 14, d: 11, h: 5.2, style: 'house' },
  { x: 215 * S, z: 2 * S, w: 14, d: 12, h: 5.4, style: 'house' },
  { x: 215 * S, z: 14 * S, w: 14, d: 11, h: 5.0, style: 'house' },
  { x: 216 * S, z: -60 * S, w: 16, d: 14, h: 5.6, style: 'industrial' },
  { x: 216 * S, z: 42 * S, w: 14, d: 12, h: 5.2, style: 'house' },
  { x: 216 * S, z: 68 * S, w: 15, d: 12, h: 5.4, style: 'barn' },
  // SE Port Warehouses & Harbor Terminal
  { x: 222 * S, z: 158 * S, w: 20, d: 26, h: 7.0, style: 'industrial' },
  { x: 220 * S, z: 128 * S, w: 18, d: 18, h: 6.4, style: 'industrial' },
  { x: 218 * S, z: 102 * S, w: 15, d: 14, h: 5.6, style: 'house' },
  // Central Farm Barns, Own Silo Sheds & Farmstead Village Neighborhood
  { x: 4 * S, z: 46 * S, w: 15, d: 10, h: 5.2, style: 'barn' },
  { x: -14 * S, z: 86 * S, w: 14, d: 10, h: 5.0, style: 'barn' },
  { x: 64 * S, z: 48 * S, w: 15, d: 20, h: 6.0, style: 'barn' },
  { x: 58 * S, z: 74 * S, w: 14, d: 12, h: 5.2, style: 'house' },
  { x: 72 * S, z: 74 * S, w: 14, d: 11, h: 5.4, style: 'house' },
  { x: 58 * S, z: 88 * S, w: 15, d: 12, h: 5.0, style: 'house' },
  { x: 72 * S, z: 88 * S, w: 14, d: 12, h: 5.2, style: 'barn' },
  { x: 58 * S, z: 112 * S, w: 14, d: 12, h: 5.4, style: 'house' },
  { x: 72 * S, z: 112 * S, w: 14, d: 11, h: 5.0, style: 'house' },
  { x: 58 * S, z: 126 * S, w: 15, d: 11, h: 5.2, style: 'house' },
  { x: 72 * S, z: 126 * S, w: 14, d: 12, h: 5.4, style: 'house' },
  { x: 92 * S, z: 76 * S, w: 14, d: 12, h: 5.2, style: 'house' },
  { x: 92 * S, z: 96 * S, w: 14, d: 12, h: 5.4, style: 'house' },
  { x: 92 * S, z: 118 * S, w: 14, d: 12, h: 5.0, style: 'barn' },
  // NE Pig farm shelter
  { x: 162 * S, z: -216 * S, w: 14, d: 9, h: 4.5, style: 'barn' },
  // South-West Farm Town (Bakery, Dealership, Car Wash, Mill & Village Cottages)
  { x: -197 * S, z: 152 * S, w: 15, d: 12, h: 5.4, style: 'house' },
  { x: -197 * S, z: 166 * S, w: 15, d: 12, h: 5.4, style: 'house' },
  { x: -166 * S, z: 152 * S, w: 15, d: 12, h: 5.4, style: 'house' },
  { x: -150 * S, z: 152 * S, w: 14, d: 12, h: 5.2, style: 'house' },
  { x: -166 * S, z: 166 * S, w: 14, d: 12, h: 5.4, style: 'house' },
  { x: -150 * S, z: 166 * S, w: 14, d: 12, h: 5.2, style: 'house' },
  { x: -196 * S, z: 198 * S, w: 16, d: 16, h: 9.0, style: 'windmill' },
  { x: -196 * S, z: 184 * S, w: 14, d: 11, h: 5.2, style: 'house' },
  { x: -126 * S, z: 202 * S, w: 18, d: 14, h: 5.8, style: 'shop' },
  { x: -84 * S, z: 188 * S, w: 14, d: 12, h: 5.4, style: 'house' },
  { x: -84 * S, z: 204 * S, w: 14, d: 12, h: 5.2, style: 'house' },
  { x: -50 * S, z: 152 * S, w: 14, d: 12, h: 5.2, style: 'house' },
  { x: -50 * S, z: 170 * S, w: 14, d: 12, h: 5.4, style: 'house' },

  // =========================================================================
  // SEPARATE UKRAINIAN CITY ("МІСТО"): 34 Dense Urban Buildings across 12 City Blocks!
  // =========================================================================
  // Row 1 (North Quarter: z = -158, between z = -210 & z = -105)
  { x: -840, z: -168, w: 28, d: 16, h: 24.5, style: 'panelka' },
  { x: -896, z: -146, w: 26, d: 16, h: 18.5, style: 'panelka' },
  { x: -978, z: -168, w: 28, d: 16, h: 27.0, style: 'panelka' },
  { x: -1036, z: -146, w: 26, d: 16, h: 21.0, style: 'panelka' },
  { x: -1118, z: -168, w: 28, d: 16, h: 25.0, style: 'panelka' },
  { x: -1178, z: -146, w: 26, d: 16, h: 19.5, style: 'panelka' },
  // Row 2 (Central North: z = -58, between z = -105 & Main Boulevard z = -12)
  { x: -842, z: -64, w: 26, d: 16, h: 22.0, style: 'panelka' },
  { x: -898, z: -56, w: 22, d: 16, h: 7.2, style: 'market' },
  { x: -978, z: -64, w: 28, d: 16, h: 28.0, style: 'panelka' },
  { x: -1042, z: -58, w: 24, d: 16, h: 7.4, style: 'bus_station' },
  { x: -1120, z: -64, w: 28, d: 16, h: 24.0, style: 'panelka' },
  { x: -1180, z: -56, w: 24, d: 16, h: 18.0, style: 'panelka' },
  // Row 3 (Central South: z = +49, between Main Boulevard z = -12 & z = +110)
  // Note: Central Block (-1080..-940, -12..+110) hosts Central City Park & Fountain on the West side + Market on East!
  { x: -842, z: 36, w: 28, d: 16, h: 26.0, style: 'panelka' },
  { x: -896, z: 70, w: 26, d: 16, h: 20.0, style: 'panelka' },
  { x: -976, z: 32, w: 22, d: 16, h: 6.8, style: 'market' },
  { x: -1120, z: 36, w: 28, d: 16, h: 27.5, style: 'panelka' },
  { x: -1180, z: 36, w: 24, d: 16, h: 21.5, style: 'panelka' },
  { x: -1120, z: 74, w: 26, d: 16, h: 18.5, style: 'panelka' },
  { x: -1180, z: 74, w: 24, d: 16, h: 24.0, style: 'panelka' },
  // Row 4 (South Residential Microdistrict: z = +175, between z = +110 & z = +240)
  { x: -842, z: 152, w: 28, d: 16, h: 25.0, style: 'panelka' },
  { x: -898, z: 196, w: 26, d: 16, h: 19.0, style: 'panelka' },
  { x: -978, z: 152, w: 28, d: 16, h: 28.5, style: 'panelka' },
  { x: -1038, z: 196, w: 26, d: 16, h: 22.0, style: 'panelka' },
  { x: -1120, z: 152, w: 28, d: 16, h: 24.5, style: 'panelka' },
  { x: -1180, z: 196, w: 26, d: 16, h: 20.5, style: 'panelka' },
  // Outer Perimeter Towers & 1.5x Expanded City Quarters (North, South, West + Хлібозавод №1!)
  { x: -870, z: -275, w: 30, d: 18, h: 24.0, style: 'panelka' },
  { x: -1010, z: -275, w: 30, d: 18, h: 28.0, style: 'panelka' },
  { x: -1150, z: -275, w: 30, d: 18, h: 22.0, style: 'panelka' },
  { x: -1285, z: -275, w: 28, d: 18, h: 25.0, style: 'panelka' },
  // CITY BREAD FACTORY ("ХЛІБОЗАВОД №1") in NW Industrial Quarter of the City!
  { x: -1415, z: -275, w: 34, d: 24, h: 11.5, style: 'bread_factory' },
  // West Expanded Residential & Commercial Avenues (x = -1285 & -1415)
  { x: -1285, z: -158, w: 28, d: 16, h: 23.0, style: 'panelka' },
  { x: -1415, z: -158, w: 28, d: 16, h: 20.0, style: 'panelka' },
  { x: -1285, z: -58, w: 26, d: 16, h: 26.0, style: 'panelka' },
  { x: -1415, z: -58, w: 24, d: 16, h: 7.4, style: 'market' },
  { x: -1285, z: 54, w: 28, d: 16, h: 27.0, style: 'panelka' },
  { x: -1415, z: 54, w: 28, d: 16, h: 21.5, style: 'panelka' },
  { x: -1285, z: 175, w: 28, d: 16, h: 24.5, style: 'panelka' },
  { x: -1415, z: 175, w: 28, d: 16, h: 19.5, style: 'panelka' },
  // South Expanded Residential Microdistrict (z = +310, between z = 240 & z = 380)
  { x: -870, z: 310, w: 30, d: 18, h: 25.0, style: 'panelka' },
  { x: -1010, z: 310, w: 30, d: 18, h: 28.5, style: 'panelka' },
  { x: -1150, z: 310, w: 30, d: 18, h: 22.0, style: 'panelka' },
  // CITY CONSTRUCTION SITE ("БУДІВНИЦТВО МІСТА") for Dump Trucks (МАЗ-503 / КамАЗ / ЗІЛ-130)!
  { x: -1285, z: 310, w: 28, d: 18, h: 11.5, style: 'construction_site' },
  // CITY DAIRY PLANT ("МОЛОКОЗАВОД МІСТА") in SW Industrial Quarter of the City!
  { x: -1415, z: 310, w: 32, d: 22, h: 10.8, style: 'dairy_plant' },
];

export const MAP_LANDMARK_ICONS: readonly MapLandmarkIcon[] = [
  { id: 'ic_pigs', x: 156 * S, z: -206 * S, icon: 'pigs', label: 'Свиноферма' },
  { id: 'ic_sheep', x: 106 * S, z: -34 * S, icon: 'sheep', label: 'Вівчарник' },
  { id: 'ic_cows', x: 42 * S, z: 124 * S, icon: 'cows', label: 'Корівник' },
  { id: 'ic_storage', x: 24 * S, z: 56 * S, icon: 'storage', label: 'Власний елеватор' },
  { id: 'ic_shop', x: -108 * S, z: 188 * S, icon: 'shop', label: 'Магазин техніки' },
  { id: 'ic_zoo', x: ZOO_SHOP_POS.x, z: ZOO_SHOP_POS.z, icon: 'zoo', label: 'Зоомагазин (Тварини)' },
  { id: 'ic_bale_depot', x: BALE_DEPOT_POS.x, z: BALE_DEPOT_POS.z, icon: 'bale_depot', label: 'Прийом тюків сіна й силосу' },
  { id: 'ic_dairy', x: DAIRY_STATION_POS.x, z: DAIRY_STATION_POS.z, icon: 'dairy', label: 'Молокозавод (Молоко)' },
  { id: 'ic_manure', x: MANURE_STATION_POS.x, z: MANURE_STATION_POS.z, icon: 'manure_depot', label: 'Прийом перегною' },
  { id: 'ic_water', x: WATER_STATION_POS.x, z: WATER_STATION_POS.z, icon: 'water_tower', label: 'Водонапірна башта' },
  { id: 'ic_wash', x: CAR_WASH_POS.x, z: CAR_WASH_POS.z, icon: 'wash', label: 'Автомийка' },
  { id: 'ic_elv_nw', x: -124 * S, z: -196 * S, icon: 'biogas', label: 'Біогаз-Елеватор' },
  { id: 'ic_elv_train', x: 210 * S, z: -24 * S, icon: 'train', label: 'Залізничний елеватор' },
  { id: 'ic_elv_port', x: 210 * S, z: 154 * S, icon: 'port', label: 'Портовий елеватор' },
  { id: 'ic_elv_mill', x: -192 * S, z: 192 * S, icon: 'windmill', label: 'Міський млин' },
  { id: 'ic_sawmill', x: -176 * S, z: 12 * S, icon: 'sawmill', label: 'Лісопилка' },
  { id: 'ic_spinnery', x: -142 * S, z: -56 * S, icon: 'spinnery', label: 'Прядильня' },
  { id: 'ic_fuel_w', x: -100 * S, z: -20 * S, icon: 'fuel', label: 'АЗС Захід' },
  { id: 'ic_fuel_n', x: 46 * S, z: -130 * S, icon: 'fuel', label: 'АЗС Північ' },
  { id: 'ic_bakery', x: -196 * S, z: 158 * S, icon: 'bakery', label: 'Пекарня' },
  { id: 'ic_city_bread', x: -1415, z: -275, icon: 'bakery', label: 'Хлібозавод №1' },
  { id: 'ic_city_dairy', x: -1415, z: 310, icon: 'dairy', label: 'Молокозавод Міста' },
  { id: 'ic_city_construction', x: -1285, z: 310, icon: 'bale_depot', label: 'Будівництво Міста' },
];
