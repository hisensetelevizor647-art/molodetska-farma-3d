import { CITY_BOUNDS, FARM_BRIDGES, MAP_ROADS, WATER_LEVEL_Y } from './mapLayout';
import { driveSurfaceHeightAt, isDeepWaterAt } from './terrainMath';

/**
 * Returns true if the straight line between (ax, az) and (bx, bz) crosses open river/pond water
 * (i.e. not on a bridge or paved road). Used so GPS & AI workers NEVER drive into rivers!
 */
export function segmentCrossesWater(ax: number, az: number, bx: number, bz: number): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 1.0) return false;
  const steps = Math.max(3, Math.ceil(dist / 2.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (isDeepWaterAt(x, z) || driveSurfaceHeightAt(x, z) < WATER_LEVEL_Y + 0.08) {
      return true;
    }
  }
  return false;
}

export interface RoutePoint {
  x: number;
  z: number;
}

export interface RoadRouteResult {
  points: RoutePoint[];
  totalDistanceM: number;
}

interface GraphNode {
  id: number;
  x: number;
  z: number;
  edges: { to: number; cost: number; dist: number }[];
}

interface GraphEdgeSeg {
  a: number;
  b: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  len: number;
  weightFactor: number;
}

const MERGE_EPS = 3.8;
const T_JUNCTION_EPS = 4.2;

function segmentIntersectionT(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  x3: number,
  z3: number,
  x4: number,
  z4: number,
): { t: number; u: number; x: number; z: number } | null {
  const dx1 = x2 - x1;
  const dz1 = z2 - z1;
  const dx2 = x4 - x3;
  const dz2 = z4 - z3;
  const denom = dx1 * dz2 - dz1 * dx2;
  if (Math.abs(denom) < 1e-5) return null;
  const rx = x3 - x1;
  const rz = z3 - z1;
  const t = (rx * dz2 - rz * dx2) / denom;
  const u = (rx * dz1 - rz * dx1) / denom;
  if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
    const ct = Math.max(0, Math.min(1, t));
    const cu = Math.max(0, Math.min(1, u));
    return { t: ct, u: cu, x: x1 + dx1 * ct, z: z1 + dz1 * ct };
  }
  return null;
}

function projectPointToSeg(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { t: number; x: number; z: number; dist: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return { t: 0, x: ax, z: az, dist: Math.hypot(px - ax, pz - az) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const x = ax + dx * t;
  const z = az + dz * t;
  return { t, x, z, dist: Math.hypot(px - x, pz - z) };
}

function buildRoadGraph(): { nodes: GraphNode[]; segments: GraphEdgeSeg[] } {
  const nodes: GraphNode[] = [];
  const findOrAddNode = (x: number, z: number): number => {
    for (let i = 0; i < nodes.length; i++) {
      if (Math.hypot(nodes[i].x - x, nodes[i].z - z) <= MERGE_EPS) {
        return i;
      }
    }
    const id = nodes.length;
    nodes.push({ id, x, z, edges: [] });
    return id;
  };

  // Gather split t-values on each MAP_ROAD segment from crossings & near-endpoint T-junctions
  const splitTs: number[][] = MAP_ROADS.map(() => [0, 1]);

  for (let i = 0; i < MAP_ROADS.length; i++) {
    const r1 = MAP_ROADS[i];
    for (let j = i + 1; j < MAP_ROADS.length; j++) {
      const r2 = MAP_ROADS[j];
      const hit = segmentIntersectionT(r1.x1, r1.z1, r1.x2, r1.z2, r2.x1, r2.z1, r2.x2, r2.z2);
      if (hit) {
        splitTs[i].push(hit.t);
        splitTs[j].push(hit.u);
      }
    }
  }

  // Also snap any road endpoint close to the interior of another road (T-junctions)
  for (let i = 0; i < MAP_ROADS.length; i++) {
    const r = MAP_ROADS[i];
    const ends: [number, number][] = [
      [r.x1, r.z1],
      [r.x2, r.z2],
    ];
    for (const [ex, ez] of ends) {
      for (let j = 0; j < MAP_ROADS.length; j++) {
        if (i === j) continue;
        const o = MAP_ROADS[j];
        const proj = projectPointToSeg(ex, ez, o.x1, o.z1, o.x2, o.z2);
        if (proj.dist <= T_JUNCTION_EPS && proj.t > 0.01 && proj.t < 0.99) {
          splitTs[j].push(proj.t);
        }
      }
    }
  }

  const segments: GraphEdgeSeg[] = [];
  const linkNodes = (a: number, b: number, dist: number, weightFactor: number) => {
    if (a === b || dist < 0.5) return;
    const cost = dist * weightFactor;
    if (!nodes[a].edges.some((e) => e.to === b)) {
      nodes[a].edges.push({ to: b, cost, dist });
      nodes[b].edges.push({ to: a, cost, dist });
      segments.push({
        a,
        b,
        ax: nodes[a].x,
        az: nodes[a].z,
        bx: nodes[b].x,
        bz: nodes[b].z,
        len: dist,
        weightFactor,
      });
    }
  };

  for (let i = 0; i < MAP_ROADS.length; i++) {
    const r = MAP_ROADS[i];
    const wf = r.surface === 'asphalt' ? 1.0 : 1.18;
    const ts = splitTs[i].sort((a, b) => a - b);
    const dedup: number[] = [];
    for (const t of ts) {
      if (dedup.length === 0 || Math.abs(t - dedup[dedup.length - 1]) > 0.008) {
        dedup.push(t);
      }
    }
    let prevNode = findOrAddNode(r.x1 + (r.x2 - r.x1) * dedup[0], r.z1 + (r.z2 - r.z1) * dedup[0]);
    for (let k = 1; k < dedup.length; k++) {
      const t = dedup[k];
      const nx = r.x1 + (r.x2 - r.x1) * t;
      const nz = r.z1 + (r.z2 - r.z1) * t;
      const curNode = findOrAddNode(nx, nz);
      const dist = Math.hypot(nodes[curNode].x - nodes[prevNode].x, nodes[curNode].z - nodes[prevNode].z);
      linkNodes(prevNode, curNode, dist, wf);
      prevNode = curNode;
    }
  }

  // Ensure near-touching road tips (e.g. slight gap at roundabout/driveway <= 14m) stay connected — NEVER across water!
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (nodes[i].edges.some((e) => e.to === j)) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
      if (d <= 14.5 && !segmentCrossesWater(nodes[i].x, nodes[i].z, nodes[j].x, nodes[j].z)) {
        linkNodes(i, j, d, 1.15);
      }
    }
  }

  return { nodes, segments };
}

const ROAD_GRAPH = buildRoadGraph();

function findNearestSegmentProjection(px: number, pz: number) {
  let bestDrySeg: GraphEdgeSeg | null = null;
  let bestDryProj: ReturnType<typeof projectPointToSeg> | null = null;
  let bestAnySeg = ROAD_GRAPH.segments[0];
  let bestAnyProj = projectPointToSeg(px, pz, bestAnySeg.ax, bestAnySeg.az, bestAnySeg.bx, bestAnySeg.bz);

  for (let i = 0; i < ROAD_GRAPH.segments.length; i++) {
    const seg = ROAD_GRAPH.segments[i];
    const proj = projectPointToSeg(px, pz, seg.ax, seg.az, seg.bx, seg.bz);
    if (proj.dist < bestAnyProj.dist) {
      bestAnyProj = proj;
      bestAnySeg = seg;
    }
    if ((!bestDryProj || proj.dist < bestDryProj.dist) && !segmentCrossesWater(px, pz, proj.x, proj.z)) {
      bestDryProj = proj;
      bestDrySeg = seg;
    }
  }
  if (bestDrySeg && bestDryProj) {
    return { seg: bestDrySeg, proj: bestDryProj };
  }
  return { seg: bestAnySeg, proj: bestAnyProj };
}

/**
 * Computes a road-following shortest-path GPS route over MAP_ROADS using Dijkstra.
 * Always connects smoothly from (fromX, fromZ) onto the nearest dry-side road (NEVER crossing water),
 * follows actual roads & bridges turn-by-turn, and exits cleanly to (toX, toZ).
 */
export function computeRoadRoute(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): RoadRouteResult {
  const directDist = Math.hypot(toX - fromX, toZ - fromZ);
  if (
    (directDist <= 22 && !segmentCrossesWater(fromX, fromZ, toX, toZ)) ||
    ROAD_GRAPH.segments.length === 0
  ) {
    return {
      points: [
        { x: fromX, z: fromZ },
        { x: toX, z: toZ },
      ],
      totalDistanceM: Math.round(directDist),
    };
  }

  const startSnap = findNearestSegmentProjection(fromX, fromZ);
  const goalSnap = findNearestSegmentProjection(toX, toZ);

  // Same road segment shortcut
  if (startSnap.seg === goalSnap.seg) {
    const pts: RoutePoint[] = [
      { x: fromX, z: fromZ },
      { x: startSnap.proj.x, z: startSnap.proj.z },
      { x: goalSnap.proj.x, z: goalSnap.proj.z },
      { x: toX, z: toZ },
    ];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    }
    return { points: pts, totalDistanceM: Math.round(total) };
  }

  const nBase = ROAD_GRAPH.nodes.length;
  const startId = nBase;
  const goalId = nBase + 1;
  const totalNodes = nBase + 2;

  const distArr = new Float64Array(totalNodes).fill(Infinity);
  const prevArr = new Int32Array(totalNodes).fill(-1);
  const visited = new Uint8Array(totalNodes);

  // Adjacency overlays for virtual start & goal nodes
  const virtualEdges: { to: number; cost: number }[][] = Array.from({ length: totalNodes }, () => []);

  const dStartA = Math.hypot(startSnap.proj.x - startSnap.seg.ax, startSnap.proj.z - startSnap.seg.az);
  const dStartB = Math.hypot(startSnap.proj.x - startSnap.seg.bx, startSnap.proj.z - startSnap.seg.bz);
  virtualEdges[startId].push({ to: startSnap.seg.a, cost: dStartA * startSnap.seg.weightFactor });
  virtualEdges[startId].push({ to: startSnap.seg.b, cost: dStartB * startSnap.seg.weightFactor });

  const dGoalA = Math.hypot(goalSnap.proj.x - goalSnap.seg.ax, goalSnap.proj.z - goalSnap.seg.az);
  const dGoalB = Math.hypot(goalSnap.proj.x - goalSnap.seg.bx, goalSnap.proj.z - goalSnap.seg.bz);
  virtualEdges[goalSnap.seg.a].push({ to: goalId, cost: dGoalA * goalSnap.seg.weightFactor });
  virtualEdges[goalSnap.seg.b].push({ to: goalId, cost: dGoalB * goalSnap.seg.weightFactor });

  distArr[startId] = 0;

  for (let step = 0; step < totalNodes; step++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < totalNodes; i++) {
      if (!visited[i] && distArr[i] < bestD) {
        bestD = distArr[i];
        u = i;
      }
    }
    if (u === -1 || u === goalId) break;
    visited[u] = 1;

    if (u < nBase) {
      const baseEdges = ROAD_GRAPH.nodes[u].edges;
      for (let k = 0; k < baseEdges.length; k++) {
        const e = baseEdges[k];
        if (visited[e.to]) continue;
        const nd = distArr[u] + e.cost;
        if (nd < distArr[e.to]) {
          distArr[e.to] = nd;
          prevArr[e.to] = u;
        }
      }
    }
    const vEdges = virtualEdges[u];
    for (let k = 0; k < vEdges.length; k++) {
      const e = vEdges[k];
      if (visited[e.to]) continue;
      const nd = distArr[u] + e.cost;
      if (nd < distArr[e.to]) {
        distArr[e.to] = nd;
        prevArr[e.to] = u;
      }
    }
  }

  if (prevArr[goalId] === -1) {
    return {
      points: [
        { x: fromX, z: fromZ },
        { x: toX, z: toZ },
      ],
      totalDistanceM: Math.round(directDist),
    };
  }

  const nodePath: number[] = [];
  let cur = goalId;
  while (cur !== -1) {
    nodePath.push(cur);
    cur = prevArr[cur];
  }
  nodePath.reverse();

  const rawPts: RoutePoint[] = [{ x: fromX, z: fromZ }];
  for (const id of nodePath) {
    if (id === startId) {
      rawPts.push({ x: startSnap.proj.x, z: startSnap.proj.z });
    } else if (id === goalId) {
      rawPts.push({ x: goalSnap.proj.x, z: goalSnap.proj.z });
    } else {
      rawPts.push({ x: ROAD_GRAPH.nodes[id].x, z: ROAD_GRAPH.nodes[id].z });
    }
  }
  rawPts.push({ x: toX, z: toZ });

  // Deduplicate closely spaced points
  const points: RoutePoint[] = [];
  for (const pt of rawPts) {
    const last = points[points.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) >= 2.0) {
      points.push(pt);
    }
  }
  if (points.length < 2) {
    points.push({ x: toX, z: toZ });
  }

  let totalDistanceM = 0;
  for (let i = 1; i < points.length; i++) {
    totalDistanceM += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return { points, totalDistanceM: Math.round(totalDistanceM) };
}

export interface RoadContext {
  onRoad: boolean;
  surface: 'asphalt' | 'dirt' | 'offroad';
  width: number;
  lanes: number;
  inCity: boolean;
  onBridge: boolean;
  recommendedLaneOffset: number;
  speedLimitMs: number;
}

/**
 * Samples the road surface, lane count, city/bridge zone, safe right-hand lane offset,
 * and recommended speed limit (m/s) at world position (x, z).
 */
export function sampleRoadContextAt(x: number, z: number): RoadContext {
  const inCity =
    x >= CITY_BOUNDS.minX &&
    x <= CITY_BOUNDS.maxX &&
    z >= CITY_BOUNDS.minZ &&
    z <= CITY_BOUNDS.maxZ;

  let onBridge = false;
  for (let i = 0; i < FARM_BRIDGES.length; i++) {
    const b = FARM_BRIDGES[i];
    if (
      Math.abs(x - b.x) <= b.width * 0.5 + 2.5 &&
      Math.abs(z - b.z) <= b.length * 0.5 + 2.5
    ) {
      onBridge = true;
      break;
    }
  }

  let bestDist = Infinity;
  let bestRoad: (typeof MAP_ROADS)[number] | null = null;
  for (let i = 0; i < MAP_ROADS.length; i++) {
    const r = MAP_ROADS[i];
    const p = projectPointToSeg(x, z, r.x1, r.z1, r.x2, r.z2);
    const halfW = r.width * 0.5 + 1.5;
    if (p.dist <= halfW && p.dist < bestDist) {
      bestDist = p.dist;
      bestRoad = r;
    }
  }

  if (!bestRoad) {
    return {
      onRoad: false,
      surface: 'offroad',
      width: 0,
      lanes: 0,
      inCity,
      onBridge,
      recommendedLaneOffset: 0,
      speedLimitMs: onBridge ? 10.5 : inCity ? 9.5 : 8.0,
    };
  }

  const lanes = bestRoad.lanes ?? (bestRoad.width >= 20 ? 6 : 2);
  const surface = bestRoad.surface;
  const recommendedLaneOffset =
    lanes >= 6
      ? 5.6
      : surface === 'asphalt' && bestRoad.width >= 7.0
        ? Math.min(2.4, bestRoad.width * 0.25)
        : Math.min(1.15, bestRoad.width * 0.16);

  const speedLimitMs = onBridge
    ? 10.5
    : inCity
      ? 9.5
      : lanes >= 6
        ? 18.0
        : surface === 'asphalt' && bestRoad.width >= 8.4
          ? 14.5
          : surface === 'asphalt'
            ? 11.5
            : 8.5;

  return {
    onRoad: true,
    surface,
    width: bestRoad.width,
    lanes,
    inCity,
    onBridge,
    recommendedLaneOffset,
    speedLimitMs,
  };
}

/**
 * Offsets a centerline road route into the right-hand driving lane (Three.js +Z forward, -X right)
 * and inserts smooth pre-turn approach & post-turn exit waypoints at intersections/T-junctions.
 */
export function applyRightLaneTrafficRules(points: RoutePoint[]): RoutePoint[] {
  if (points.length < 3) return points.slice();

  const segOffsets: { rx: number; rz: number; dx: number; dz: number; len: number; offset: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) {
      segOffsets.push({ rx: 0, rz: 0, dx: 0, dz: 0, len: 0, offset: 0 });
      continue;
    }
    const midX = (a.x + b.x) * 0.5;
    const midZ = (a.z + b.z) * 0.5;
    const ctx = sampleRoadContextAt(midX, midZ);
    // For forward vector (dx, dz), right-hand normal in XZ (+Z forward, +X left, -X right) is (-dz/len, dx/len)
    const rx = -dz / len;
    const rz = dx / len;
    segOffsets.push({
      rx,
      rz,
      dx: dx / len,
      dz: dz / len,
      len,
      offset: ctx.onRoad ? ctx.recommendedLaneOffset : 0,
    });
  }

  const out: RoutePoint[] = [{ x: points[0].x, z: points[0].z }];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const prev = segOffsets[i - 1];
    const next = segOffsets[i];
    if (prev.len < 1e-3 || next.len < 1e-3) {
      out.push({ x: p.x, z: p.z });
      continue;
    }
    const dot = Math.max(-1, Math.min(1, prev.dx * next.dx + prev.dz * next.dz));
    const turnAngle = Math.acos(dot);

    if (turnAngle > 0.35) {
      // Smooth right-lane approach before intersection & exit after turn
      const backDist = Math.min(6.5, prev.len * 0.42);
      const fwdDist = Math.min(6.5, next.len * 0.42);
      out.push({
        x: p.x - prev.dx * backDist + prev.rx * prev.offset,
        z: p.z - prev.dz * backDist + prev.rz * prev.offset,
      });
      out.push({
        x: p.x + next.dx * fwdDist + next.rx * next.offset,
        z: p.z + next.dz * fwdDist + next.rz * next.offset,
      });
    } else {
      // Straight continuation: average adjacent right-hand lane offsets
      const ox = (prev.rx * prev.offset + next.rx * next.offset) * 0.5;
      const oz = (prev.rz * prev.offset + next.rz * next.offset) * 0.5;
      out.push({ x: p.x + ox, z: p.z + oz });
    }
  }
  const last = points[points.length - 1];
  out.push({ x: last.x, z: last.z });
  return out;
}
