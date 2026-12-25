import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  attachMapleTreesInstanced,
  type MapleTreeChunkEntry,
  type MapleTreePlacement,
} from './loadMapleTreeGlb';
import { createWheatFieldLodUpdater, type WheatFieldLodEntry } from './loadWheatClusterGlb';
import {
  DEALERSHIP_SPAWN_BAYS,
  ELEVATORS,
  FARM_ZONES,
} from '../game/config';
import {
  BALE_DEPOT_POS,
  CAR_WASH_POS,
  CITY_BOUNDS,
  CITY_BUS_STOPS,
  CITY_ENTRANCE_GATE_POS,
  DAIRY_STATION_POS,
  FUEL_STATIONS,
  HIGHWAY_TUNNEL_PORTALS,
  MANURE_STATION_POS,
  MAP_BUILDINGS,
  MAP_FIELDS,
  MAP_ROADS,
  MAP_SCALE,
  OWN_STORAGE_SILO,
  SHOP_DEALERSHIP_POS,
  WATER_STATION_POS,
  ZOO_SHOP_POS,
} from '../game/mapLayout';
import {
  distToRailNetworkAt,
  RAIL_DECK_WIDTH,
  RAIL_EDGES,
  RAIL_LANE_OFFSETS,
  RAIL_NETWORK_STATIONS,
  RAIL_NODES,
  railCenterlineHeightAt,
} from '../game/railNetwork';
import {
  FARM_BRIDGES,
  groundHeightAt,
  rawGroundHeightAt,
  roadEdgeClearanceAt,
  WATER_LEVEL_Y,
} from '../game/terrainMath';
import type { BoxCollider, TimeOfDayId } from '../game/types';
import type { NivaTextures } from '../niva/textures';
import { buildLivestock } from './buildLivestock';

export type FieldWorkType = 'plow' | 'cultivate' | 'seed' | 'harvest';

export interface SavedFarmWorldState {
  /** [x, z, yaw, width, typeCode] where 0=plow, 1=cultivate, 2=seed, 3=harvest */
  fieldWork?: [number, number, number, number, number][];
  /** [x, z, radius] of mowed grass spots */
  grassCuts?: [number, number, number][];
  /** [x, z, yaw] of player/NPC spawned straw swaths after init */
  swaths?: [number, number, number][];
  /** [x, z, radius] of consumed straw swath spots */
  consumedSwaths?: [number, number, number][];
  /** [x, z, yaw, kindCode] where 0=wheat_square, 1=silage_round */
  bales?: [number, number, number, number][];
  /** [x, z, radius, kindCode] of collected world bale spots */
  collectedBales?: [number, number, number, number][];
}

export interface FarmWorldRig {
  worldGroup: THREE.Group;
  colliders: BoxCollider[];
  beaconRing: THREE.Mesh;
  beaconBeam: THREE.Mesh;
  applyTimeOfDay: (
    id: TimeOfDayId,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
  ) => void;
  applyTimeHours: (
    hours: number,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
  ) => TimeOfDayId;
  updateBeacon: (x: number, z: number, colorHex: string, elapsedSec: number) => void;
  updateWorld: (elapsedSec: number) => void;
  updateDynamicWorldLod: (camX: number, camZ: number, lowEndGl: boolean) => void;
  stampFieldWork: (
    x: number,
    z: number,
    yaw: number,
    width: number,
    workType?: FieldWorkType,
  ) => { stamped: boolean; fieldLabel?: string };
  spawnWorldBale: (x: number, z: number, yaw: number, kind: 'wheat_square' | 'silage_round') => void;
  spawnStrawSwath: (x: number, z: number, yaw: number) => void;
  consumeStrawSwathNear: (x: number, z: number, radius: number) => boolean;
  pickupWorldBaleNear: (x: number, z: number, radius: number, kind: 'wheat_square' | 'silage_round') => boolean;
  cutGrassNear: (x: number, z: number, radius: number) => boolean;
  countFieldBales: (fieldId: string, kind: 'wheat_square' | 'silage_round') => number;
  countFieldSwaths: (fieldId: string) => number;
  addLivestockAnimal: (kind: 'cow' | 'sheep' | 'pig') => void;
  removeLivestockAnimal: (kind: 'cow' | 'sheep' | 'pig') => boolean;
  exportWorldState: () => SavedFarmWorldState;
  importWorldState: (state: SavedFarmWorldState) => void;
  dispose: () => void;
}

export function buildFarmWorld(
  scene: THREE.Scene,
  textures: NivaTextures,
  isSoftwareGl: boolean,
): FarmWorldRig {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const S = MAP_SCALE; // 3x open region
  const colliders: BoxCollider[] = [];
  const disposables: { dispose: () => void }[] = [];
  let tillagePatchCount = 0;
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const MAX_TILLAGE_PATCHES = 4000;
  // Dedicated soft-feathered natural field-work patch texture (1x1 — ZERO 16x16 moire zebra stripes & ZERO harsh boxes!)
  const makeFieldWorkPatchTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    // Soft rounded core with feathered alpha perimeter so overlapping passes blend seamlessly
    const grad = ctx.createRadialGradient(128, 128, 42, 128, 128, 126);
    grad.addColorStop(0, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0.90)');
    grad.addColorStop(0.92, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle organic furrow/stubble texture detail strictly inside the soft mask
    ctx.globalCompositeOperation = 'source-atop';
    for (let x = 8; x < 256; x += 14) {
      ctx.fillStyle = x % 28 === 8 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.07)';
      ctx.fillRect(x, 0, 6, 256);
    }
    for (let i = 0; i < 320; i++) {
      const gx = (i * 73) % 256;
      const gy = (i * 137) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.07)' : 'rgba(255,245,210,0.10)';
      ctx.fillRect(gx, gy, 3, 9);
    }
    ctx.globalCompositeOperation = 'source-over';

    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  const tilledSoilMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeFieldWorkPatchTex(),
      transparent: true,
      depthWrite: false,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  // Pre-bake flat horizontal XZ orientation ONCE so patches ALWAYS lie 100% flat at EVERY heading!
  const tilledSoilGeo = track(new THREE.PlaneGeometry(1, 1));
  tilledSoilGeo.rotateX(-Math.PI / 2);
  const tilledSoilPatches = new THREE.InstancedMesh(tilledSoilGeo, tilledSoilMat, MAX_TILLAGE_PATCHES);
  tilledSoilPatches.count = 0;
  tilledSoilPatches.receiveShadow = true;
  tilledSoilPatches.frustumCulled = false;
  worldGroup.add(tilledSoilPatches);
  const tillagePatchTransform = new THREE.Object3D();
  const tillageColor = new THREE.Color();

  // =========================================================================
  // 1. 3X REGION + 1.5x SEPARATE WEST CITY EXTENSION TERRAIN (x ∈ [-1800, +900], z ∈ [-880, +880])
  // =========================================================================
  textures.grassAlbedo.repeat.set(460, 380);
  textures.grassBump.repeat.set(460, 380);

  const terrainGeo = track(new THREE.PlaneGeometry(2700, 1760, 280, 200));
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(-450, 0, 0);
  const posAttr = terrainGeo.attributes.position;
  const colArr = new Float32Array(posAttr.count * 3);
  const vCol = new THREE.Color();
  const valleyTint = new THREE.Color(0xcce29e);
  const citySoilTint = new THREE.Color(0x9ca3af);
  const terraTint = new THREE.Color(0xd17e47);
  const canyonDark = new THREE.Color(0xa65830);
  const sandTint = new THREE.Color(0xd8c398);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = rawGroundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    const inCity =
      vx >= CITY_BOUNDS.minX - 18 &&
      vx <= CITY_BOUNDS.maxX + 18 &&
      vz >= CITY_BOUNDS.minZ - 18 &&
      vz <= CITY_BOUNDS.maxZ + 18;
    vCol.copy(inCity ? citySoilTint : valleyTint);
    if (vy < WATER_LEVEL_Y + 0.55) {
      const sBlend = Math.min(1, (WATER_LEVEL_Y + 0.55 - vy) / 1.2);
      vCol.lerp(sandTint, sBlend * 0.9);
    } else if (vy > 0.75) {
      const tBlend = Math.min(1, (vy - 0.75) / 2.6);
      vCol.lerp(terraTint, tBlend * 0.92);
      if (vy > 5.5) {
        const dBlend = Math.min(1, (vy - 5.5) / 8.0);
        vCol.lerp(canyonDark, dBlend * 0.6);
      }
    }
    colArr[i * 3] = vCol.r;
    colArr[i * 3 + 1] = vCol.g;
    colArr[i * 3 + 2] = vCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  terrainGeo.computeVertexNormals();

  // Exact barycentric sampler matching the rendered terrain triangles so field pads never sink under coarse terrain edges
  const TERRAIN_SEG_X = 280;
  const TERRAIN_SEG_Z = 200;
  const TERRAIN_MIN_X = -1800;
  const TERRAIN_MIN_Z = -880;
  const TERRAIN_W = 2700;
  const TERRAIN_L = 1760;
  const sampleTerrainMeshY = (wx: number, wz: number): number => {
    const gx = ((wx - TERRAIN_MIN_X) / TERRAIN_W) * TERRAIN_SEG_X;
    const gz = ((wz - TERRAIN_MIN_Z) / TERRAIN_L) * TERRAIN_SEG_Z;
    const ix = Math.max(0, Math.min(TERRAIN_SEG_X - 1, Math.floor(gx)));
    const iz = Math.max(0, Math.min(TERRAIN_SEG_Z - 1, Math.floor(gz)));
    const u = Math.max(0, Math.min(1, gx - ix));
    const v = Math.max(0, Math.min(1, gz - iz));
    const row = TERRAIN_SEG_X + 1;
    const yA = posAttr.getY(iz * row + ix);
    const yB = posAttr.getY((iz + 1) * row + ix);
    const yC = posAttr.getY((iz + 1) * row + (ix + 1));
    const yD = posAttr.getY(iz * row + (ix + 1));
    if (u + v <= 1) {
      return yA + u * (yD - yA) + v * (yB - yA);
    }
    return yC + (1 - u) * (yB - yC) + (1 - v) * (yD - yC);
  };

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: textures.grassAlbedo,
      bumpMap: textures.grassBump,
      bumpScale: 0.05,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // =========================================================================
  // 2. CONTINUOUS BLUE WATER PLANE (RIVER, CREEK, NW RESERVOIR & SE HARBOR)
  // =========================================================================
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b7f8c,
      roughness: 0.16,
      metalness: 0.25,
      bumpMap: textures.waterBump,
      bumpScale: 0.035,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const waterPlaneGeo = track(new THREE.PlaneGeometry(1620, 1620, 1, 1));
  waterPlaneGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterPlaneGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL_Y;
  worldGroup.add(waterMesh);

  // Shared Materials with strictly ordered polygonOffset tiers to eliminate road/junction Z-fighting
  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.concreteAlbedo,
      bumpMap: textures.concreteBump,
      bumpScale: 0.025,
      roughness: 0.85,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5,
    }),
  );
  const asphaltMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltAlbedo,
      roughness: 0.82,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  const asphaltJoinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b3f45,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2.5,
      polygonOffsetUnits: -2.5,
    }),
  );
  const highway6LaneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.highway6LaneAlbedo,
      roughness: 0.8,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  const highwayBridgeTex = track(textures.highway6LaneAlbedo.clone());
  highwayBridgeTex.repeat.set(1, 3.6);
  highwayBridgeTex.needsUpdate = true;
  const highway6LaneBridgeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: highwayBridgeTex,
      roughness: 0.8,
      metalness: 0.06,
    }),
  );
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.dirtRoadAlbedo,
      roughness: 0.95,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const soilMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9c2a8, // Rich earthy brown soil tone
      map: textures.plowedSoilAlbedo,
      roughness: 0.96,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const lushGrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x629632,
      map: textures.grassAlbedo,
      roughness: 0.9,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const brickMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brickAlbedo,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.woodAlbedo,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const roofGreenMat = track(
    new THREE.MeshStandardMaterial({ color: 0x26543a, roughness: 0.45, metalness: 0.35 }),
  );
  const roofBlueMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e5c82, roughness: 0.44, metalness: 0.38 }),
  );
  const roofPlumMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c2f6e, roughness: 0.46, metalness: 0.34 }),
  );
  const roofRustMat = track(
    new THREE.MeshStandardMaterial({ color: 0x823624, roughness: 0.62, metalness: 0.25 }),
  );
  const roofCyanMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.38, metalness: 0.45 }),
  );
  const houseWallMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.78, metalness: 0.12 }),
  );
  const siloSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0xc2cad1, roughness: 0.32, metalness: 0.78 }),
  );
  const goldSiloMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.38, metalness: 0.6 }),
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x24282f, roughness: 0.55, metalness: 0.6 }),
  );
  const hayMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9ad3c, roughness: 0.94, metalness: 0.01 }),
  );
  const whitePaintMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.7 }),
  );
  const showroomGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x99e0f2,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.56,
    }),
  );
  const washBlueMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.35 }),
  );
  const washBrushMat = track(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.85, metalness: 0.05 }),
  );
  const fuelRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.28 }),
  );
  const pitchBlackMat = track(
    new THREE.MeshBasicMaterial({ color: 0x040507 }),
  );

  // =========================================================================
  // 3. CONCRETE FARMYARD PAD, NW DAM & SE HARBOR PIER
  // =========================================================================
  const concreteYard = new THREE.Mesh(
    track(new THREE.PlaneGeometry(96, 72)).rotateX(-Math.PI / 2),
    concreteMat,
  );
  concreteYard.position.set(14.5 * S, 0.014, 59 * S);
  concreteYard.receiveShadow = true;
  worldGroup.add(concreteYard);

  // NW Hydro Dam concrete retaining wall & spillway at (-180*S, -176*S)
  const damGroup = new THREE.Group();
  damGroup.position.set(-180 * S, 0, -176 * S);
  damGroup.rotation.y = Math.atan2(-52, 60);
  const damWall = new THREE.Mesh(track(new THREE.BoxGeometry(12.5, 5.2, 212)), concreteMat);
  damWall.position.set(0, 0.0, 0);
  damWall.receiveShadow = true;
  damWall.castShadow = true;
  damGroup.add(damWall);
  worldGroup.add(damGroup);

  // SE Harbor Concrete Dock & Crane Pier at (206*S, 174*S)
  const portPier = new THREE.Mesh(track(new THREE.BoxGeometry(72, 1.5, 64)), concreteMat);
  portPier.position.set(206 * S, -0.15, 174 * S);
  portPier.receiveShadow = true;
  worldGroup.add(portPier);

  // =========================================================================
  // 4. ROAD SEGMENTS (ZERO Z-FIGHTING!), E-W RAILWAY LINE & ALL 8 BRIDGES
  // =========================================================================
  const addRoadSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width: number,
    mat: THREE.Material,
    yOffset: number,
    startWidth = width,
    endWidth = width,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const segs = Math.max(14, Math.round(len / 2.2));
    const geo = track(new THREE.PlaneGeometry(width, len, 4, segs));
    geo.rotateX(-Math.PI / 2);
    const angle = Math.atan2(dx, dz);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const p = geo.attributes.position;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i);
      const lz = p.getZ(i);
      const t = Math.max(0, Math.min(1, (lz + len * 0.5) / len));
      const localWidth = THREE.MathUtils.lerp(startWidth, endWidth, t);
      const wx = mx + lx * (localWidth / width) * cosA + lz * sinA;
      const wz = mz - lx * (localWidth / width) * sinA + lz * cosA;
      p.setXYZ(i, wx, groundHeightAt(wx, wz) + yOffset, wz);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    worldGroup.add(m);
  };

  MAP_ROADS.forEach((r, idx) => {
    const mat =
      r.lanes === 6
        ? highway6LaneMat
        : r.surface === 'asphalt'
          ? asphaltMat
          : roadMat;
    // Crisp thin layered offsets matching surfaceLayerOffsetAt() so tires NEVER sink & intersections NEVER flicker!
    const baseY =
      r.lanes === 6
        ? 0.042
        : r.surface === 'asphalt'
          ? 0.026 + (idx % 12) * 0.0005
          : 0.016 + (idx % 10) * 0.0004;
    addRoadSegment(
      r.x1,
      r.z1,
      r.x2,
      r.z2,
      r.width,
      mat,
      baseY,
      r.startWidth ?? r.width,
      r.endWidth ?? r.width,
    );
  });

  // Smooth non-flickering round road junction caps placed cleanly just under road lane markings
  const roadJoinKeys = new Set<string>();
  for (const r of MAP_ROADS) {
    for (const [x, z] of [[r.x1, r.z1], [r.x2, r.z2]]) {
      const key = `${Math.round(x * 2)}:${Math.round(z * 2)}`;
      if (roadJoinKeys.has(key)) continue;
      roadJoinKeys.add(key);
      const radius = r.width * 0.5 + 0.18;
      const join = new THREE.Mesh(
        track(new THREE.CircleGeometry(radius, 22)),
        r.surface === 'asphalt' ? asphaltJoinMat : roadMat,
      );
      join.rotation.x = -Math.PI / 2;
      join.position.set(
        x,
        groundHeightAt(x, z) + (r.lanes === 6 ? 0.039 : r.surface === 'asphalt' ? 0.024 : 0.014),
        z,
      );
      join.receiveShadow = true;
      worldGroup.add(join);
    }
  }

  // 8 Bridges + NW Dam Deck (6-lane center bridge gets 6-lane asphalt texture; segmented side-rail colliders!)
  for (const b of FARM_BRIDGES) {
    const bg = new THREE.Group();
    bg.position.set(b.x, 0, b.z);
    bg.rotation.y = b.yaw;

    const deckMat =
      b.id === 'bridge_nw_dam'
        ? concreteMat
        : b.id === 'bridge_ns_center'
          ? highway6LaneBridgeMat
          : asphaltMat;
    const deckSlab = new THREE.Mesh(
      track(new THREE.BoxGeometry(b.width, 0.45, b.length)),
      deckMat,
    );
    // Sit top of structural deck 0.05m below b.deckY so continuous road ribbon rides smoothly with ZERO z-fighting!
    deckSlab.position.set(0, b.deckY - 0.275, 0);
    deckSlab.receiveShadow = true;
    deckSlab.castShadow = true;
    bg.add(deckSlab);

    for (const pz of [-b.length * 0.36, -b.length * 0.12, b.length * 0.12, b.length * 0.36]) {
      for (const px of [-b.width * 0.4, b.width * 0.4]) {
        const pier = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.42, 0.56, 4.4, 10)),
          concreteMat,
        );
        pier.position.set(px, b.deckY - 2.35, pz);
        bg.add(pier);
      }
    }

    const cosY = Math.cos(b.yaw);
    const sinY = Math.sin(b.yaw);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 0.20, b.length)),
        darkMetalMat,
      );
      rail.position.set(side * (b.width * 0.49), b.deckY + 0.72, 0);
      bg.add(rail);

      for (let p = -5; p <= 5; p++) {
        const post = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.24, 0.9, 0.24)),
          darkMetalMat,
        );
        post.position.set(side * (b.width * 0.49), b.deckY + 0.42, (p / 5) * (b.length * 0.45));
        bg.add(post);
      }

      // Segmented small colliders strictly along the outer edge of the bridge rail!
      // Prevents giant diagonal AABBs from ever blocking the bridge deck or approach roads!
      const railOffsetX = side * (b.width * 0.58);
      const railSteps = Math.max(8, Math.round(b.length / 8));
      for (let k = 0; k <= railSteps; k++) {
        const localZ = ((k / railSteps) - 0.5) * (b.length - 6);
        const wx = b.x + railOffsetX * cosY + localZ * sinY;
        const wz = b.z - railOffsetX * sinY + localZ * cosY;
        colliders.push({
          minX: wx - 0.55,
          maxX: wx + 0.55,
          minZ: wz - 0.55,
          maxZ: wz + 0.55,
        });
      }
    }

    worldGroup.add(bg);
  }

  // =========================================================================
  // 5. SW TOWN DEALERSHIP COMPOUND (-324, 564) WITH SHOWROOM, CANOPY & BAYS
  // =========================================================================
  const dGroup = new THREE.Group();
  const dy0 = groundHeightAt(SHOP_DEALERSHIP_POS.x, SHOP_DEALERSHIP_POS.z);
  dGroup.position.set(SHOP_DEALERSHIP_POS.x, dy0, SHOP_DEALERSHIP_POS.z);

  const dPad = new THREE.Mesh(
    track(new THREE.PlaneGeometry(52, 40)).rotateX(-Math.PI / 2),
    concreteMat,
  );
  dPad.position.y = 0.014;
  dPad.receiveShadow = true;
  dGroup.add(dPad);

  // Dealership Illuminated Canopy, Glowing "МАГАЗИН ТЕХНІКИ" Billboard & Cyan Pylon Sign
  const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.55, 10)), roofCyanMat);
  canopy.position.set(0, 5.4, -14.5);
  canopy.castShadow = true;
  dGroup.add(canopy);
  for (const cx of [-11, 0, 11]) {
    for (const cz of [-18.0, -11.0]) {
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.24, 5.4, 10)), darkMetalMat);
      col.position.set(cx, 2.7, cz);
      dGroup.add(col);
    }
  }
  // Glowing Shop Signboard mounted above canopy facing the road/entrance
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 192;
  const sctx = signCanvas.getContext('2d')!;
  sctx.fillStyle = '#082f49';
  sctx.fillRect(0, 0, 1024, 192);
  sctx.strokeStyle = '#22d3ee';
  sctx.lineWidth = 10;
  sctx.strokeRect(8, 8, 1008, 176);
  sctx.fillStyle = '#f8fafc';
  sctx.font = '900 54px "Arial Black", sans-serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('МАГАЗИН СІЛЬГОСПТЕХНІКИ', 512, 76, 940);
  sctx.fillStyle = '#fde047';
  sctx.font = '700 32px sans-serif';
  sctx.fillText('КУПІВЛЯ · ОРЕНДА · ТРАКТОРИ · КОМБАЙНИ [B]', 512, 142, 940);
  const signTex = track(new THREE.CanvasTexture(signCanvas));
  signTex.colorSpace = THREE.SRGBColorSpace;
  const shopSignMat = track(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0x0ea5e9,
      emissiveMap: signTex,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    }),
  );
  const shopBillboard = new THREE.Mesh(track(new THREE.BoxGeometry(18.5, 3.2, 0.45)), shopSignMat);
  shopBillboard.position.set(0, 7.2, -9.6);
  dGroup.add(shopBillboard);

  const shopPylon = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 7.6, 1.2)), roofCyanMat);
  shopPylon.position.set(18.5, 3.8, -15);
  shopPylon.castShadow = true;
  dGroup.add(shopPylon);
  colliders.push({
    minX: SHOP_DEALERSHIP_POS.x + 16.5,
    maxX: SHOP_DEALERSHIP_POS.x + 20.5,
    minZ: SHOP_DEALERSHIP_POS.z - 16.5,
    maxZ: SHOP_DEALERSHIP_POS.z - 13.5,
  });

  // Glass-fronted Dealership Office Annex on West side of lot
  const showroomBody = new THREE.Mesh(track(new THREE.BoxGeometry(10, 5.4, 16)), houseWallMat);
  showroomBody.position.set(-20.5, 2.7, -4);
  showroomBody.castShadow = true;
  showroomBody.receiveShadow = true;
  dGroup.add(showroomBody);
  const showroomGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 3.6, 13.6)), showroomGlassMat);
  showroomGlass.position.set(-15.4, 2.2, -4);
  dGroup.add(showroomGlass);
  const showroomRoof = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 0.48, 17.2)), roofCyanMat);
  showroomRoof.position.set(-20.5, 5.64, -4);
  dGroup.add(showroomRoof);
  // Glowing Cyan Shop Trigger Marker at entrance
  const shopTriggerRing = new THREE.Mesh(
    track(new THREE.RingGeometry(2.6, 3.1, 32)).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.72, side: THREE.DoubleSide })),
  );
  shopTriggerRing.position.set(-11.5, 0.08, -4);
  dGroup.add(shopTriggerRing);
  colliders.push({
    minX: SHOP_DEALERSHIP_POS.x - 25.8,
    maxX: SHOP_DEALERSHIP_POS.x - 15.2,
    minZ: SHOP_DEALERSHIP_POS.z - 12.4,
    maxZ: SHOP_DEALERSHIP_POS.z + 4.4,
  });
  worldGroup.add(dGroup);

  for (const bay of DEALERSHIP_SPAWN_BAYS) {
    const lineGeo = track(new THREE.RingGeometry(2.1, 2.34, 24));
    lineGeo.rotateX(-Math.PI / 2);
    const line = new THREE.Mesh(lineGeo, whitePaintMat);
    line.position.set(bay.x, groundHeightAt(bay.x, bay.z) + 0.052, bay.z);
    worldGroup.add(line);
  }

  // =========================================================================
  // 5b. 3D CAR WASH (МИЙКА) & 2 GAS STATIONS (АЗС) + HIGHWAY TUNNELS
  // =========================================================================
  const washBrushes: THREE.Mesh[] = [];
  {
    const wy0 = groundHeightAt(CAR_WASH_POS.x, CAR_WASH_POS.z);
    const wg = new THREE.Group();
    wg.position.set(CAR_WASH_POS.x, wy0, CAR_WASH_POS.z);

    const wPad = new THREE.Mesh(
      track(new THREE.PlaneGeometry(14, 16)).rotateX(-Math.PI / 2),
      asphaltMat,
    );
    wPad.position.y = 0.04;
    wg.add(wPad);

    // Blue steel portal arch with spinning side wash brushes
    for (const sx of [-3.6, 3.6]) {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 4.6, 0.65)), washBlueMat);
      post.position.set(sx, 2.3, 0);
      post.castShadow = true;
      wg.add(post);

      const brush = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.45, 0.45, 3.0, 14)),
        washBrushMat,
      );
      brush.position.set(sx * 0.72, 1.9, 0);
      wg.add(brush);
      washBrushes.push(brush);
    }
    const header = new THREE.Mesh(track(new THREE.BoxGeometry(8.2, 0.8, 1.1)), washBlueMat);
    header.position.set(0, 4.75, 0);
    wg.add(header);
    const topBrush = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.42, 0.42, 4.6, 14)).rotateZ(Math.PI / 2),
      washBrushMat,
    );
    topBrush.position.set(0, 3.65, 0);
    wg.add(topBrush);

    worldGroup.add(wg);
    colliders.push(
      {
        minX: CAR_WASH_POS.x - 4.1,
        maxX: CAR_WASH_POS.x - 3.1,
        minZ: CAR_WASH_POS.z - 0.6,
        maxZ: CAR_WASH_POS.z + 0.6,
      },
      {
        minX: CAR_WASH_POS.x + 3.1,
        maxX: CAR_WASH_POS.x + 4.1,
        minZ: CAR_WASH_POS.z - 0.6,
        maxZ: CAR_WASH_POS.z + 0.6,
      },
    );
  }

  // 2 Roadside Gas Stations (АЗС)
  for (const fs of FUEL_STATIONS) {
    const fy0 = groundHeightAt(fs.x, fs.z);
    const fg = new THREE.Group();
    fg.position.set(fs.x, fy0, fs.z);

    const fPad = new THREE.Mesh(
      track(new THREE.PlaneGeometry(22, 16)).rotateX(-Math.PI / 2),
      concreteMat,
    );
    fPad.position.y = 0.04;
    fg.add(fPad);

    const canopyTop = new THREE.Mesh(track(new THREE.BoxGeometry(16, 0.65, 9.5)), fuelRedMat);
    canopyTop.position.set(0, 5.4, 0);
    canopyTop.castShadow = true;
    fg.add(canopyTop);
    const canopyTrim = new THREE.Mesh(track(new THREE.BoxGeometry(16.2, 0.22, 9.7)), whitePaintMat);
    canopyTrim.position.set(0, 5.15, 0);
    fg.add(canopyTrim);

    for (const px of [-4.2, 4.2]) {
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.26, 5.2, 10)), whitePaintMat);
      col.position.set(px, 2.6, 0);
      fg.add(col);
    }
    for (const dx of [-2.2, 2.2]) {
      const pump = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 1.85, 0.7)), whitePaintMat);
      pump.position.set(dx, 0.92, 0);
      pump.castShadow = true;
      fg.add(pump);
      const pumpCap = new THREE.Mesh(track(new THREE.BoxGeometry(1.14, 0.35, 0.74)), fuelRedMat);
      pumpCap.position.set(dx, 1.85, 0);
      fg.add(pumpCap);
    }
    const pylon = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 6.8, 0.8)), fuelRedMat);
    pylon.position.set(8.6, 3.4, 5.4);
    fg.add(pylon);

    worldGroup.add(fg);
    colliders.push({
      minX: fs.x - 4.6,
      maxX: fs.x + 4.6,
      minZ: fs.z - 0.65,
      maxZ: fs.z + 0.65,
    });
  }

  // Twin-Tube 6-Lane Mountain Highway Tunnel Portals (NPC-Only access; Player blocked)
  const earthMoundMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6f4a2d, roughness: 0.96, metalness: 0.01 }),
  );
  const hazardYellowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.15 }),
  );
  const tunnelLampMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffb74d }),
  );
  for (const portal of [HIGHWAY_TUNNEL_PORTALS.north, HIGHWAY_TUNNEL_PORTALS.south]) {
    const py0 = groundHeightAt(portal.x, portal.z);
    const tg = new THREE.Group();
    tg.position.set(portal.x, py0, portal.z);
    tg.rotation.y = portal.yaw;

    // Outer concrete headwall piers + Center Concrete Median Pier (divides 3 SB & 3 NB tubes)
    for (const wx of [-13.6, 0, 13.6]) {
      const wallW = wx === 0 ? 1.6 : 3.6;
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(wallW, 7.6, 5.4)), concreteMat);
      wall.position.set(wx, 3.8, 0);
      wall.castShadow = true;
      tg.add(wall);

      // Deep interior concrete tunnel lining walls running -Z into mountain
      const innerWall = new THREE.Mesh(track(new THREE.BoxGeometry(wallW, 6.2, 32.0)), concreteMat);
      innerWall.position.set(wx, 3.1, -18.5);
      tg.add(innerWall);
    }

    // Full-width top lintel + deep interior roof slab + yellow hazard beam
    const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(30.8, 2.6, 5.4)), concreteMat);
    lintel.position.set(0, 6.7, 0);
    lintel.castShadow = true;
    tg.add(lintel);
    const roofSlab = new THREE.Mesh(track(new THREE.BoxGeometry(30.8, 1.4, 32.0)), concreteMat);
    roofSlab.position.set(0, 6.1, -18.5);
    tg.add(roofSlab);
    const hazardBar = new THREE.Mesh(track(new THREE.BoxGeometry(27.2, 0.52, 0.3)), hazardYellowMat);
    hazardBar.position.set(0, 5.62, 2.76);
    tg.add(hazardBar);

    // Mountain earth crown strictly ABOVE the roof slab (y >= 6.8) and behind the portal face (z <= -3.0)
    const crownGeo = track(
      new THREE.CylinderGeometry(16.0, 16.0, 38.0, 16, 1, false, -Math.PI / 2, Math.PI),
    );
    crownGeo.rotateY(Math.PI / 2);
    crownGeo.rotateZ(Math.PI / 2);
    const crownMound = new THREE.Mesh(crownGeo, earthMoundMat);
    crownMound.scale.set(1.0, 0.44, 1.0); // height above roofSlab ~7.0m, spans z = -3.0..-35.0
    crownMound.position.set(0, 6.75, -19.0);
    tg.add(crownMound);

    // Left & right earthen wing slopes cleanly outside outer concrete headwalls (|x| >= 14.0, z <= -2.8)
    for (const sx of [-22.5, 22.5]) {
      const wing = new THREE.Mesh(
        track(new THREE.CylinderGeometry(7.2, 10.2, 12.0, 12)),
        earthMoundMat,
      );
      wing.scale.set(0.85, 1.0, 1.85);
      wing.position.set(sx, 2.2, -21.8);
      tg.add(wing);
    }

    // Two deep hollow recessed dark tubes with back portals & amber ceiling lights
    for (const tx of [-6.3, 6.3]) {
      const innerCeiling = new THREE.Mesh(
        track(new THREE.PlaneGeometry(11.0, 32.0)).rotateX(Math.PI / 2),
        pitchBlackMat,
      );
      innerCeiling.position.set(tx, 5.38, -18.5);
      tg.add(innerCeiling);

      const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 5.6, 1.0)), pitchBlackMat);
      backWall.position.set(tx, 2.75, -34.0);
      tg.add(backWall);

      for (const lz of [-6.0, -14.0, -22.0, -30.0]) {
        const lamp = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.14, 0.55)), tunnelLampMat);
        lamp.position.set(tx, 5.26, lz);
        tg.add(lamp);
      }
    }

    // Subtle red warning beacons above each of the 6 lanes (NPC-only access visual indicator)
    for (const lx of [-9.4, -5.8, -2.2, 2.2, 5.8, 9.4]) {
      const beacon = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 0.32, 0.2)), fuelRedMat);
      beacon.position.set(lx, 5.18, 2.78);
      tg.add(beacon);
    }

    worldGroup.add(tg);

    // The tunnel geometry itself remains visible, but has no invisible collision wall:
    // vehicles can follow the asphalt through the portal and turn around inside.
  }

  // =========================================================================
  // 6. OWN STORAGE SILO COMPLEX & 4 REGIONAL SELL ELEVATORS (WITH SVG-STYLE EMBLEM LOGOS!)
  // =========================================================================
  const makeElevatorLogoMat = (
    logoKind: 'storage' | 'windmill' | 'biogas' | 'train' | 'port',
    title: string,
    bgHex: string,
    accentHex: string,
  ) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 182);

    // Circular vector SVG-style emblem badge on left side
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.arc(92, 96, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.save();
    ctx.translate(92, 96);
    ctx.fillStyle = logoKind === 'port' || logoKind === 'windmill' ? '#ffffff' : '#111827';
    ctx.strokeStyle = logoKind === 'port' || logoKind === 'windmill' ? '#ffffff' : '#111827';
    ctx.lineWidth = 6;
    if (logoKind === 'storage') {
      // 5-Point Golden Star (Own Silo)
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 36 : 16;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else if (logoKind === 'windmill') {
      ctx.beginPath();
      ctx.moveTo(-16, 34);
      ctx.lineTo(16, 34);
      ctx.lineTo(8, -4);
      ctx.lineTo(-8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-30, -30);
      ctx.lineTo(30, 18);
      ctx.moveTo(30, -30);
      ctx.lineTo(-30, 18);
      ctx.stroke();
    } else if (logoKind === 'biogas') {
      ctx.fillRect(-30, -14, 24, 44);
      ctx.fillRect(6, -6, 24, 36);
      ctx.beginPath();
      ctx.arc(-18, -14, 12, Math.PI, 0);
      ctx.arc(18, -6, 12, Math.PI, 0);
      ctx.fill();
    } else if (logoKind === 'train') {
      ctx.fillRect(-26, -28, 52, 46);
      ctx.fillStyle = bgHex;
      ctx.fillRect(-16, -20, 32, 16);
      ctx.beginPath();
      ctx.arc(-13, 8, 5, 0, Math.PI * 2);
      ctx.arc(13, 8, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Maritime Port Anchor
      ctx.beginPath();
      ctx.arc(0, -24, 9, 0, Math.PI * 2);
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 28);
      ctx.moveTo(-20, -4);
      ctx.lineTo(20, -4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 14, 24, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 170, 78, 320);
    ctx.fillStyle = accentHex;
    ctx.font = '700 22px sans-serif';
    ctx.fillText(logoKind === 'storage' ? 'ВЛАСНЕ ЗЕРНОСХОВИЩЕ' : 'ПРИЙОМ ЗЕРНА ТА КУЛЬТУР', 170, 126, 320);

    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }));
  };

  const buildElevatorComplex = (
    cx: number,
    cz: number,
    roofMat: THREE.Material,
    siloCount: number,
    logoKind: 'storage' | 'windmill' | 'biogas' | 'train' | 'port',
    title: string,
    accentHex: string,
    isOwnStorage = false,
  ) => {
    const y0 = groundHeightAt(cx, cz);
    const group = new THREE.Group();
    group.position.set(cx, y0, cz);

    const startX = -((siloCount - 1) * 3.1) * 0.5;
    for (let s = 0; s < siloCount; s++) {
      const sx = startX + s * 3.1;
      const tank = new THREE.Mesh(
        track(new THREE.CylinderGeometry(2.4, 2.4, 11.2, 18)),
        isOwnStorage ? goldSiloMat : siloSteelMat,
      );
      tank.position.set(sx, 5.6, -5.2);
      tank.castShadow = true;
      tank.receiveShadow = true;
      group.add(tank);

      const cone = new THREE.Mesh(
        track(new THREE.ConeGeometry(2.65, 2.2, 18)),
        roofMat,
      );
      cone.position.set(sx, 12.3, -5.2);
      cone.castShadow = true;
      group.add(cone);
    }

    const catwalk = new THREE.Mesh(
      track(new THREE.BoxGeometry(siloCount * 3.4 + 1.4, 0.55, 1.2)),
      darkMetalMat,
    );
    catwalk.position.set(0, 11.4, -5.2);
    group.add(catwalk);

    // Prominent SVG-Style Brand Logo Signboard mounted on front of elevator silos!
    const logoBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.8, 2.9, 0.22)),
      makeElevatorLogoMat(logoKind, title, accentHex, accentHex),
    );
    logoBoard.position.set(0, 8.6, -2.55);
    group.add(logoBoard);

    const chute = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.0, 0.85, 2.4)),
      roofMat,
    );
    chute.position.set(0, 4.2, -1.6);
    group.add(chute);

    worldGroup.add(group);
    colliders.push({
      minX: cx - siloCount * 1.8,
      maxX: cx + siloCount * 1.8,
      minZ: cz - 7.8,
      maxZ: cz - 2.6,
    });
  };

  buildElevatorComplex(OWN_STORAGE_SILO.x, OWN_STORAGE_SILO.z, roofGreenMat, 2, 'storage', 'МОЄ СХОВИЩЕ', '#FACC15', true);
  buildElevatorComplex(ELEVATORS[0].x, ELEVATORS[0].z, roofPlumMat, 2, 'windmill', 'МІСЬКИЙ МЛИН', '#EC4899');
  buildElevatorComplex(ELEVATORS[1].x, ELEVATORS[1].z, roofRustMat, 3, 'biogas', 'БІОГАЗ-ЕЛЕВАТОР', '#F59E0B');
  buildElevatorComplex(ELEVATORS[2].x, ELEVATORS[2].z, roofBlueMat, 2, 'train', 'ЗАЛІЗНИЧНИЙ ЕЛЕВАТОР', '#38BDF8');
  buildElevatorComplex(ELEVATORS[3].x, ELEVATORS[3].z, roofGreenMat, 3, 'port', 'ПОРТОВИЙ ЕЛЕВАТОР', '#A855F7');

  // =========================================================================
  // 6b. 4-TRACK MULTI-BRANCH ELEVATED RAILWAY GRID OVER ALL ROADS, HIGHWAYS & RIVERS!
  //     Outer Ring + Central 6-Lane Expressway Shortcut (x=-76) + Central E-W Shortcut (z=10),
  //     9 Switchable Junctions, 4 Parallel Tracks, Steel-Truss Bridges & 5 Grain Stations!
  // =========================================================================
  const railSteelMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.86 }));
  const railTrussMat = track(new THREE.MeshStandardMaterial({ color: 0x2f3b4c, roughness: 0.48, metalness: 0.68 }));
  const railFenceRedMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
  const railFenceWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }));
  const switchBeaconMat = track(
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4, roughness: 0.25 }),
  );

  const railStep = 18;
  const deckMats: THREE.Matrix4[] = [];
  const steelRailMats: THREE.Matrix4[] = [];
  const redGuardMats: THREE.Matrix4[] = [];
  const whiteGuardMats: THREE.Matrix4[] = [];
  const pierMatrices: THREE.Matrix4[] = [];
  const trussPostMats: THREE.Matrix4[] = [];
  const trussTopMats: THREE.Matrix4[] = [];
  const trussCrossMats: THREE.Matrix4[] = [];
  const trussDiagMats: THREE.Matrix4[] = [];
  const rDummy = new THREE.Object3D();

  const unitDeckGeo = track(new THREE.BoxGeometry(RAIL_DECK_WIDTH, 0.76, 1.0));
  const unitRailGeo = track(new THREE.BoxGeometry(0.14, 0.16, 1.0));
  const unitGuardGeo = track(new THREE.BoxGeometry(0.16, 0.24, 1.0));
  const pierGeo = track(new THREE.BoxGeometry(1.75, 1.0, 2.2));
  const trussPostGeo = track(new THREE.BoxGeometry(0.36, 4.9, 0.36));
  const unitTrussTopGeo = track(new THREE.BoxGeometry(0.38, 0.38, 1.0));
  const trussCrossGeo = track(new THREE.BoxGeometry(RAIL_DECK_WIDTH - 0.3, 0.36, 0.36));
  const trussDiagGeo = track(new THREE.BoxGeometry(0.24, 6.8, 0.24));

  for (const edge of RAIL_EDGES) {
    const segCount = Math.max(4, Math.ceil(edge.length / railStep));
    const segLen = edge.length / segCount;

    for (let i = 0; i < segCount; i++) {
      const s1 = i * segLen;
      const s2 = (i + 1) * segLen;
      const sm = s1 + segLen * 0.5;
      const x1 = edge.x1 + edge.dx * s1;
      const z1 = edge.z1 + edge.dz * s1;
      const x2 = edge.x1 + edge.dx * s2;
      const z2 = edge.z1 + edge.dz * s2;
      const xm = edge.x1 + edge.dx * sm;
      const zm = edge.z1 + edge.dz * sm;

      // Height sampled STRICTLY at centerline (exact match with train physics!)
      const y1 = railCenterlineHeightAt(x1, z1);
      const y2 = railCenterlineHeightAt(x2, z2);
      const ym = (y1 + y2) * 0.5;
      const pitch = -Math.atan2(y2 - y1, segLen);
      const yaw = edge.yaw;

      // 1. Wide 4-track elevated concrete viaduct deck slab
      rDummy.position.set(xm, ym - 0.38, zm);
      rDummy.rotation.set(pitch, yaw, 0, 'YXZ');
      rDummy.scale.set(1, 1, segLen + 0.6);
      rDummy.updateMatrix();
      deckMats.push(rDummy.matrix.clone());

      // 2. 4 Parallel Tracks = 8 Continuous Steel Rails!
      for (const laneOff of RAIL_LANE_OFFSETS) {
        for (const ro of [-0.74, 0.74]) {
          const lat = laneOff + ro;
          rDummy.position.set(xm + edge.nx * lat, ym + 0.08, zm + edge.nz * lat);
          rDummy.rotation.set(pitch, yaw, 0, 'YXZ');
          rDummy.scale.set(1, 1, segLen + 0.5);
          rDummy.updateMatrix();
          steelRailMats.push(rDummy.matrix.clone());
        }
      }

      // Skip side guardrails right at junction intersections so cross-tracks stay open!
      const nearEnd = s1 < 12 || edge.length - s2 < 12;
      if (!nearEnd) {
        for (const side of [-1, 1]) {
          const lat = side * (RAIL_DECK_WIDTH * 0.5 - 0.22);
          rDummy.position.set(xm + edge.nx * lat, ym + 0.78, zm + edge.nz * lat);
          rDummy.rotation.set(pitch, yaw, 0, 'YXZ');
          rDummy.scale.set(1, 1, segLen + 0.2);
          rDummy.updateMatrix();
          if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
            redGuardMats.push(rDummy.matrix.clone());
          } else {
            whiteGuardMats.push(rDummy.matrix.clone());
          }
        }
      }

      // 3. Tall Steel-Truss Railway Bridges over EVERY road, highway, creek & river crossing!
      const roadClear = roadEdgeClearanceAt(xm, zm);
      const rawY = rawGroundHeightAt(xm, zm);
      const isBridgeCrossing = !nearEnd && (roadClear < 14.5 || rawY < WATER_LEVEL_Y + 0.5);

      if (isBridgeCrossing) {
        for (const side of [-1, 1]) {
          const lat = side * (RAIL_DECK_WIDTH * 0.5 - 0.35);
          rDummy.position.set(xm + edge.nx * lat, ym + 4.88, zm + edge.nz * lat);
          rDummy.rotation.set(pitch, yaw, 0, 'YXZ');
          rDummy.scale.set(1, 1, segLen + 0.4);
          rDummy.updateMatrix();
          trussTopMats.push(rDummy.matrix.clone());

          rDummy.position.set(x1 + edge.nx * lat, ym + 2.45, z1 + edge.nz * lat);
          rDummy.rotation.set(0, yaw, 0, 'YXZ');
          rDummy.scale.set(1, 1, 1);
          rDummy.updateMatrix();
          trussPostMats.push(rDummy.matrix.clone());

          rDummy.position.set(xm + edge.nx * lat, ym + 2.45, zm + edge.nz * lat);
          rDummy.rotation.set(i % 2 === 0 ? 0.62 : -0.62, yaw, 0, 'YXZ');
          rDummy.scale.set(1, 1, 1);
          rDummy.updateMatrix();
          trussDiagMats.push(rDummy.matrix.clone());
        }
        rDummy.position.set(xm, ym + 4.92, zm);
        rDummy.rotation.set(0, yaw, 0, 'YXZ');
        rDummy.scale.set(1, 1, 1);
        rDummy.updateMatrix();
        trussCrossMats.push(rDummy.matrix.clone());
      }

      // 4. Concrete viaduct support piers every ~36m (strictly clear of all car roads!)
      if (!nearEnd && i % 2 === 0 && roadClear > 8.5) {
        const gy = Math.min(groundHeightAt(xm, zm), rawY);
        const pierH = Math.max(2.0, ym - 0.65 - gy);
        for (const lat of [-4.6, 4.6]) {
          const px = xm + edge.nx * lat;
          const pz = zm + edge.nz * lat;
          if (roadEdgeClearanceAt(px, pz) < 4.5) continue;
          if (
            MAP_FIELDS.some(
              (f) => Math.abs(px - f.x) < f.width * 0.5 + 8 && Math.abs(pz - f.z) < f.length * 0.5 + 8,
            )
          ) {
            continue;
          }
          rDummy.position.set(px, gy + pierH * 0.5 - 0.2, pz);
          rDummy.rotation.set(0, yaw, 0, 'YXZ');
          rDummy.scale.set(1, pierH, 1);
          rDummy.updateMatrix();
          pierMatrices.push(rDummy.matrix.clone());
        }
      }
    }
  }

  // 9 Square Junction Deck Pads + Glowing Green Switch Signal Beacons at every junction!
  const jPadGeo = track(new THREE.BoxGeometry(RAIL_DECK_WIDTH + 1.4, 0.78, RAIL_DECK_WIDTH + 1.4));
  const beaconPoleGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 4.2, 10));
  const beaconLampGeo = track(new THREE.SphereGeometry(0.42, 12, 10));
  for (const node of Object.values(RAIL_NODES)) {
    const ny = railCenterlineHeightAt(node.x, node.z);
    const pad = new THREE.Mesh(jPadGeo, concreteMat);
    pad.position.set(node.x, ny - 0.39, node.z);
    pad.receiveShadow = true;
    worldGroup.add(pad);

    // Tall concrete junction pier underneath (only if not directly on a car road)
    if (roadEdgeClearanceAt(node.x, node.z) > 6.5) {
      const gy = groundHeightAt(node.x, node.z);
      const ph = Math.max(2.0, ny - 0.7 - gy);
      const jPier = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, ph, 4.2)), concreteMat);
      jPier.position.set(node.x, gy + ph * 0.5 - 0.2, node.z);
      worldGroup.add(jPier);
    }

    // Switch Signal Beacon Mast + 3-Light Railway Semaphore on every multi-branch switch junction!
    const isSwitchJunction =
      node.id === 'J_NM' ||
      node.id === 'J_SM' ||
      node.id === 'J_EM' ||
      node.id === 'J_WM' ||
      node.id === 'J_CM' ||
      node.id === 'J_CE' ||
      node.id === 'J_CW';
    const pole = new THREE.Mesh(beaconPoleGeo, darkMetalMat);
    pole.position.set(node.x + RAIL_DECK_WIDTH * 0.5 + 0.4, ny + 2.1, node.z + RAIL_DECK_WIDTH * 0.5 + 0.4);
    worldGroup.add(pole);
    const lamp = new THREE.Mesh(beaconLampGeo, switchBeaconMat);
    lamp.position.set(node.x + RAIL_DECK_WIDTH * 0.5 + 0.4, ny + 4.35, node.z + RAIL_DECK_WIDTH * 0.5 + 0.4);
    worldGroup.add(lamp);
    if (isSwitchJunction) {
      const oppPole = new THREE.Mesh(beaconPoleGeo, darkMetalMat);
      oppPole.position.set(node.x - RAIL_DECK_WIDTH * 0.5 - 0.4, ny + 2.1, node.z - RAIL_DECK_WIDTH * 0.5 - 0.4);
      const semBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 1.55, 0.45)), darkMetalMat);
      semBox.position.set(node.x - RAIL_DECK_WIDTH * 0.5 - 0.4, ny + 3.85, node.z - RAIL_DECK_WIDTH * 0.5 - 0.4);
      const greenSig = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.18, 10, 8)),
        track(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.2 })),
      );
      greenSig.position.set(node.x - RAIL_DECK_WIDTH * 0.5 - 0.4, ny + 4.25, node.z - RAIL_DECK_WIDTH * 0.5 - 0.14);
      const amberSig = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.18, 10, 8)),
        switchBeaconMat,
      );
      amberSig.position.set(node.x - RAIL_DECK_WIDTH * 0.5 - 0.4, ny + 3.78, node.z - RAIL_DECK_WIDTH * 0.5 - 0.14);
      worldGroup.add(oppPole, semBox, greenSig, amberSig);
    }
  }

  const addInstBatch = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], recvShadow = false) => {
    if (mats.length === 0) return;
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    im.receiveShadow = recvShadow;
    for (let k = 0; k < mats.length; k++) im.setMatrixAt(k, mats[k]);
    im.instanceMatrix.needsUpdate = true;
    worldGroup.add(im);
  };
  addInstBatch(unitDeckGeo, concreteMat, deckMats, true);
  addInstBatch(unitRailGeo, railSteelMat, steelRailMats);
  addInstBatch(unitGuardGeo, railFenceRedMat, redGuardMats);
  addInstBatch(unitGuardGeo, railFenceWhiteMat, whiteGuardMats);
  addInstBatch(pierGeo, concreteMat, pierMatrices);
  addInstBatch(trussPostGeo, railTrussMat, trussPostMats);
  addInstBatch(unitTrussTopGeo, railTrussMat, trussTopMats);
  addInstBatch(trussCrossGeo, railTrussMat, trussCrossMats);
  addInstBatch(trussDiagGeo, railTrussMat, trussDiagMats);

  // Overhead Rail Grain Loading Gantries at ALL 5 Elevator & Central Hub Stations!
  for (const st of RAIL_NETWORK_STATIONS) {
    const ty = railCenterlineHeightAt(st.x, st.z);
    const gantry = new THREE.Group();
    gantry.position.set(st.x, ty, st.z);
    gantry.rotation.y = st.yaw;
    const halfSpan = RAIL_DECK_WIDTH * 0.5 + 0.35;
    for (const gx of [-halfSpan, halfSpan]) {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 7.2, 0.95)), darkMetalMat);
      leg.position.set(gx, 3.6, 0);
      gantry.add(leg);
    }
    const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(RAIL_DECK_WIDTH + 1.8, 2.0, 4.6)), roofBlueMat);
    bridge.position.set(0, 8.22, 0);
    gantry.add(bridge);
    for (const laneOff of [-1.8, 1.8]) {
      const chute = new THREE.Mesh(track(new THREE.CylinderGeometry(0.5, 0.42, 2.2, 12)), goldSiloMat);
      chute.position.set(laneOff, 6.1, 0);
      gantry.add(chute);
    }
    const termBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(11.4, 2.1, 0.22)),
      makeElevatorLogoMat('train', st.shortLabel.toUpperCase(), st.accentHex, st.accentHex),
    );
    termBoard.position.set(0, 8.25, 2.42);
    gantry.add(termBoard);
    const termBoardBack = termBoard.clone();
    termBoardBack.position.set(0, 8.25, -2.42);
    termBoardBack.rotation.y = Math.PI;
    gantry.add(termBoardBack);
    worldGroup.add(gantry);
  }

  // =========================================================================
  // 7. VARIED BUILDINGS (TOWN HOUSES, VILLAGE COTTAGES, BARNS, DEPOTS, PORT)
  // =========================================================================
  const windmillBlades: THREE.Group[] = [];
  const plasterPalette = [
    track(new THREE.MeshStandardMaterial({ color: 0xebe3d3, roughness: 0.86 })),
    track(new THREE.MeshStandardMaterial({ color: 0xe2c799, roughness: 0.86 })),
    track(new THREE.MeshStandardMaterial({ color: 0xd6b59c, roughness: 0.86 })),
    track(new THREE.MeshStandardMaterial({ color: 0xcbd5dc, roughness: 0.84 })),
    brickMat,
  ];
  const roofPalette = [roofRustMat, roofGreenMat, roofBlueMat, roofPlumMat];
  const warmWindowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      emissive: 0xffd27d,
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.25,
    }),
  );

  MAP_BUILDINGS.forEach((b, bIdx) => {
    if (b.style === 'wash' || b.style === 'fuel') return; // Dedicated 3D structures built above
    const y0 = groundHeightAt(b.x, b.z);
    const g = new THREE.Group();
    g.position.set(b.x, y0, b.z);
    if (b.rotY) g.rotation.y = b.rotY;

    if (b.style === 'biogas') {
      const dome = new THREE.Mesh(
        track(new THREE.CylinderGeometry(b.w * 0.45, b.w * 0.48, b.h * 0.65, 16)),
        darkMetalMat,
      );
      dome.position.set(0, b.h * 0.325, 0);
      g.add(dome);
      const cap = new THREE.Mesh(
        track(new THREE.SphereGeometry(b.w * 0.45, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
        roofGreenMat,
      );
      cap.position.set(0, b.h * 0.65, 0);
      g.add(cap);
    } else if (b.style === 'windmill') {
      const tower = new THREE.Mesh(
        track(new THREE.CylinderGeometry(2.6, 3.8, b.h, 8)),
        brickMat,
      );
      tower.position.set(0, b.h * 0.5, 0);
      tower.castShadow = true;
      g.add(tower);
      const cap = new THREE.Mesh(track(new THREE.ConeGeometry(3.2, 2.4, 8)), roofRustMat);
      cap.position.set(0, b.h + 1.2, 0);
      g.add(cap);

      const hub = new THREE.Group();
      hub.position.set(0, b.h - 1.1, 3.2);
      for (let k = 0; k < 4; k++) {
        const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 4.6, 0.12)), woodMat);
        blade.position.set(0, 2.3, 0);
        const arm = new THREE.Group();
        arm.rotation.z = (k * Math.PI) / 2;
        arm.add(blade);
        hub.add(arm);
      }
      g.add(hub);
      windmillBlades.push(hub);
    } else if (b.style === 'house') {
      // Detailed Ukrainian Village/Town House with pitched roof, glowing windows, front door & chimney
      const wallMat = plasterPalette[bIdx % plasterPalette.length];
      const roofMat = roofPalette[bIdx % roofPalette.length];
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(b.w, b.h, b.d)), wallMat);
      body.position.set(0, b.h * 0.5, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Pitched 4-sided hip/gable roof + brick chimney
      const pitchH = Math.min(3.4, b.w * 0.24);
      const roofGeo = track(new THREE.ConeGeometry(Math.hypot(b.w, b.d) * 0.56, pitchH, 4));
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.scale.set(b.w / Math.max(b.w, b.d) * 1.06, 1, b.d / Math.max(b.w, b.d) * 1.06);
      roof.position.set(0, b.h + pitchH * 0.5, 0);
      roof.castShadow = true;
      g.add(roof);

      const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, pitchH * 0.85, 0.85)), brickMat);
      chimney.position.set(b.w * 0.22, b.h + pitchH * 0.65, -b.d * 0.15);
      g.add(chimney);

      // Front & Back Windows + Wood Door
      const winGeo = track(new THREE.BoxGeometry(1.4, 1.35, 0.12));
      for (const fz of [b.d * 0.5 + 0.02, -b.d * 0.5 - 0.02]) {
        for (const wx of [-b.w * 0.28, b.w * 0.28]) {
          const wMesh = new THREE.Mesh(winGeo, warmWindowMat);
          wMesh.position.set(wx, b.h * 0.55, fz);
          g.add(wMesh);
        }
      }
      const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 2.35, 0.14)), woodMat);
      door.position.set(0, 1.18, b.d * 0.5 + 0.03);
      g.add(door);
    } else if (b.style === 'panelka') {
      // Iconic 5-8 Story Ukrainian City Apartment Block ("Панелька / Хрущовка") with balconies, lit windows & penthouse!
      const panelPalette = [0xcfd4d8, 0xd8cdb8, 0xc3ccd4, 0xd4c6b8];
      const panelMat = track(
        new THREE.MeshStandardMaterial({ color: panelPalette[bIdx % panelPalette.length], roughness: 0.82 }),
      );
      const balconyMat = track(new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.78 }));
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(b.w, b.h, b.d)), panelMat);
      body.position.set(0, b.h * 0.5, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      // Dark concrete foundation plinth + flat tar roof parapet + elevator penthouse
      const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(b.w + 0.3, 1.4, b.d + 0.3)), darkMetalMat);
      plinth.position.set(0, 0.7, 0);
      g.add(plinth);
      const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(b.w + 0.5, 0.65, b.d + 0.5)), darkMetalMat);
      parapet.position.set(0, b.h + 0.32, 0);
      g.add(parapet);
      const penthouse = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 2.4, 3.6)), panelMat);
      penthouse.position.set(0, b.h + 1.2, 0);
      g.add(penthouse);
      // Multi-floor window grid & protruding concrete balconies on front & back facades
      const floors = Math.max(4, Math.floor((b.h - 2.0) / 3.1));
      const winGeo = track(new THREE.BoxGeometry(1.55, 1.45, 0.12));
      const balGeo = track(new THREE.BoxGeometry(2.4, 1.05, 0.85));
      for (let fl = 0; fl < floors; fl++) {
        const wy = 2.6 + fl * 3.05;
        for (const fz of [b.d * 0.5 + 0.04, -b.d * 0.5 - 0.04]) {
          for (const col of [-0.34, -0.11, 0.11, 0.34]) {
            const wMesh = new THREE.Mesh(winGeo, warmWindowMat);
            wMesh.position.set(col * b.w, wy, fz);
            g.add(wMesh);
          }
          // Protruding balconies on upper floors (fl >= 1)
          if (fl >= 1) {
            for (const bx of [-0.24 * b.w, 0.24 * b.w]) {
              const bal = new THREE.Mesh(balGeo, balconyMat);
              bal.position.set(bx, wy - 0.25, fz + Math.sign(fz) * 0.38);
              g.add(bal);
            }
          }
        }
      }
      // Entrance porch canopy
      const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.22, 1.8)), darkMetalMat);
      canopy.position.set(0, 2.85, b.d * 0.5 + 0.9);
      g.add(canopy);
    } else if (b.style === 'bread_factory') {
      // Iconic City Bread Factory ("ХЛІБОЗАВОД №1") with Flour Silos, Brick Smokestack & Loading Dock!
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(b.w, b.h, b.d)), brickMat);
      body.position.set(0, b.h * 0.5, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(b.w + 1.2, 0.7, b.d + 1.2)), darkMetalMat);
      roof.position.set(0, b.h + 0.35, 0);
      g.add(roof);
      // Twin tall white grain/flour storage silos alongside the bakery hall
      const siloMat = track(new THREE.MeshStandardMaterial({ color: 0xeae7de, roughness: 0.42, metalness: 0.25 }));
      for (const sx of [-8.5, -3.5]) {
        const silo = new THREE.Mesh(track(new THREE.CylinderGeometry(2.2, 2.2, 16.5, 16)), siloMat);
        silo.position.set(sx, 8.25, -b.d * 0.5 + 3.2);
        silo.castShadow = true;
        const cap = new THREE.Mesh(track(new THREE.ConeGeometry(2.3, 1.8, 16)), goldSiloMat);
        cap.position.set(sx, 17.4, -b.d * 0.5 + 3.2);
        g.add(silo, cap);
      }
      // Tall brick bakery smokestack
      const stack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 1.4, 24.0, 12)), brickMat);
      stack.position.set(b.w * 0.38, 12.0, -b.d * 0.35);
      stack.castShadow = true;
      g.add(stack);
      // Glowing Bread Factory rooftop sign ("ХЛІБОЗАВОД №1")
      const breadSign = new THREE.Mesh(
        track(new THREE.BoxGeometry(16.5, 2.6, 0.35)),
        makeElevatorLogoMat('windmill', 'ХЛІБОЗАВОД №1', '#F59E0B', '#F59E0B'),
      );
      breadSign.position.set(0, b.h + 1.9, b.d * 0.5 + 0.2);
      g.add(breadSign);
      // Loading dock doors
      for (const dx of [-8, 0, 8]) {
        const dock = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 4.2, 0.22)), darkMetalMat);
        dock.position.set(dx, 2.1, b.d * 0.5 + 0.08);
        g.add(dock);
      }
    } else if (b.style === 'dairy_plant') {
      // Iconic City Dairy Plant ("МОЛОКОЗАВОД МІСТА") with 3 Stainless Milk Silos, Pipe Bridge & Tanker Bay!
      const dairyWallMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 }));
      const dairyBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.34, metalness: 0.2 }));
      const stainlessMat = track(new THREE.MeshStandardMaterial({ color: 0xdce6f0, roughness: 0.22, metalness: 0.72 }));
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(b.w, b.h, b.d)), dairyWallMat);
      body.position.set(0, b.h * 0.5, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      // Sky-blue upper architectural fascia + dark flat roof
      const band = new THREE.Mesh(track(new THREE.BoxGeometry(b.w + 0.2, 1.5, b.d + 0.2)), dairyBlueMat);
      band.position.set(0, b.h - 0.9, 0);
      g.add(band);
      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(b.w + 1.0, 0.6, b.d + 1.0)), darkMetalMat);
      roof.position.set(0, b.h + 0.3, 0);
      g.add(roof);
      // 3 Tall Gleaming Stainless-Steel Milk Storage Silos + Overhead Transfer Pipe Bridge!
      for (const sx of [-9.5, -4.5, 0.5]) {
        const silo = new THREE.Mesh(track(new THREE.CylinderGeometry(2.0, 2.0, 14.5, 16)), stainlessMat);
        silo.position.set(sx, 7.25, b.d * 0.5 - 3.0);
        silo.castShadow = true;
        const dome = new THREE.Mesh(track(new THREE.SphereGeometry(2.0, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), dairyBlueMat);
        dome.position.set(sx, 14.5, b.d * 0.5 - 3.0);
        g.add(silo, dome);
      }
      const pipeBridge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 12.0, 10)).rotateZ(Math.PI / 2), stainlessMat);
      pipeBridge.position.set(-4.5, 13.8, b.d * 0.5 - 3.0);
      g.add(pipeBridge);
      // Glowing City Dairy Plant Rooftop Sign ("МОЛОКОЗАВОД МІСТА") facing north road (-Z)
      const dairySign = new THREE.Mesh(
        track(new THREE.BoxGeometry(17.5, 2.6, 0.35)),
        makeElevatorLogoMat('storage', 'МОЛОКОЗАВОД', '#0284C7', '#38BDF8'),
      );
      dairySign.position.set(0, b.h + 1.85, -b.d * 0.5 - 0.2);
      dairySign.rotation.y = Math.PI;
      g.add(dairySign);
      // Tanker unloading bays facing north road (-Z)
      const bayCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(18.0, 0.45, 5.5)), dairyBlueMat);
      bayCanopy.position.set(0, 5.2, -b.d * 0.5 - 2.75);
      g.add(bayCanopy);
      for (const dx of [-6.5, 0, 6.5]) {
        const dock = new THREE.Mesh(track(new THREE.BoxGeometry(4.0, 4.2, 0.22)), darkMetalMat);
        dock.position.set(dx, 2.1, -b.d * 0.5 - 0.08);
        g.add(dock);
      }
    } else if (b.style === 'construction_site') {
      // Iconic City Construction Site ("БУДІВНИЦТВО МІСТА") for Dump Trucks: Concrete Frame, Tower Crane & Sand Mounds!
      const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 }));
      const craneYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.35 }));
      const sandMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a96a, roughness: 0.95 }));
      const gravelMat = track(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95 }));
      const coneOrangeMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }));
      // 3-story open reinforced concrete building frame (slabs + pillars + partial brick walls)
      for (const fy of [0.25, 3.8, 7.4, 11.0]) {
        const slab = new THREE.Mesh(track(new THREE.BoxGeometry(b.w * 0.72, 0.45, b.d * 0.72)), concreteMat);
        slab.position.set(-2.5, fy, 1.0);
        slab.castShadow = true;
        slab.receiveShadow = true;
        g.add(slab);
      }
      for (const px of [-11.5, -5.5, 0.5, 6.5]) {
        for (const pz of [-5.0, 1.0, 7.0]) {
          const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 11.2, 0.65)), concreteMat);
          col.position.set(px, 5.6, pz);
          col.castShadow = true;
          g.add(col);
        }
      }
      // Partial brick infill wall on ground floor
      const infill = new THREE.Mesh(track(new THREE.BoxGeometry(12.0, 3.4, 0.45)), brickMat);
      infill.position.set(-5.5, 1.9, 6.8);
      g.add(infill);
      // Tall Yellow Tower Crane ("Баштовий кран") rising 27m high!
      const mast = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 27.0, 1.5)), craneYellowMat);
      mast.position.set(10.5, 13.5, 2.0);
      mast.castShadow = true;
      g.add(mast);
      const craneCab = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 2.2, 2.4)), craneYellowMat);
      craneCab.position.set(10.5, 25.0, 0.5);
      g.add(craneCab);
      const jib = new THREE.Mesh(track(new THREE.BoxGeometry(26.0, 1.2, 1.2)), craneYellowMat);
      jib.position.set(2.0, 26.8, 2.0);
      jib.castShadow = true;
      g.add(jib);
      const counterWeight = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.8, 2.0)), concreteMat);
      counterWeight.position.set(14.5, 26.5, 2.0);
      g.add(counterWeight);
      // Sand & Gravel Dump Mounds for tipper trucks + safety cones
      const sandPile = new THREE.Mesh(track(new THREE.ConeGeometry(3.4, 2.2, 12)), sandMat);
      sandPile.position.set(-8.5, 1.1, -7.2);
      g.add(sandPile);
      const gravelPile = new THREE.Mesh(track(new THREE.ConeGeometry(3.0, 1.9, 12)), gravelMat);
      gravelPile.position.set(1.0, 0.95, -7.2);
      g.add(gravelPile);
      for (const cx of [-12, -4, 4, 12]) {
        const cone = new THREE.Mesh(track(new THREE.ConeGeometry(0.32, 0.85, 8)), coneOrangeMat);
        cone.position.set(cx, 0.42, -9.2);
        g.add(cone);
      }
      // Glowing Construction Site Sign ("БУДІВНИЦТВО")
      const siteSign = new THREE.Mesh(
        track(new THREE.BoxGeometry(14.5, 2.4, 0.35)),
        makeElevatorLogoMat('biogas', 'БУДІВНИЦТВО', '#F97316', '#FACC15'),
      );
      siteSign.position.set(-2.5, 12.6, -5.6);
      siteSign.rotation.y = Math.PI;
      g.add(siteSign);
    } else if (b.style === 'market' || b.style === 'bus_station') {
      // Ukrainian City Supermarket ("МАРКЕТ 24/7") or City Bus Terminal ("АВТОВОКЗАЛ")
      const isBus = b.style === 'bus_station';
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(b.w, b.h, b.d)), houseWallMat);
      body.position.set(0, b.h * 0.5, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const roof = new THREE.Mesh(
        track(new THREE.BoxGeometry(b.w + (isBus ? 3.8 : 1.0), 0.55, b.d + (isBus ? 3.8 : 1.0))),
        roofBlueMat,
      );
      roof.position.set(0, b.h + 0.28, 0);
      g.add(roof);
      // Ukrainian yellow-blue urban fascia trim + wide glowing storefront glass
      const yellowTrimMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.36 }));
      const fascia = new THREE.Mesh(track(new THREE.BoxGeometry(b.w + 0.6, 0.72, b.d + 0.6)), yellowTrimMat);
      fascia.position.set(0, b.h - 0.35, 0);
      g.add(fascia);
      const storefront = new THREE.Mesh(track(new THREE.BoxGeometry(b.w * 0.78, b.h * 0.52, 0.16)), warmWindowMat);
      storefront.position.set(0, b.h * 0.34, b.d * 0.5 + 0.05);
      g.add(storefront);
    } else {
      const wallMat =
        b.style === 'barn' || b.style === 'shop' ? brickMat : b.style === 'sawmill' ? woodMat : houseWallMat;
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(b.w, b.h, b.d)), wallMat);
      body.position.set(0, b.h * 0.5, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roofMat =
        b.style === 'barn'
          ? roofRustMat
          : b.style === 'shop' || b.style === 'station'
            ? roofBlueMat
            : roofGreenMat;
      const roof = new THREE.Mesh(
        track(new THREE.BoxGeometry(b.w + 0.8, 0.45, b.d + 0.8)),
        roofMat,
      );
      roof.position.set(0, b.h + 0.22, 0);
      g.add(roof);

      // Barn/depot door accent
      const gate = new THREE.Mesh(track(new THREE.BoxGeometry(Math.min(4.6, b.w * 0.35), Math.min(3.6, b.h * 0.65), 0.15)), darkMetalMat);
      gate.position.set(0, Math.min(1.8, b.h * 0.32), b.d * 0.5 + 0.04);
      g.add(gate);
    }

    worldGroup.add(g);
    colliders.push({
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
    });
  });

  // Shared list of all Maple Tree placements across the entire map
  const maplePlacements: MapleTreePlacement[] = [];
  const mapleTints = [0xffffff, 0xf2f8ea, 0xe6f2d8, 0xd8e8c8, 0xfff5e0];
  let mapleTintIdx = 0;
  const nextMapleTint = () => mapleTints[mapleTintIdx++ % mapleTints.length];

  // =========================================================================
  // 7B. SEPARATE UKRAINIAN CITY ("МІСТО"): Concrete Sidewalk Plaza, Central Park
  //     with Fountain, Highway Welcome Portal Arch & Boulevard Streetlamps!
  // =========================================================================
  {
    const cityW = CITY_BOUNDS.maxX - CITY_BOUNDS.minX + 36;
    const cityD = CITY_BOUNDS.maxZ - CITY_BOUNDS.minZ + 36;
    const cityCx = (CITY_BOUNDS.minX + CITY_BOUNDS.maxX) * 0.5;
    const cityCz = (CITY_BOUNDS.minZ + CITY_BOUNDS.maxZ) * 0.5;
    // Solid Z-fight-free Urban Ground Plaza raised cleanly at y = 0.036 (above terrain y = 0, below roads y = 0.056)!
    const cityPlazaMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x8c929a,
        roughness: 0.9,
      }),
    );
    const cityPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(cityW, cityD)).rotateX(-Math.PI / 2), cityPlazaMat);
    cityPlaza.position.set(cityCx, 0.036, cityCz);
    cityPlaza.receiveShadow = true;
    worldGroup.add(cityPlaza);

    // Central City Park Square (x = -1034, z = 54) cleanly above plaza at y = 0.052
    const parkGrassMat = track(new THREE.MeshStandardMaterial({ color: 0x4f7f2b, roughness: 0.92 }));
    const parkLawn = new THREE.Mesh(track(new THREE.PlaneGeometry(54, 72)).rotateX(-Math.PI / 2), parkGrassMat);
    parkLawn.position.set(-1034, 0.052, 54);
    parkLawn.receiveShadow = true;
    worldGroup.add(parkLawn);

    const fountainRim = new THREE.Mesh(track(new THREE.CylinderGeometry(5.6, 6.2, 0.85, 20)), concreteMat);
    fountainRim.position.set(-1034, 0.42, 54);
    fountainRim.castShadow = true;
    const fountainWater = new THREE.Mesh(track(new THREE.CylinderGeometry(4.8, 4.8, 0.65, 20)), waterMat);
    fountainWater.position.set(-1034, 0.45, 54);
    const fountainSpire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 1.15, 2.8, 12)), concreteMat);
    fountainSpire.position.set(-1034, 1.4, 54);
    worldGroup.add(fountainRim, fountainWater, fountainSpire);

    // Highway Entrance Portal Arch ("МІСТО · ЛАСКАВО ПРОСИМО") spanning the West Highway at x = -750, z = -12
    const gateGroup = new THREE.Group();
    gateGroup.position.set(CITY_ENTRANCE_GATE_POS.x, 0, CITY_ENTRANCE_GATE_POS.z);
    const archBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x0057b7, roughness: 0.42, metalness: 0.25 }));
    const archYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.38, metalness: 0.22 }));
    for (const sz of [-9.4, 9.4]) {
      const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 8.6, 1.1)), archBlueMat);
      pillar.position.set(0, 4.3, sz);
      pillar.castShadow = true;
      gateGroup.add(pillar);
    }
    const crossBeam = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 1.8, 20.4)), archBlueMat);
    crossBeam.position.set(0, 8.2, 0);
    crossBeam.castShadow = true;
    const yellowBand = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 0.52, 20.5)), archYellowMat);
    yellowBand.position.set(0, 7.35, 0);
    gateGroup.add(crossBeam, yellowBand);

    // Crisp Ukrainian highway gantry sign canvas
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 256;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#0057b7';
    sctx.fillRect(0, 0, 1024, 150);
    sctx.fillStyle = '#ffd700';
    sctx.fillRect(0, 150, 1024, 106);
    sctx.fillStyle = '#ffffff';
    sctx.font = '900 108px "Segoe UI", Arial, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('МІСТО · ВʼЇЗД', 512, 78);
    sctx.fillStyle = '#111827';
    sctx.font = '800 58px "Segoe UI", Arial, sans-serif';
    sctx.fillText('УКРАЇНСЬКИЙ МЕГАПОЛІС', 512, 206);
    const signTex = track(new THREE.CanvasTexture(signCanvas));
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }));
    for (const sx of [-0.72, 0.72]) {
      const board = new THREE.Mesh(track(new THREE.PlaneGeometry(13.6, 3.2)), signMat);
      board.position.set(sx, 8.4, 0);
      board.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      gateGroup.add(board);
    }
    worldGroup.add(gateGroup);

    // Boulevard Streetlamps along Main Boulevard (z = -12) & Prospekts
    const lampPoleGeo = track(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 8));
    const lampHeadGeo = track(new THREE.BoxGeometry(0.45, 0.16, 1.1));
    const lampGlowMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xfde047, emissiveIntensity: 1.4, roughness: 0.3 }),
    );
    for (const lx of [-1190, -1120, -1040, -960, -880, -810]) {
      for (const lz of [-21, -3]) {
        const pole = new THREE.Mesh(lampPoleGeo, darkMetalMat);
        pole.position.set(lx, 3.8, lz);
        const head = new THREE.Mesh(lampHeadGeo, lampGlowMat);
        head.position.set(lx, 7.6, lz + (lz < -12 ? 0.6 : -0.6));
        worldGroup.add(pole, head);
      }
    }

    // 4 Ukrainian City Bus Stop Shelters ("ЗУПИНКА") with glass back, bench & blue-yellow roof!
    const stopRoofGeo = track(new THREE.BoxGeometry(4.6, 0.16, 1.9));
    const stopBackGeo = track(new THREE.BoxGeometry(4.4, 2.3, 0.08));
    const stopBenchGeo = track(new THREE.BoxGeometry(3.4, 0.12, 0.48));
    const stopPostGeo = track(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 8));
    const stopSignGeo = track(new THREE.BoxGeometry(0.55, 0.55, 0.08));
    const stopGlassMat = track(
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.42, roughness: 0.15 }),
    );
    for (const bs of CITY_BUS_STOPS) {
      const sg = new THREE.Group();
      sg.position.set(bs.x, 0.04, bs.z);
      sg.rotation.y = bs.yaw;
      const roof = new THREE.Mesh(stopRoofGeo, archBlueMat);
      roof.position.set(0, 2.55, 0);
      const trim = new THREE.Mesh(track(new THREE.BoxGeometry(4.65, 0.12, 1.95)), archYellowMat);
      trim.position.set(0, 2.42, 0);
      const back = new THREE.Mesh(stopBackGeo, stopGlassMat);
      back.position.set(0, 1.25, -0.82);
      const bench = new THREE.Mesh(stopBenchGeo, woodMat);
      bench.position.set(0, 0.52, -0.42);
      for (const px of [-2.1, 2.1]) {
        const post = new THREE.Mesh(stopPostGeo, darkMetalMat);
        post.position.set(px, 1.25, -0.82);
        sg.add(post);
      }
      const signPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 3.1, 8)), darkMetalMat);
      signPole.position.set(2.55, 1.55, 0.25);
      const signPlaque = new THREE.Mesh(stopSignGeo, archYellowMat);
      signPlaque.position.set(2.55, 2.95, 0.25);
      sg.add(roof, trim, back, bench, signPole, signPlaque);
      worldGroup.add(sg);
    }

    // Zebra Crosswalks, 3D Traffic Lights & Boulevard Trees at major City Intersections!
    const zebraMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    const zebraStripeGeo = track(new THREE.PlaneGeometry(0.7, 3.2)).rotateX(-Math.PI / 2);
    const sigRedMat = track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 }));
    const sigGrnMat = track(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.8 }));
    const tlPoleGeo = track(new THREE.CylinderGeometry(0.10, 0.12, 5.4, 8));
    const tlBoxGeo = track(new THREE.BoxGeometry(0.38, 1.05, 0.34));
    const tlLensGeo = track(new THREE.SphereGeometry(0.11, 8, 8));
    const cityIntersections = [
      { x: -940, z: -12 },
      { x: -1080, z: -12 },
      { x: -1220, z: -12 },
      { x: -1350, z: -12 },
      { x: -940, z: 110 },
      { x: -1080, z: 110 },
    ];
    for (const inter of cityIntersections) {
      // Zebra crosswalk stripes on East & West sides of the intersection
      for (const zOff of [-8.8, 8.8]) {
        for (let st = -3; st <= 3; st++) {
          const stripe = new THREE.Mesh(zebraStripeGeo, zebraMat);
          stripe.position.set(inter.x + st * 1.45, 0.08, inter.z + zOff);
          worldGroup.add(stripe);
        }
      }
      // 3D Traffic Light Pole on intersection corner
      const tlPole = new THREE.Mesh(tlPoleGeo, darkMetalMat);
      tlPole.position.set(inter.x + 8.6, 2.7, inter.z - 8.6);
      const tlBox = new THREE.Mesh(tlBoxGeo, darkMetalMat);
      tlBox.position.set(inter.x + 8.6, 5.1, inter.z - 8.6);
      const tlRed = new THREE.Mesh(tlLensGeo, sigRedMat);
      tlRed.position.set(inter.x + 8.6, 5.38, inter.z - 8.42);
      const tlGrn = new THREE.Mesh(tlLensGeo, sigGrnMat);
      tlGrn.position.set(inter.x + 8.6, 4.82, inter.z - 8.42);
      worldGroup.add(tlPole, tlBox, tlRed, tlGrn);
    }

    // Lush Green Urban Boulevard Maple Trees lining Main City Boulevard
    for (const tx of [-1440, -1385, -1315, -1255, -1180, -1120, -980, -900, -840]) {
      for (const tz of [-24.5, 1.5]) {
        maplePlacements.push({
          x: tx,
          y: groundHeightAt(tx, tz),
          z: tz,
          rotY: ((tx * 0.13 + tz * 0.27) % (Math.PI * 2)),
          scale: 0.72 + ((Math.abs(tx + tz) % 7) * 0.04),
          tintHex: nextMapleTint(),
        });
      }
    }

    // =========================================================================
    // 7C. GREAT INTERCITY FOREST ("Великий Ліс між Містом і Фермою"):
    //     180+ Maple Trees flanking the Highway Crossing & Intercity Railway!
    // =========================================================================
    let gfSeed = 4219;
    const gfRand = () => {
      gfSeed = (gfSeed * 1664525 + 1013904223) >>> 0;
      return gfSeed / 4294967296;
    };
    for (let i = 0; i < 240; i++) {
      const fx = -766 + gfRand() * 144; // Corridor x ∈ [-766, -622] strictly between City & Farm!
      const fz = -410 + gfRand() * 860; // z ∈ [-410, +450]
      if (roadEdgeClearanceAt(fx, fz) < 11.5) continue;
      if (distToRailNetworkAt(fx, fz) < 15.5) continue;
      const gy = rawGroundHeightAt(fx, fz);
      if (gy < WATER_LEVEL_Y + 0.6 || gy > 1.35) continue;
      maplePlacements.push({
        x: fx,
        y: gy,
        z: fz,
        rotY: gfRand() * Math.PI * 2,
        scale: 0.85 + gfRand() * 0.65,
        tintHex: nextMapleTint(),
      });
    }
  }

  // =========================================================================
  // 8. ALL 20 AGRICULTURAL FIELDS — CLEAN BROWN SOIL FOR UNOWNED, 1 GRASS + 2 WHEAT STARTER OWNED
  // =========================================================================
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  for (const f of MAP_FIELDS) {
    const segX = Math.max(12, Math.ceil(f.width / 5));
    const segZ = Math.max(12, Math.ceil(f.length / 5));
    const padGeo = track(new THREE.PlaneGeometry(f.width, f.length, segX, segZ));
    padGeo.rotateX(-Math.PI / 2);
    const pAttr = padGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const wx = f.x + pAttr.getX(i);
      const wz = f.z + pAttr.getZ(i);
      pAttr.setY(i, Math.max(groundHeightAt(wx, wz), sampleTerrainMeshY(wx, wz)) + 0.024);
    }
    padGeo.computeVertexNormals();
    // All grass meadows ('grass_home', 'grass_west', 'grass_ne', 'grass_east') render as lush green hay/silage meadows!
    const mat = f.kind === 'grass' ? lushGrassMat : soilMat;
    const pad = new THREE.Mesh(padGeo, mat);
    pad.position.set(f.x, 0, f.z);
    pad.receiveShadow = true;
    worldGroup.add(pad);
  }

  // Photorealistic Golden Wheat Ears (колоски пшениці з вусиками, як на фото!) on BOTH starter wheat fields!
  const makeWheatClusterTexture = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);
    ctx.scale(2, 2);

    const stalks = [
      { bx: 24, tilt: -0.15, h: 208, s: 0.94 },
      { bx: 54, tilt: 0.09, h: 224, s: 1.02 },
      { bx: 86, tilt: -0.08, h: 234, s: 1.06 },
      { bx: 118, tilt: 0.06, h: 238, s: 1.08 },
      { bx: 150, tilt: -0.07, h: 232, s: 1.05 },
      { bx: 182, tilt: 0.11, h: 222, s: 1.0 },
      { bx: 212, tilt: -0.10, h: 214, s: 0.96 },
      { bx: 236, tilt: 0.14, h: 202, s: 0.91 },
    ];
    for (const st of stalks) {
      ctx.save();
      ctx.translate(st.bx, 254);
      ctx.rotate(st.tilt);
      // Golden straw stem + narrow leaf
      ctx.strokeStyle = '#c89b32';
      ctx.lineWidth = 4.6 * st.s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(st.tilt * 26, -st.h * 0.45, 0, -st.h * 0.62);
      ctx.stroke();

      // Fine leaf blade curving off stem
      ctx.strokeStyle = '#b98d28';
      ctx.lineWidth = 3.2 * st.s;
      ctx.beginPath();
      ctx.moveTo(0, -st.h * 0.34);
      ctx.quadraticCurveTo(14, -st.h * 0.46, 22, -st.h * 0.40);
      ctx.stroke();

      // Detailed segmented Golden Wheat Ear (колосок) with paired plump grains + fine golden awns (вусики)!
      const earBottomY = -st.h * 0.54;
      const earLen = st.h * 0.38;
      const pairs = 8;
      for (let p = 0; p < pairs; p++) {
        const t = p / (pairs - 1);
        const ky = earBottomY - t * earLen;
        const sizeScale = (1 - Math.abs(t - 0.45) * 0.55) * st.s;
        for (const side of [-1, 1]) {
          // Fine golden awn whisker shooting upward
          ctx.strokeStyle = 'rgba(250, 228, 146, 0.95)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(side * 5 * sizeScale, ky - 4 * sizeScale);
          ctx.lineTo(side * (9 + t * 5) * sizeScale, ky - 26 * sizeScale);
          ctx.stroke();

          // Plump golden grain kernel (darker brown base crease + bright sunlit amber center)
          ctx.save();
          ctx.translate(side * 5.2 * sizeScale, ky);
          ctx.rotate(side * 0.34);
          ctx.fillStyle = '#8f5d16';
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.4 * sizeScale, 9.0 * sizeScale, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = p % 2 === 0 ? '#ecc04e' : '#f7d56e';
          ctx.beginPath();
          ctx.ellipse(-side * 0.6, -1.0, 4.0 * sizeScale, 7.2 * sizeScale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }
    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const makeSilageGrassTexture = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 24; i++) {
      const bx = 10 + i * 10.2;
      const lean = ((i % 5) - 2) * 14;
      const topY = 48 + ((i * 29) % 58);
      ctx.strokeStyle = i % 3 === 0 ? '#4e8a24' : i % 3 === 1 ? '#3b731b' : '#67a32f';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, 254);
      ctx.quadraticCurveTo(bx + lean * 0.45, (254 + topY) * 0.5, bx + lean, topY);
      ctx.stroke();
    }
    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // Crossed-card cluster geometry (2 intersecting vertical planes per instance -> lush 3D volume from EVERY angle!)
  const makeCrossedCardGeo = (w: number, h: number): THREE.BufferGeometry => {
    const hw = w * 0.5;
    const pos = new Float32Array([
      // Plane 1 (+45 deg)
      -hw * 0.707, 0, -hw * 0.707,  hw * 0.707, 0, hw * 0.707,  hw * 0.707, h, hw * 0.707,
      -hw * 0.707, 0, -hw * 0.707,  hw * 0.707, h, hw * 0.707, -hw * 0.707, h, -hw * 0.707,
      // Plane 2 (-45 deg)
      -hw * 0.707, 0,  hw * 0.707,  hw * 0.707, 0, -hw * 0.707, hw * 0.707, h, -hw * 0.707,
      -hw * 0.707, 0,  hw * 0.707,  hw * 0.707, h, -hw * 0.707, -hw * 0.707, h, hw * 0.707,
    ]);
    const uvs = new Float32Array([
      0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1,
      0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return track(geo);
  };

  // 3-plane 3D star sheaf geometry (0°, 60°, 120° = 6 triangles per cluster -> lush full 3D volume from EVERY angle at 120 FPS!)
  const makeThreePlaneSheafGeo = (w: number, h: number): THREE.BufferGeometry => {
    const hw = w * 0.5;
    const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
    const posArr: number[] = [];
    const uvArr: number[] = [];
    for (const a of angles) {
      const cx = Math.cos(a) * hw;
      const cz = Math.sin(a) * hw;
      posArr.push(
        -cx, 0, -cz, cx, 0, cz, cx, h, cz,
        -cx, 0, -cz, cx, h, cz, -cx, h, -cz,
      );
      uvArr.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(posArr), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvArr), 2));
    geo.computeVertexNormals();
    return track(geo);
  };

  // GPU wind-sway uniform shared by golden wheat & silage grass (0% CPU cost!)
  const windTimeUniform = { value: 0 };
  const attachWindSway = (mat: THREE.Material, strength: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uWindTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float _windMask = smoothstep(0.15, 1.35, position.y);
          #ifdef USE_INSTANCING
            float _wPhase = instanceMatrix[3].x * 0.24 + instanceMatrix[3].z * 0.19;
          #else
            float _wPhase = position.x * 0.24 + position.z * 0.19;
          #endif
          transformed.x += sin(uWindTime * 2.1 + _wPhase) * ${strength.toFixed(3)} * _windMask;
          transformed.z += cos(uWindTime * 1.6 + _wPhase * 1.3) * ${(strength * 0.65).toFixed(3)} * _windMask;`,
        );
    };
  };

  const standingCropFieldIds = new Set([
    'field_home_crop',
    'field_south_1',
    'field_ns_2',
    'field_west_bend',
    'field_se_port',
    'field_ne_mid',
  ]);
  const standingCropFields = MAP_FIELDS.filter(
    (f) => f.kind === 'crop' && (f.starterOwned || standingCropFieldIds.has(f.id)),
  );
  const wheatGeo = makeThreePlaneSheafGeo(2.25, 1.52);
  const wheatMat = track(
    new THREE.MeshStandardMaterial({
      map: makeWheatClusterTexture(),
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  attachWindSway(wheatMat, 0.14);
  type WheatPosEntry = {
    x: number;
    z: number;
    seed: number;
    cut: boolean;
    isSunflower: boolean;
    inst: THREE.InstancedMesh;
    localIdx: number;
  };
  const wheatPositions: WheatPosEntry[] = [];
  const wheatPositionsByField = new Map<string, WheatPosEntry[]>();
  const wheatFieldLodEntries: WheatFieldLodEntry[] = [];
  for (const wf of standingCropFields) {
    // Generous 2.05m inner margin + strict clamp guarantees ZERO stalks ever poke outside brown soil!
    const margin = 2.05;
    const minX = wf.x - wf.width * 0.5 + margin;
    const maxX = wf.x + wf.width * 0.5 - margin;
    const minZ = wf.z - wf.length * 0.5 + margin;
    const maxZ = wf.z + wf.length * 0.5 - margin;
    const step = 1.45;
    const isSunflower = wf.cropType === 'sunflower';
    const fieldCoords: { x: number; z: number; seed: number }[] = [];
    for (let wz = minZ; wz <= maxZ; wz += step) {
      for (let wx = minX; wx <= maxX; wx += step) {
        const seed = (Math.round(wx) * 7 + Math.round(wz) * 13) & 15;
        const jx = ((seed % 5) - 2) * 0.08;
        const jz = (((seed >> 2) % 5) - 2) * 0.08;
        const cx = Math.max(minX, Math.min(maxX, wx + jx));
        const cz = Math.max(minZ, Math.min(maxZ, wz + jz));
        fieldCoords.push({ x: cx, z: cz, seed });
      }
    }
    if (fieldCoords.length === 0) continue;
    const fieldInst = new THREE.InstancedMesh(wheatGeo, wheatMat, fieldCoords.length);
    const fieldWheatList: WheatPosEntry[] = [];
    fieldCoords.forEach((fc, localIdx) => {
      const wy = Math.max(groundHeightAt(fc.x, fc.z), sampleTerrainMeshY(fc.x, fc.z));
      dummy.position.set(fc.x, wy + 0.018, fc.z);
      dummy.rotation.set(0, fc.seed * 0.42, 0);
      const sc = (isSunflower ? 1.18 : 1.12) + (fc.seed % 4) * 0.06;
      dummy.scale.set(sc, isSunflower ? sc * 1.14 : sc, sc);
      dummy.updateMatrix();
      fieldInst.setMatrixAt(localIdx, dummy.matrix);
      cTmp
        .setHex(isSunflower ? 0xf5d742 : 0xffffff)
        .offsetHSL(0, 0, ((fc.seed % 4) - 1.5) * 0.02);
      fieldInst.setColorAt(localIdx, cTmp);
      const wpEntry: WheatPosEntry = {
        x: fc.x,
        z: fc.z,
        seed: fc.seed,
        cut: false,
        isSunflower,
        inst: fieldInst,
        localIdx,
      };
      wheatPositions.push(wpEntry);
      fieldWheatList.push(wpEntry);
    });
    wheatPositionsByField.set(wf.id, fieldWheatList);
    fieldInst.instanceMatrix.needsUpdate = true;
    if (fieldInst.instanceColor) fieldInst.instanceColor.needsUpdate = true;
    fieldInst.computeBoundingSphere();
    worldGroup.add(fieldInst);
    wheatFieldLodEntries.push({
      inst: fieldInst,
      x: wf.x,
      z: wf.z,
      radius: Math.hypot(wf.width * 0.5, wf.length * 0.5),
      cardGeo: wheatGeo,
      cardMat: wheatMat,
    });
  }
  const updateWheatFieldLod = createWheatFieldLodUpdater(wheatFieldLodEntries);

  // Dense tall green grass tufts across ALL 4 grass meadows ("grass_home", "grass_west", "grass_ne", "grass_east")!
  const hayGeo = track(new THREE.CylinderGeometry(0.68, 0.68, 1.15, 14));
  hayGeo.rotateZ(Math.PI / 2);
  const grassFields = MAP_FIELDS.filter((f) => f.kind === 'grass');
  const grassTufts: { x: number; z: number; seed: number; cut: boolean }[] = [];
  for (const gf of grassFields) {
    const margin = 2.2;
    const step = gf.starterOwned ? 2.85 : 3.25;
    for (
      let gz = gf.z - gf.length * 0.5 + margin;
      gz <= gf.z + gf.length * 0.5 - margin;
      gz += step
    ) {
      for (
        let gx = gf.x - gf.width * 0.5 + margin;
        gx <= gf.x + gf.width * 0.5 - margin;
        gx += step
      ) {
        grassTufts.push({
          x: gx,
          z: gz,
          seed: (Math.round(gx) * 11 + Math.round(gz) * 5) & 15,
          cut: false,
        });
      }
    }
  }
  const silageGrassGeo = makeCrossedCardGeo(2.9, 1.05);
  const silageGrassMat = track(
    new THREE.MeshStandardMaterial({
      map: makeSilageGrassTexture(),
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
  );
  attachWindSway(silageGrassMat, 0.11);
  const silageInst = new THREE.InstancedMesh(silageGrassGeo, silageGrassMat, Math.max(1, grassTufts.length));
  grassTufts.forEach((gt, idx) => {
    dummy.position.set(gt.x, groundHeightAt(gt.x, gt.z) + 0.01, gt.z);
    dummy.rotation.set(0, gt.seed * 0.5, 0);
    const sc = 0.9 + (gt.seed % 4) * 0.08;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    silageInst.setMatrixAt(idx, dummy.matrix);
  });
  silageInst.instanceMatrix.needsUpdate = true;
  silageInst.computeBoundingSphere();
  worldGroup.add(silageInst);

  // Full save/load recording of player & NPC world edits (disabled during initial pre-seed & import replay)
  let recordingEnabled = false;
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const WORK_TYPE_CODES: Record<FieldWorkType, number> = { plow: 0, cultivate: 1, seed: 2, harvest: 3 };
  const WORK_TYPES_BY_CODE: FieldWorkType[] = ['plow', 'cultivate', 'seed', 'harvest'];
  const recordedFieldWork: [number, number, number, number, number][] = [];
  const recordedGrassCuts: [number, number, number][] = [];
  const recordedSwaths: [number, number, number][] = [];
  const recordedConsumedSwaths: [number, number, number][] = [];
  const recordedBales: [number, number, number, number][] = [];
  const recordedCollectedBales: [number, number, number, number][] = [];

  const cutGrassNear = (x: number, z: number, radius: number): boolean => {
    let cutAny = false;
    const rSq = radius * radius;
    for (let i = 0; i < grassTufts.length; i++) {
      const gt = grassTufts[i];
      if (gt.cut) continue;
      const dx = gt.x - x;
      const dz = gt.z - z;
      if (dx * dx + dz * dz <= rSq) {
        gt.cut = true;
        dummy.position.set(gt.x, -50, gt.z);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        silageInst.setMatrixAt(i, dummy.matrix);
        cutAny = true;
      }
    }
    if (cutAny) {
      silageInst.instanceMatrix.needsUpdate = true;
      if (recordingEnabled && recordedGrassCuts.length < 1500) {
        recordedGrassCuts.push([round1(x), round1(z), round1(radius)]);
      }
    }
    return cutAny;
  };

  const homeGrass = MAP_FIELDS.find((f) => f.id === 'grass_home');
  if (homeGrass) {
    // 3 wrapped silage bales neatly stacked at corner of starter silage meadow
    const wrapMat = track(new THREE.MeshPhysicalMaterial({ color: 0xeaf6ec, roughness: 0.28, clearcoat: 0.65 }));
    for (const [ox, oz, rot] of [
      [-28, -24, 0.12],
      [-26.2, -24, 0.1],
      [-27.1, -22.5, 0.16],
    ] as [number, number, number][]) {
      const hx = homeGrass.x + ox;
      const hz = homeGrass.z + oz;
      const bale = new THREE.Mesh(hayGeo, wrapMat);
      bale.position.set(hx, groundHeightAt(hx, hz) + 0.68, hz);
      bale.rotation.y = rot;
      bale.castShadow = true;
      worldGroup.add(bale);
    }
  }

  // =========================================================================
  // 8b. ZOO SHOP ("ЗООМАГАЗИН") & BALE/SILAGE INTAKE BUILDING ("ПРИЙОМ ТЮКІВ СІНА ТА СИЛОСУ")
  // =========================================================================
  const makeStationSign = (title: string, subtitle: string, borderHex: string, titleHex: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = titleHex;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 46, 480);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(subtitle, 256, 92, 480);
    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  };

  // --- ZOO SHOP / ANIMAL MARKET AT ZOO_SHOP_POS ---
  {
    const zx = ZOO_SHOP_POS.x;
    const zz = ZOO_SHOP_POS.z;
    const zy = groundHeightAt(zx, zz);
    const zooGroup = new THREE.Group();
    zooGroup.position.set(zx, zy, zz);

    // Concrete market courtyard
    const zooPad = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.14, 22)), concreteMat);
    zooPad.position.set(0, 0.05, 0);
    zooPad.receiveShadow = true;
    zooGroup.add(zooPad);

    // Zoo Market Main Building (back north side)
    const zooHall = new THREE.Mesh(track(new THREE.BoxGeometry(16, 5.2, 8.5)), brickMat);
    zooHall.position.set(0, 2.6, -6.5);
    zooHall.castShadow = true;
    zooGroup.add(zooHall);
    const zooRoof = new THREE.Mesh(track(new THREE.BoxGeometry(17.2, 0.45, 9.5)), roofGreenMat);
    zooRoof.position.set(0, 5.42, -6.5);
    zooGroup.add(zooRoof);
    const zooSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(9.6, 2.1, 0.16)),
      makeStationSign('ЗООМАГАЗИН · РИНОК ТВАРИН', 'Купівля корів, овець та свиней [Z]', '#ec4899', '#fbcfe8'),
    );
    zooSign.position.set(0, 4.1, -2.15);
    zooGroup.add(zooSign);

    // Wooden Livestock Loading Ramp (for backing up Fliegl Livestock Trailer!)
    const ramp = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.9, 5.2)), woodMat);
    ramp.position.set(-7.5, 0.45, 1.5);
    ramp.rotation.x = 0.14;
    zooGroup.add(ramp);
    for (const sx of [-9.2, -5.8]) {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 1.35, 5.2)), woodMat);
      rail.position.set(sx, 1.15, 1.5);
      zooGroup.add(rail);
    }
    // Display wooden pen on east side
    for (const [px, pz, w, d] of [
      [7.8, 1.2, 7.6, 0.18],
      [7.8, 7.4, 7.6, 0.18],
      [11.6, 4.3, 0.18, 6.2],
      [4.0, 4.3, 0.18, 6.2],
    ]) {
      const f = new THREE.Mesh(track(new THREE.BoxGeometry(w, 1.05, d)), woodMat);
      f.position.set(px, 0.65, pz);
      zooGroup.add(f);
    }

    worldGroup.add(zooGroup);
    colliders.push({ minX: zx - 8.2, maxX: zx + 8.2, minZ: zz - 11.0, maxZ: zz - 2.0 });
  }

  // --- BALE & SILAGE INTAKE BUILDING AT BALE_DEPOT_POS ---
  const sqBaleGeo = track(new THREE.BoxGeometry(1.25, 0.78, 1.65));
  const sqBaleMat = track(new THREE.MeshStandardMaterial({ color: 0xdfb448, roughness: 0.94 }));
  const silageWrapBaleMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xe6f6ea, roughness: 0.28, clearcoat: 0.7 }),
  );
  const silageHeapMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4d22, roughness: 0.95 }));
  {
    const bx = BALE_DEPOT_POS.x;
    const bz = BALE_DEPOT_POS.z;
    const by = groundHeightAt(bx, bz);
    const depGroup = new THREE.Group();
    depGroup.position.set(bx, by, bz);

    // Wide drive-through concrete weighbridge apron
    const depPad = new THREE.Mesh(track(new THREE.BoxGeometry(28, 0.14, 24)), concreteMat);
    depPad.position.set(0, 0.05, 0);
    depPad.receiveShadow = true;
    depGroup.add(depPad);

    // Large Open-Sided Steel Bale Storage Barn (North half)
    for (const px of [-10, -3.5, 3.5, 10]) {
      for (const pz of [-9.5, -2.5]) {
        const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 6.2, 0.32)), darkMetalMat);
        col.position.set(px, 3.1, pz);
        col.castShadow = true;
        depGroup.add(col);
      }
    }
    const barnRoof = new THREE.Mesh(track(new THREE.BoxGeometry(22, 0.36, 9.2)), roofRustMat);
    barnRoof.position.set(0, 6.35, -6.0);
    barnRoof.castShadow = true;
    depGroup.add(barnRoof);

    // Large glowing Signboard on barn fascia
    const depSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(12.2, 2.2, 0.18)),
      makeStationSign('ПРИЙОМ ТЮКІВ СІНА ТА СИЛОСУ', 'Здавайте тюки соломи, сіна й силосу [X]', '#eab308', '#fef08a'),
    );
    depSign.position.set(0, 5.2, -1.32);
    depGroup.add(depSign);

    // Stacked golden rectangular wheat straw bales + wrapped white round silage bales inside the barn!
    for (let layer = 0; layer < 3; layer++) {
      for (let col = 0; col < 4; col++) {
        const sb = new THREE.Mesh(sqBaleGeo, sqBaleMat);
        sb.position.set(-7.5 + col * 1.45, 0.52 + layer * 0.80, -6.6);
        sb.castShadow = true;
        depGroup.add(sb);
      }
    }
    for (let col = 0; col < 3; col++) {
      const rb = new THREE.Mesh(hayGeo, silageWrapBaleMat);
      rb.position.set(3.2 + col * 1.65, 0.78, -6.4);
      rb.castShadow = true;
      depGroup.add(rb);
    }

    // Concrete Silage Bunker Trench with green chopped silage mound on East side!
    for (const wz of [3.5, 9.5]) {
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(11.0, 1.85, 0.38)), concreteMat);
      wall.position.set(6.8, 0.92, wz);
      depGroup.add(wall);
    }
    const silageHeap = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 1.25, 5.2)), silageHeapMat);
    silageHeap.position.set(6.8, 0.68, 6.5);
    depGroup.add(silageHeap);

    // Yellow-striped Bale Intake Grate & Conveyor Belt (West drive-in lane)
    const intakeGrate = new THREE.Mesh(track(new THREE.BoxGeometry(6.2, 0.10, 4.2)), darkMetalMat);
    intakeGrate.position.set(-5.8, 0.14, 4.8);
    depGroup.add(intakeGrate);

    worldGroup.add(depGroup);
    colliders.push({ minX: bx - 10.6, maxX: bx + 10.6, minZ: bz - 10.2, maxZ: bz - 2.2 });
  }

  // --- DAIRY MILK STATION ("МОЛОКОЗАВОД · ПРИЙОМ МОЛОКА") AT DAIRY_STATION_POS ---
  const milkWhiteMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.25, clearcoat: 0.85 }),
  );
  const dairyBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.38 }));
  {
    const dx = DAIRY_STATION_POS.x;
    const dz = DAIRY_STATION_POS.z;
    const dy = groundHeightAt(dx, dz);
    const dg = new THREE.Group();
    dg.position.set(dx, dy, dz);
    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(24, 0.14, 20)), concreteMat);
    pad.position.set(0, 0.05, 0);
    dg.add(pad);
    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(15, 5.4, 8.5)), milkWhiteMat);
    hall.position.set(0, 2.7, -5.8);
    hall.castShadow = true;
    dg.add(hall);
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(16, 0.5, 9.5)), dairyBlueMat);
    roof.position.set(0, 5.65, -5.8);
    dg.add(roof);
    // Twin gleaming white stainless milk storage silos
    for (const sx of [-9.4, 9.4]) {
      const mSilo = new THREE.Mesh(track(new THREE.CylinderGeometry(1.7, 1.7, 7.6, 18)), milkWhiteMat);
      mSilo.position.set(sx, 3.8, -5.2);
      mSilo.castShadow = true;
      dg.add(mSilo);
    }
    const dSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(10.8, 2.1, 0.18)),
      makeStationSign('МОЛОКОЗАВОД · ПРИЙОМ МОЛОКА', 'Привезіть біле молоко корів і овець [X]', '#38bdf8', '#ffffff'),
    );
    dSign.position.set(0, 4.3, -1.4);
    dg.add(dSign);
    worldGroup.add(dg);
    colliders.push({ minX: dx - 11.2, maxX: dx + 11.2, minZ: dz - 10.2, maxZ: dz - 1.5 });
  }

  // --- MANURE & COMPOST STATION ("ПРИЙОМ ПЕРЕГНОЮ ТА ГНОЮ") AT MANURE_STATION_POS ---
  const manureMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3319, roughness: 0.96 }));
  {
    const mx = MANURE_STATION_POS.x;
    const mz = MANURE_STATION_POS.z;
    const my = groundHeightAt(mx, mz);
    const mg = new THREE.Group();
    mg.position.set(mx, my, mz);
    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(24, 0.14, 20)), concreteMat);
    pad.position.set(0, 0.05, 0);
    mg.add(pad);
    // Concrete manure bunker + brown compost heap + green slurry digester tank
    for (const wz of [-8.8, -2.8]) {
      const w = new THREE.Mesh(track(new THREE.BoxGeometry(11.5, 2.0, 0.42)), concreteMat);
      w.position.set(-4.2, 1.0, wz);
      mg.add(w);
    }
    const heap = new THREE.Mesh(track(new THREE.BoxGeometry(10.2, 1.35, 5.2)), manureMat);
    heap.position.set(-4.2, 0.72, -5.8);
    mg.add(heap);
    const digester = new THREE.Mesh(track(new THREE.CylinderGeometry(3.8, 3.8, 4.6, 18)), roofGreenMat);
    digester.position.set(6.5, 2.3, -5.6);
    digester.castShadow = true;
    mg.add(digester);
    const mSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(10.6, 2.1, 0.18)),
      makeStationSign('ПРИЙОМ ПЕРЕГНОЮ ТА ГНОЮ', 'Зливайте гноївку з бочки Joskin [X]', '#ca8a04', '#fef08a'),
    );
    mSign.position.set(0, 4.2, -1.2);
    mg.add(mSign);
    worldGroup.add(mg);
    colliders.push({ minX: mx - 10.5, maxX: mx + 10.5, minZ: mz - 9.8, maxZ: mz - 1.4 });
  }

  // --- WATER TOWER STATION ("ВОДОНАПІРНА БАШТА") AT WATER_STATION_POS ---
  {
    const wx = WATER_STATION_POS.x;
    const wz = WATER_STATION_POS.z;
    const wy = groundHeightAt(wx, wz);
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(14, 0.14, 14)), concreteMat);
    pad.position.set(0, 0.05, 0);
    wg.add(pad);
    const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.55, 8.2, 14)), concreteMat);
    shaft.position.set(0, 4.1, -3.2);
    shaft.castShadow = true;
    wg.add(shaft);
    const tank = new THREE.Mesh(track(new THREE.CylinderGeometry(2.6, 2.6, 3.8, 18)), dairyBlueMat);
    tank.position.set(0, 9.6, -3.2);
    tank.castShadow = true;
    wg.add(tank);
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(2.8, 1.4, 18)), darkMetalMat);
    cap.position.set(0, 12.2, -3.2);
    wg.add(cap);
    const wSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.2, 1.6, 0.16)),
      makeStationSign('ВОДОНАПІРНА БАШТА', 'Набрати воду в бочку МЖТ-10 [X]', '#0ea5e9', '#bae6fd'),
    );
    wSign.position.set(0, 3.2, -0.4);
    wg.add(wSign);
    worldGroup.add(wg);
    colliders.push({ minX: wx - 2.4, maxX: wx + 2.4, minZ: wz - 5.2, maxZ: wz - 1.2 });
  }

  // Dynamic spawned world bales dropped behind balers + golden wheat straw swaths dropped behind combines!
  const spawnedBalesGroup = new THREE.Group();
  worldGroup.add(spawnedBalesGroup);
  const worldBales: {
    mesh: THREE.Mesh;
    x: number;
    z: number;
    kind: 'wheat_square' | 'silage_round';
    collected: boolean;
  }[] = [];

  const spawnWorldBale = (x: number, z: number, yaw: number, kind: 'wheat_square' | 'silage_round') => {
    const activeCount = worldBales.filter((b) => !b.collected).length;
    if (activeCount > 220) return;
    if (kind === 'silage_round') {
      cutGrassNear(x, z, 2.8);
    }
    const gy = groundHeightAt(x, z);
    const mesh =
      kind === 'wheat_square'
        ? new THREE.Mesh(sqBaleGeo, sqBaleMat)
        : new THREE.Mesh(hayGeo, silageWrapBaleMat);
    mesh.position.set(x, gy + (kind === 'wheat_square' ? 0.42 : 0.68), z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    spawnedBalesGroup.add(mesh);
    worldBales.push({ mesh, x, z, kind, collected: false });
    if (recordingEnabled && recordedBales.length < 1500) {
      recordedBales.push([round1(x), round1(z), round1(yaw), kind === 'silage_round' ? 1 : 0]);
    }
  };

  const pickupWorldBaleNear = (
    x: number,
    z: number,
    radius: number,
    kind: 'wheat_square' | 'silage_round',
  ): boolean => {
    let bestIdx = -1;
    let bestDist = radius;
    for (let i = 0; i < worldBales.length; i++) {
      const b = worldBales[i];
      if (b.collected || b.kind !== kind) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return false;
    worldBales[bestIdx].collected = true;
    worldBales[bestIdx].mesh.visible = false;
    spawnedBalesGroup.remove(worldBales[bestIdx].mesh);
    if (recordingEnabled && recordedCollectedBales.length < 1500) {
      recordedCollectedBales.push([round1(x), round1(z), round1(radius), kind === 'silage_round' ? 1 : 0]);
    }
    return true;
  };

  // Golden Wheat Straw Windrows ("валок соломи" — dropped ONLY when harvesting WHEAT so the Baler turns them into bales!)
  const strawSwathGroup = new THREE.Group();
  worldGroup.add(strawSwathGroup);
  const strawSwathGeo = track(new THREE.CylinderGeometry(0.46, 0.72, 3.25, 7));
  strawSwathGeo.rotateX(Math.PI / 2);
  strawSwathGeo.scale(1.05, 0.52, 1.0); // fluffy rounded trapezoidal straw windrow profile
  const strawSwathMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6c152,
      roughness: 0.96,
      metalness: 0.02,
    }),
  );
  const strawSwaths: {
    mesh: THREE.Mesh;
    x: number;
    z: number;
    yaw: number;
    consumed: boolean;
  }[] = [];

  const spawnStrawSwath = (x: number, z: number, yaw: number) => {
    // Keep windrow neat without piling multiple swaths on the exact same spot
    for (let i = strawSwaths.length - 1; i >= 0; i--) {
      const sw = strawSwaths[i];
      if (!sw.consumed && Math.hypot(sw.x - x, sw.z - z) < 2.4) return;
    }
    const activeSwaths = strawSwaths.filter((s) => !s.consumed).length;
    if (activeSwaths > 380) return;
    const gy = groundHeightAt(x, z);
    const mesh = new THREE.Mesh(strawSwathGeo, strawSwathMat);
    mesh.position.set(x, gy + 0.16, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    strawSwathGroup.add(mesh);
    strawSwaths.push({ mesh, x, z, yaw, consumed: false });
    if (recordingEnabled && recordedSwaths.length < 1500) {
      recordedSwaths.push([round1(x), round1(z), round1(yaw)]);
    }
  };

  const consumeStrawSwathNear = (x: number, z: number, radius: number): boolean => {
    let bestIdx = -1;
    let bestDist = radius;
    for (let i = 0; i < strawSwaths.length; i++) {
      const sw = strawSwaths[i];
      if (sw.consumed) continue;
      const d = Math.hypot(sw.x - x, sw.z - z);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return false;
    strawSwaths[bestIdx].consumed = true;
    strawSwaths[bestIdx].mesh.visible = false;
    strawSwathGroup.remove(strawSwaths[bestIdx].mesh);
    if (recordingEnabled && recordedConsumedSwaths.length < 1500) {
      recordedConsumedSwaths.push([round1(x), round1(z), round1(radius)]);
    }
    return true;
  };

  // =========================================================================
  // 9. LIVESTOCK ENCLOSURES ("ЗВІРИНЦІ"): 4-SIDED FENCES, HAY SHED, TROUGHS & FEED INTAKE
  // =========================================================================
  const postGeo = track(new THREE.BoxGeometry(0.16, 1.28, 0.16));
  const railGeo = track(new THREE.BoxGeometry(3.2, 0.12, 0.08));
  const waterTroughMat = track(new THREE.MeshStandardMaterial({ color: 0x2a76a8, roughness: 0.25, metalness: 0.2 }));
  const feedSignCanvas = document.createElement('canvas');
  feedSignCanvas.width = 512;
  feedSignCanvas.height = 128;
  const fCtx = feedSignCanvas.getContext('2d')!;
  fCtx.fillStyle = '#1f2937';
  fCtx.fillRect(0, 0, 512, 128);
  fCtx.strokeStyle = '#f59e0b';
  fCtx.lineWidth = 8;
  fCtx.strokeRect(4, 4, 504, 120);
  fCtx.fillStyle = '#fde68a';
  fCtx.font = 'bold 34px sans-serif';
  fCtx.textAlign = 'center';
  fCtx.textBaseline = 'middle';
  fCtx.fillText('ПРИЙОМ СІНА ТА КОРМУ', 256, 48);
  fCtx.fillStyle = '#e5e7eb';
  fCtx.font = '600 22px sans-serif';
  fCtx.fillText('Під’їдьте з причепом [X] · Годівля худоби', 256, 92);
  const feedSignTex = track(new THREE.CanvasTexture(feedSignCanvas));
  feedSignTex.colorSpace = THREE.SRGBColorSpace;
  const feedSignMat = track(new THREE.MeshStandardMaterial({ map: feedSignTex, roughness: 0.45 }));

  const buildFenceSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    gateGapMeters = 0,
  ) => {
    const dist = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(2, Math.round(dist / 3.15));
    const dx = (x2 - x1) / steps;
    const dz = (z2 - z1) / steps;
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const mid = dist * 0.5;
    for (let i = 0; i <= steps; i++) {
      const sDist = (i / steps) * dist;
      const inGap = gateGapMeters > 0 && Math.abs(sDist - mid) < gateGapMeters * 0.5 - 0.1;
      if (inGap) continue;
      const px = x1 + dx * i;
      const pz = z1 + dz * i;
      const py = groundHeightAt(px, pz);
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(px, py + 0.62, pz);
      post.castShadow = true;
      worldGroup.add(post);

      if (i < steps) {
        const nextDist = ((i + 1) / steps) * dist;
        const segMid = (sDist + nextDist) * 0.5;
        if (gateGapMeters > 0 && Math.abs(segMid - mid) < gateGapMeters * 0.5) continue;
        const mx = px + dx * 0.5;
        const mz = pz + dz * 0.5;
        const my = groundHeightAt(mx, mz);
        for (const ry of [0.46, 0.94]) {
          const rail = new THREE.Mesh(railGeo, woodMat);
          rail.position.set(mx, my + ry, mz);
          rail.rotation.y = angle + Math.PI / 2;
          worldGroup.add(rail);
        }
      }
    }
  };

  const buildLivestockEnclosure = (cx: number, cz: number, halfW: number, halfL: number) => {
    // 4-sided full wooden paddock fence with wide 7.5m front entrance gate (on -Z side)
    buildFenceSegment(cx - halfW, cz - halfL, cx + halfW, cz - halfL, 7.6); // Front gate wall
    buildFenceSegment(cx - halfW, cz + halfL, cx + halfW, cz + halfL, 0); // Back wall
    buildFenceSegment(cx - halfW, cz - halfL, cx - halfW, cz + halfL, 0); // West wall
    buildFenceSegment(cx + halfW, cz - halfL, cx + halfW, cz + halfL, 0); // East wall

    // Colliders for the 3 solid walls + 2 front fence wings (safeColliders filters any road overlap)
    colliders.push(
      { minX: cx - halfW - 0.4, maxX: cx - halfW + 0.4, minZ: cz - halfL, maxZ: cz + halfL },
      { minX: cx + halfW - 0.4, maxX: cx + halfW + 0.4, minZ: cz - halfL, maxZ: cz + halfL },
      { minX: cx - halfW, maxX: cx + halfW, minZ: cz + halfL - 0.4, maxZ: cz + halfL + 0.4 },
      { minX: cx - halfW, maxX: cx - 4.0, minZ: cz - halfL - 0.4, maxZ: cz - halfL + 0.4 },
      { minX: cx + 4.0, maxX: cx + halfW, minZ: cz - halfL - 0.4, maxZ: cz - halfL + 0.4 },
    );

    // Tall Wooden Entrance Gate Archway at front opening (cx, cz - halfL)
    const gyGate = groundHeightAt(cx, cz - halfL);
    for (const side of [-3.9, 3.9]) {
      const gp = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 3.8, 0.28)), woodMat);
      gp.position.set(cx + side, gyGate + 1.9, cz - halfL);
      gp.castShadow = true;
      worldGroup.add(gp);
    }
    const header = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 0.34, 0.30)), woodMat);
    header.position.set(cx, gyGate + 3.82, cz - halfL);
    worldGroup.add(header);

    // Feed Intake Station right in front-left of the gate: concrete pad + steel grate + signboard!
    const intakeX = cx - 9.5;
    const intakeZ = cz - halfL - 5.2;
    const iy = groundHeightAt(intakeX, intakeZ);
    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 0.14, 6.2)), concreteMat);
    pad.position.set(intakeX, iy + 0.05, intakeZ);
    pad.receiveShadow = true;
    worldGroup.add(pad);

    const grate = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.08, 2.8)), darkMetalMat);
    grate.position.set(intakeX, iy + 0.12, intakeZ);
    worldGroup.add(grate);

    // Feed Intake Signboard
    const signGroup = new THREE.Group();
    signGroup.position.set(intakeX, iy, intakeZ + 3.2);
    for (const sx of [-1.7, 1.7]) {
      const sp = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 2.7, 0.14)), darkMetalMat);
      sp.position.set(sx, 1.35, 0);
      signGroup.add(sp);
    }
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 1.05, 0.10)), feedSignMat);
    board.position.set(0, 2.45, 0);
    signGroup.add(board);
    worldGroup.add(signGroup);

    // Covered Hay & Feed Shelter + Stacked Hay Bales beside the intake!
    const shedX = cx + 10.5;
    const shedZ = cz - halfL - 4.8;
    const sy = groundHeightAt(shedX, shedZ);
    for (const [px, pz] of [
      [-4.2, -2.5],
      [4.2, -2.5],
      [-4.2, 2.5],
      [4.2, 2.5],
    ]) {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 3.6, 0.24)), woodMat);
      post.position.set(shedX + px, sy + 1.8, shedZ + pz);
      post.castShadow = true;
      worldGroup.add(post);
    }
    const shedRoof = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 0.26, 6.2)), roofRustMat);
    shedRoof.position.set(shedX, sy + 3.75, shedZ);
    shedRoof.rotation.x = 0.08;
    shedRoof.castShadow = true;
    worldGroup.add(shedRoof);
    for (const [bx, bz, by] of [
      [-2.1, 0, 0.68],
      [-0.7, 0, 0.68],
      [0.7, 0, 0.68],
      [2.1, 0, 0.68],
      [-1.4, 0, 1.85],
      [0.0, 0, 1.85],
      [1.4, 0, 1.85],
    ]) {
      const bale = new THREE.Mesh(hayGeo, hayMat);
      bale.position.set(shedX + bx, sy + by, shedZ + bz);
      bale.rotation.y = Math.PI / 2;
      bale.castShadow = true;
      worldGroup.add(bale);
    }

    // Inside Paddock: Long Wooden Hay Feeding Trough + Steel Water Trough
    const troughX = cx - 6.5;
    const troughZ = cz + halfL - 3.5;
    const ty = groundHeightAt(troughX, troughZ);
    const feedBox = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 0.62, 1.15)), woodMat);
    feedBox.position.set(troughX, ty + 0.34, troughZ);
    feedBox.castShadow = true;
    worldGroup.add(feedBox);
    const feedHay = new THREE.Mesh(track(new THREE.BoxGeometry(6.4, 0.32, 0.92)), hayMat);
    feedHay.position.set(troughX, ty + 0.68, troughZ);
    worldGroup.add(feedHay);

    const waterX = cx + 6.5;
    const waterZ = cz + halfL - 3.5;
    const wy = groundHeightAt(waterX, waterZ);
    const waterRim = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.56, 1.15)), darkMetalMat);
    waterRim.position.set(waterX, wy + 0.28, waterZ);
    worldGroup.add(waterRim);
    const waterFill = new THREE.Mesh(track(new THREE.BoxGeometry(3.85, 0.08, 0.88)), waterTroughMat);
    waterFill.position.set(waterX, wy + 0.54, waterZ);
    worldGroup.add(waterFill);
    // White Stainless Milk Cooling Tank + Concrete Manure Pit right outside livestock paddock!
    const milkTank = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.95, 2.6, 16)).rotateZ(Math.PI / 2), milkWhiteMat);
    milkTank.position.set(cx - 16.5, groundHeightAt(cx - 16.5, cz - halfL - 4.8) + 1.15, cz - halfL - 4.8);
    milkTank.castShadow = true;
    worldGroup.add(milkTank);
    const manurePit = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.65, 3.4)), manureMat);
    manurePit.position.set(cx + 18.2, groundHeightAt(cx + 18.2, cz - halfL - 4.8) + 0.34, cz - halfL - 4.8);
    worldGroup.add(manurePit);
  };

  // Build full enclosed pastures + hay intake, white milk tank & manure pit around Cows, Sheep & Pigs!
  buildLivestockEnclosure(42 * S, 124 * S, 24, 22);
  buildLivestockEnclosure(106 * S, -34 * S, 22, 20);
  buildLivestockEnclosure(156 * S, -206 * S, 20, 19);

  const livestock = buildLivestock(worldGroup);

  // =========================================================================
  // 10. LUSH FORESTS & GROVES ACROSS ENTIRE 3X MAP (1,800+ INSTANCED TREES!)
  // Strictly clear of ALL roads (>= 11m), ALL fields, ALL buildings & water!
  // =========================================================================
  const trunkGeo = track(new THREE.CylinderGeometry(0.24, 0.36, 2.9, 8));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.92 }));
  const pineGeo = track(new THREE.ConeGeometry(1.75, 4.0, 8));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x264c2b, roughness: 0.88 }));
  const broadGeo = track(new THREE.DodecahedronGeometry(1.85, 1));
  const broadMat = track(new THREE.MeshStandardMaterial({ color: 0x3f702d, roughness: 0.85 }));

  const pineCoords: [number, number][] = [];
  const broadCoords: [number, number][] = [];
  let tSeed = 4242;
  const tRand = () => {
    tSeed = (tSeed * 16807) % 2147483647;
    return (tSeed - 1) / 2147483646;
  };

  const isClearForTree = (tx: number, tz: number) => {
    if (roadEdgeClearanceAt(tx, tz) < 11.5) return false;
    const gy = rawGroundHeightAt(tx, tz);
    if (gy < WATER_LEVEL_Y + 0.75 || gy > 1.35) return false;
    if (Math.hypot(tx - 16 * S, tz - 58 * S) < 44) return false; // home concrete yard
    if (Math.hypot(tx - SHOP_DEALERSHIP_POS.x, tz - SHOP_DEALERSHIP_POS.z) < 36) return false;
    if (Math.hypot(tx - ZOO_SHOP_POS.x, tz - ZOO_SHOP_POS.z) < 26) return false;
    if (Math.hypot(tx - BALE_DEPOT_POS.x, tz - BALE_DEPOT_POS.z) < 28) return false;
    if (Math.hypot(tx - DAIRY_STATION_POS.x, tz - DAIRY_STATION_POS.z) < 26) return false;
    if (Math.hypot(tx - MANURE_STATION_POS.x, tz - MANURE_STATION_POS.z) < 26) return false;
    if (Math.hypot(tx - WATER_STATION_POS.x, tz - WATER_STATION_POS.z) < 18) return false;
    if (Math.hypot(tx - CAR_WASH_POS.x, tz - CAR_WASH_POS.z) < 18) return false;
    for (const fs of FUEL_STATIONS) {
      if (Math.hypot(tx - fs.x, tz - fs.z) < 20) return false;
    }
    if (distToRailNetworkAt(tx, tz) < 16.5) return false; // 4-track elevated railway grid corridor!
    for (const f of MAP_FIELDS) {
      if (Math.abs(tx - f.x) < f.width * 0.5 + 6 && Math.abs(tz - f.z) < f.length * 0.5 + 6) {
        return false;
      }
    }
    for (const z of FARM_ZONES) {
      if (Math.hypot(tx - z.x, tz - z.z) < z.radius + 7) return false;
    }
    for (const b of MAP_BUILDINGS) {
      if (Math.abs(tx - b.x) < b.w * 0.5 + 7 && Math.abs(tz - b.z) < b.d * 0.5 + 7) {
        return false;
      }
    }
    return true;
  };

  // NE Dense Forest glade trees (broadleaf + pines)
  for (let i = 0; i < 620; i++) {
    const fx = 62 * S + tRand() * 172 * S;
    const fz = -234 * S + tRand() * 105 * S;
    if (isClearForTree(fx, fz)) {
      if (i % 3 === 0) pineCoords.push([fx, fz]);
      else broadCoords.push([fx, fz]);
    }
  }
  // West Sawmill & Highlands Pines
  for (let i = 0; i < 620; i++) {
    const fx = -236 * S + tRand() * 138 * S;
    const fz = -140 * S + tRand() * 255 * S;
    if (isClearForTree(fx, fz)) {
      if (i % 4 === 0) broadCoords.push([fx, fz]);
      else pineCoords.push([fx, fz]);
    }
  }
  // Map-wide dense woodlands, hill groves, riverbanks & village shade trees (every non-field/non-road area!)
  for (let i = 0; i < 2400; i++) {
    const fx = (tRand() - 0.5) * 1410;
    const fz = (tRand() - 0.5) * 1410;
    if (isClearForTree(fx, fz)) {
      const h = rawGroundHeightAt(fx, fz);
      if (h > 2.2 || tRand() < 0.45) {
        pineCoords.push([fx, fz]);
      } else {
        broadCoords.push([fx, fz]);
      }
    }
  }

  broadCoords.forEach(([tx, tz]) => {
    const ty = groundHeightAt(tx, tz);
    const sc = 0.72 + tRand() * 0.48;
    maplePlacements.push({
      x: tx,
      y: ty,
      z: tz,
      rotY: tRand() * Math.PI * 2,
      scale: sc,
      tintHex: nextMapleTint(),
    });

    if (Math.abs(tx) < 710 && Math.abs(tz) < 710 && roadEdgeClearanceAt(tx, tz) > 18) {
      colliders.push({ minX: tx - 0.4, maxX: tx + 0.4, minZ: tz - 0.4, maxZ: tz + 0.4 });
    }
  });

  pineCoords.forEach(([tx, tz]) => {
    const ty = groundHeightAt(tx, tz);
    const sc = 0.82 + tRand() * 0.56;
    maplePlacements.push({
      x: tx,
      y: ty,
      z: tz,
      rotY: tRand() * Math.PI * 2,
      scale: sc,
      tintHex: nextMapleTint(),
    });

    if (Math.abs(tx) < 710 && Math.abs(tz) < 710 && roadEdgeClearanceAt(tx, tz) > 18) {
      colliders.push({ minX: tx - 0.4, maxX: tx + 0.4, minZ: tz - 0.4, maxZ: tz + 0.4 });
    }
  });

  attachMapleTreesInstanced(worldGroup, maplePlacements, isSoftwareGl, disposables);

  // =========================================================================
  // 11. MISSION BEACON & FARM ZONE GROUND RINGS
  // =========================================================================
  const beaconGeo = track(new THREE.RingGeometry(3.2, 3.9, 36));
  beaconGeo.rotateX(-Math.PI / 2);
  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const beaconRing = new THREE.Mesh(beaconGeo, beaconMat);
  beaconRing.renderOrder = 3;
  worldGroup.add(beaconRing);

  const beamGeo = track(new THREE.CylinderGeometry(3.3, 3.3, 8.0, 28, 1, true));
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const beaconBeam = new THREE.Mesh(beamGeo, beamMat);
  beaconBeam.renderOrder = 3;
  worldGroup.add(beaconBeam);

  for (const z of FARM_ZONES) {
    // Keep agricultural fields 100% clean without floating neon ground rings!
    if (z.kind === 'field' || z.kind === 'forest' || z.kind === 'mountain') continue;
    const zrGeo = track(new THREE.RingGeometry(z.radius - 0.22, z.radius, 32));
    zrGeo.rotateX(-Math.PI / 2);
    const zrMat = track(
      new THREE.MeshBasicMaterial({
        color: z.color,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const zrMesh = new THREE.Mesh(zrGeo, zrMat);
    zrMesh.position.set(z.x, groundHeightAt(z.x, z.z) + 0.055, z.z);
    worldGroup.add(zrMesh);
  }

  // =========================================================================
  // 12. SKY DOME & THREE-POINT OUTDOOR LIGHTING RIG
  // =========================================================================
  const sky = new Sky();
  sky.scale.setScalar(1950);
  const skyUniforms = sky.material.uniforms;
  skyUniforms['turbidity'].value = 4.0;
  skyUniforms['rayleigh'].value = 1.6;
  skyUniforms['mieCoefficient'].value = 0.005;
  skyUniforms['mieDirectionalG'].value = 0.82;
  const sunVec = new THREE.Vector3();
  sunVec.setFromSphericalCoords(1, THREE.MathUtils.degToRad(66), THREE.MathUtils.degToRad(138));
  skyUniforms['sunPosition'].value.copy(sunVec);
  worldGroup.add(sky);

  const hemiLight = new THREE.HemisphereLight(0xbcd6ec, 0x4d4332, 0.85);
  hemiLight.position.set(0, 65, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
  keyLight.position.set(-28, 36, 30);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 160;
  const sd = 42;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd;
  keyLight.shadow.camera.bottom = -sd;
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xaec8ea, 0.85);
  rimLight.position.set(22, 14, -24);
  scene.add(rimLight);

  const bgCol = new THREE.Color();
  const fogCol = new THREE.Color();
  const cDayBg = new THREE.Color('#8FB4C9');
  const cSunsetBg = new THREE.Color('#C78A68');
  const cNightBg = new THREE.Color('#0A101D');
  const cDayFog = new THREE.Color('#A2BECA');
  const cSunsetFog = new THREE.Color('#B87C5E');
  const cNightFog = new THREE.Color('#0D1526');
  const cDayHemi = new THREE.Color(0xbcd6ec);
  const cSunsetHemi = new THREE.Color(0xf5b895);
  const cNightHemi = new THREE.Color(0x203254);
  const cDayKey = new THREE.Color(0xfff1dc);
  const cSunsetKey = new THREE.Color(0xffb478);
  const cNightKey = new THREE.Color(0x7898d0);

  const applyTimeHours = (
    rawHours: number,
    targetScene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
  ): TimeOfDayId => {
    const h = ((rawHours % 24) + 24) % 24;
    // Sun elevation: rises ~05:30, peaks at 13:00 (elev ~64 deg), sets ~20:30
    const dayPhase = (h - 5.5) / 15.0; // 0 at dawn, 0.5 at 13:00, 1 at dusk
    const sunElevDeg =
      dayPhase >= 0 && dayPhase <= 1
        ? Math.sin(dayPhase * Math.PI) * 64
        : -18;
    const azimuthDeg = 78 + (h / 24) * 210;

    // Smooth blend factors: night (0) -> twilight/sunset -> day (1)
    const dayWeight = THREE.MathUtils.clamp((sunElevDeg - 6) / 16, 0, 1);
    const sunsetWeight =
      sunElevDeg >= -5 && sunElevDeg <= 22
        ? Math.sin(THREE.MathUtils.clamp((sunElevDeg + 5) / 27, 0, 1) * Math.PI) * (1 - dayWeight * 0.65)
        : 0;
    const nightWeight = THREE.MathUtils.clamp((-sunElevDeg + 4) / 12, 0, 1);
    const totalW = Math.max(0.001, dayWeight + sunsetWeight + nightWeight);
    const dw = dayWeight / totalW;
    const sw = sunsetWeight / totalW;
    const nw = nightWeight / totalW;

    bgCol.setRGB(
      cDayBg.r * dw + cSunsetBg.r * sw + cNightBg.r * nw,
      cDayBg.g * dw + cSunsetBg.g * sw + cNightBg.g * nw,
      cDayBg.b * dw + cSunsetBg.b * sw + cNightBg.b * nw,
    );
    fogCol.setRGB(
      cDayFog.r * dw + cSunsetFog.r * sw + cNightFog.r * nw,
      cDayFog.g * dw + cSunsetFog.g * sw + cNightFog.g * nw,
      cDayFog.b * dw + cSunsetFog.b * sw + cNightFog.b * nw,
    );

    if (targetScene.background instanceof THREE.Color) {
      targetScene.background.copy(bgCol);
    } else {
      targetScene.background = bgCol.clone();
    }
    const fogDensity = 0.00055 * dw + 0.00085 * sw + 0.0021 * nw;
    if (targetScene.fog instanceof THREE.FogExp2) {
      targetScene.fog.color.copy(fogCol);
      targetScene.fog.density = fogDensity;
    } else {
      targetScene.fog = new THREE.FogExp2(fogCol.getHex(), fogDensity);
    }

    renderer.toneMappingExposure = 1.12 * dw + 1.06 * sw + 1.03 * nw;
    sky.visible = sunElevDeg > -3.5;
    if (sky.visible) {
      const phi = THREE.MathUtils.degToRad(90 - Math.max(1.5, sunElevDeg));
      const theta = THREE.MathUtils.degToRad(azimuthDeg);
      sunVec.setFromSphericalCoords(1, phi, theta);
      skyUniforms['sunPosition'].value.copy(sunVec);
      skyUniforms['rayleigh'].value = 1.6 * dw + 3.2 * (1 - dw);
      keyLight.position.set(sunVec.x * 52, Math.max(10, sunVec.y * 52), sunVec.z * 52);
    } else {
      keyLight.position.set(-22, 28, 24);
    }

    hemiLight.color.setRGB(
      cDayHemi.r * dw + cSunsetHemi.r * sw + cNightHemi.r * nw,
      cDayHemi.g * dw + cSunsetHemi.g * sw + cNightHemi.g * nw,
      cDayHemi.b * dw + cSunsetHemi.b * sw + cNightHemi.b * nw,
    );
    hemiLight.intensity = 0.85 * dw + 0.68 * sw + 0.28 * nw;

    keyLight.color.setRGB(
      cDayKey.r * dw + cSunsetKey.r * sw + cNightKey.r * nw,
      cDayKey.g * dw + cSunsetKey.g * sw + cNightKey.g * nw,
      cDayKey.b * dw + cSunsetKey.b * sw + cNightKey.b * nw,
    );
    keyLight.intensity = 2.2 * dw + 1.9 * sw + 0.38 * nw;
    rimLight.intensity = 0.85 * dw + 0.7 * sw + 0.52 * nw;

    if (nw > 0.55) return 'night';
    if (sw > 0.38) return 'sunset';
    return 'day';
  };

  const applyTimeOfDay = (
    id: TimeOfDayId,
    targetScene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
  ) => {
    const hours = id === 'day' ? 12.5 : id === 'sunset' ? 19.4 : 23.0;
    applyTimeHours(hours, targetScene, renderer);
  };

  const updateBeacon = (x: number, z: number, colorHex: string, elapsedSec: number) => {
    const gy = groundHeightAt(x, z);
    beaconRing.position.set(x, gy + 0.08, z);
    const pulse = 1 + Math.sin(elapsedSec * 3.5) * 0.06;
    beaconRing.scale.set(pulse, 1, pulse);
    beaconMat.color.set(colorHex);

    beaconBeam.position.set(x, gy + 4.0, z);
    beamMat.color.set(colorHex);
  };

  const updateWorld = (elapsedSec: number) => {
    windTimeUniform.value = elapsedSec;
    textures.waterBump.offset.x = (elapsedSec * 0.03) % 1;
    textures.waterBump.offset.y = (elapsedSec * 0.015) % 1;
    for (const hub of windmillBlades) {
      hub.rotation.z = elapsedSec * 0.75;
    }
    for (const br of washBrushes) {
      br.rotation.y = elapsedSec * 4.2;
    }
    livestock.update(elapsedSec);
  };

  const stampFieldWork = (
    x: number,
    z: number,
    yaw: number,
    width: number,
    workType: FieldWorkType = 'plow',
  ): { stamped: boolean; fieldLabel?: string } => {
    const field = MAP_FIELDS.find(
      (f) => f.kind === 'crop' && Math.abs(x - f.x) < f.width * 0.5 && Math.abs(z - f.z) < f.length * 0.5,
    );
    if (!field || tillagePatchCount >= MAX_TILLAGE_PATCHES) return { stamped: false };
    const patchW = Math.max(3.2, width);
    const patchL = 4.2;
    // Clamp inside field boundary so harvested stubble never spills out onto green grass
    const clampedX = Math.max(
      field.x - field.width * 0.5 + 2.2,
      Math.min(field.x + field.width * 0.5 - 2.2, x),
    );
    const clampedZ = Math.max(
      field.z - field.length * 0.5 + 2.2,
      Math.min(field.z + field.length * 0.5 - 2.2, z),
    );
    // Geometry is pre-baked flat in XZ — simple Y rotation aligns cleanly with travel direction!
    tillagePatchTransform.rotation.set(0, yaw, 0);
    tillagePatchTransform.scale.set(patchW, 1, patchL);
    const baseLayer =
      workType === 'plow' ? 0.038 : workType === 'cultivate' ? 0.044 : workType === 'seed' ? 0.050 : 0.056;
    const microTier = (tillagePatchCount % 40) * 0.0005;
    tillagePatchTransform.position.set(
      clampedX,
      Math.max(groundHeightAt(clampedX, clampedZ), sampleTerrainMeshY(clampedX, clampedZ)) + baseLayer + microTier,
      clampedZ,
    );
    tillagePatchTransform.updateMatrix();
    tilledSoilPatches.setMatrixAt(tillagePatchCount, tillagePatchTransform.matrix);
    if (workType === 'plow') {
      tillageColor.setHex(0x4b2f19); // Deep rich freshly-plowed dark brown soil
    } else if (workType === 'cultivate') {
      tillageColor.setHex(0x704d2e); // Fine cultivated warm brown earth
    } else if (workType === 'seed') {
      tillageColor.setHex(0x527a2d); // Freshly seeded sprouting green rows
    } else {
      tillageColor.setHex(0xc4a454); // Natural warm golden-tan mowed wheat stubble!
      // Visually cut down golden wheat ear clusters right underneath the combine's 6.2m header!
      // Only scan stalks inside THIS field (eliminates 42M-iteration boot freeze on non-wheat fields!)
      const fieldWheat = wheatPositionsByField.get(field.id);
      if (fieldWheat && fieldWheat.length > 0) {
        const dirtyInsts = new Set<THREE.InstancedMesh>();
        const cutR = Math.max(3.6, width * 0.62);
        const cutRSq = cutR * cutR;
        for (let i = 0; i < fieldWheat.length; i++) {
          const wp = fieldWheat[i];
          if (wp.cut) continue;
          const dx = wp.x - x;
          const dz = wp.z - z;
          if (dx * dx + dz * dz <= cutRSq) {
            wp.cut = true;
            dummy.position.set(wp.x, -50, wp.z);
            dummy.scale.set(0.001, 0.001, 0.001);
            dummy.updateMatrix();
            wp.inst.setMatrixAt(wp.localIdx, dummy.matrix);
            dirtyInsts.add(wp.inst);
          }
        }
        for (const im of dirtyInsts) {
          im.instanceMatrix.needsUpdate = true;
        }
      }
    }
    tilledSoilPatches.setColorAt(tillagePatchCount, tillageColor);
    tillagePatchCount++;
    tilledSoilPatches.count = tillagePatchCount;
    tilledSoilPatches.instanceMatrix.needsUpdate = true;
    if (tilledSoilPatches.instanceColor) tilledSoilPatches.instanceColor.needsUpdate = true;
    if (recordingEnabled && recordedFieldWork.length < 4500) {
      recordedFieldWork.push([round1(x), round1(z), round1(yaw), round1(width), WORK_TYPE_CODES[workType]]);
    }
    return { stamped: true, fieldLabel: field.label };
  };

  const countFieldBales = (fieldId: string, kind: 'wheat_square' | 'silage_round'): number => {
    const f = MAP_FIELDS.find((m) => m.id === fieldId);
    if (!f) return 0;
    const hw = f.width * 0.5;
    const hl = f.length * 0.5;
    let n = 0;
    for (const b of worldBales) {
      if (!b.collected && b.kind === kind && Math.abs(b.x - f.x) <= hw && Math.abs(b.z - f.z) <= hl) {
        n++;
      }
    }
    return n;
  };

  const countFieldSwaths = (fieldId: string): number => {
    const f = MAP_FIELDS.find((m) => m.id === fieldId);
    if (!f) return 0;
    const hw = f.width * 0.5;
    const hl = f.length * 0.5;
    let n = 0;
    for (const sw of strawSwaths) {
      if (!sw.consumed && Math.abs(sw.x - f.x) <= hw && Math.abs(sw.z - f.z) <= hl) {
        n++;
      }
    }
    return n;
  };

  // Pre-seed truthful agricultural windrows, golden stubble & real 3D bales on NPC baler / collector fields!
  {
    // 1. field_ns_3 (NPC John Deere 8R + Claas Quadrant Square Baler): harvested wheat stubble + golden straw windrows!
    const ns3 = MAP_FIELDS.find((f) => f.id === 'field_ns_3');
    if (ns3) {
      const halfW = ns3.width * 0.5 - 6.5;
      const halfL = ns3.length * 0.5 - 7.5;
      const laneCount = Math.max(4, Math.floor((halfW * 2) / 9));
      for (let li = 0; li < laneCount; li++) {
        const lx = ns3.x - halfW + (li / Math.max(1, laneCount - 1)) * (halfW * 2);
        for (let z = ns3.z - halfL; z <= ns3.z + halfL; z += 4.2) {
          stampFieldWork(lx, z, 0, 6.2, 'harvest');
          if (li >= 1) {
            spawnStrawSwath(lx, z, 0);
          } else if (Math.round(z) % 12 === 0) {
            spawnWorldBale(lx, z, 0, 'wheat_square');
          }
        }
      }
    }

    // 2. field_n_central (NPC Fendt 942 Vario + Arcusin AutoStack Square Bale Collector): stubble + rows of real 3D square bales!
    const nCent = MAP_FIELDS.find((f) => f.id === 'field_n_central');
    if (nCent) {
      const halfW = nCent.width * 0.5 - 6.5;
      const halfL = nCent.length * 0.5 - 7.5;
      const laneCount = Math.max(4, Math.floor((halfW * 2) / 9));
      for (let li = 0; li < laneCount; li += 2) {
        const lx = nCent.x - halfW + (li / Math.max(1, laneCount - 1)) * (halfW * 2);
        for (let z = nCent.z - halfL + 4; z <= nCent.z + halfL - 4; z += 11.5) {
          stampFieldWork(lx, z, 0, 6.4, 'harvest');
          spawnWorldBale(lx, z, 0, 'wheat_square');
        }
      }
    }

    // 3. grass_east (NPC MTZ-82 Belarus + Anderson RBM Round Bale Collector): lush green grass + rows of real 3D wrapped round silage bales!
    const gEast = MAP_FIELDS.find((f) => f.id === 'grass_east');
    if (gEast) {
      const halfW = gEast.width * 0.5 - 6.5;
      const halfL = gEast.length * 0.5 - 7.5;
      const laneCount = Math.max(4, Math.floor((halfW * 2) / 9));
      for (let li = 0; li < laneCount; li++) {
        const lx = gEast.x - halfW + (li / Math.max(1, laneCount - 1)) * (halfW * 2);
        for (let z = gEast.z - halfL + 6; z <= gEast.z + halfL - 6; z += 18.0) {
          spawnWorldBale(lx, z, 0.08, 'silage_round');
        }
      }
    }

    // 4. grass_west (NPC YuMZ-6AKL + Krone Comprima Round Silage Baler): freshly wrapped round bales along first mowed lane!
    const gWest = MAP_FIELDS.find((f) => f.id === 'grass_west');
    if (gWest) {
      const lx = gWest.x - (gWest.width * 0.5 - 8.5);
      for (let z = gWest.z - 28; z <= gWest.z + 28; z += 14.0) {
        spawnWorldBale(lx, z, 0, 'silage_round');
      }
    }
  }

  // Enable recording AFTER initial pre-seeded NPC fields so only player/live world edits are persisted
  recordingEnabled = true;

  const exportWorldState = (): SavedFarmWorldState => ({
    fieldWork: recordedFieldWork.slice(),
    grassCuts: recordedGrassCuts.slice(),
    swaths: recordedSwaths.slice(),
    consumedSwaths: recordedConsumedSwaths.slice(),
    bales: recordedBales.slice(),
    collectedBales: recordedCollectedBales.slice(),
  });

  const importWorldState = (state: SavedFarmWorldState) => {
    const prev = recordingEnabled;
    recordingEnabled = false;
    try {
      if (Array.isArray(state.fieldWork)) {
        for (const entry of state.fieldWork) {
          if (!Array.isArray(entry) || entry.length < 5) continue;
          const [x, z, yaw, width, code] = entry;
          const workType = WORK_TYPES_BY_CODE[code] ?? 'plow';
          stampFieldWork(x, z, yaw, width, workType);
          if (recordedFieldWork.length < 4500) recordedFieldWork.push([x, z, yaw, width, code]);
        }
      }
      if (Array.isArray(state.grassCuts)) {
        for (const entry of state.grassCuts) {
          if (!Array.isArray(entry) || entry.length < 3) continue;
          const [x, z, r] = entry;
          cutGrassNear(x, z, r);
          if (recordedGrassCuts.length < 1500) recordedGrassCuts.push([x, z, r]);
        }
      }
      if (Array.isArray(state.swaths)) {
        for (const entry of state.swaths) {
          if (!Array.isArray(entry) || entry.length < 3) continue;
          const [x, z, yaw] = entry;
          spawnStrawSwath(x, z, yaw);
          if (recordedSwaths.length < 1500) recordedSwaths.push([x, z, yaw]);
        }
      }
      if (Array.isArray(state.consumedSwaths)) {
        for (const entry of state.consumedSwaths) {
          if (!Array.isArray(entry) || entry.length < 3) continue;
          const [x, z, r] = entry;
          consumeStrawSwathNear(x, z, r);
          if (recordedConsumedSwaths.length < 1500) recordedConsumedSwaths.push([x, z, r]);
        }
      }
      if (Array.isArray(state.bales)) {
        for (const entry of state.bales) {
          if (!Array.isArray(entry) || entry.length < 4) continue;
          const [x, z, yaw, kindCode] = entry;
          spawnWorldBale(x, z, yaw, kindCode === 1 ? 'silage_round' : 'wheat_square');
          if (recordedBales.length < 1500) recordedBales.push([x, z, yaw, kindCode]);
        }
      }
      if (Array.isArray(state.collectedBales)) {
        for (const entry of state.collectedBales) {
          if (!Array.isArray(entry) || entry.length < 4) continue;
          const [x, z, r, kindCode] = entry;
          pickupWorldBaleNear(x, z, r, kindCode === 1 ? 'silage_round' : 'wheat_square');
          if (recordedCollectedBales.length < 1500) recordedCollectedBales.push([x, z, r, kindCode]);
        }
      }
    } finally {
      recordingEnabled = prev;
    }
  };

  // Universal road-safety collider sanitizer: guarantees ZERO invisible barriers on ANY road or highway!
  const safeColliders = colliders.filter((box) => {
    const cx = (box.minX + box.maxX) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;
    const samplePts: [number, number][] = [
      [cx, cz],
      [box.minX, box.minZ],
      [box.minX, box.maxZ],
      [box.maxX, box.minZ],
      [box.maxX, box.maxZ],
    ];
    for (const [px, pz] of samplePts) {
      if (roadEdgeClearanceAt(px, pz) < 0.75) {
        return false;
      }
    }
    return true;
  });

  const updateDynamicWorldLod = (camX: number, camZ: number, lowEndGl: boolean) => {
    updateWheatFieldLod(camX, camZ, lowEndGl);

    const treeChunks = worldGroup.userData.mapleTreeChunks as MapleTreeChunkEntry[] | undefined;
    if (treeChunks && treeChunks.length > 0) {
      const maxTreeDist = lowEndGl ? 310 : 680;
      const maxTreeDistSq = maxTreeDist * maxTreeDist;
      for (const ch of treeChunks) {
        const dx = ch.cx - camX;
        const dz = ch.cz - camZ;
        const vis = dx * dx + dz * dz <= maxTreeDistSq;
        ch.bark.visible = vis;
        ch.leaf.visible = vis;
      }
    }

    if (lowEndGl) {
      let nearGrass = false;
      for (const gf of grassFields) {
        const r = Math.hypot(gf.width * 0.5, gf.length * 0.5) + 340;
        if (Math.hypot(camX - gf.x, camZ - gf.z) <= r) {
          nearGrass = true;
          break;
        }
      }
      silageInst.visible = nearGrass;
    } else {
      silageInst.visible = true;
    }
  };

  return {
    worldGroup,
    colliders: safeColliders,
    beaconRing,
    beaconBeam,
    applyTimeOfDay,
    applyTimeHours,
    updateBeacon,
    updateWorld,
    updateDynamicWorldLod,
    stampFieldWork,
    spawnWorldBale,
    spawnStrawSwath,
    consumeStrawSwathNear,
    pickupWorldBaleNear,
    cutGrassNear,
    countFieldBales,
    countFieldSwaths,
    addLivestockAnimal: (kind) => livestock.addAnimal(kind),
    removeLivestockAnimal: (kind) => livestock.removeAnimal(kind),
    exportWorldState,
    importWorldState,
    dispose: () => {
      livestock.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
