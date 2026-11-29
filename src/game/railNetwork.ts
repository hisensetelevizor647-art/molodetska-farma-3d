import { groundHeightAt } from './terrainMath';

/** 4 Parallel Railway Track lateral offsets (meters from viaduct centerline). */
export const RAIL_LANE_OFFSETS = [-5.4, -1.8, 1.8, 5.4] as const;
export const RAIL_DECK_WIDTH = 15.6;

export type RailNodeId =
  | 'J_NW'
  | 'J_NM'
  | 'J_NE'
  | 'J_WM'
  | 'J_CM'
  | 'J_EM'
  | 'J_SW'
  | 'J_SM'
  | 'J_SE'
  | 'J_CE'
  | 'J_CW'
  | 'J_CN'
  | 'J_CNW'
  | 'J_CS'
  | 'J_CSW';

export interface RailNode {
  id: RailNodeId;
  label: string;
  x: number;
  z: number;
}

/**
 * 9 Junction Nodes forming a 4-Track Elevated Railway Grid:
 * - Outer Ring: x = -675 / +555, z = -510 / +680 (100% clear of ALL buildings & elevator silos!)
 * - Central 6-Lane Expressway Shortcut (N-S): x = -76 (right alongside the 6-lane highway at x = -108!)
 * - Central East-West Viaduct Shortcut (E-W): z = 10 (right alongside the Grand E-W highway at z = -12!)
 */
export const RAIL_NODES: Record<RailNodeId, RailNode> = {
  J_NW: { id: 'J_NW', label: 'Північно-Західний поворот', x: -675, z: -510 },
  J_NM: { id: 'J_NM', label: 'Північна розв’язка (6-смугова)', x: -76, z: -510 },
  J_NE: { id: 'J_NE', label: 'Північно-Східний поворот', x: 555, z: -510 },
  J_WM: { id: 'J_WM', label: 'Західна стрілка (Переїзд у Місто)', x: -675, z: 10 },
  J_CM: { id: 'J_CM', label: 'Центральний вузол (6-смугова)', x: -76, z: 10 },
  J_EM: { id: 'J_EM', label: 'Східна стрілка (Елеватор)', x: 555, z: 10 },
  J_SW: { id: 'J_SW', label: 'Південно-Західний поворот', x: -675, z: 680 },
  J_SM: { id: 'J_SM', label: 'Південна розв’язка (6-смугова)', x: -76, z: 680 },
  J_SE: { id: 'J_SE', label: 'Південно-Східний поворот', x: 555, z: 680 },
  // Separate 1.5x Ukrainian City ("Місто") Railway Network & Intercity Junction Switches!
  J_CE: { id: 'J_CE', label: 'Східна стрілка Міста (Вʼїзд)', x: -770, z: 10 },
  J_CW: { id: 'J_CW', label: 'Західна стрілка Міста (Вокзал)', x: -1545, z: 10 },
  J_CN: { id: 'J_CN', label: 'Північно-Східний поворот Міста', x: -770, z: -415 },
  J_CNW: { id: 'J_CNW', label: 'Північно-Західний поворот (Хлібозавод)', x: -1545, z: -415 },
  J_CS: { id: 'J_CS', label: 'Південно-Східний поворот Міста', x: -770, z: 470 },
  J_CSW: { id: 'J_CSW', label: 'Південно-Західний поворот Міста', x: -1545, z: 470 },
};

export interface RailEdge {
  id: string;
  from: RailNodeId;
  to: RailNodeId;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  length: number;
  dx: number; // unit direction X (from -> to)
  dz: number; // unit direction Z (from -> to)
  nx: number; // right-hand lateral normal X
  nz: number; // right-hand lateral normal Z
  yaw: number; // atan2(dx, dz)
  isShortcut: boolean;
}

const RAW_EDGES: readonly { id: string; from: RailNodeId; to: RailNodeId; isShortcut?: boolean }[] = [
  // North Mainline (passes Biogas Elevator)
  { id: 'E_N_W', from: 'J_NW', to: 'J_NM' },
  { id: 'E_N_E', from: 'J_NM', to: 'J_NE' },
  // East Mainline (passes East Rail Elevator & SE Port Elevator)
  { id: 'E_E_N', from: 'J_NE', to: 'J_EM' },
  { id: 'E_E_S', from: 'J_EM', to: 'J_SE' },
  // South Mainline (passes SW City Mill)
  { id: 'E_S_E', from: 'J_SE', to: 'J_SM' },
  { id: 'E_S_W', from: 'J_SM', to: 'J_SW' },
  // West Mainline
  { id: 'E_W_S', from: 'J_SW', to: 'J_WM' },
  { id: 'E_W_N', from: 'J_WM', to: 'J_NW' },
  // Central 6-Lane Expressway Shortcut (N <-> S straight through map center!)
  { id: 'E_C_N', from: 'J_NM', to: 'J_CM', isShortcut: true },
  { id: 'E_C_S', from: 'J_CM', to: 'J_SM', isShortcut: true },
  // Central East-West Shortcut (E <-> W straight through map center!)
  { id: 'E_M_W', from: 'J_WM', to: 'J_CM', isShortcut: true },
  { id: 'E_M_E', from: 'J_CM', to: 'J_EM', isShortcut: true },
  // Intercity Farm <-> City Express Viaduct & Full City Ring with 4-Way Switches!
  { id: 'E_CITY_LINK', from: 'J_WM', to: 'J_CE', isShortcut: true },
  { id: 'E_CITY_MAIN', from: 'J_CE', to: 'J_CW', isShortcut: true },
  { id: 'E_CITY_EN', from: 'J_CE', to: 'J_CN' },
  { id: 'E_CITY_ES', from: 'J_CE', to: 'J_CS' },
  { id: 'E_CITY_N', from: 'J_CN', to: 'J_CNW' },
  { id: 'E_CITY_WN', from: 'J_CNW', to: 'J_CW' },
  { id: 'E_CITY_WS', from: 'J_CW', to: 'J_CSW' },
  { id: 'E_CITY_S', from: 'J_CSW', to: 'J_CS' },
];

export const RAIL_EDGES: readonly RailEdge[] = RAW_EDGES.map((re) => {
  const a = RAIL_NODES[re.from];
  const b = RAIL_NODES[re.to];
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const dx = (b.x - a.x) / length;
  const dz = (b.z - a.z) / length;
  return {
    id: re.id,
    from: re.from,
    to: re.to,
    x1: a.x,
    z1: a.z,
    x2: b.x,
    z2: b.z,
    length,
    dx,
    dz,
    nx: -dz,
    nz: dx,
    yaw: Math.atan2(dx, dz),
    isShortcut: Boolean(re.isShortcut),
  };
});

export const RAIL_EDGE_MAP: Record<string, RailEdge> = Object.fromEntries(
  RAIL_EDGES.map((e) => [e.id, e]),
);

export type RailSwitchPref = 'straight' | 'left' | 'right';

export interface RailNetworkStation {
  id: string;
  elevatorId: string;
  label: string;
  shortLabel: string;
  edgeId: string;
  s: number; // distance along edge from `from` to `to`
  x: number;
  z: number;
  yaw: number;
  accentHex: string;
}

function makeStation(
  id: string,
  elevatorId: string,
  label: string,
  shortLabel: string,
  edgeId: string,
  s: number,
  accentHex: string,
): RailNetworkStation {
  const e = RAIL_EDGE_MAP[edgeId];
  return {
    id,
    elevatorId,
    label,
    shortLabel,
    edgeId,
    s,
    x: e.x1 + e.dx * s,
    z: e.z1 + e.dz * s,
    yaw: e.yaw,
    accentHex,
  };
}

/** 5 Elevated Railway Grain Stations connecting ALL 4 Regional Elevators + Central 6-Lane Highway Hub! */
export const RAIL_NETWORK_STATIONS: readonly RailNetworkStation[] = [
  makeStation(
    'rail_east',
    'elv_train',
    'Східний Залізничний Елеватор',
    'Східний елеватор',
    'E_E_N',
    438, // (555, -72) right beside elv_train!
    '#38BDF8',
  ),
  makeStation(
    'rail_port',
    'elv_port',
    'Портовий Елеватор (Гавань ПдС)',
    'Портовий елеватор',
    'E_E_S',
    452, // (555, 462) right beside elv_port!
    '#A855F7',
  ),
  makeStation(
    'rail_mill',
    'elv_mill',
    'Міський Млин (ПдЗ)',
    'Міський млин',
    'E_S_W',
    480, // (-556, 680) right beside elv_mill!
    '#EC4899',
  ),
  makeStation(
    'rail_biogas',
    'elv_biogas',
    'Біогаз-Елеватор (Дамба ПнЗ)',
    'Біогаз-елеватор',
    'E_N_W',
    303, // (-372, -510) right beside elv_biogas!
    '#F59E0B',
  ),
  makeStation(
    'rail_central',
    'elv_train',
    'Центральний Хаб (6-смугова траса)',
    'Центр (6-смугова)',
    'E_C_S',
    165, // (-76, 175) right beside 6-lane highway & home farm!
    '#22C55E',
  ),
  makeStation(
    'rail_city_central',
    'elv_mill',
    'Центральний Вокзал Міста (Інтерсіті)',
    'Вокзал Міста',
    'E_CITY_MAIN',
    240, // (-1010, 10) right over Main City Boulevard & Central Park!
    '#FACC15',
  ),
  makeStation(
    'rail_city_north',
    'elv_biogas',
    'Хлібозавод №1 · Зерновий термінал (Місто)',
    'Хлібозавод Міста',
    'E_CITY_N',
    645, // (-1415, -415) right behind the City Bread Factory!
    '#06B6D4',
  ),
];

/**
 * Deterministic elevated deck height strictly sampled at the viaduct CENTERLINE (cx, cz).
 * All 4 parallel tracks share this EXACT height across the deck so trains NEVER tilt sideways or sink!
 */
export function railCenterlineHeightAt(cx: number, cz: number): number {
  const gy = groundHeightAt(cx, cz);
  return Math.max(12.4, gy + 5.8);
}

/** Samples exact 3D world pose on a given edge & lane offset (with deck height strictly from centerline!). */
export function sampleRailEdge(
  edgeId: string,
  s: number,
  laneOffset: number,
  travelDir: 1 | -1 = 1,
): { x: number; y: number; z: number; yaw: number; pitch: number; cx: number; cz: number } {
  const e = RAIL_EDGE_MAP[edgeId];
  const clamped = Math.max(0, Math.min(e.length, s));
  const cx = e.x1 + e.dx * clamped;
  const cz = e.z1 + e.dz * clamped;
  const y = railCenterlineHeightAt(cx, cz);

  // Compute gentle longitudinal slope pitch along centerline
  const sAhead = Math.min(e.length, clamped + 6);
  const sBehind = Math.max(0, clamped - 6);
  const span = Math.max(0.5, sAhead - sBehind);
  const yAhead = railCenterlineHeightAt(e.x1 + e.dx * sAhead, e.z1 + e.dz * sAhead);
  const yBehind = railCenterlineHeightAt(e.x1 + e.dx * sBehind, e.z1 + e.dz * sBehind);
  const pitch = travelDir > 0 ? -Math.atan2(yAhead - yBehind, span) : Math.atan2(yAhead - yBehind, span);

  return {
    x: cx + e.nx * laneOffset,
    y,
    z: cz + e.nz * laneOffset,
    yaw: travelDir > 0 ? e.yaw : Math.atan2(-e.dx, -e.dz),
    pitch,
    cx,
    cz,
  };
}

/**
 * Chooses the next connected edge when reaching a junction node, respecting the player's
 * Switch Lever (`straight` / `left` / `right`)!
 */
export function chooseNextRailEdge(
  currentEdgeId: string,
  currentDir: 1 | -1,
  switchPref: RailSwitchPref,
): { edgeId: string; dir: 1 | -1; nodeId: RailNodeId } {
  const curr = RAIL_EDGE_MAP[currentEdgeId];
  const nodeId = currentDir > 0 ? curr.to : curr.from;
  const inDx = curr.dx * currentDir;
  const inDz = curr.dz * currentDir;

  const candidates: { edgeId: string; dir: 1 | -1; dot: number; cross: number }[] = [];
  for (const e of RAIL_EDGES) {
    if (e.id === currentEdgeId) continue;
    let outDir: 1 | -1 | null = null;
    if (e.from === nodeId) outDir = 1;
    else if (e.to === nodeId) outDir = -1;
    if (!outDir) continue;
    const outDx = e.dx * outDir;
    const outDz = e.dz * outDir;
    const dot = inDx * outDx + inDz * outDz; // +1 straight, 0 = 90° turn
    // In XZ with +X right, +Z down: cross > 0 means turn LEFT (counter-clockwise in XZ -> wait: let's check!)
    // Forward (0, 1) -> Left (+1, 0): inDx*outDz - inDz*outDx = 0 - 1*1 = -1; wait: in Three.js (+X left of +Z? No, looking along +Z with +Y up, +X is LEFT, -X is RIGHT!)
    const cross = inDx * outDz - inDz * outDx; // negative = +X (left), positive = -X (right)
    candidates.push({ edgeId: e.id, dir: outDir, dot, cross });
  }

  if (candidates.length === 1) {
    return { edgeId: candidates[0].edgeId, dir: candidates[0].dir, nodeId };
  }

  const straight = candidates.find((c) => c.dot > 0.7);
  const leftTurn = candidates.find((c) => c.dot <= 0.7 && c.cross < -0.5);
  const rightTurn = candidates.find((c) => c.dot <= 0.7 && c.cross > 0.5);

  let chosen = straight ?? candidates[0];
  if (switchPref === 'left') {
    chosen = leftTurn ?? straight ?? rightTurn ?? candidates[0];
  } else if (switchPref === 'right') {
    chosen = rightTurn ?? straight ?? leftTurn ?? candidates[0];
  } else {
    chosen = straight ?? leftTurn ?? rightTurn ?? candidates[0];
  }
  return { edgeId: chosen.edgeId, dir: chosen.dir, nodeId };
}

/** Distance from any world point (px, pz) to the closest centerline of the 4-track railway network. */
export function distToRailNetworkAt(px: number, pz: number): number {
  let bestSq = Infinity;
  for (const e of RAIL_EDGES) {
    const abx = e.x2 - e.x1;
    const abz = e.z2 - e.z1;
    const lenSq = Math.max(1e-6, abx * abx + abz * abz);
    const t = Math.max(0, Math.min(1, ((px - e.x1) * abx + (pz - e.z1) * abz) / lenSq));
    const dx = px - (e.x1 + abx * t);
    const dz = pz - (e.z1 + abz * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < bestSq) bestSq = dSq;
  }
  return Math.sqrt(bestSq);
}
