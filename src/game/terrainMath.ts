import {
  CAR_WASH_POS,
  CITY_BOUNDS,
  FARM_BRIDGES,
  FUEL_STATIONS,
  MAP_FIELDS,
  MAP_ROADS,
  MAP_SCALE,
  NE_CREEK_POLYLINE,
  PLAYABLE_HALF_EXTENT,
  PLAYABLE_MIN_X,
  RIVER_POLYLINE,
  SHOP_DEALERSHIP_POS,
  WATER_LEVEL_Y,
} from './mapLayout';

export { FARM_BRIDGES, WATER_LEVEL_Y };
export const WORLD_PLAYABLE_RADIUS = PLAYABLE_HALF_EXTENT;

const S = MAP_SCALE;

function distPointToSeg2D(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): { dist: number; t: number } {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-6) {
    return { dist: Math.hypot(px - x1, pz - z1), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / lenSq));
  const cx = x1 + t * vx;
  const cz = z1 + t * vz;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

function minDistToPolylineWithWidth(
  px: number,
  pz: number,
  pts: readonly { x: number; z: number; halfW: number }[],
): { distFromEdge: number; minDist: number } {
  let minNormalized = Infinity;
  let minEdgeDist = Infinity;
  let minDist = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const res = distPointToSeg2D(px, pz, a.x, a.z, b.x, b.z);
    const hw = a.halfW + (b.halfW - a.halfW) * res.t;
    const edge = res.dist - hw;
    const norm = res.dist / Math.max(1, hw);
    if (norm < minNormalized) {
      minNormalized = norm;
      minEdgeDist = edge;
    }
    if (res.dist < minDist) minDist = res.dist;
  }
  return { distFromEdge: minEdgeDist, minDist };
}

/**
 * Returns minimum clearance from point (x, z) to any mapped road edge.
 * Values <= 0 mean the point lies directly on the drivable road surface.
 */
export function roadEdgeClearanceAt(x: number, z: number): number {
  let minEdge = Infinity;
  for (let i = 0; i < MAP_ROADS.length; i++) {
    const r = MAP_ROADS[i];
    const { dist, t } = distPointToSeg2D(x, z, r.x1, r.z1, r.x2, r.z2);
    const width = r.startWidth === undefined && r.endWidth === undefined
      ? r.width
      : (r.startWidth ?? r.width) + ((r.endWidth ?? r.width) - (r.startWidth ?? r.width)) * t;
    const edge = dist - width * 0.5;
    if (edge < minEdge) minEdge = edge;
  }
  return minEdge;
}

/**
 * Returns deck elevation if (x, z) sits cleanly on a bridge or dam deck or approach ramp.
 */
export function bridgeDeckHeightAt(x: number, z: number): number | null {
  for (let i = 0; i < FARM_BRIDGES.length; i++) {
    const b = FARM_BRIDGES[i];
    const dx = x - b.x;
    const dz = z - b.z;
    const cosY = Math.cos(b.yaw);
    const sinY = Math.sin(b.yaw);
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;

    const halfW = b.width * 0.5 + 1.2;
    const halfLen = b.length * 0.5;
    const rampLen = 28.0;

    if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfLen + rampLen) {
      // Keep the bridge deck 100% flat across the entire structural bridge slab
      if (Math.abs(lz) <= halfLen) {
        return b.deckY;
      }
      // Smooth embankment ramp OUTSIDE the bridge slab down onto dry ground
      const distFromBridgeEnd = Math.abs(lz) - halfLen;
      const t = Math.max(0, Math.min(1, 1 - distFromBridgeEnd / rampLen));
      const smooth = t * t * (3 - 2 * t);
      const groundAtEnd = Math.max(0.05, rawGroundHeightAt(x, z));
      return groundAtEnd + (b.deckY - groundAtEnd) * smooth;
    }
  }
  return null;
}

/**
 * Underlying terrain height (before bridge deck override) scaled across the 1440x1440m 3x region.
 */
export function rawGroundHeightAt(x: number, z: number): number {
  if (Math.hypot(x, z) <= 15) return 0;
  // Dead-flat separate Ukrainian City plateau ("Місто") & West Highway Crossing corridor!
  if (
    x >= PLAYABLE_MIN_X + 10 &&
    x <= CITY_BOUNDS.maxX + 25 &&
    z >= CITY_BOUNDS.minZ - 40 &&
    z <= CITY_BOUNDS.maxZ + 40
  ) {
    return 0;
  }
  if (x <= -640 && x >= CITY_BOUNDS.maxX && Math.abs(z - -12) <= 32) {
    return 0;
  }
  // Dead-flat central home farmstead yard & own silo plaza
  if (x >= -6 * S && x <= 38 * S && z >= 40 * S && z <= 76 * S) return 0;

  // Flat SW Dealership & Car Wash & Fuel pads
  const dShop = Math.hypot(x - SHOP_DEALERSHIP_POS.x, z - SHOP_DEALERSHIP_POS.z);
  if (dShop <= 26) return 0;

  const dWash = Math.hypot(x - CAR_WASH_POS.x, z - CAR_WASH_POS.z);
  if (dWash <= 14) return 0;

  let dFuelMin = Infinity;
  for (let i = 0; i < FUEL_STATIONS.length; i++) {
    const df = Math.hypot(x - FUEL_STATIONS[i].x, z - FUEL_STATIONS[i].z);
    if (df < dFuelMin) dFuelMin = df;
  }
  if (dFuelMin <= 14) return 0;

  const roadClear = roadEdgeClearanceAt(x, z);
  // Wide 4.5m flat shoulder outside every road + 18m smooth slope keeps hills & mountains cleanly off all roads!
  const roadFlatten = roadClear <= 4.5 ? 0 : Math.min(1, (roadClear - 4.5) / 18.0);

  let fieldFlatten = 1;
  for (let i = 0; i < MAP_FIELDS.length; i++) {
    const f = MAP_FIELDS[i];
    const ex = Math.max(0, Math.abs(x - f.x) - f.width * 0.5);
    const ez = Math.max(0, Math.abs(z - f.z) - f.length * 0.5);
    const fd = Math.hypot(ex, ez);
    if (fd < 8) {
      fieldFlatten = Math.min(fieldFlatten, fd / 8);
    }
  }

  const shopFlatten = dShop < 38 ? Math.min(1, (dShop - 26) / 12) : 1;
  const washFlatten = dWash < 22 ? Math.min(1, (dWash - 14) / 8) : 1;
  const fuelFlatten = dFuelMin < 22 ? Math.min(1, (dFuelMin - 14) / 8) : 1;
  const flatMask = Math.min(roadFlatten, fieldFlatten, shopFlatten, washFlatten, fuelFlatten);

  // Rolling valley undulation scaled smoothly to 3x map
  let h =
    (Math.sin(x * 0.011) * Math.cos(z * 0.01) * 0.72 +
      Math.cos((x - z) * 0.007) * 0.42) *
    (0.18 + 0.82 * flatMask);

  // Terracotta ridges & mountain bluffs matching the 3x layout
  const northRidge = Math.max(0, (-192 * S - z) * 0.14);
  const westBluff = Math.max(0, (-214 * S - x) * 0.12);
  const eastBluff = Math.max(0, (x - 216 * S) * 0.12);

  const dMidWestBluff = Math.hypot(x + 114 * S, z + 34 * S);
  const midWestBluff = 7.4 * Math.exp(-(dMidWestBluff * dMidWestBluff) / (26 * S * 26 * S));

  const dEastCliff = Math.hypot(x - 104 * S, z - 44 * S);
  const eastCliff = 8.2 * Math.exp(-(dEastCliff * dEastCliff) / (28 * S * 28 * S));

  const dNorthPassPeak = Math.hypot(x + 2 * S, z + 218 * S);
  const northPeak = 21.5 * Math.exp(-(dNorthPassPeak * dNorthPassPeak) / (46 * S * 46 * S));

  const dNwPlateau = Math.hypot(x + 195 * S, z + 86 * S);
  const nwPlateau = 6.6 * Math.exp(-(dNwPlateau * dNwPlateau) / (44 * S * 44 * S));

  h += (northRidge + westBluff + eastBluff + midWestBluff + eastCliff + northPeak + nwPlateau) * flatMask;

  // Carve Main Winding River channel
  const river = minDistToPolylineWithWidth(x, z, RIVER_POLYLINE);
  if (river.distFromEdge < 14) {
    const tBank = Math.max(0, 1 - Math.max(0, river.distFromEdge) / 14);
    const depthFactor = river.distFromEdge <= 0 ? 1 : tBank * tBank * (3 - 2 * tBank);
    const bedY = -2.35;
    h = h * (1 - depthFactor) + bedY * depthFactor;
  }

  // Carve North-East Mountain Creek
  const creek = minDistToPolylineWithWidth(x, z, NE_CREEK_POLYLINE);
  if (creek.distFromEdge < 9) {
    const tCreek = Math.max(0, 1 - Math.max(0, creek.distFromEdge) / 9);
    const depthFactor = creek.distFromEdge <= 0 ? 1 : tCreek * tCreek * (3 - 2 * tCreek);
    h = h * (1 - depthFactor) + -1.85 * depthFactor;
  }

  // Carve NW Reservoir Lake strictly NW behind Hydro Dam wall (-154*S, -206*S) -> (-206*S, -146*S)
  const damSide =
    (x - -154 * S) * (-146 * S - -206 * S) - (z - -206 * S) * (-206 * S - -154 * S);
  if (damSide > 0 && x < -150 * S && z < -144 * S) {
    const distFromCrest = damSide / Math.hypot(52 * S, 60 * S);
    if (distFromCrest > 16) {
      const tRes = Math.min(1, (distFromCrest - 16) / 28);
      const resSmooth = tRes * tRes * (3 - 2 * tRes);
      h = h * (1 - resSmooth) + -2.8 * resSmooth;
    }
  }

  // Carve SE Harbor Sea / Port Bay cleanly SE of port roads
  const dSeBay = Math.hypot((x - 230 * S) * 0.85, (z - 232 * S) * 0.9);
  if (dSeBay < 52 * S) {
    const tBay = Math.max(0, Math.min(1, (52 * S - dSeBay) / 30));
    const baySmooth = tBay * tBay * (3 - 2 * tBay);
    h = h * (1 - baySmooth) + -2.6 * baySmooth;
  }

  const outerX = x < PLAYABLE_MIN_X ? PLAYABLE_MIN_X - x : x > PLAYABLE_HALF_EXTENT ? x - PLAYABLE_HALF_EXTENT : 0;
  const outerZ = Math.abs(z) > PLAYABLE_HALF_EXTENT ? Math.abs(z) - PLAYABLE_HALF_EXTENT : 0;
  const outer = Math.max(outerX, outerZ);
  if (outer <= 0) {
    return h;
  }

  // Steep surrounding canyon rim outside playable Farm + West City territory
  return h + Math.min(44, outer * 0.55 + Math.pow(outer * 0.14, 1.35));
}

/**
 * Final walkable/driveable height (bridges and dam deck override riverbeds cleanly).
 */
export function groundHeightAt(x: number, z: number): number {
  const raw = rawGroundHeightAt(x, z);
  const bridgeY = bridgeDeckHeightAt(x, z);
  if (bridgeY !== null) {
    return Math.max(raw, bridgeY);
  }
  // Any mapped non-bridge road corridor stays safely above water level on raised embankment
  if (roadEdgeClearanceAt(x, z) <= 1.0 && raw < WATER_LEVEL_Y + 1.0) {
    return WATER_LEVEL_Y + 1.0;
  }
  return raw;
}

/**
 * True if (x, z) is deep water and NOT on a bridge deck or road corridor.
 */
export function isDeepWaterAt(x: number, z: number): boolean {
  if (bridgeDeckHeightAt(x, z) !== null) return false;
  if (roadEdgeClearanceAt(x, z) <= 1.2) return false;
  return rawGroundHeightAt(x, z) < WATER_LEVEL_Y - 0.16;
}

/**
 * Returns the thin visual surface-layer offset (meters) of paved roads, dirt roads,
 * concrete pads, and crop fields above groundHeightAt(x, z) so vehicle tires,
 * implements, and farmer boots rest 100% flush on TOP of the pavement with ZERO sinkage.
 */
export function surfaceLayerOffsetAt(x: number, z: number): number {
  let maxOff = 0;
  for (let i = 0; i < MAP_ROADS.length; i++) {
    const r = MAP_ROADS[i];
    const { dist, t } = distPointToSeg2D(x, z, r.x1, r.z1, r.x2, r.z2);
    const width =
      r.startWidth === undefined && r.endWidth === undefined
        ? r.width
        : (r.startWidth ?? r.width) + ((r.endWidth ?? r.width) - (r.startWidth ?? r.width)) * t;
    if (dist <= width * 0.5 + 0.45) {
      const roadOff = r.lanes === 6 ? 0.068 : r.surface === 'asphalt' ? 0.056 : 0.044;
      if (roadOff > maxOff) maxOff = roadOff;
    }
  }
  if (maxOff > 0) return maxOff;

  // Home concrete farmyard pad & SW Dealership concrete apron
  if (x >= -4 && x <= 92 && z >= 140 && z <= 214) return 0.042;
  if (Math.hypot(x - SHOP_DEALERSHIP_POS.x, z - SHOP_DEALERSHIP_POS.z) <= 28) return 0.042;
  if (Math.hypot(x - CAR_WASH_POS.x, z - CAR_WASH_POS.z) <= 10) return 0.042;
  for (let i = 0; i < FUEL_STATIONS.length; i++) {
    if (Math.hypot(x - FUEL_STATIONS[i].x, z - FUEL_STATIONS[i].z) <= 13) return 0.042;
  }

  for (let i = 0; i < MAP_FIELDS.length; i++) {
    const f = MAP_FIELDS[i];
    if (Math.abs(x - f.x) <= f.width * 0.5 && Math.abs(z - f.z) <= f.length * 0.5) {
      return 0.042;
    }
  }
  // Subtle terrain-mesh triangle facet clearance so rubber tires NEVER clip into grass hills!
  return 0.036;
}

/**
 * Final tire/boot contact elevation on top of roads, bridges, concrete pads, and terrain.
 */
export function driveSurfaceHeightAt(x: number, z: number): number {
  return groundHeightAt(x, z) + surfaceLayerOffsetAt(x, z);
}

/**
 * Estimates pitch & roll tilt angles for grounded vehicles & trailers.
 */
export function terrainSlopeAt(
  x: number,
  z: number,
  yaw: number,
  wheelbase: number,
  trackWidth: number,
): { pitch: number; roll: number } {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const halfWb = wheelbase * 0.5;
  const halfTr = trackWidth * 0.5;

  const hFront = groundHeightAt(x + sinY * halfWb, z + cosY * halfWb);
  const hRear = groundHeightAt(x - sinY * halfWb, z - cosY * halfWb);
  const hLeft = groundHeightAt(x + cosY * halfTr, z - sinY * halfTr);
  const hRight = groundHeightAt(x - cosY * halfTr, z + sinY * halfTr);

  return {
    pitch: Math.atan2(hRear - hFront, wheelbase),
    roll: Math.atan2(hLeft - hRight, trackWidth),
  };
}

/**
 * Square playable world clamping across the 1440x1440m 3x map.
 */
export function clampToPlayableWorld(
  x: number,
  z: number,
): { x: number; z: number; hitBoundary: boolean } {
  const clampedX = Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_HALF_EXTENT, x));
  const clampedZ = Math.max(-PLAYABLE_HALF_EXTENT, Math.min(PLAYABLE_HALF_EXTENT, z));
  return {
    x: clampedX,
    z: clampedZ,
    hitBoundary: clampedX !== x || clampedZ !== z,
  };
}
