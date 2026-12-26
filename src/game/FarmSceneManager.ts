import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildCityPedestrians,
  type CityPedestrianSystem,
} from '../city/buildCityPedestrians';
import { buildFarmWorld, type FarmWorldRig } from '../farm/buildFarmWorld';
import { attachSingleMapleTree } from '../farm/loadMapleTreeGlb';
import { buildFarmer, type FarmerRig, updateFarmerAnimation } from '../farmer/buildFarmer';
import { buildKamaz, type KamazRig } from '../kamaz/buildKamaz';
import { buildNivaVehicle, type NivaVehicleRig } from '../niva/buildNivaVehicle';
import { getPaintPreset, NIVA_SPECS, type PaintPresetId } from '../niva/config';
import { createNivaMaterials, type NivaMaterials } from '../niva/materials';
import { createNivaTextures, type NivaTextures } from '../niva/textures';
import {
  buildSeederSz36,
  buildTractorT25,
  buildTrailer2Pts4,
  type SeederSz36Rig,
  type TractorT25Rig,
  type Trailer2Pts4Rig,
} from '../tractor/buildTractorAndImplements';
import { buildZil130, type Zil130Rig } from '../zil/buildZil130';
import { buildAdditionalVehicle, type AdditionalVehicleRig } from '../vehicles/buildAdditionalVehicles';
import { buildSemiTrailerGrain, type SemiTrailerRig } from '../vehicles/buildSemiTrailer';
import {
  buildCombineHeader,
  buildLivestockTrailer,
  buildRoundSilageBaler,
  buildSquareWheatBaler,
  buildTankerTrailer,
  type BalerRig,
  type CombineHeaderRig,
  type LivestockTrailerRig,
  type TankerTrailerRig,
} from '../vehicles/buildNewImplements';
import {
  buildAmazoneSeeder6m,
  buildLowloaderSemiTrailer,
  buildRoundBaleCollector,
  buildSquareBaleCollector,
  buildTimberSemiTrailer,
  buildWideCultivator8m,
  type SpecialtyImplementRig,
} from '../vehicles/buildSpecialtyImplements';
import { buildFreightTrain, type FreightTrainRig } from '../vehicles/buildTrain';
import { buildTillageImplement, type TillageImplementRig } from '../tractor/buildTillageImplements';
import { loadSavedLanguage, TRANSLATIONS } from './i18n';
import { FarmAudioEngine } from './audio';
import type { NpcWorldState, RemotePlayer, SyncedNpcActor, SyncedVehicleState } from './multiplayer';
import type { PlayerSkinConfig } from './playerSkin';
import { optimizeSceneForMobileGpu } from './mobileGlbOptimizer';
import { startGlbPreload } from './preloadGlbModels';
import {
  CROP_CATALOG,
  DEALERSHIP_SPAWN_BAYS,
  ELEVATORS,
  FARM_MISSIONS,
  FARM_ZONES,
  FIRST_CAPITAL_TARGET,
  HIGHWAY_LOOP_WAYPOINTS,
  INITIAL_FARM_STORAGE,
  INITIAL_FARMER_POSE,
  INITIAL_IMPLEMENT_POSES,
  INITIAL_STARTING_MONEY,
  INITIAL_VEHICLE_APPEARANCE,
  INITIAL_VEHICLE_POSES,
  KAMAZ_DEFAULT_COLORS,
  KAMAZ_SPECS,
  rollDynamicElevatorPrices,
  SHOP_CATALOG,
  T25_SPECS,
  ZIL_DEFAULT_COLORS,
  ZIL_SPECS,
  ZOO_CATALOG,
  getCargoCapacityTons,
  getCargoPayoutMultiplier,
} from './config';
import {
  BALE_DEPOT_POS,
  CAR_WASH_POS,
  CITY_BOUNDS,
  CITY_BUS_STOPS,
  CITY_CENTER_POS,
  CITY_INNER_LOOP,
  CITY_TRAFFIC_LOOP,
  CITY_DAIRY_PLANT_POS,
  DAIRY_STATION_POS,
  EXPRESSWAY_LANES,
  FUEL_STATIONS,
  MANURE_STATION_POS,
  MAP_FIELDS,
  OWN_STORAGE_SILO,
  SHOP_DEALERSHIP_POS,
  WATER_STATION_POS,
  ZOO_SHOP_POS,
} from './mapLayout';
import {
  chooseNextRailEdge,
  RAIL_EDGE_MAP,
  RAIL_LANE_OFFSETS,
  RAIL_NETWORK_STATIONS,
  RAIL_NODES,
  type RailSwitchPref,
  sampleRailEdge,
} from './railNetwork';
import {
  applyRightLaneTrafficRules,
  computeRoadRoute,
  sampleRoadContextAt,
  segmentCrossesWater,
} from './roadNavigator';
import {
  type BoardableMatch,
  DRIVE_SPECS,
  findNearestBoardableTarget,
  getImplementAxleLength,
  getImplementWheelRadius,
  sampleHighwayLoop,
  sampleLinearRoute,
  shouldTrafficVehicleYield,
  stepArticulatedTrailer,
  stepFarmerPhysics,
  stepVehiclePhysics,
} from './physics';
import { driveSurfaceHeightAt, groundHeightAt, isDeepWaterAt, roadEdgeClearanceAt, terrainSlopeAt } from './terrainMath';
import type {
  CameraMode,
  CargoType,
  CropKind,
  DriveInputState,
  FarmerPose,
  FarmStorageInventory,
  GamePhase,
  HudSnapshot,
  ImplementKind,
  PlayerControlMode,
  StorageCropKey,
  TimeOfDayId,
  VehicleAppearance,
  VehicleId,
  VehicleKind,
  VehiclePose,
} from './types';

// Pre-allocated scratch vectors (zero per-frame allocations)
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _localSeatPos = new THREE.Vector3();
const _worldSeatPos = new THREE.Vector3();
const _hitchWorld = new THREE.Vector3();
const _spotPosL = new THREE.Vector3();
const _spotPosR = new THREE.Vector3();
const _spotTargetL = new THREE.Vector3();
const _spotTargetR = new THREE.Vector3();

interface EjectedNpcActor {
  rig: FarmerRig;
  active: boolean;
  timer: number;
  fallDuration: number;
  fleeDuration: number;
  startX: number;
  startY: number;
  startZ: number;
  landX: number;
  landZ: number;
  x: number;
  z: number;
  yaw: number;
  fleeYaw: number;
  walkDist: number;
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.search.includes('mobile=1')) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/MolodetskaFarmaApp|Android|iPhone|iPad|iPod|Mobile|;\s*wv\)|WebView/i.test(ua)) {
    return true;
  }
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const narrowViewport = Math.min(window.innerWidth || 0, window.innerHeight || 0) <= 768;
  return coarsePointer && (touchPoints > 0 || narrowViewport);
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface VehicleAnimAngles {
  leftDoor: number;
  rightDoor: number;
  hood: number;
  rear: number;
}

interface FleetVehicle {
  id: VehicleId;
  kind: VehicleKind;
  name: string;
  pose: VehiclePose;
  appearance: VehicleAppearance;
  anim: VehicleAnimAngles;
  cargo: CargoType;
  cargoFill?: number;
  fuel: number; // 0..100
  dirt: number; // 0..100
  atDealership: boolean;
  isRented: boolean;
  attachedImplementId: string | null;
  /** Built-in combine header ON/OFF toggle (for John Deere S780) + smooth lift animation 0..1 */
  combineHeaderActive?: boolean;
  animHeaderDrop?: number;
  /** Combine grain tank fill 0..100, unloading auger open state, smooth animation 0..1 & active pouring flag */
  combineTankFill?: number;
  combineAugerOpen?: boolean;
  animAuger?: number;
  combineTransferring?: boolean;
  /** Autonomous Hired AI Worker ("Найманець") working a field, unloading combine into trailer, or delivering cargo! */
  workerTask?: {
    mode: 'field' | 'deliver' | 'return_to_origin' | 'unload_to_trailer' | 'return_to_field';
    fieldId?: string;
    laneX?: number;
    rowDir: 1 | -1;
    rowStepX: number;
    targetElevatorId?: string;
    targetTrailerId?: string;
    targetTruckId?: string;
    cruiseOnly?: boolean;
    originX?: number;
    originZ?: number;
    resumeX?: number;
    resumeZ?: number;
    resumeDir?: 1 | -1;
    routePoints?: { x: number; z: number }[];
    routeIdx: number;
    reverseTimer?: number;
    reverseSteer?: number;
    wageTimer: number;
    workCooldown: number;
  } | null;
  nivaRig?: NivaVehicleRig;
  zilRig?: Zil130Rig;
  kamazRig?: KamazRig;
  t25Rig?: TractorT25Rig;
  additionalRig?: AdditionalVehicleRig;
}

interface WorldImplement {
  id: string;
  kind: ImplementKind;
  name: string;
  paintId: PaintPresetId;
  x: number;
  z: number;
  yaw: number;
  wheelSpinRad: number;
  cargo: CargoType;
  cargoFill?: number;
  dumpOpen: boolean;
  seederLowered: boolean;
  seederLidOpen: boolean;
  animDump: number;
  animLid: number;
  animDrop: number;
  isRented: boolean;
  trailerRig?: Trailer2Pts4Rig;
  semiTrailerRig?: SemiTrailerRig;
  seederRig?: SeederSz36Rig;
  tillageRig?: TillageImplementRig;
  balerRig?: BalerRig;
  livestockRig?: LivestockTrailerRig;
  headerRig?: CombineHeaderRig;
  tankerRig?: TankerTrailerRig;
  specialtyRig?: SpecialtyImplementRig;
  carriedVehicleId?: string | null;
  baleScoopTimer?: number;
  baleUnloadCooldown?: number;
}

type TrafficRouteKind = 'loop' | 'city_loop' | 'city_inner' | 'sb_0' | 'sb_1' | 'sb_2' | 'nb_0' | 'nb_1' | 'nb_2';

interface NpcFieldWorker {
  id: string;
  name: string;
  kind: VehicleKind;
  paintId: PaintPresetId;
  fieldId: string;
  fieldX: number;
  fieldZ: number;
  halfW: number;
  halfL: number;
  laneIndex: number;
  laneCount: number;
  laneProgress: number; // -1..+1 along Z
  dir: 1 | -1;
  speedMs: number;
  x: number;
  z: number;
  yaw: number;
  steerAngle: number;
  wheelSpinRad: number;
  workCooldown: number;
  rigHydrated?: boolean;
  implementSpec?: { kind: ImplementKind; name: string; paintId: PaintPresetId; hex?: string };
  additionalRig?: AdditionalVehicleRig;
  t25Rig?: TractorT25Rig;
  attachedImplement?: {
    kind: ImplementKind;
    name: string;
    paintId: PaintPresetId;
    x: number;
    z: number;
    yaw: number;
    wheelSpinRad: number;
    trailerRig?: Trailer2Pts4Rig;
    semiTrailerRig?: SemiTrailerRig;
    seederRig?: SeederSz36Rig;
    tillageRig?: TillageImplementRig;
    balerRig?: BalerRig;
    livestockRig?: LivestockTrailerRig;
    headerRig?: CombineHeaderRig;
    tankerRig?: TankerTrailerRig;
    specialtyRig?: SpecialtyImplementRig;
  };
}

interface TrafficActor {
  id: string;
  name: string;
  paintId: PaintPresetId;
  kind: VehicleKind;
  colorHex: string;
  route: TrafficRouteKind;
  direction: 1 | -1;
  distMeters: number;
  baseSpeedMs: number;
  busStopDwellTimer?: number;
  busStopCooldown?: number;
  speedMs: number;
  wheelSpinRad: number;
  respawnCooldown: number;
  x: number;
  z: number;
  yaw: number;
  rigHydrated?: boolean;
  nivaRig?: NivaVehicleRig;
  zilRig?: Zil130Rig;
  kamazRig?: KamazRig;
  t25Rig?: TractorT25Rig;
  additionalRig?: AdditionalVehicleRig;
  attachedSemiTrailer?: {
    rig: SemiTrailerRig;
    x: number;
    z: number;
    yaw: number;
    wheelSpinRad: number;
    cargo: CargoType;
  };
}

function getRigTiltGroup(v: FleetVehicle): THREE.Group | undefined {
  return (
    v.nivaRig?.tiltGroup ??
    v.zilRig?.tiltGroup ??
    v.kamazRig?.tiltGroup ??
    v.t25Rig?.tiltGroup ??
    v.additionalRig?.tiltGroup
  );
}

function isTractorKind(kind: VehicleKind): boolean {
  return (
    kind === 't25' ||
    kind === 'mtz82' ||
    kind === 'yumz6' ||
    kind === 't150k' ||
    kind === 'k700' ||
    kind === 'johnDeere' ||
    kind === 'fendt942' ||
    kind === 'case380'
  );
}

function isCombineKind(kind: VehicleKind): boolean {
  return kind === 'combine' || kind === 'combine_claas' || kind === 'combine_nh';
}

function isHeaderImplement(kind: ImplementKind | null | undefined): boolean {
  return kind === 'header_grain_7m' || kind === 'header_corn_8row';
}

function isTankerImplement(kind: ImplementKind | null | undefined): boolean {
  return kind === 'tanker_water' || kind === 'tanker_manure' || kind === 'tanker_milk';
}

function isSemiTrailerKind(kind: ImplementKind | null | undefined): boolean {
  return (
    kind === 'semi_trailer_grain' ||
    kind === 'semi_trailer_timber' ||
    kind === 'semi_trailer_lowloader'
  );
}

function isSemiTractorKind(kind: VehicleKind): boolean {
  return (
    kind === 'man' ||
    kind === 'ural_tractor' ||
    kind === 'zil131_tractor' ||
    kind === 'kamaz_tractor' ||
    kind === 'maz_504'
  );
}

function canVehicleHitchImplement(vKind: VehicleKind, impKind: ImplementKind): boolean {
  if (isSemiTractorKind(vKind)) return isSemiTrailerKind(impKind);
  if (isCombineKind(vKind)) return isHeaderImplement(impKind);
  if (isTractorKind(vKind)) return !isSemiTrailerKind(impKind) && !isHeaderImplement(impKind);
  return false;
}

function isCargoTrailerImplement(imp: WorldImplement | null): boolean {
  return (
    imp?.kind === 'trailer_2pts4' ||
    imp?.kind === 'semi_trailer_grain' ||
    imp?.kind === 'semi_trailer_timber' ||
    imp?.kind === 'livestock_trailer' ||
    imp?.kind === 'baler_square_wheat' ||
    imp?.kind === 'baler_round_silage' ||
    imp?.kind === 'bale_collector_square' ||
    imp?.kind === 'bale_collector_round' ||
    isTankerImplement(imp?.kind)
  );
}

function getVehicleTrackWidth(kind: VehicleKind): number {
  if (kind === 'niva') return NIVA_SPECS.trackWidth;
  if (kind === 'uaz452') return 1.68;
  if (kind === 'kamaz') return KAMAZ_SPECS.frontTrackWidth;
  if (kind === 't25') return T25_SPECS.trackWidth;
  if (kind === 'mtz82' || kind === 'yumz6') return 1.88;
  if (kind === 't150k') return 2.12;
  if (kind === 'k700') return 2.28;
  if (kind === 'johnDeere') return 2.12;
  if (kind === 'fendt942' || kind === 'case380') return 2.24;
  if (kind === 'man') return 1.96;
  if (kind === 'forestry_harvester') return 2.28;
  if (kind === 'forestry_forwarder') return 2.20;
  if (kind === 'bogdan_a092' || kind === 'laz_695' || kind === 'paz_3205') return 2.12;
  if (kind === 'kraz_255') return 2.38;
  if (kind === 'ural_tractor' || kind === 'zil131_tractor' || kind === 'zil131_tanker') return 2.12;
  if (kind === 'kamaz_tractor' || kind === 'zil130_tanker' || kind === 'gaz_52' || kind === 'maz_500' || kind === 'maz_503' || kind === 'maz_504') return 1.98;
  if (kind === 'gaz_66' || kind === 'gaz_66_kung' || kind === 'gaz_66_open') return 2.02;
  if (
    kind === 'luaz_969' ||
    kind === 'vaz_2101' ||
    kind === 'vaz_2103' ||
    kind === 'vaz_2104' ||
    kind === 'vaz_2105' ||
    kind === 'vaz_2106' ||
    kind === 'vaz_2107' ||
    kind === 'vis_2345'
  ) return 1.48;
  if (isCombineKind(kind)) return 2.48;
  return ZIL_SPECS.frontTrackWidth;
}

function getDefaultCameraDist(kind: VehicleKind): number {
  if (kind === 'kamaz') return 11.2;
  if (kind === 'zil130') return 9.4;
  if (kind === 'uaz452') return 7.4;
  if (kind === 'bogdan_a092' || kind === 'paz_3205') return 11.4;
  if (kind === 'laz_695') return 12.6;
  if (kind === 'kraz_255') return 12.2;
  if (kind === 'ural_tractor' || kind === 'zil131_tractor' || kind === 'kamaz_tractor' || kind === 'maz_504') return 13.4;
  if (kind === 'zil131_tanker' || kind === 'zil130_tanker' || kind === 'maz_500' || kind === 'maz_503') return 10.6;
  if (kind === 'gaz_66' || kind === 'gaz_66_kung' || kind === 'gaz_66_open' || kind === 'gaz_52') return 9.6;
  if (
    kind === 'luaz_969' ||
    kind === 'vaz_2101' ||
    kind === 'vaz_2103' ||
    kind === 'vaz_2104' ||
    kind === 'vaz_2105' ||
    kind === 'vaz_2106' ||
    kind === 'vaz_2107' ||
    kind === 'vis_2345'
  ) return 6.2;
  if (kind === 't25') return 6.4;
  if (kind === 'mtz82' || kind === 'yumz6') return 7.2;
  if (kind === 't150k') return 8.4;
  if (kind === 'k700') return 9.0;
  if (kind === 'johnDeere' || kind === 'fendt942' || kind === 'case380') return 8.2;
  if (kind === 'man') return 14.2;
  if (kind === 'forestry_harvester' || kind === 'forestry_forwarder') return 10.2;
  if (isCombineKind(kind)) return 10.8;
  return 6.6;
}

export class FarmSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  /** True on phones / the Android APK / software GL — enables aggressive perf scaling. */
  private lowEndGl = false;

  private textures: NivaTextures;
  private materials: NivaMaterials;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private farmWorld: FarmWorldRig;
  private audio: FarmAudioEngine;

  // Playable GTA-style Farmer (starts seated in Combine Harvester in front of golden wheat Field #1!)
  private farmerRig: FarmerRig;
  private farmerPose: FarmerPose;
  private remotePlayerActors = new Map<
    string,
    {
      group: THREE.Group;
      farmerRig: FarmerRig;
      sprite: THREE.Sprite;
      texture: THREE.CanvasTexture;
      labelKey: string;
      skinKey: string;
    }
  >();
  private inMultiplayerRoom = false;
  private remoteVehicleDrivers = new Map<string, { uid: string; name: string }>();
  private isMultiplayerGuest = false;
  private remoteNpcTrafficTargets = new Map<string, SyncedNpcActor>();
  private remoteNpcWorkerTargets = new Map<string, SyncedNpcActor>();
  private lastLodCamX = Number.NaN;
  private lastLodCamZ = Number.NaN;
  private lastLodLowEnd = false;
  private fleetObstaclesCache: { x: number; z: number; kind: VehicleKind }[] = [];
  private exhaustSmokeTexture: THREE.CanvasTexture | null = null;
  private exhaustPuffs: {
    sprite: THREE.Sprite;
    age: number;
    life: number;
    vx: number;
    vy: number;
    vz: number;
    active: boolean;
  }[] = [];
  private exhaustEmitTimer = 0;
  private playerMode: PlayerControlMode = 'driving';
  private enterExitTimer = 0;
  private enterStartX = 0;
  private enterStartZ = 0;
  private enterStartYaw = 0;
  private hijackDoorCloseTimer = 0;
  private craneInput = { yaw: 0, boom: 0, stick: 0 };
  private craneYaw = 0;
  private craneBoom = 0;
  private craneStick = 0;
  private craneActionTimer = 0;

  // Fixed shared headlight SpotLight pair (constant NUM_SPOT_LIGHTS = 2 -> ZERO shader recompilation lag on hijack!)
  private activeHeadlightSpots: [THREE.SpotLight, THREE.SpotLight];
  private activeHeadlightTargets: [THREE.Object3D, THREE.Object3D];

  // Pre-allocated NPC driver & GTA cab-ejection pools (zero runtime mesh/shader creation!)
  private npcDriverPool: FarmerRig[] = [];
  private ejectedNpcPool: FarmerRig[] = [];
  private ejectedNpcs: EjectedNpcActor[] = [];

  // Animated 3D interaction marker hovering beside nearest vehicle's left door
  private doorMarkerGroup: THREE.Group;
  private doorMarkerRing: THREE.Mesh;
  private doorMarkerChevron: THREE.Mesh;
  private doorMarkerRingMat: THREE.MeshBasicMaterial;
  private doorMarkerChevronMat: THREE.MeshBasicMaterial;
  private lastNearVehicleId: string | null = null;
  private lastNearVehicleMoving = false;

  // Player-owned vehicle fleet & detachable farm implements
  private fleet: FleetVehicle[] = [];
  private implements: WorldImplement[] = [];
  private activeVehicleId: VehicleId = 'combine_starter';
  private displayedSpeedKmh = 0;
  private deferredSaveTimer: number | null = null;
  private nextShopCounter = 1;
  private nextTrafficCounter = 1;
  private hijackedWorkerIds = new Set<string>();
  private pendingTrafficRespawns: {
    kind: VehicleKind;
    paintId: PaintPresetId;
    hex: string;
    route: TrafficRouteKind;
    delay: number;
  }[] = [];
  private pendingDelivery: { vehicleId: string; x: number; z: number; label: string } | null = null;

  // Multi-route AI Traffic (beltway loop + City outer/inner avenue loops + 6-lane tunnel expressway), City Pedestrians & Live NPC Field Workers
  private cityLoopTotalLen = 1200;
  private cityInnerLoopTotalLen = 700;
  private cityPedestrians!: CityPedestrianSystem;
  private plantedTrees: {
    id: string;
    x: number;
    z: number;
    growth: number; // 0..100
    watered: boolean;
    fertilized: boolean;
    group: THREE.Group;
    treeMesh: THREE.Group;
    soilMat: THREE.MeshStandardMaterial;
  }[] = [];
  private nextPlantedTreeCounter = 1;
  private traffic: TrafficActor[] = [];
  private fieldWorkers: NpcFieldWorker[] = [];
  private ownedFieldIds = new Set<string>(
    MAP_FIELDS.filter((f) => f.starterOwned).map((f) => f.id),
  );
  private highwayTotalLen = 100;
  private expresswayLaneLen = 100;

  // Game & camera state
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'thirdPerson';
  private timeOfDay: TimeOfDayId = 'day';
  private gameTimeHours = 9.5; // Continuous 24-hour clock (09:30 morning start)
  private timeScale = 1; // 0 = paused, 1 = normal (1 game hr per 45s), 5 = fast, 15 = turbo

  // True 360-degree 3rd-person orbit + True 1st-person character eye look offsets
  private camOrbitYaw = 0.0; // behind Combine facing North (yaw = PI -> behind = 0)
  private camOrbitPitch = 0.28;
  private camDistance = 10.8;
  private fpLookYaw = 0;
  private fpLookPitch = -0.05;
  private isDraggingCam = false;
  private activeCamPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private userDragCooldown = 0;
  private cameraSnapPending = true;
  private cameraShakeTrauma = 0;
  private readonly camCurLook = new THREE.Vector3();
  private baseCamFov = 48;
  private timeApplyCooldown = 0;

  // Missions, storage & progression (100 000 ₴ starting capital with starter machinery INCLUDED — NO free passive animal cash!)
  private money = INITIAL_STARTING_MONEY;
  private firstCapitalAwarded = true;
  private balesMadeCount = 0;
  private ownedAnimals = { cows: 5, sheep: 5, pigs: 5 };
  private livestockCare = {
    cowsMilkReady: 2,
    sheepMilkReady: 2,
    manureReady: 2,
    waterLevel: 70,
    feedLevel: 70,
  };
  private livestockCareTimer = 0;
  private seederCrop: CropKind = 'grain';
  private elevatorPrices: Record<string, Record<StorageCropKey, number>> = rollDynamicElevatorPrices(101);
  private priceTickTimer = 0;
  private completedMissions = 0;
  private missionIndex = 0;
  private missionStage: 'pickup' | 'deliver' = 'pickup';
  private farmStorage: FarmStorageInventory = { ...INITIAL_FARM_STORAGE };

  // 4-Track Multi-Branch Elevated Railway Grid with Switchable Junctions [Q] & Central 6-Lane Highway Shortcut!
  private playerTrainRig!: FreightTrainRig;
  private playerTrainEdgeId = 'E_E_N'; // starts right at East Railway Elevator heading toward J_EM switch!
  private playerTrainS = 438;
  private playerTrainDir: 1 | -1 = 1;
  private playerTrainTrackIdx = 1; // 0..3 -> RAIL_LANE_OFFSETS (4 parallel tracks!)
  private playerTrainLaneSmooth: number = RAIL_LANE_OFFSETS[1];
  private playerTrainSwitchPref: RailSwitchPref = 'straight';
  private playerTrainTrail: { edgeId: string; dir: 1 | -1 }[] = [
    { edgeId: 'E_N_E', dir: 1 },
    { edgeId: 'E_E_N', dir: 1 },
  ];
  private playerTrainX: number = RAIL_NETWORK_STATIONS[0].x;
  private playerTrainY = 12.6;
  private playerTrainZ: number = RAIL_NETWORK_STATIONS[0].z;
  private playerTrainYaw: number = RAIL_NETWORK_STATIONS[0].yaw;
  private playerTrainSpeed = 0;
  private playerTrainWheelSpin = 0;
  private playerTrainCargo = 0; // 0 = empty, 1 = loaded grain train!
  private playerTrainLoadedAt: string | null = null;
  private drivingTrain = false;
  private npcTrains: {
    rig: FreightTrainRig;
    edgeId: string;
    s: number;
    dir: 1 | -1;
    trackIdx: number;
    speed: number;
    wheelSpin: number;
    switchPref: RailSwitchPref;
    trail: { edgeId: string; dir: 1 | -1 }[];
  }[] = [];
  private lastEventBanner: string | null = null;
  private bannerTimer = 0;
  private elevatorCooldown = 0;
  private fieldWorkCooldown = 0;

  // Road-following GPS Navigator state (shown ONLY on the minimap/3x map when gpsEnabled === true!)
  private selectedElevatorId: string = ELEVATORS[2].id;
  private userPickedElevator = false;
  private gpsEnabled = false;
  private navRoutePoints: { x: number; z: number }[] = [];
  private navRouteDistM = 0;
  private navRouteCooldown = 0;

  // Input state
  private heldKeys = new Set<string>();
  private touchInput: DriveInputState = { throttle: 0, steer: 0, handbrake: false };

  // Loop & timing
  private elapsedSec = 0;
  private lastTime = performance.now();
  private hudSyncTimer = 0;
  private autoSaveTimer = 0;
  private frameId = 0;
  private disposed = false;

  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onMutedChange?: (muted: boolean) => void;
  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;

  constructor(
    container: HTMLElement,
    opts: {
      autostart: boolean;
      onHudUpdate: (snapshot: HudSnapshot) => void;
      onMutedChange?: (muted: boolean) => void;
      onContextLost?: () => void;
      onContextRestored?: () => void;
    },
  ) {
    this.container = container;
    this.onHudUpdate = opts.onHudUpdate;
    this.onMutedChange = opts.onMutedChange;
    this.onContextLostCb = opts.onContextLost;
    this.onContextRestoredCb = opts.onContextRestored;
    const isMobileQuery =
      typeof window !== 'undefined' && window.location.search.includes('mobile=1');
    const isNativeMobile =
      isMobileQuery ||
      (typeof navigator !== 'undefined' && navigator.userAgent.includes('MolodetskaFarmaApp'));
    this.isMobileDevice = isNativeMobile || detectMobileDevice();
    this.isSoftwareGl = this.isMobileDevice ? false : detectSoftwareWebGL();
    this.audio = new FarmAudioEngine();

    this.farmerPose = { ...INITIAL_FARMER_POSE };

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    const lightweightGl = this.isSoftwareGl || isNativeMobile || this.isMobileDevice;
    this.lowEndGl = lightweightGl;

    this.renderer = this.createWebGLRendererWithFallback(lightweightGl);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.isSoftwareGl
      ? THREE.NoToneMapping
      : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.isMobileDevice ? 1.16 : 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : this.isMobileDevice
          ? Math.min(window.devicePixelRatio || 1, 1.35)
          : Math.min(window.devicePixelRatio || 1, 1.5),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !lightweightGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('pagehide', this.handlePageHide);

    this.scene = new THREE.Scene();

    if (!this.isSoftwareGl) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this.envRT = pmrem.fromScene(roomEnv, 0.04);
        this.scene.environment = this.envRT.texture;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        this.envRT = null;
        this.scene.add(new THREE.AmbientLight(0xdce8f5, 0.65));
      }
    } else {
      this.scene.add(new THREE.AmbientLight(0xdce8f5, 0.65));
    }

    const aspect = width / height;
    const fov = aspect < 1 ? Math.min(76, 48 / Math.pow(aspect, 0.55)) : 48;
    this.baseCamFov = fov;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, this.isSoftwareGl ? 540 : 950);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(INITIAL_FARMER_POSE.x + 8, 5.2, INITIAL_FARMER_POSE.z + 10);

    const maxAniso = this.isSoftwareGl ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createNivaTextures(maxAniso);
    this.materials = createNivaMaterials(this.textures, this.isSoftwareGl);
    this.farmWorld = buildFarmWorld(this.scene, this.textures, lightweightGl);
    if (this.isSoftwareGl && this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.far = Math.min(this.scene.fog.far, 520);
    }

    // 1. Playable GTA Farmer + Shared Headlight SpotLights + Pre-compiled NPC Driver/Ejection Pools
    this.initExhaustSmokePool();
    this.farmerRig = buildFarmer(this.textures);
    this.scene.add(this.farmerRig.root);

    const spotL = new THREE.SpotLight(0xfff1d0, 0, 44, Math.PI / 4.6, 0.48, 1.35);
    const spotR = new THREE.SpotLight(0xfff1d0, 0, 44, Math.PI / 4.6, 0.48, 1.35);
    const targetL = new THREE.Object3D();
    const targetR = new THREE.Object3D();
    spotL.target = targetL;
    spotR.target = targetR;
    this.scene.add(spotL, spotR, targetL, targetR);
    this.activeHeadlightSpots = [spotL, spotR];
    this.activeHeadlightTargets = [targetL, targetR];

    const npcOutfits = [
      { shirtHex: 0x2563eb, overallsHex: 0x1e293b, hatHex: 0xd4af37, hairHex: 0x2b1d12, noHat: false },
      { shirtHex: 0x16a34a, overallsHex: 0x334155, hatHex: 0xc29b48, hairHex: 0x4a321f, noHat: true },
      { shirtHex: 0xd97706, overallsHex: 0x1f2937, hatHex: 0xe5c16c, hairHex: 0x1f1712, noHat: false },
      { shirtHex: 0x64748b, overallsHex: 0x27272a, hatHex: 0x94a3b8, hairHex: 0x5c3a21, noHat: true },
      { shirtHex: 0xb91c1c, overallsHex: 0x1e3a5f, hatHex: 0xdeb962, hairHex: 0x3b2314, noHat: false },
      { shirtHex: 0x0f766e, overallsHex: 0x292524, hatHex: 0xd6b46c, hairHex: 0x261a12, noHat: true },
    ];
    for (let i = 0; i < 12; i++) {
      const drv = buildFarmer(this.textures, npcOutfits[i % npcOutfits.length]);
      drv.root.position.set(0, -120, 0);
      this.scene.add(drv.root);
      this.npcDriverPool.push(drv);
    }
    for (let i = 0; i < 4; i++) {
      const ej = buildFarmer(this.textures, npcOutfits[(i + 1) % npcOutfits.length]);
      ej.root.position.set(0, -120, 0);
      this.scene.add(ej.root);
      this.ejectedNpcPool.push(ej);
      this.ejectedNpcs.push({
        rig: ej,
        active: false,
        timer: 0,
        fallDuration: 1.25,
        fleeDuration: 5.2,
        startX: 0,
        startY: 0,
        startZ: 0,
        landX: 0,
        landZ: 0,
        x: 0,
        z: 0,
        yaw: 0,
        fleeYaw: 0,
        walkDist: 0,
      });
    }

    // 1b. Animated 3D Door Entry Marker
    this.doorMarkerGroup = new THREE.Group();
    this.doorMarkerGroup.visible = false;
    this.doorMarkerRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringGeo = new THREE.RingGeometry(0.58, 0.80, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.doorMarkerRing = new THREE.Mesh(ringGeo, this.doorMarkerRingMat);
    this.doorMarkerRing.position.y = 0.06;

    this.doorMarkerChevronMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.94,
    });
    this.doorMarkerChevron = new THREE.Mesh(
      new THREE.ConeGeometry(0.27, 0.48, 4),
      this.doorMarkerChevronMat,
    );
    this.doorMarkerChevron.rotation.x = Math.PI;
    this.doorMarkerChevron.position.y = 2.15;
    this.doorMarkerGroup.add(this.doorMarkerRing, this.doorMarkerChevron);
    this.scene.add(this.doorMarkerGroup);

    // 2. Starter Fleet (Niva, ZIL-130, KAMAZ-53215, T-25A) & Starter Implements (2PTS-4, SZ-3.6, Kuhn Plow)
    this.spawnStarterVehiclesAndImplements();
    this.loadSavedGameState();

    // 3. Multi-route AI Traffic (Loop + City Outer/Inner + N↔S Tunnel Expressway), City Pedestrians, Live NPC Field Workers & 4-Track Trains!
    this.cityPedestrians = buildCityPedestrians();
    this.scene.add(this.cityPedestrians.group);
    this.spawnHighwayTraffic();
    this.spawnNpcFieldWorkers();
    this.spawnRailwayTrains();

    // 4. Initial visual & transform sync
    this.timeOfDay = this.farmWorld.applyTimeHours(this.gameTimeHours, this.scene, this.renderer);
    this.syncVehicleVisuals();
    this.syncAllTransforms();
    this.updateRoadGpsRoute(0, true);

    if (opts.autostart) {
      this.setPhase('playing');
    } else {
      this.setPhase('title');
    }

    for (const ej of this.ejectedNpcPool) {
      ej.root.visible = false;
    }
    this.syncNpcDrivers();

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    dom.addEventListener('contextmenu', this.handleContextMenu);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.stepCamera(0.016);
    this.farmWorld.updateDynamicWorldLod(
      this.camera.position.x,
      this.camera.position.z,
      this.lowEndGl,
    );
    if (this.lowEndGl) {
      optimizeSceneForMobileGpu(this.scene);
    }
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
    this.scheduleNextFrame();

    try {
      (
        window as unknown as {
          MolodetskaNative?: { notifySceneReady?: () => void };
        }
      ).MolodetskaNative?.notifySceneReady?.();
    } catch {
      // Running in normal browser
    }

    // Warm GLB template cache in the background; on mobile only preload the 6 essential
    // starter assets at boot while other traffic/shop GLBs stream smoothly on demand.
    window.setTimeout(
      () => {
        try {
          const maybePromise: unknown = startGlbPreload({
            gapMs: this.lowEndGl ? 240 : 120,
            essentialOnly: true,
          });
          if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
            (maybePromise as Promise<unknown>).catch((err) => {
              console.warn('[FarmSceneManager] GLB preload error:', err);
            });
          }
        } catch (err) {
          console.warn('[FarmSceneManager] GLB preload failed:', err);
        }
      },
      this.lowEndGl ? 900 : 400,
    );
  }

  private resolveAdditionalPaintHex(kind: VehicleKind, paintId: PaintPresetId): string {
    if (
      (kind === 'johnDeere' || kind === 'forestry_harvester' || kind === 'forestry_forwarder') &&
      paintId === 'taiga'
    ) {
      return '#1fa338';
    }
    if (kind === 'combine' && paintId === 'taiga') return '#1d8a32';
    if (kind === 'fendt942' && paintId === 'taiga') return '#4ea72e';
    if (kind === 'case380' && paintId === 'cherry') return '#c41e1a';
    if (kind === 'combine_claas' && paintId === 'taiga') return '#72b82e';
    if (kind === 'combine_nh' && paintId === 'ochre') return '#f5b818';
    if (kind === 'mtz82' && paintId === 'cobalt') return '#38a8f0';
    if (kind === 't150k' && paintId === 'cobalt') return '#1c6ab5';
    if (kind === 'bogdan_a092' && paintId === 'ochre') return '#f4be16';
    if (kind === 'k700' && paintId === 'ochre') return '#ffffff';
    if (kind === 'laz_695' && paintId === 'alpine') return '#ffffff';
    if (kind === 'man' && paintId === 'taiga') return '#1e6e58';
    if (kind === 'uaz452' && paintId === 'taiga') return '#455f47';
    if (kind === 'luaz_969' && paintId === 'taiga') return '#556b45';
    return getPaintPreset(paintId).hex;
  }

  private buildVehicleRig(
    kind: VehicleKind,
    paintId: PaintPresetId,
    _includeSpots = false,
  ): {
    nivaRig?: NivaVehicleRig;
    zilRig?: Zil130Rig;
    kamazRig?: KamazRig;
    t25Rig?: TractorT25Rig;
    additionalRig?: AdditionalVehicleRig;
  } {
    // Always pass includeHeadlightSpots: false so NUM_SPOT_LIGHTS in scene stays strictly constant (= 2),
    // completely preventing multi-second WebGL shader recompilations when boarding NPC vehicles!
    const presetHex = getPaintPreset(paintId).hex;
    if (kind === 'niva') {
      const nivaRig = buildNivaVehicle(this.materials, this.textures, {
        paintId,
        includeHeadlightSpots: false,
      });
      this.scene.add(nivaRig.root);
      return { nivaRig };
    }
    if (kind === 'zil130' || kind === 'zil130_tanker') {
      const cabHex = paintId === 'cobalt' ? ZIL_DEFAULT_COLORS.cabBlue : presetHex;
      const zilRig = buildZil130(this.materials, {
        cabHex,
        includeHeadlightSpots: false,
        variant: kind === 'zil130_tanker' ? 'tanker' : 'tipper',
      });
      this.scene.add(zilRig.root);
      return { zilRig };
    }
    if (kind === 'kamaz') {
      const cabHex = paintId === 'ochre' ? KAMAZ_DEFAULT_COLORS.cabOrange : presetHex;
      const kamazRig = buildKamaz(this.materials, {
        cabHex,
        includeHeadlightSpots: false,
      });
      this.scene.add(kamazRig.root);
      return { kamazRig };
    }
    if (kind === 't25') {
      const tHex = paintId === 'cherry' ? '#D1421F' : presetHex;
      const t25Rig = buildTractorT25(this.materials, { paintHex: tHex, includeHeadlightSpots: false });
      this.scene.add(t25Rig.root);
      return { t25Rig };
    }
    const additionalRig = buildAdditionalVehicle(kind, presetHex, {
      includeHeadlightSpots: false,
    });
    this.scene.add(additionalRig.root);
    return { additionalRig };
  }

  private spawnStarterVehiclesAndImplements() {
    const addStarterVehicle = (
      id: string,
      kind: VehicleKind,
      name: string,
      pose: VehiclePose,
      appearance: VehicleAppearance,
    ) => {
      const rigs = this.buildVehicleRig(kind, appearance.paintId, true);
      this.fleet.push({
        id,
        kind,
        name,
        pose: { ...pose },
        appearance: { ...appearance },
        anim: { leftDoor: 0, rightDoor: 0, hood: 0, rear: 0 },
        cargo: 'none',
        fuel: 100,
        dirt: 0,
        atDealership: false,
        isRented: false,
        attachedImplementId: null,
        ...rigs,
      });
    };

    // Exact Opening Scene Layout:
    // 1) Combine Harvester at South edge of Field #1 (field_home_crop) — Player starts seated right inside!
    addStarterVehicle(
      'combine_starter',
      'combine',
      'Комбайн John Deere S780',
      INITIAL_VEHICLE_POSES.combine,
      INITIAL_VEHICLE_APPEARANCE.combine,
    );
    // 2) Tractor #1 (Т-25А) at OPPOSITE (North) edge of Field #1 with Green 2PTS-4 Trailer ALREADY HITCHED!
    addStarterVehicle(
      't25_starter',
      't25',
      'Трактор Т-25А',
      INITIAL_VEHICLE_POSES.t25,
      INITIAL_VEHICLE_APPEARANCE.t25,
    );
    // 3) Tractor #2 (ХТЗ Т-150К, articulated) parked right beside Silage Grass Field #3 (grass_home)!
    addStarterVehicle(
      't150k_starter',
      't150k',
      'Трактор ХТЗ Т-150К',
      INITIAL_VEHICLE_POSES.t150k,
      INITIAL_VEHICLE_APPEARANCE.t150k,
    );
    // 4) Lada Niva 2121 at the end of Field #2 (field_south_1) next to Plow, Cultivator & Seeder!
    addStarterVehicle(
      'niva_starter',
      'niva',
      'Lada Niva 2121',
      INITIAL_VEHICLE_POSES.niva,
      INITIAL_VEHICLE_APPEARANCE.niva,
    );

    // Starter Implement 1: Green 2PTS-4 Dump Trailer ALREADY HITCHED to Tractor T-25A!
    const trailerRig = buildTrailer2Pts4(this.materials, { paintHex: '#2f6e34' });
    this.scene.add(trailerRig.root);
    this.implements.push({
      id: 'imp_trailer_starter',
      kind: 'trailer_2pts4',
      name: 'Причіп 2ПТС-4',
      paintId: 'taiga',
      x: INITIAL_IMPLEMENT_POSES.trailer_2pts4.x,
      z: INITIAL_IMPLEMENT_POSES.trailer_2pts4.z,
      yaw: INITIAL_IMPLEMENT_POSES.trailer_2pts4.yaw,
      wheelSpinRad: 0,
      cargo: 'none',
      dumpOpen: false,
      seederLowered: false,
      seederLidOpen: false,
      animDump: 0,
      animLid: 0,
      animDrop: 0,
      isRented: false,
      trailerRig,
    });
    const t25Starter = this.fleet.find((v) => v.id === 't25_starter');
    if (t25Starter) {
      t25Starter.attachedImplementId = 'imp_trailer_starter';
    }

    // Starter Implements at the end of Field #2 (field_south_1) beside Lada Niva: Plow, Cultivator & Seeder!
    const plowRig = buildTillageImplement('plow_5furrow', '#dd3b14');
    this.scene.add(plowRig.root);
    this.implements.push({
      id: 'imp_plow_starter',
      kind: 'plow_5furrow',
      name: 'Плуг оборотний Kuhn',
      paintId: 'cherry',
      x: INITIAL_IMPLEMENT_POSES.plow_5furrow.x,
      z: INITIAL_IMPLEMENT_POSES.plow_5furrow.z,
      yaw: INITIAL_IMPLEMENT_POSES.plow_5furrow.yaw,
      wheelSpinRad: 0,
      cargo: 'none',
      dumpOpen: false,
      seederLowered: false,
      seederLidOpen: false,
      animDump: 0,
      animLid: 0,
      animDrop: 0,
      isRented: false,
      tillageRig: plowRig,
    });

    const cultRig = buildTillageImplement('cultivator_kps4', '#cf261e');
    this.scene.add(cultRig.root);
    this.implements.push({
      id: 'imp_cultivator_starter',
      kind: 'cultivator_kps4',
      name: 'Культиватор КПС-4',
      paintId: 'cherry',
      x: INITIAL_IMPLEMENT_POSES.cultivator_kps4.x,
      z: INITIAL_IMPLEMENT_POSES.cultivator_kps4.z,
      yaw: INITIAL_IMPLEMENT_POSES.cultivator_kps4.yaw,
      wheelSpinRad: 0,
      cargo: 'none',
      dumpOpen: false,
      seederLowered: false,
      seederLidOpen: false,
      animDump: 0,
      animLid: 0,
      animDrop: 0,
      isRented: false,
      tillageRig: cultRig,
    });

    const seederRig = buildSeederSz36(this.materials, { paintHex: '#6B4423' });
    this.scene.add(seederRig.root);
    this.implements.push({
      id: 'imp_seeder_starter',
      kind: 'seeder_sz36',
      name: 'Сівалка СЗ-3.6',
      paintId: 'ochre',
      x: INITIAL_IMPLEMENT_POSES.seeder_sz36.x,
      z: INITIAL_IMPLEMENT_POSES.seeder_sz36.z,
      yaw: INITIAL_IMPLEMENT_POSES.seeder_sz36.yaw,
      wheelSpinRad: 0,
      cargo: 'none',
      dumpOpen: false,
      seederLowered: false,
      seederLidOpen: false,
      animDump: 0,
      animLid: 0,
      animDrop: 0,
      isRented: false,
      seederRig,
    });
  }

  private getRouteLength(route: TrafficRouteKind): number {
    if (route === 'loop') return this.highwayTotalLen;
    if (route === 'city_loop') return this.cityLoopTotalLen;
    if (route === 'city_inner') return this.cityInnerLoopTotalLen;
    return this.expresswayLaneLen;
  }

  private sampleTrafficRoute(route: TrafficRouteKind, dist: number, direction: 1 | -1 = 1) {
    if (route === 'loop') {
      const lp = sampleHighwayLoop(HIGHWAY_LOOP_WAYPOINTS, dist);
      const yaw = direction === -1 ? lp.yaw + Math.PI : lp.yaw;
      const laneOffset = 2.35;
      return {
        ...lp,
        x: lp.x - Math.cos(yaw) * laneOffset,
        z: lp.z + Math.sin(yaw) * laneOffset,
        yaw,
        finished: false,
      };
    }
    if (route === 'city_loop') {
      const lp = sampleHighwayLoop(CITY_TRAFFIC_LOOP, dist);
      const yaw = direction === -1 ? lp.yaw + Math.PI : lp.yaw;
      const laneOffset = 2.35;
      return {
        ...lp,
        x: lp.x - Math.cos(yaw) * laneOffset,
        z: lp.z + Math.sin(yaw) * laneOffset,
        yaw,
        finished: false,
      };
    }
    if (route === 'city_inner') {
      const lp = sampleHighwayLoop(CITY_INNER_LOOP, dist);
      const yaw = direction === -1 ? lp.yaw + Math.PI : lp.yaw;
      const laneOffset = 2.35;
      return {
        ...lp,
        x: lp.x - Math.cos(yaw) * laneOffset,
        z: lp.z + Math.sin(yaw) * laneOffset,
        yaw,
        finished: false,
      };
    }
    const lane = EXPRESSWAY_LANES.find((l) => l.id === route) ?? EXPRESSWAY_LANES[0];
    return sampleLinearRoute(lane.points, dist);
  }

  private spawnTrafficActorAt(
    spec: { kind: VehicleKind; paintId: PaintPresetId; hex: string },
    route: TrafficRouteKind,
    distMeters: number,
    direction: 1 | -1 = 1,
  ) {
    const rLen = this.getRouteLength(route);
    let safeDist = ((distMeters % rLen) + rLen) % rLen;
    let sample = this.sampleTrafficRoute(route, safeDist, direction);
    for (let attempt = 0; attempt < 6; attempt++) {
      const tooClose =
        this.traffic.some((t) => Math.hypot(t.x - sample.x, t.z - sample.z) < 28) ||
        this.fleet.some((f) => Math.hypot(f.pose.x - sample.x, f.pose.z - sample.z) < 22);
      if (!tooClose) break;
      safeDist = (safeDist + 48) % rLen;
      sample = this.sampleTrafficRoute(route, safeDist, direction);
    }

    const id = `traffic_${this.nextTrafficCounter++}`;
    const hydrateNow = false;
    const rigs = hydrateNow ? this.buildVehicleRig(spec.kind, spec.paintId, false) : {};
    // Disable expensive real-time shadow casting on ambient AI traffic (keeps shadows crisp on player & buildings while saving 4000+ shadow draw calls!)
    const trafficRoot =
      rigs.nivaRig?.root ??
      rigs.zilRig?.root ??
      rigs.kamazRig?.root ??
      rigs.t25Rig?.root ??
      rigs.additionalRig?.root;
    if (trafficRoot) {
      trafficRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = false;
      });
    }
    const labelMap: Record<VehicleKind, string> = {
      niva: 'Lada Niva 2121 (Траса)',
      uaz452: 'УАЗ-452 «Буханка» (Траса)',
      zil130: 'ЗІЛ-130 (Траса)',
      kamaz: 'КамАЗ-53215 (Траса)',
      t25: 'Трактор Т-25А (Траса)',
      mtz82: 'МТЗ-82 «Беларус» (Траса)',
      yumz6: 'Трактор ЮМЗ-6АКЛ (Траса)',
      t150k: 'ХТЗ Т-150К (Траса)',
      k700: 'К-700 «Кіровець» (Траса)',
      johnDeere: 'John Deere 8R (Траса)',
      fendt942: 'Fendt 942 Vario (Траса)',
      case380: 'Case IH Magnum 380 (Траса)',
      man: 'MAN TGX + Напівпричіп (Траса)',
      combine: 'Комбайн John Deere (Траса)',
      combine_claas: 'Комбайн Claas Lexion (Траса)',
      combine_nh: 'Комбайн New Holland (Траса)',
      forestry_harvester: 'Харвестер John Deere 1270G (Ліс)',
      forestry_forwarder: 'Форвардер Vimek 606 (Ліс)',
      bogdan_a092: route === 'city_loop' ? 'Автобус Богдан А092 (Місто)' : 'Автобус Богдан А092 (Траса)',
      laz_695: route === 'city_loop' ? 'ЛАЗ-695Н «Львівський» (Місто)' : 'ЛАЗ-695Н (Траса)',
      paz_3205: route === 'city_loop' ? 'ПАЗ-3205 «Пазік» (Місто)' : 'ПАЗ-3205 (Траса)',
      vaz_2101: route === 'city_loop' ? 'ВАЗ-2101 «Копійка» (Місто)' : 'ВАЗ-2101 «Копійка» (Траса)',
      vaz_2103: route === 'city_loop' ? 'ВАЗ-2103 «Трійка» (Місто)' : 'ВАЗ-2103 (Траса)',
      vaz_2104: route === 'city_loop' ? 'ВАЗ-2104 Універсал (Місто)' : 'ВАЗ-2104 (Траса)',
      vaz_2105: route === 'city_loop' ? 'ВАЗ-2105 «Пʼятірка» (Місто)' : 'ВАЗ-2105 (Траса)',
      vaz_2106: route === 'city_loop' ? 'ВАЗ-2106 «Шістка» (Місто)' : 'ВАЗ-2106 (Траса)',
      vaz_2107: route === 'city_loop' ? 'ВАЗ-2107 «Сімка» (Місто)' : 'ВАЗ-2107 (Траса)',
      vis_2345: route === 'city_loop' ? 'ВІС-2345 Фургон (Місто)' : 'ВІС-2345 (Траса)',
      luaz_969: route === 'city_loop' ? 'УАЗ-469 (Місто)' : 'УАЗ-469 (Траса)',
      kraz_255: route === 'city_loop' ? 'КрАЗ-255Б «Лаптьожник» (Місто)' : 'КрАЗ-255Б (Траса)',
      gaz_66: route === 'city_loop' ? 'ГАЗ-66 «Шишига» (Місто)' : 'ГАЗ-66 (Траса)',
      gaz_66_kung: 'ГАЗ-66 «Шишига» КУНГ (Місто)',
      gaz_66_open: 'ГАЗ-66 «Шишига» Бортова (Місто)',
      gaz_52: 'ГАЗ-52 (Біло-синій) (Місто)',
      ural_tractor: 'Урал-44202 Тягач (Хлібозавод)',
      ural_tipper: 'Урал-4320 Самоскид',
      zil131_tractor: 'ЗІЛ-131В Тягач (Зерновоз)',
      kamaz_tractor: 'КамАЗ-5410 Тягач (Хлібозавод)',
      zil131_tanker: 'ЗІЛ-131 Бензовоз (Місто)',
      zil130_tanker: 'ЗІЛ-130 Водовоз (Місто)',
      maz_500: 'МАЗ-500А Бортовий (Місто)',
      maz_503: 'МАЗ-503А Самоскид (Місто)',
      maz_504: 'МАЗ-504В Тягач (Хлібозавод)',
    };
    // Outer lanes travel at heavy/utility speed, inner passing lanes travel briskly
    const speedBase: Record<VehicleKind, number> = {
      niva: 15.5,
      uaz452: 13.8,
      zil130: 11.2,
      kamaz: 13.0,
      t25: 7.8,
      mtz82: 8.6,
      yumz6: 8.2,
      t150k: 8.2,
      k700: 8.0,
      johnDeere: 9.2,
      fendt942: 10.4,
      case380: 9.8,
      man: 13.2,
      combine: 5.4,
      combine_claas: 6.2,
      combine_nh: 5.8,
      forestry_harvester: 5.6,
      forestry_forwarder: 6.8,
      bogdan_a092: route === 'city_loop' ? 9.8 : 12.6,
      laz_695: route === 'city_loop' ? 8.9 : 11.6,
      paz_3205: route === 'city_loop' ? 9.8 : 12.5,
      vaz_2101: route === 'city_loop' ? 11.9 : 16.2,
      vaz_2103: route === 'city_loop' ? 12.2 : 16.5,
      vaz_2104: route === 'city_loop' ? 11.7 : 15.8,
      vaz_2105: route === 'city_loop' ? 12.0 : 16.2,
      vaz_2106: route === 'city_loop' ? 12.4 : 16.7,
      vaz_2107: route === 'city_loop' ? 12.5 : 16.9,
      vis_2345: route === 'city_loop' ? 10.6 : 14.2,
      luaz_969: route === 'city_loop' ? 9.4 : 12.4,
      kraz_255: route === 'city_loop' ? 8.8 : 11.8,
      gaz_66: route === 'city_loop' ? 9.4 : 12.6,
      gaz_66_kung: 9.2,
      gaz_66_open: 9.8,
      gaz_52: 9.6,
      ural_tractor: 10.2,
      ural_tipper: 10.0,
      zil131_tractor: 9.8,
      kamaz_tractor: 11.2,
      zil131_tanker: 9.4,
      zil130_tanker: 10.0,
      maz_500: 10.4,
      maz_503: 9.8,
      maz_504: 11.4,
    };
    const laneBonus = route.endsWith('_2') ? 2.4 : route.endsWith('_1') ? 1.0 : 0;

    // Attach a live 3-axle Wielton Grain Semi-Trailer to every highway NPC MAN TGX!
    // Semi-tractors (MAN TGX, Ural-44202, ZIL-131V, KAMAZ-5410) haul loaded grain semi-trailers to/from the City Bread Factory!
    let attachedSemiTrailer: TrafficActor['attachedSemiTrailer'];
    if (hydrateNow && isSemiTractorKind(spec.kind)) {
      const semiColors = ['#e2e6ec', '#dbe4ee', '#d6c7a1'];
      const semiRig = buildSemiTrailerGrain(semiColors[this.nextTrafficCounter % semiColors.length]);
      semiRig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = false;
      });
      if (this.lowEndGl) optimizeSceneForMobileGpu(semiRig.root);
      const cargo: CargoType = this.nextTrafficCounter % 2 === 0 ? 'grain' : 'sunflower';
      semiRig.setCargo(cargo);
      semiRig.setHitched(true);
      this.scene.add(semiRig.root);
      const aiHitchZ =
        spec.kind === 'ural_tractor'
          ? -2.52
          : spec.kind === 'zil131_tractor'
            ? -2.32
            : spec.kind === 'kamaz_tractor' || spec.kind === 'maz_504'
              ? -1.96
              : -1.82;
      const sx = sample.x + Math.sin(sample.yaw) * aiHitchZ;
      const sz = sample.z + Math.cos(sample.yaw) * aiHitchZ;
      attachedSemiTrailer = {
        rig: semiRig,
        x: sx,
        z: sz,
        yaw: sample.yaw,
        wheelSpinRad: 0,
        cargo,
      };
    }

    this.traffic.push({
      id,
      name: labelMap[spec.kind],
      paintId: spec.paintId,
      kind: spec.kind,
      colorHex: spec.hex,
      route,
      direction,
      distMeters: safeDist,
      baseSpeedMs: speedBase[spec.kind] + laneBonus,
      speedMs: speedBase[spec.kind] + laneBonus,
      wheelSpinRad: 0,
      respawnCooldown: 0,
      x: sample.x,
      z: sample.z,
      yaw: sample.yaw,
      rigHydrated: hydrateNow,
      ...rigs,
      attachedSemiTrailer,
    });
  }

  private hydrateTrafficActorRig(t: TrafficActor): void {
    if (t.rigHydrated) return;
    t.rigHydrated = true;
    const rigs = this.buildVehicleRig(t.kind, t.paintId, false);
    const root =
      rigs.nivaRig?.root ??
      rigs.zilRig?.root ??
      rigs.kamazRig?.root ??
      rigs.t25Rig?.root ??
      rigs.additionalRig?.root;
    if (root) {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = false;
      });
      if (this.lowEndGl) optimizeSceneForMobileGpu(root);
    }
    t.nivaRig = rigs.nivaRig;
    t.zilRig = rigs.zilRig;
    t.kamazRig = rigs.kamazRig;
    t.t25Rig = rigs.t25Rig;
    t.additionalRig = rigs.additionalRig;

    if (isSemiTractorKind(t.kind) && !t.attachedSemiTrailer) {
      const semiColors = ['#e2e6ec', '#dbe4ee', '#d6c7a1'];
      const hash = t.id.length + Math.abs(Math.round(t.distMeters));
      const semiRig = buildSemiTrailerGrain(semiColors[hash % semiColors.length]);
      semiRig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = false;
      });
      if (this.lowEndGl) optimizeSceneForMobileGpu(semiRig.root);
      const cargo: CargoType = hash % 2 === 0 ? 'grain' : 'sunflower';
      semiRig.setCargo(cargo);
      semiRig.setHitched(true);
      this.scene.add(semiRig.root);
      const aiHitchZ =
        t.kind === 'ural_tractor'
          ? -2.52
          : t.kind === 'zil131_tractor'
            ? -2.32
            : t.kind === 'kamaz_tractor' || t.kind === 'maz_504'
              ? -1.96
              : -1.82;
      t.attachedSemiTrailer = {
        rig: semiRig,
        x: t.x + Math.sin(t.yaw) * aiHitchZ,
        z: t.z + Math.cos(t.yaw) * aiHitchZ,
        yaw: t.yaw,
        wheelSpinRad: 0,
        cargo,
      };
    }
  }

  private hydrateFieldWorkerRig(w: NpcFieldWorker): void {
    if (w.rigHydrated) return;
    w.rigHydrated = true;
    const rigs = this.buildVehicleRig(w.kind, w.paintId, false);
    if (isCombineKind(w.kind) && rigs.additionalRig?.hopperGrainMesh) {
      rigs.additionalRig.hopperGrainMesh.visible = true;
    }
    w.t25Rig = rigs.t25Rig;
    w.additionalRig = rigs.additionalRig;
    if (this.lowEndGl) {
      const wRoot = rigs.t25Rig?.root ?? rigs.additionalRig?.root;
      if (wRoot) optimizeSceneForMobileGpu(wRoot);
    }
    if (w.implementSpec && !w.attachedImplement) {
      const impSpec = w.implementSpec;
      const impRigs = this.buildImplementRigByKind(impSpec.kind, impSpec.paintId, impSpec.hex);
      impRigs.seederRig?.setDropProgress(1);
      impRigs.tillageRig?.setDropProgress(1);
      impRigs.balerRig?.setDropProgress(1);
      impRigs.headerRig?.setDropProgress(1);
      impRigs.specialtyRig?.setDropProgress?.(1);
      if (impSpec.kind === 'baler_square_wheat') {
        impRigs.balerRig?.setCargo('straw_bales');
      } else if (impSpec.kind === 'baler_round_silage') {
        impRigs.balerRig?.setCargo('silage');
      } else if (impSpec.kind === 'bale_collector_square') {
        impRigs.specialtyRig?.setCargo?.('straw_bales');
      } else if (impSpec.kind === 'bale_collector_round') {
        impRigs.specialtyRig?.setCargo?.('silage');
      } else if (impSpec.kind === 'tanker_manure') {
        impRigs.tankerRig?.setCargo('manure');
      }
      const offsetZ = isHeaderImplement(impSpec.kind) ? 2.65 : -2.6;
      w.attachedImplement = {
        kind: impSpec.kind,
        name: impSpec.name,
        paintId: impSpec.paintId,
        x: w.x + Math.sin(w.yaw) * offsetZ,
        z: w.z + Math.cos(w.yaw) * offsetZ,
        yaw: w.yaw,
        wheelSpinRad: w.wheelSpinRad,
        ...impRigs,
      };
    }
  }

  private spawnHighwayTraffic() {
    // Keep ~40% of ambient traffic on mobile for silky FPS & low RAM while keeping both lanes lively.
    const keepTrafficIdx = (idx: number) => (this.lowEndGl ? idx % 5 < 2 : true);
    this.highwayTotalLen = sampleHighwayLoop(HIGHWAY_LOOP_WAYPOINTS, 0).totalLength;
    this.cityLoopTotalLen = sampleHighwayLoop(CITY_TRAFFIC_LOOP, 0).totalLength;
    this.cityInnerLoopTotalLen = sampleHighwayLoop(CITY_INNER_LOOP, 0).totalLength;
    this.expresswayLaneLen = sampleLinearRoute(EXPRESSWAY_LANES[0].points, 0).totalLength;

    // 15 Ukrainian City Outer-Boulevard NPC vehicles (including Ural/KAMAZ/ZIL-131 Bread Factory Semi-Tractors & Tankers!)
    const citySpecs: { kind: VehicleKind; paintId: PaintPresetId; hex: string }[] = [
      { kind: 'bogdan_a092', paintId: 'ochre', hex: '#f4be16' },
      { kind: 'ural_tractor', paintId: 'taiga', hex: '#4a5d3f' },
      { kind: 'ural_tipper', paintId: 'taiga', hex: '#4a5d3f' },
      { kind: 'vaz_2104', paintId: 'cherry', hex: '#9E1F19' },
      { kind: 'zil131_tanker', paintId: 'ochre', hex: '#ea580c' },
      { kind: 'bogdan_a092', paintId: 'ochre', hex: '#ffd014' },
      { kind: 'kamaz_tractor', paintId: 'cherry', hex: '#c93822' },
      { kind: 'vaz_2103', paintId: 'cobalt', hex: '#254C78' },
      { kind: 'vaz_2104', paintId: 'cherry', hex: '#9E1F19' },
      { kind: 'vaz_2106', paintId: 'ochre', hex: '#D1932C' },
      { kind: 'zil130_tanker', paintId: 'cobalt', hex: '#2b7bb9' },
      { kind: 'bogdan_a092', paintId: 'ochre', hex: '#f4be16' },
      { kind: 'vaz_2107', paintId: 'alpine', hex: '#E6E4DA' },
      { kind: 'zil131_tractor', paintId: 'taiga', hex: '#45593c' },
      { kind: 'vis_2345', paintId: 'cobalt', hex: '#2d62a3' },
      { kind: 'luaz_969', paintId: 'taiga', hex: '#556b45' },
      { kind: 'laz_695', paintId: 'alpine', hex: '#eef0f2' },
      { kind: 'kraz_255', paintId: 'taiga', hex: '#46583b' },
      { kind: 'paz_3205', paintId: 'alpine', hex: '#f3f5f7' },
      { kind: 'laz_695', paintId: 'cherry', hex: '#c83e32' },
      { kind: 'paz_3205', paintId: 'cobalt', hex: '#3b82c4' },
      { kind: 'gaz_66_kung', paintId: 'cobalt', hex: '#2c5c8a' },
      { kind: 'gaz_52', paintId: 'cobalt', hex: '#2d82c4' },
      { kind: 'gaz_66_open', paintId: 'cobalt', hex: '#2563a8' },
      { kind: 'maz_500', paintId: 'cobalt', hex: '#3674a8' },
      { kind: 'maz_503', paintId: 'safari', hex: '#c8b482' },
      { kind: 'maz_504', paintId: 'taiga', hex: '#4e6346' },
      { kind: 'gaz_66', paintId: 'taiga', hex: '#4c5f41' },
    ];
    citySpecs.forEach((spec, idx) => {
      if (!keepTrafficIdx(idx)) return;
      this.spawnTrafficActorAt(
        spec,
        'city_loop',
        (idx / citySpecs.length) * this.cityLoopTotalLen,
        idx % 2 === 0 ? 1 : -1,
      );
    });

    // Inner-City Avenue, Dump Trucks ("Самоскиди") & Central Park NPC vehicles (stopping at Bus Stops!)
    const cityInnerSpecs: { kind: VehicleKind; paintId: PaintPresetId; hex: string }[] = [
      { kind: 'bogdan_a092', paintId: 'ochre', hex: '#ffd014' },
      { kind: 'maz_503', paintId: 'safari', hex: '#c8b482' },
      { kind: 'vaz_2104', paintId: 'alpine', hex: '#E6E4DA' },
      { kind: 'kamaz', paintId: 'ochre', hex: KAMAZ_DEFAULT_COLORS.cabOrange },
      { kind: 'bogdan_a092', paintId: 'ochre', hex: '#f4be16' },
      { kind: 'zil130', paintId: 'cobalt', hex: '#2b7bb9' },
      { kind: 'vaz_2103', paintId: 'cherry', hex: '#9E1F19' },
      { kind: 'vaz_2105', paintId: 'safari', hex: '#C4B38E' },
      { kind: 'vaz_2107', paintId: 'cobalt', hex: '#254C78' },
      { kind: 'vaz_2101', paintId: 'alpine', hex: '#E6E4DA' },
      { kind: 'bogdan_a092', paintId: 'ochre', hex: '#f4be16' },
      { kind: 'laz_695', paintId: 'alpine', hex: '#eef0f2' },
      { kind: 'paz_3205', paintId: 'alpine', hex: '#f3f5f7' },
      { kind: 'paz_3205', paintId: 'safari', hex: '#e8e4d8' },
      { kind: 'luaz_969', paintId: 'safari', hex: '#C4B38E' },
      { kind: 'ural_tractor', paintId: 'taiga', hex: '#4a5d3f' },
      { kind: 'ural_tipper', paintId: 'taiga', hex: '#4a5d3f' },
      { kind: 'kraz_255', paintId: 'taiga', hex: '#46583b' },
      { kind: 'zil130_tanker', paintId: 'cobalt', hex: '#2b7bb9' },
      { kind: 'gaz_66', paintId: 'taiga', hex: '#4c5f41' },
      { kind: 'gaz_52', paintId: 'cobalt', hex: '#2d82c4' },
    ];
    cityInnerSpecs.forEach((spec, idx) => {
      if (!keepTrafficIdx(idx)) return;
      this.spawnTrafficActorAt(
        spec,
        'city_inner',
        (idx / cityInnerSpecs.length) * this.cityInnerLoopTotalLen,
        idx % 2 === 0 ? 1 : -1,
      );
    });

    // 7 Loop Beltway vehicles (including MAN TGX + Semi-Trailer, UAZ-452, KAMAZ, ZIL-130, MTZ-82)
    const loopSpecs: { kind: VehicleKind; paintId: PaintPresetId; hex: string }[] = [
      { kind: 'zil130_tanker', paintId: 'cobalt', hex: '#2b7bb9' },
      { kind: 'man', paintId: 'taiga', hex: '#1e6e58' },
      { kind: 'uaz452', paintId: 'taiga', hex: '#455f47' },
      { kind: 'kamaz', paintId: 'ochre', hex: KAMAZ_DEFAULT_COLORS.cabOrange },
      { kind: 'zil130', paintId: 'cherry', hex: '#9E1F19' },
      { kind: 'mtz82', paintId: 'cobalt', hex: '#1c6ab5' },
      { kind: 'niva', paintId: 'ochre', hex: '#D1932C' },
      { kind: 'vaz_2106', paintId: 'cherry', hex: '#9E1F19' },
      { kind: 'vaz_2104', paintId: 'taiga', hex: '#455f47' },
      { kind: 'niva', paintId: 'cobalt', hex: '#254C78' },
      { kind: 'ural_tractor', paintId: 'taiga', hex: '#4a5d3f' },
      { kind: 'ural_tipper', paintId: 'taiga', hex: '#4a5d3f' },
      { kind: 'kraz_255', paintId: 'taiga', hex: '#46583b' },
      { kind: 'zil131_tanker', paintId: 'ochre', hex: '#ea580c' },
      { kind: 'gaz_66', paintId: 'taiga', hex: '#4c5f41' },
      { kind: 'gaz_66_kung', paintId: 'cobalt', hex: '#2c5c8a' },
      { kind: 'gaz_52', paintId: 'cobalt', hex: '#2d82c4' },
      { kind: 'mtz82', paintId: 'cobalt', hex: '#38a8f0' },
      { kind: 't150k', paintId: 'cobalt', hex: '#1c6ab5' },
      { kind: 'gaz_52', paintId: 'cobalt', hex: '#2d82c4' },
      { kind: 'gaz_66_open', paintId: 'cobalt', hex: '#2563a8' },
      { kind: 'paz_3205', paintId: 'alpine', hex: '#f3f5f7' },
      { kind: 'laz_695', paintId: 'cherry', hex: '#c83e32' },
    ];
    loopSpecs.forEach((spec, idx) => {
      if (!keepTrafficIdx(idx)) return;
      this.spawnTrafficActorAt(
        spec,
        'loop',
        (idx / loopSpecs.length) * this.highwayTotalLen,
        idx % 2 === 0 ? 1 : -1,
      );
    });

    // 11 Bidirectional 6-Lane Expressway vehicles driving straight through N <-> S Mountain Tunnels (including MAN TGX with semi-trailers & UAZ-452!)
    const expresswayFleet: {
      kind: VehicleKind;
      paintId: PaintPresetId;
      hex: string;
      route: TrafficRouteKind;
      frac: number;
    }[] = [
      { kind: 'man', paintId: 'taiga', hex: '#1e6e58', route: 'sb_0', frac: 0.36 },
      { kind: 'zil130', paintId: 'taiga', hex: '#3D523A', route: 'sb_0', frac: 0.14 },
      { kind: 'kamaz', paintId: 'ochre', hex: KAMAZ_DEFAULT_COLORS.cabOrange, route: 'sb_0', frac: 0.68 },
      { kind: 'uaz452', paintId: 'safari', hex: '#C4B38E', route: 'sb_1', frac: 0.34 },
      { kind: 'kamaz', paintId: 'cobalt', hex: '#1D4273', route: 'sb_1', frac: 0.82 },
      { kind: 'niva', paintId: 'cherry', hex: '#9E1F19', route: 'sb_2', frac: 0.52 },
      { kind: 'man', paintId: 'cobalt', hex: '#254C78', route: 'nb_0', frac: 0.48 },
      { kind: 'zil130', paintId: 'cobalt', hex: '#2A899D', route: 'nb_0', frac: 0.18 },
      { kind: 'kamaz', paintId: 'cherry', hex: '#9E1F19', route: 'nb_0', frac: 0.74 },
      { kind: 'uaz452', paintId: 'cobalt', hex: '#254C78', route: 'nb_1', frac: 0.42 },
      { kind: 'niva', paintId: 'alpine', hex: '#E6E4DA', route: 'nb_2', frac: 0.78 },
      { kind: 'ural_tractor', paintId: 'taiga', hex: '#4a5d3f', route: 'sb_1', frac: 0.12 },
      { kind: 'zil130_tanker', paintId: 'cobalt', hex: '#2b7bb9', route: 'sb_2', frac: 0.24 },
      { kind: 'gaz_66', paintId: 'taiga', hex: '#4c5f41', route: 'nb_1', frac: 0.16 },
      { kind: 'kraz_255', paintId: 'taiga', hex: '#46583b', route: 'nb_2', frac: 0.32 },
      { kind: 'gaz_52', paintId: 'cobalt', hex: '#2d82c4', route: 'sb_2', frac: 0.80 },
    ];
    expresswayFleet.forEach((item, idx) => {
      if (!keepTrafficIdx(idx)) return;
      this.spawnTrafficActorAt(
        { kind: item.kind, paintId: item.paintId, hex: item.hex },
        item.route,
        this.expresswayLaneLen * item.frac,
      );
    });
  }

  private buildImplementRigByKind(
    kind: ImplementKind,
    paintId: PaintPresetId,
    customHex?: string,
  ): Pick<
    WorldImplement,
    | 'trailerRig'
    | 'semiTrailerRig'
    | 'seederRig'
    | 'tillageRig'
    | 'balerRig'
    | 'livestockRig'
    | 'headerRig'
    | 'tankerRig'
    | 'specialtyRig'
  > {
    const fallbackHex = getPaintPreset(paintId).hex;
    const hex =
      customHex ??
      (kind === 'plow_5furrow' && paintId === 'cherry'
        ? '#dd3b14'
        : kind === 'cultivator_kps4' && paintId === 'cherry'
          ? '#cf261e'
          : kind === 'cultivator_wide_8m' && paintId === 'cherry'
            ? '#c41e1a'
            : kind === 'seeder_amazone_6m' && paintId === 'taiga'
              ? '#3c9c26'
              : kind === 'bale_collector_square' && paintId === 'cherry'
                ? '#c81e1e'
                : kind === 'bale_collector_round' && paintId === 'ochre'
                  ? '#d97706'
                  : kind === 'semi_trailer_timber' && paintId === 'cherry'
                    ? '#b91c1c'
                    : kind === 'semi_trailer_lowloader' && paintId === 'ochre'
                      ? '#d97706'
                      : kind === 'baler_square_wheat' && paintId === 'taiga'
                        ? '#6db32b'
                        : kind === 'baler_round_silage' && paintId === 'ochre'
                          ? '#ebd483'
                          : kind === 'header_grain_7m' && paintId === 'taiga'
                            ? '#6cb326'
                            : kind === 'header_corn_8row' && paintId === 'ochre'
                              ? '#eab308'
                              : kind === 'tanker_water' && paintId === 'cobalt'
                                ? '#1d4ed8'
                                : kind === 'tanker_manure' && paintId === 'taiga'
                                  ? '#2f6f44'
                                  : kind === 'tanker_milk' && paintId === 'alpine'
                                    ? '#f8fafc'
                                    : fallbackHex);

    if (kind === 'trailer_2pts4') {
      const trailerRig = buildTrailer2Pts4(this.materials, { paintHex: hex });
      this.scene.add(trailerRig.root);
      return { trailerRig };
    }
    if (kind === 'seeder_sz36') {
      const seederRig = buildSeederSz36(this.materials, { paintHex: hex });
      this.scene.add(seederRig.root);
      return { seederRig };
    }
    if (kind === 'plow_5furrow' || kind === 'cultivator_kps4') {
      const tillageRig = buildTillageImplement(kind, hex);
      this.scene.add(tillageRig.root);
      return { tillageRig };
    }
    if (kind === 'semi_trailer_grain') {
      const semiTrailerRig = buildSemiTrailerGrain(hex);
      this.scene.add(semiTrailerRig.root);
      return { semiTrailerRig };
    }
    if (kind === 'baler_square_wheat' || kind === 'baler_round_silage') {
      const balerRig =
        kind === 'baler_square_wheat' ? buildSquareWheatBaler(hex) : buildRoundSilageBaler(hex);
      this.scene.add(balerRig.root);
      return { balerRig };
    }
    if (kind === 'livestock_trailer') {
      const livestockRig = buildLivestockTrailer(hex);
      this.scene.add(livestockRig.root);
      return { livestockRig };
    }
    if (kind === 'header_grain_7m' || kind === 'header_corn_8row') {
      const headerRig = buildCombineHeader(kind, hex);
      this.scene.add(headerRig.root);
      return { headerRig };
    }
    if (kind === 'tanker_water' || kind === 'tanker_manure' || kind === 'tanker_milk') {
      const tankerRig = buildTankerTrailer(kind, hex);
      this.scene.add(tankerRig.root);
      return { tankerRig };
    }
    const specialtyRig =
      kind === 'cultivator_wide_8m'
        ? buildWideCultivator8m(hex)
        : kind === 'seeder_amazone_6m'
          ? buildAmazoneSeeder6m(hex)
          : kind === 'semi_trailer_timber'
            ? buildTimberSemiTrailer(hex)
            : kind === 'semi_trailer_lowloader'
              ? buildLowloaderSemiTrailer(hex)
              : kind === 'bale_collector_square'
                ? buildSquareBaleCollector(hex)
                : buildRoundBaleCollector(hex);
    this.scene.add(specialtyRig.root);
    return { specialtyRig };
  }

  /**
   * Spawns live AI NPC foreign tractors & flagship combines operating EXCLUSIVE implements
   * (machinery the player does NOT start with!) across unowned fields & meadows —
   * all GTA-style hijackable with [E] and permanently saveable in your fleet!
   */
  private spawnNpcFieldWorkers() {
    const workerSpecs: {
      id: string;
      fieldId: string;
      kind: VehicleKind;
      name: string;
      paintId: PaintPresetId;
      speedMs: number;
      implement?: { kind: ImplementKind; name: string; paintId: PaintPresetId; hex?: string };
    }[] = [
      {
        id: 'npc_field_fendt_ns1',
        fieldId: 'field_ns_1',
        kind: 'fendt942',
        name: 'Fendt 942 Vario (Поле NPC)',
        paintId: 'taiga',
        speedMs: 5.4,
        implement: {
          kind: 'seeder_amazone_6m',
          name: 'Пневмосівалка Amazone Cirrus 6003 (6м)',
          paintId: 'taiga',
          hex: '#3c9c26',
        },
      },
      {
        id: 'npc_field_claas_ns2',
        fieldId: 'field_ns_2',
        kind: 'combine_claas',
        name: 'Комбайн Claas Lexion 8900 (Поле NPC)',
        paintId: 'taiga',
        speedMs: 4.3,
        implement: {
          kind: 'header_grain_7m',
          name: 'Жатка зернова 7.5м',
          paintId: 'taiga',
          hex: '#6cb326',
        },
      },
      {
        id: 'npc_field_jd_ns3',
        fieldId: 'field_ns_3',
        kind: 'johnDeere',
        name: 'John Deere 8R (Поле NPC)',
        paintId: 'taiga',
        speedMs: 5.0,
        implement: {
          kind: 'baler_square_wheat',
          name: 'Тюкувач пшениці Claas Quadrant',
          paintId: 'taiga',
          hex: '#6db32b',
        },
      },
      {
        id: 'npc_field_case_south2',
        fieldId: 'field_south_2',
        kind: 'case380',
        name: 'Case IH Magnum 380 (Поле NPC)',
        paintId: 'cherry',
        speedMs: 5.2,
        implement: {
          kind: 'cultivator_wide_8m',
          name: 'Культиватор широкозахватний КШУ-8 (8м)',
          paintId: 'cherry',
          hex: '#c41e1a',
        },
      },
      {
        id: 'npc_field_nh_west',
        fieldId: 'field_west_bend',
        kind: 'combine_nh',
        name: 'Комбайн New Holland CR10.90 (Поле NPC)',
        paintId: 'ochre',
        speedMs: 4.2,
        implement: {
          kind: 'header_corn_8row',
          name: 'Жатка кукурудзяна 8-рядна',
          paintId: 'ochre',
          hex: '#eab308',
        },
      },
      {
        id: 'npc_field_mtz82_sw',
        fieldId: 'field_sw_2',
        kind: 'mtz82',
        name: 'МТЗ-82 «Беларус» (Поле NPC)',
        paintId: 'cobalt',
        speedMs: 4.6,
        implement: {
          kind: 'tanker_manure',
          name: 'Бочка для гною Joskin',
          paintId: 'taiga',
          hex: '#2f6f44',
        },
      },
      {
        id: 'npc_field_yumz_grass_w',
        fieldId: 'grass_west',
        kind: 'yumz6',
        name: 'Трактор ЮМЗ-6АКЛ (Поле NPC)',
        paintId: 'taiga',
        speedMs: 4.5,
        implement: {
          kind: 'baler_round_silage',
          name: 'Тюкувач силосу Krone Comprima',
          paintId: 'ochre',
          hex: '#ebd483',
        },
      },
      {
        id: 'npc_field_k700_east',
        fieldId: 'field_east_big',
        kind: 'k700',
        name: 'К-700 «Кіровець» (Поле NPC)',
        paintId: 'ochre',
        speedMs: 4.9,
        implement: {
          kind: 'cultivator_wide_8m',
          name: 'Культиватор широкозахватний КШУ-8 (8м)',
          paintId: 'cherry',
          hex: '#c41e1a',
        },
      },
      {
        id: 'npc_field_fendt_ncentral',
        fieldId: 'field_n_central',
        kind: 'fendt942',
        name: 'Fendt 942 Vario (Поле NPC)',
        paintId: 'cobalt',
        speedMs: 5.1,
        implement: {
          kind: 'bale_collector_square',
          name: 'Тюкопідбирач Arcusin AutoStack',
          paintId: 'cherry',
          hex: '#c81e1e',
        },
      },
      {
        id: 'npc_field_mtz_grass_e',
        fieldId: 'grass_east',
        kind: 'mtz82',
        name: 'МТЗ-82 «Беларус» (Поле NPC)',
        paintId: 'cherry',
        speedMs: 4.7,
        implement: {
          kind: 'bale_collector_round',
          name: 'Тюкопідбирач круглих тюків Anderson RBM',
          paintId: 'ochre',
          hex: '#d97706',
        },
      },
      {
        id: 'npc_field_jd_nw',
        fieldId: 'field_nw_plateau',
        kind: 'johnDeere',
        name: 'John Deere 8R (Поле NPC)',
        paintId: 'taiga',
        speedMs: 5.0,
        implement: {
          kind: 'seeder_amazone_6m',
          name: 'Пневмосівалка Amazone Cirrus 6003 (6м)',
          paintId: 'taiga',
          hex: '#3c9c26',
        },
      },
      // 2 Live NPC Forestry Machines working inside the Great Intercity Forest between City and Farm!
      {
        id: 'npc_forest_harvester',
        fieldId: '__great_forest_north',
        kind: 'forestry_harvester',
        name: 'Лісозаготівельний харвестер (Великий Ліс)',
        paintId: 'taiga',
        speedMs: 3.4,
      },
      {
        id: 'npc_forest_forwarder',
        fieldId: '__great_forest_south',
        kind: 'forestry_forwarder',
        name: 'Форвардер-лісовоз Vimek (Великий Ліс)',
        paintId: 'alpine',
        speedMs: 3.8,
      },
    ];

    const forestClearings: Record<string, { id: string; x: number; z: number; width: number; length: number }> = {
      __great_forest_north: { id: '__great_forest_north', x: -714, z: -185, width: 42, length: 135 },
      __great_forest_south: { id: '__great_forest_south', x: -714, z: 185, width: 42, length: 145 },
    };

    for (let idx = 0; idx < workerSpecs.length; idx++) {
      const sp = workerSpecs[idx];
      // Do not respawn an NPC field machine that the player already hijacked into their saved fleet!
      if (this.hijackedWorkerIds.has(sp.id) && this.hijackedWorkerIds.size < 9) {
        continue;
      }
      const field = MAP_FIELDS.find((f) => f.id === sp.fieldId) ?? forestClearings[sp.fieldId];
      if (!field) continue;

      const halfW = field.width * 0.5 - 6.5;
      const halfL = field.length * 0.5 - 7.5;
      const laneCount = Math.max(4, Math.floor((halfW * 2) / 9));
      let laneIndex = idx % laneCount;
      let laneX = field.x - halfW + (laneIndex / Math.max(1, laneCount - 1)) * (halfW * 2);
      let startZ = field.z;

      // Avoid spawning right on top of a parked player vehicle
      for (let tryShift = 0; tryShift < laneCount; tryShift++) {
        if (!this.fleet.some((fv) => Math.hypot(fv.pose.x - laneX, fv.pose.z - startZ) < 16)) {
          break;
        }
        laneIndex = (laneIndex + 1) % laneCount;
        laneX = field.x - halfW + (laneIndex / Math.max(1, laneCount - 1)) * (halfW * 2);
      }

      const hydrateNow = false;
      const rigs = hydrateNow ? this.buildVehicleRig(sp.kind, sp.paintId, false) : {};
      if (hydrateNow && isCombineKind(sp.kind) && rigs.additionalRig?.hopperGrainMesh) {
        rigs.additionalRig.hopperGrainMesh.visible = true;
      }
      let attachedImplement: NpcFieldWorker['attachedImplement'];
      if (hydrateNow && sp.implement) {
        const impRigs = this.buildImplementRigByKind(
          sp.implement.kind,
          sp.implement.paintId,
          sp.implement.hex,
        );
        impRigs.seederRig?.setDropProgress(1);
        impRigs.tillageRig?.setDropProgress(1);
        impRigs.balerRig?.setDropProgress(1);
        impRigs.headerRig?.setDropProgress(1);
        impRigs.specialtyRig?.setDropProgress?.(1);
        if (sp.implement.kind === 'baler_square_wheat') {
          impRigs.balerRig?.setCargo('straw_bales');
        } else if (sp.implement.kind === 'baler_round_silage') {
          impRigs.balerRig?.setCargo('silage');
        } else if (sp.implement.kind === 'bale_collector_square') {
          impRigs.specialtyRig?.setCargo?.('straw_bales');
        } else if (sp.implement.kind === 'bale_collector_round') {
          impRigs.specialtyRig?.setCargo?.('silage');
        } else if (sp.implement.kind === 'tanker_manure') {
          impRigs.tankerRig?.setCargo('manure');
        }
        const offsetZ = isHeaderImplement(sp.implement.kind) ? 2.65 : -2.6;
        attachedImplement = {
          kind: sp.implement.kind,
          name: sp.implement.name,
          paintId: sp.implement.paintId,
          x: laneX,
          z: startZ + offsetZ,
          yaw: 0,
          wheelSpinRad: 0,
          ...impRigs,
        };
      }

      this.fieldWorkers.push({
        id: sp.id,
        name: sp.name,
        kind: sp.kind,
        paintId: sp.paintId,
        fieldId: field.id,
        fieldX: field.x,
        fieldZ: field.z,
        halfW,
        halfL,
        laneIndex,
        laneCount,
        laneProgress: 0,
        dir: 1,
        speedMs: sp.speedMs,
        x: laneX,
        z: startZ,
        yaw: 0,
        rigHydrated: hydrateNow,
        implementSpec: sp.implement,
        steerAngle: 0,
        wheelSpinRad: 0,
        workCooldown: 0,
        additionalRig: rigs.additionalRig,
        t25Rig: rigs.t25Rig,
        attachedImplement,
      });
    }
  }

  private sampleTrainCarAlongTrail(
    trail: { edgeId: string; dir: 1 | -1 }[],
    headS: number,
    backDist: number,
    laneOffset: number,
  ) {
    let idx = trail.length - 1;
    let cur = trail[idx];
    let e = RAIL_EDGE_MAP[cur.edgeId];
    let sPos = headS;
    let remain = backDist;

    while (remain > 0 && idx >= 0) {
      const distAvailable = cur.dir > 0 ? sPos : e.length - sPos;
      if (remain <= distAvailable) {
        sPos -= cur.dir * remain;
        remain = 0;
        break;
      }
      remain -= distAvailable;
      idx -= 1;
      if (idx < 0) {
        sPos = cur.dir > 0 ? 0 : e.length;
        break;
      }
      cur = trail[idx];
      e = RAIL_EDGE_MAP[cur.edgeId];
      sPos = cur.dir > 0 ? e.length : 0;
    }

    return sampleRailEdge(cur.edgeId, sPos, laneOffset, cur.dir);
  }

  private positionArticulatedTrainOnGraph(
    rig: FreightTrainRig,
    trail: { edgeId: string; dir: 1 | -1 }[],
    headS: number,
    laneOffset: number,
  ) {
    const carOffsets = [0, 13.8, 26.4, 39.0];
    for (let i = 0; i < rig.cars.length; i++) {
      const d = carOffsets[i] ?? i * 13.0;
      const pMid = this.sampleTrainCarAlongTrail(trail, headS, d, laneOffset);
      const car = rig.cars[i];
      // Wheels sit strictly +0.16m ON TOP of the elevated rail centerline deck (ZERO sinking!)
      car.position.set(pMid.x, pMid.y + 0.16, pMid.z);
      car.rotation.set(pMid.pitch, pMid.yaw, 0, 'YXZ');
    }
  }

  private advanceTrainOnGraph(
    state: { edgeId: string; s: number; dir: 1 | -1; trail: { edgeId: string; dir: 1 | -1 }[] },
    deltaMeters: number,
    switchPref: RailSwitchPref,
  ) {
    if (Math.abs(deltaMeters) < 1e-5) return;
    let remaining = deltaMeters;
    for (let iter = 0; iter < 4 && Math.abs(remaining) > 1e-5; iter++) {
      const edge = RAIL_EDGE_MAP[state.edgeId];
      const nextS = state.s + state.dir * remaining;
      if (nextS >= 0 && nextS <= edge.length) {
        state.s = nextS;
        return;
      }
      if (remaining > 0) {
        // Crossed the forward junction node!
        const overshoot = state.dir > 0 ? nextS - edge.length : -nextS;
        const next = chooseNextRailEdge(state.edgeId, state.dir, switchPref);
        state.edgeId = next.edgeId;
        state.dir = next.dir;
        const nextEdge = RAIL_EDGE_MAP[next.edgeId];
        state.s = next.dir > 0 ? Math.min(nextEdge.length, overshoot) : Math.max(0, nextEdge.length - overshoot);
        state.trail.push({ edgeId: next.edgeId, dir: next.dir });
        if (state.trail.length > 5) state.trail.shift();
        remaining = 0;
      } else {
        // Reversing past the rear junction node!
        const reverseOvershoot = state.dir > 0 ? -nextS : nextS - edge.length;
        const prev = chooseNextRailEdge(state.edgeId, (state.dir * -1) as 1 | -1, switchPref);
        // Keep forward facing orientation along the new edge!
        const fwdDir = (prev.dir * -1) as 1 | -1;
        state.edgeId = prev.edgeId;
        state.dir = fwdDir;
        const prevEdge = RAIL_EDGE_MAP[prev.edgeId];
        state.s =
          fwdDir > 0
            ? Math.max(0, prevEdge.length - reverseOvershoot)
            : Math.min(prevEdge.length, reverseOvershoot);
        state.trail = [{ edgeId: prev.edgeId, dir: fwdDir }];
        remaining = 0;
      }
    }
  }

  private spawnRailwayTrains() {
    // 1. Drivable Player Freight Grain Train on Track #2 (4-track elevated grid), starting right at East Railway Elevator!
    this.playerTrainRig = buildFreightTrain({
      liveryHex: '#1d4ed8',
      wagonCount: 3,
      label: 'АГРО-ЕКСПРЕС · ЗЕРНО',
    });
    this.scene.add(this.playerTrainRig.root);
    this.positionArticulatedTrainOnGraph(
      this.playerTrainRig,
      this.playerTrainTrail,
      this.playerTrainS,
      this.playerTrainLaneSmooth,
    );

    // 2. Two Live NPC Trains running on Track #1 & Track #4 across Outer Ring + Central 6-Lane Expressway Shortcut!
    const npc1 = buildFreightTrain({
      liveryHex: '#b91c1c',
      wagonCount: 3,
      label: 'УЗ ТРАНЗИТ · NPC',
    });
    npc1.setGrainLoaded(true);
    this.scene.add(npc1.root);

    const npc2 = buildFreightTrain({
      liveryHex: '#15803d',
      wagonCount: 2,
      label: 'КАРПАТИ ЕКСПРЕС',
    });
    npc2.setGrainLoaded(true);
    this.scene.add(npc2.root);

    const npc3 = buildFreightTrain({
      liveryHex: '#1d4ed8',
      wagonCount: 3,
      label: 'ІНТЕРСІТІ МІСТО—ФЕРМА',
    });
    npc3.setGrainLoaded(true);
    this.scene.add(npc3.root);

    this.npcTrains = [
      {
        rig: npc1,
        edgeId: 'E_C_N',
        s: 260,
        dir: 1,
        trackIdx: 0,
        speed: 23.0,
        wheelSpin: 0,
        switchPref: 'straight',
        trail: [
          { edgeId: 'E_N_W', dir: 1 },
          { edgeId: 'E_C_N', dir: 1 },
        ],
      },
      {
        rig: npc2,
        edgeId: 'E_S_W',
        s: 220,
        dir: 1,
        trackIdx: 3,
        speed: 21.0,
        wheelSpin: 0,
        switchPref: 'right',
        trail: [
          { edgeId: 'E_S_E', dir: 1 },
          { edgeId: 'E_S_W', dir: 1 },
        ],
      },
      {
        rig: npc3,
        edgeId: 'E_CITY_MAIN',
        s: 160,
        dir: -1,
        trackIdx: 2,
        speed: 24.5,
        wheelSpin: 0,
        switchPref: 'straight',
        trail: [
          { edgeId: 'E_CITY_WN', dir: 1 },
          { edgeId: 'E_CITY_MAIN', dir: -1 },
        ],
      },
    ];
    for (const nt of this.npcTrains) {
      this.positionArticulatedTrainOnGraph(nt.rig, nt.trail, nt.s, RAIL_LANE_OFFSETS[nt.trackIdx]);
    }
  }

  private getTrainStationAt(edgeId: string, s: number) {
    for (const st of RAIL_NETWORK_STATIONS) {
      if (st.edgeId === edgeId && Math.abs(st.s - s) <= 68) return st;
    }
    return null;
  }

  private getNextTrainJunction() {
    const e = RAIL_EDGE_MAP[this.playerTrainEdgeId];
    const nodeId = this.playerTrainDir > 0 ? e.to : e.from;
    const distM = Math.round(this.playerTrainDir > 0 ? e.length - this.playerTrainS : this.playerTrainS);
    const node = RAIL_NODES[nodeId];
    // Corner nodes have degree 2 (no branch choice), T/cross junctions (Farm + City) have degree >= 3!
    const hasBranch =
      nodeId === 'J_NM' ||
      nodeId === 'J_SM' ||
      nodeId === 'J_EM' ||
      nodeId === 'J_WM' ||
      nodeId === 'J_CM' ||
      nodeId === 'J_CE' ||
      nodeId === 'J_CW';
    return { label: node.label, distM, hasBranch };
  }

  public cycleTrainSwitchPref(pref?: RailSwitchPref) {
    const order: readonly RailSwitchPref[] = ['straight', 'left', 'right'];
    this.playerTrainSwitchPref =
      pref ?? order[(order.indexOf(this.playerTrainSwitchPref) + 1) % order.length];
    const label =
      this.playerTrainSwitchPref === 'left'
        ? 'Наліво (Зріз)'
        : this.playerTrainSwitchPref === 'right'
          ? 'Направо (Зріз)'
          : 'Прямо';
    this.audio.playHitchSound();
    this.showBanner(`Стрілку переведено: ${label}`);
    this.emitHud();
  }

  public setTrainTrackIndex(idx: number) {
    const clamped = Math.max(0, Math.min(RAIL_LANE_OFFSETS.length - 1, idx));
    if (clamped === this.playerTrainTrackIdx) return;
    this.playerTrainTrackIdx = clamped;
    this.audio.playHitchSound();
    this.showBanner(`Перехід на Колію №${clamped + 1} (з 4 колій)`);
    this.emitHud();
  }

  public toggleDriveTrain() {
    if (this.drivingTrain) {
      this.drivingTrain = false;
      this.playerTrainSpeed = 0;
      this.playerMode = 'onFoot';
      const e = RAIL_EDGE_MAP[this.playerTrainEdgeId];
      this.farmerPose.x = this.playerTrainX + e.nx * 14.0;
      this.farmerPose.z = this.playerTrainZ + e.nz * 14.0;
      this.farmerPose.yaw = this.playerTrainYaw;
      this.camDistance = 5.2;
      this.cameraSnapPending = true;
      this.showBanner('Ви вийшли з вантажного поїзда на землю');
      this.emitHud();
      return;
    }
    const av = this.getActiveVehicle();
    av.pose.speed = 0;
    this.drivingTrain = true;
    this.playerMode = 'driving';
    this.fpLookYaw = 0;
    this.fpLookPitch = -0.04;
    this.camDistance = 28.5;
    this.camOrbitPitch = 0.36;
    this.camOrbitYaw = this.playerTrainYaw + Math.PI + 0.45;
    this.cameraSnapPending = true;
    this.showBanner('ТЕП70 (4 колії)! [W/S] Їхати · [Q] Перевести стрілку на зріз · [A/D] Змінити колію · [X] Елеватор');
    this.emitHud();
  }

  public handleTrainStationAction(): boolean {
    if (!this.drivingTrain) return false;
    const st = this.getTrainStationAt(this.playerTrainEdgeId, this.playerTrainS);
    if (!st) {
      this.showBanner('Доїдьте до одного з 5 елеваторів/хабів (можна скоротити шлях через 6-смугову гілку [Q])!');
      this.emitHud();
      return false;
    }
    if (this.playerTrainCargo === 0) {
      this.playerTrainCargo = 1;
      this.playerTrainLoadedAt = st.id;
      this.playerTrainRig.setGrainLoaded(true);
      this.audio.playChime(false);
      this.showBanner(
        `Поїзд завантажено зерном на «${st.shortLabel}»! Використовуйте стрілки [Q] для зрізу через центр!`,
      );
      this.emitHud();
      return true;
    }
    if (this.playerTrainLoadedAt === st.id) {
      this.showBanner(`Ви завантажились на «${st.shortLabel}»! Ведіть ешелон на інший елеватор!`);
      this.emitHud();
      return false;
    }
    const liveGrain = this.elevatorPrices[st.elevatorId]?.grain ?? 1700;
    const payout = Math.round(liveGrain * 3.15);
    this.playerTrainCargo = 0;
    this.playerTrainLoadedAt = null;
    this.playerTrainRig.setGrainLoaded(false);
    this.addMoney(payout);
    this.completedMissions += 1;
    this.audio.playChime(true);
    this.showBanner(`Ешелон зерна продано на «${st.shortLabel}»! +${payout.toLocaleString('uk-UA')} ₴`);
    this.emitHud();
    return true;
  }

  public setSeederCrop(crop: CropKind) {
    this.seederCrop = crop;
    const item = CROP_CATALOG.find((c) => c.id === crop);
    this.showBanner(`У сівалку засипано: ${item?.label ?? crop} (${item?.seedCost ?? 200} ₴/посів)`);
    this.emitHud();
  }

  public refreshElevatorPrices() {
    this.elevatorPrices = rollDynamicElevatorPrices(Date.now() + Math.floor(this.elapsedSec * 1000));
    this.showBanner('Котирування на всіх 4 елеваторах оновлено! Перевірте найкращу ціну [Tab]');
    this.emitHud();
  }

  public cycleCityJob() {
    const cityJobIndices = FARM_MISSIONS.map((m, idx) => (m.id.startsWith('city_') ? idx : -1)).filter((i) => i >= 0);
    if (cityJobIndices.length === 0) return;
    const pos = cityJobIndices.indexOf(this.missionIndex);
    const nextIdx = cityJobIndices[(pos + 1) % cityJobIndices.length];
    this.missionIndex = nextIdx;
    this.missionStage = 'pickup';
    this.gpsEnabled = true;
    const job = FARM_MISSIONS[nextIdx];
    this.updateRoadGpsRoute(0, true);
    this.audio.playChime(true);
    this.showBanner(`${job.title} (+${job.rewardMoney} ₴) — ${job.stepText}`);
    this.emitHud();
  }

  private canPlantTreeAt(x: number, z: number): boolean {
    if (isDeepWaterAt(x, z)) return false;
    if (roadEdgeClearanceAt(x, z) < 2.2) return false;
    // Allow planting on earth/grass anywhere outside paved City plaza (except Central City Park lawn!)
    const inCityPlaza =
      x >= CITY_BOUNDS.minX - 18 &&
      x <= CITY_BOUNDS.maxX + 18 &&
      z >= CITY_BOUNDS.minZ - 18 &&
      z <= CITY_BOUNDS.maxZ + 18;
    const inCityPark = x >= -1061 && x <= -1007 && z >= 18 && z <= 90;
    if (inCityPlaza && !inCityPark) return false;
    return true;
  }

  private findNearestPlantedTree(x: number, z: number, maxDist = 6.5) {
    let best: (typeof this.plantedTrees)[number] | null = null;
    let bestD = maxDist;
    for (const pt of this.plantedTrees) {
      const d = Math.hypot(pt.x - x, pt.z - z);
      if (d < bestD) {
        bestD = d;
        best = pt;
      }
    }
    return best;
  }

  public plantTreeAtFarmer() {
    if (this.playerMode !== 'onFoot') return;
    const tx = this.farmerPose.x + Math.sin(this.farmerPose.yaw) * 2.2;
    const tz = this.farmerPose.z + Math.cos(this.farmerPose.yaw) * 2.2;
    if (!this.canPlantTreeAt(tx, tz)) {
      this.showBanner('Садити дерева можна лише на землі / траві (поза асфальтом)!');
      this.emitHud();
      return;
    }
    if (this.findNearestPlantedTree(tx, tz, 3.2)) {
      this.showBanner('Поруч уже росте саджанець — відійдіть трохи далі!');
      this.emitHud();
      return;
    }
    if (this.money < 40) {
      this.showBanner('Потрібно 40 ₴ на саджанець дерева!');
      this.emitHud();
      return;
    }
    this.money -= 40;
    const gy = driveSurfaceHeightAt(tx, tz);
    const group = new THREE.Group();
    group.position.set(tx, gy, tz);
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.96 });
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 0.22, 12), soilMat);
    mound.position.y = 0.08;
    group.add(mound);

    const treeMesh = new THREE.Group();
    attachSingleMapleTree(treeMesh, 0.95);
    treeMesh.scale.setScalar(0.18);
    group.add(treeMesh);
    this.scene.add(group);

    this.plantedTrees.push({
      id: `planted_tree_${this.nextPlantedTreeCounter++}`,
      x: tx,
      z: tz,
      growth: 8,
      watered: false,
      fertilized: false,
      group,
      treeMesh,
      soilMat,
    });
    this.audio.playChime(true);
    this.showBanner('Саджанець посаджено (-40 ₴)! Полийте його та додайте добриво, щоб швидше виріс!');
    this.emitHud();
  }

  public waterNearestPlantedTree() {
    if (this.playerMode !== 'onFoot') return;
    const pt = this.findNearestPlantedTree(this.farmerPose.x, this.farmerPose.z, 6.5);
    if (!pt || pt.growth >= 100) return;
    pt.watered = true;
    pt.growth = Math.min(100, pt.growth + 35);
    pt.soilMat.color.setHex(0x3a2310);
    this.audio.playHitchSound();
    this.showBanner(`Дерево полито! Ріст: ${Math.round(pt.growth)}%`);
    this.emitHud();
  }

  public fertilizeNearestPlantedTree() {
    if (this.playerMode !== 'onFoot') return;
    const pt = this.findNearestPlantedTree(this.farmerPose.x, this.farmerPose.z, 6.5);
    if (!pt || pt.growth >= 100) return;
    if (this.money < 25) {
      this.showBanner('Потрібно 25 ₴ на добриво!');
      this.emitHud();
      return;
    }
    this.money -= 25;
    pt.fertilized = true;
    pt.growth = Math.min(100, pt.growth + 45);
    this.audio.playHitchSound();
    this.showBanner(`Добриво внесено (-25 ₴)! Ріст дерева: ${Math.round(pt.growth)}%`);
    this.emitHud();
  }

  public harvestNearestPlantedTree() {
    if (this.playerMode !== 'onFoot') return;
    const pt = this.findNearestPlantedTree(this.farmerPose.x, this.farmerPose.z, 6.5);
    if (!pt || pt.growth < 100) return;
    this.scene.remove(pt.group);
    this.plantedTrees = this.plantedTrees.filter((t) => t.id !== pt.id);
    this.addMoney(480);
    this.audio.playChime(true);
    this.showBanner('Вирощене дерево зрубано та продано на деревину! +480 ₴');
    this.emitHud();
  }

  private stepPlantedTrees(dt: number) {
    for (const pt of this.plantedTrees) {
      if (pt.growth < 100) {
        const rate = 1.6 * (pt.watered ? 2.0 : 1.0) * (pt.fertilized ? 2.2 : 1.0);
        pt.growth = Math.min(100, pt.growth + rate * dt);
      }
      const s = 0.16 + (pt.growth / 100) * 0.96;
      pt.treeMesh.scale.setScalar(s);
    }
  }

  private getActiveVehicle(): FleetVehicle {
    return this.fleet.find((v) => v.id === this.activeVehicleId) ?? this.fleet[0];
  }

  private getAttachedImplement(av: FleetVehicle): WorldImplement | null {
    if (!av.attachedImplementId) return null;
    return this.implements.find((imp) => imp.id === av.attachedImplementId) ?? null;
  }

  // =========================================================================
  // PUBLIC GAMEPLAY & UI ACTIONS API
  // =========================================================================

  public startGame(startLocation: 'farm' | 'city' = 'farm') {
    this.audio.ensureStarted();
    if (startLocation === 'city') {
      // Spawn or relocate starter VAZ-2104 right on the Main City Boulevard inside the separate City!
      let cityCar =
        this.fleet.find((v) => v.id === 'city_starter_vaz2104') ??
        this.fleet.find((v) => v.id === 'city_starter_tavria');
      if (!cityCar) {
        const spawnX = CITY_CENTER_POS.x;
        const spawnZ = CITY_CENTER_POS.z;
        const rigs = this.buildVehicleRig('vaz_2104', 'cherry', false);
        cityCar = {
          id: 'city_starter_vaz2104',
          kind: 'vaz_2104',
          name: 'ВАЗ-2104 (Місто)',
          pose: {
            x: spawnX,
            z: spawnZ,
            yaw: Math.PI * 0.5,
            speed: 0,
            steerAngle: 0,
            wheelSpinRad: 0,
            pitchLean: 0,
            rollLean: 0,
          },
          appearance: { ...INITIAL_VEHICLE_APPEARANCE.vaz_2104 },
          anim: { leftDoor: 0, rightDoor: 0, hood: 0, rear: 0 },
          cargo: 'none',
          fuel: 100,
          dirt: 0,
          atDealership: false,
          isRented: false,
          attachedImplementId: null,
          ...rigs,
        };
        this.fleet.push(cityCar);
      } else if (
        cityCar.pose.x > CITY_BOUNDS.maxX ||
        cityCar.pose.x < CITY_BOUNDS.minX ||
        cityCar.pose.z < CITY_BOUNDS.minZ ||
        cityCar.pose.z > CITY_BOUNDS.maxZ
      ) {
        // Migrate old saved city starter car from legacy SW Farm town straight into the new separate City!
        cityCar.pose.x = CITY_CENTER_POS.x;
        cityCar.pose.z = CITY_CENTER_POS.z;
        cityCar.pose.yaw = Math.PI * 0.5;
        cityCar.pose.speed = 0;
      }

      // Remove any legacy parked free city cars so City streets stay clean — buy vehicles in Shop or hijack moving NPCs [E]!
      const legacyParked = this.fleet.filter((v) => v.id.startsWith('city_park_'));
      for (const lp of legacyParked) {
        const root = lp.additionalRig?.root ?? lp.nivaRig?.root ?? lp.zilRig?.root ?? lp.kamazRig?.root ?? lp.t25Rig?.root;
        if (root) this.scene.remove(root);
        lp.additionalRig?.dispose();
      }
      if (legacyParked.length > 0) {
        this.fleet = this.fleet.filter((v) => !v.id.startsWith('city_park_'));
      }

      this.activeVehicleId = cityCar.id;
      this.playerMode = 'driving';
      this.farmerPose.x = cityCar.pose.x;
      this.farmerPose.z = cityCar.pose.z;
      this.farmerPose.yaw = cityCar.pose.yaw;
      this.camDistance = getDefaultCameraDist(cityCar.kind);
      this.camOrbitYaw = cityCar.pose.yaw + Math.PI;
      this.cameraSnapPending = true;
      // Automatically activate the City Bread Factory Grain Haul / City Mission!
      const cityMissionIdx = FARM_MISSIONS.findIndex((m) => m.id === 'city_bread_grain_haul');
      if (cityMissionIdx >= 0) {
        this.missionIndex = cityMissionIdx;
        this.missionStage = 'pickup';
      }
      this.saveGameState(false);
      this.showBanner('Ви у великому Місті! Купуйте міську техніку в Магазині [P] або перехоплюйте живий трафік [E]!');
    }
    this.setPhase('playing');
  }

  public setPhase(next: GamePhase) {
    this.phase = next;
    document.body.dataset.state = next;
    this.heldKeys.clear();
    this.touchInput = { throttle: 0, steer: 0, handbrake: false };
    this.isDraggingCam = false;

    if (next === 'playing') {
      this.cameraSnapPending = true;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    } else {
      this.audio.updateEngine(false, this.getActiveVehicle().kind, 0);
    }
    this.lastTime = performance.now();
    this.emitHud();
  }

  public toggleEnterExitVehicle() {
    if (this.drivingTrain) {
      this.toggleDriveTrain();
      return;
    }
    if (this.playerMode === 'entering' || this.playerMode === 'exiting') return;

    if (this.playerMode === 'onFoot') {
      // Allow boarding the Freight Grain Train on Track #2 with [E] when standing near the locomotive!
      if (Math.hypot(this.farmerPose.x - this.playerTrainX, this.farmerPose.z - this.playerTrainZ) < 16) {
        this.toggleDriveTrain();
        return;
      }
    }

    if (this.playerMode === 'driving') {
      const av = this.getActiveVehicle();
      if (!av.workerTask) {
        av.pose.speed = 0;
      }
      const doorSpot = this.getDriverDoorWorldSpot(av);
      this.farmerPose.x = doorSpot.x;
      this.farmerPose.z = doorSpot.z;
      this.farmerPose.yaw = doorSpot.yaw + Math.PI * 0.4;
      this.farmerPose.speed = 0;
      av.appearance.leftDoorOpen = true;
      av.anim.leftDoor = Math.max(av.anim.leftDoor, 0.35);
      this.hijackDoorCloseTimer = 0.85;
      this.playerMode = 'onFoot';
      this.camDistance = 4.4;
      this.cameraSnapPending = true;
      if (this.deferredSaveTimer !== null) window.clearTimeout(this.deferredSaveTimer);
      this.deferredSaveTimer = window.setTimeout(() => {
        this.deferredSaveTimer = null;
        this.saveGameState(false);
      }, 400);
      this.emitHud();
      return;
    }

    const nearest = this.findNearestVehicle(10.5);
    if (!nearest) {
      return;
    }

    let targetVehicle: FleetVehicle | undefined;
    let wasTraffic = false;

    if (nearest.source === 'fleet') {
      const occ = this.remoteVehicleDrivers.get(nearest.id);
      if (occ) {
        this.showBanner(`Техніка зайнята: ${occ.name}`);
        this.emitHud();
        return;
      }
      targetVehicle = this.fleet.find((v) => v.id === nearest.id);
    } else {
      // Check Live NPC Field Workers first (INSTANT GTA-style hijacking right on the field!)
      const fwIdx = this.fieldWorkers.findIndex((w) => w.id === nearest.id);
      if (fwIdx >= 0) {
        const [worker] = this.fieldWorkers.splice(fwIdx, 1);
        wasTraffic = true;
        targetVehicle = this.convertFieldWorkerToFleet(worker);
      } else {
        const tIdx = this.traffic.findIndex((t) => t.id === nearest.id);
        if (tIdx >= 0) {
          const [actor] = this.traffic.splice(tIdx, 1);
          wasTraffic = true;
          targetVehicle = this.convertTrafficActorToFleet(actor);
          if (this.traffic.length < 11 && this.fleet.length < 28) {
            // Defer any replacement traffic spawn so boarding has ZERO synchronous mesh/texture creation!
            this.pendingTrafficRespawns.push({
              kind: actor.kind,
              paintId: actor.paintId,
              hex: actor.colorHex,
              route: actor.route,
              delay: 4.0,
            });
          }
        }
      }
    }

    if (!targetVehicle) return;

    // INSTANT ZERO-LAG BOARDING + GTA-style NPC Driver Ejection!
    this.activeVehicleId = targetVehicle.id;
    this.playerMode = 'driving';
    targetVehicle.atDealership = false;
    const seat = this.getDriverSeatWorldPos(targetVehicle);
    this.farmerPose.x = seat.x;
    this.farmerPose.z = seat.z;
    this.farmerPose.yaw = targetVehicle.pose.yaw;

    if (wasTraffic) {
      this.triggerGtaDriverEjection(targetVehicle);
      targetVehicle.appearance.leftDoorOpen = true;
      targetVehicle.anim.leftDoor = 0.94;
      this.hijackDoorCloseTimer = 0.95;
    } else {
      targetVehicle.appearance.leftDoorOpen = true;
      targetVehicle.anim.leftDoor = Math.max(targetVehicle.anim.leftDoor, 0.28);
      this.hijackDoorCloseTimer = 0.85;
    }

    if (this.pendingDelivery?.vehicleId === targetVehicle.id) {
      this.pendingDelivery = null;
    }
    this.doorMarkerGroup.visible = false;
    this.camDistance = getDefaultCameraDist(targetVehicle.kind);
    this.cameraSnapPending = true;
    this.syncVehicleVisuals();
    if (wasTraffic) {
      this.saveGameState(false);
    }
    this.showBanner(wasTraffic ? `Перехоплено: ${targetVehicle.name}` : targetVehicle.name);
    this.emitHud();
  }

  /**
   * Throws the NPC driver out of the cab door GTA-style onto the ground, where they
   * tumble onto their back, scramble up to their feet, and sprint away in panic!
   */
  private triggerGtaDriverEjection(v: FleetVehicle) {
    let slot = this.ejectedNpcs.find((e) => !e.active);
    if (!slot) {
      slot = this.ejectedNpcs.reduce((oldest, cur) => (cur.timer > oldest.timer ? cur : oldest), this.ejectedNpcs[0]);
    }
    if (!slot) return;

    this.syncAllTransforms();
    const seat = this.getDriverSeatWorldPos(v);
    const sinY = Math.sin(v.pose.yaw);
    const cosY = Math.cos(v.pose.yaw);

    // Clear wide tractor/combine/truck tires cleanly to the left of the cab door
    const throwSide =
      isCombineKind(v.kind) || v.kind === 'k700' || v.kind === 't150k'
        ? 3.15
        : v.kind === 'kamaz' || v.kind === 'man' || v.kind === 'zil130'
          ? 2.85
          : isTractorKind(v.kind)
            ? 2.65
            : 2.35;
    const throwBack =
      v.kind === 'kamaz' || v.kind === 'man'
        ? 1.1
        : isCombineKind(v.kind)
          ? 0.65
          : -0.45;

    let landX = v.pose.x + cosY * throwSide + sinY * throwBack;
    let landZ = v.pose.z - sinY * throwSide + cosY * throwBack;
    if (isDeepWaterAt(landX, landZ)) {
      landX = v.pose.x - cosY * throwSide + sinY * throwBack;
      landZ = v.pose.z + sinY * throwSide + cosY * throwBack;
    }

    const outAngle = Math.atan2(landX - v.pose.x, landZ - v.pose.z);
    slot.active = true;
    slot.timer = 0;
    slot.fallDuration = 1.28;
    slot.fleeDuration = 5.4;
    slot.startX = seat.x;
    slot.startY = seat.y;
    slot.startZ = seat.z;
    slot.landX = landX;
    slot.landZ = landZ;
    slot.x = seat.x;
    slot.z = seat.z;
    slot.yaw = v.pose.yaw - Math.PI * 0.45;
    slot.fleeYaw = outAngle + (Math.random() - 0.5) * 0.45;
    slot.walkDist = 0;
    slot.rig.root.visible = true;
    slot.rig.root.position.set(seat.x, seat.y, seat.z);

    this.audio.playHitchSound();
    this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.16);
  }

  private convertFieldWorkerToFleet(worker: NpcFieldWorker): FleetVehicle {
    this.hydrateFieldWorkerRig(worker);
    // Record hijacked worker ID and assign permanent unique fleet & implement IDs (zero save/load ID collisions!)
    this.hijackedWorkerIds.add(worker.id);
    const ownedVehicleId = `npc_field_owned_${this.nextShopCounter++}`;

    let attachedId: string | null = null;
    if (worker.attachedImplement) {
      const imp = worker.attachedImplement;
      attachedId = `imp_owned_${this.nextShopCounter++}`;
      const loweredByDefault = imp.kind !== 'trailer_2pts4' && !isTankerImplement(imp.kind);
      const initialCargo: CargoType =
        imp.kind === 'tanker_manure'
          ? 'manure'
          : imp.kind === 'baler_square_wheat' || imp.kind === 'bale_collector_square'
            ? 'straw_bales'
            : imp.kind === 'baler_round_silage' || imp.kind === 'bale_collector_round'
              ? 'silage'
              : 'none';
      if (initialCargo !== 'none') {
        imp.balerRig?.setCargo(initialCargo);
        imp.tankerRig?.setCargo?.(initialCargo);
        imp.specialtyRig?.setCargo?.(initialCargo, 50);
      }
      this.implements.push({
        id: attachedId,
        kind: imp.kind,
        name: imp.name,
        paintId: imp.paintId,
        x: imp.x,
        z: imp.z,
        yaw: imp.yaw,
        wheelSpinRad: imp.wheelSpinRad,
        cargo: initialCargo,
        cargoFill: initialCargo !== 'none' ? 50 : 0,
        dumpOpen: false,
        seederLowered: loweredByDefault,
        seederLidOpen: false,
        animDump: 0,
        animLid: 0,
        animDrop: loweredByDefault ? 1 : 0,
        isRented: false,
        trailerRig: imp.trailerRig,
        semiTrailerRig: imp.semiTrailerRig,
        seederRig: imp.seederRig,
        tillageRig: imp.tillageRig,
        balerRig: imp.balerRig,
        livestockRig: imp.livestockRig,
        headerRig: imp.headerRig,
        tankerRig: imp.tankerRig,
        specialtyRig: imp.specialtyRig,
      });
    }

    const isCombine = isCombineKind(worker.kind);
    const converted: FleetVehicle = {
      id: ownedVehicleId,
      kind: worker.kind,
      name: worker.name.replace(' (Поле NPC)', ' (Перехоплено)'),
      pose: {
        x: worker.x,
        z: worker.z,
        yaw: worker.yaw,
        speed: Math.min(worker.speedMs, 2.0),
        steerAngle: worker.steerAngle,
        wheelSpinRad: worker.wheelSpinRad,
        pitchLean: 0,
        rollLean: 0,
      },
      appearance: {
        headlightsOn: this.timeOfDay === 'night',
        hazardsOn: false,
        leftDoorOpen: true,
        rightDoorOpen: false,
        hoodOpen: false,
        rearOpen: false,
        paintId: worker.paintId,
      },
      anim: { leftDoor: 0.94, rightDoor: 0, hood: 0, rear: 0 },
      cargo: isCombine ? (worker.attachedImplement?.kind === 'header_corn_8row' ? 'corn' : 'grain') : 'none',
      combineHeaderActive: worker.kind === 'combine' ? true : undefined,
      combineTankFill: isCombine ? 35 : undefined,
      fuel: 92,
      dirt: 16,
      atDealership: false,
      isRented: false,
      attachedImplementId: attachedId,
      t25Rig: worker.t25Rig,
      additionalRig: worker.additionalRig,
    };

    this.fleet.push(converted);
    return converted;
  }

  private isHijackedVehicle(v: FleetVehicle): boolean {
    return v.id.startsWith('npc_field_owned_') || v.id.startsWith('npc_car_owned_');
  }

  private isHijackedImplement(imp: WorldImplement): boolean {
    return imp.id.startsWith('imp_owned_');
  }

  private getHijackedSellPrice(kind: VehicleKind | ImplementKind, category: 'vehicle' | 'implement'): number {
    const item = SHOP_CATALOG.find((c) => c.kind === kind);
    if (item) {
      return Math.max(1500, Math.round((item.price * 0.45) / 100) * 100);
    }
    return category === 'vehicle' ? 9500 : 4500;
  }

  public sellHijackedAsset(id: string, category: 'vehicle' | 'implement'): boolean {
    if (category === 'vehicle') {
      const idx = this.fleet.findIndex((v) => v.id === id && this.isHijackedVehicle(v));
      if (idx < 0) return false;
      const veh = this.fleet[idx];
      const sellPrice = this.getHijackedSellPrice(veh.kind, 'vehicle');

      // Detach any attached implement so it stays safely parked in the world
      veh.attachedImplementId = null;

      // Remove 3D model from scene and dispose GPU resources
      if (veh.nivaRig) this.scene.remove(veh.nivaRig.root);
      if (veh.zilRig) this.scene.remove(veh.zilRig.root);
      if (veh.kamazRig) this.scene.remove(veh.kamazRig.root);
      if (veh.t25Rig) {
        this.scene.remove(veh.t25Rig.root);
        veh.t25Rig.dispose();
      }
      if (veh.additionalRig) {
        this.scene.remove(veh.additionalRig.root);
        veh.additionalRig.dispose();
      }

      this.fleet.splice(idx, 1);

      // If the player was driving this hijacked vehicle, switch cleanly to on-foot
      if (this.activeVehicleId === veh.id) {
        const fallback = this.fleet[0];
        if (fallback) {
          this.activeVehicleId = fallback.id;
        }
        if (this.playerMode === 'driving') {
          this.playerMode = 'onFoot';
          this.farmerPose.x = veh.pose.x;
          this.farmerPose.z = veh.pose.z;
          this.farmerPose.speed = 0;
          this.camDistance = 4.4;
          this.cameraSnapPending = true;
        }
      }

      this.money += sellPrice;
      this.audio.playChime(true);
      this.saveGameState(false);
      this.showBanner(`Продано угнану техніку «${veh.name}» (+${sellPrice} ₴)!`);
      this.emitHud();
      return true;
    }

    const idx = this.implements.findIndex((imp) => imp.id === id && this.isHijackedImplement(imp));
    if (idx < 0) return false;
    const imp = this.implements[idx];
    const sellPrice = this.getHijackedSellPrice(imp.kind, 'implement');

    // Detach from any towing vehicle before removing
    for (const v of this.fleet) {
      if (v.attachedImplementId === imp.id) {
        v.attachedImplementId = null;
      }
    }

    const rig =
      imp.trailerRig ??
      imp.semiTrailerRig ??
      imp.seederRig ??
      imp.tillageRig ??
      imp.balerRig ??
      imp.livestockRig ??
      imp.headerRig ??
      imp.tankerRig ??
      imp.specialtyRig;
    if (rig) {
      this.scene.remove(rig.root);
      rig.dispose();
    }

    this.implements.splice(idx, 1);
    this.money += sellPrice;
    this.audio.playChime(true);
    this.saveGameState(false);
    this.showBanner(`Продано угнаний агрегат «${imp.name}» (+${sellPrice} ₴)!`);
    this.emitHud();
    return true;
  }

  public buyField(fieldId?: string): boolean {
    const refX = this.playerMode === 'onFoot' ? this.farmerPose.x : this.getActiveVehicle().pose.x;
    const refZ = this.playerMode === 'onFoot' ? this.farmerPose.z : this.getActiveVehicle().pose.z;
    const field = fieldId
      ? MAP_FIELDS.find((f) => f.id === fieldId)
      : MAP_FIELDS.find(
          (f) =>
            !this.ownedFieldIds.has(f.id) &&
            Math.abs(refX - f.x) <= f.width * 0.5 + 14 &&
            Math.abs(refZ - f.z) <= f.length * 0.5 + 14,
        );
    if (!field) return false;
    if (this.ownedFieldIds.has(field.id)) {
      this.showBanner(`Поле «${field.label}» вже належить вам!`);
      this.emitHud();
      return false;
    }
    if (this.money < field.price) {
      this.showBanner(`Недостатньо коштів! Для купівлі «${field.label}» потрібно ${field.price} ₴`);
      this.emitHud();
      return false;
    }
    this.money -= field.price;
    this.ownedFieldIds.add(field.id);
    this.audio.playChime(true);
    this.saveGameState(false);
    this.showBanner(`Куплено поле «${field.label}» (-${field.price} ₴)! Тепер це ваша земля!`);
    this.emitHud();
    return true;
  }

  private convertTrafficActorToFleet(actor: TrafficActor): FleetVehicle {
    this.hydrateTrafficActorRig(actor);
    // Assign permanent unique owned IDs — zero SpotLight creation, zero shader recompile!
    const ownedCarId = `npc_car_owned_${this.nextShopCounter++}`;

    // If hijacking a highway MAN TGX towing a Wielton Semi-Trailer, transfer the semi-trailer hitched!
    let attachedSemiId: string | null = null;
    if (actor.attachedSemiTrailer) {
      const st = actor.attachedSemiTrailer;
      attachedSemiId = `imp_owned_${this.nextShopCounter++}`;
      st.rig.setHitched(true);
      this.implements.push({
        id: attachedSemiId,
        kind: 'semi_trailer_grain',
        name: 'Напівпричіп Wielton',
        paintId: 'alpine',
        x: st.x,
        z: st.z,
        yaw: st.yaw,
        wheelSpinRad: st.wheelSpinRad,
        cargo: st.cargo,
        cargoFill: st.cargo !== 'none' ? 100 : 0,
        dumpOpen: false,
        seederLowered: false,
        seederLidOpen: false,
        animDump: 0,
        animLid: 0,
        animDrop: 0,
        isRented: false,
        semiTrailerRig: st.rig,
      });
    }

    const cleanName = actor.name
      .replace(' (Траса)', ' (Перехоплено)')
      .replace(' (Ліс)', ' (Перехоплено)');

    const converted: FleetVehicle = {
      id: ownedCarId,
      kind: actor.kind,
      name: cleanName,
      pose: {
        x: actor.x,
        z: actor.z,
        yaw: actor.yaw,
        speed: Math.min(actor.speedMs, 3.0),
        steerAngle: 0,
        wheelSpinRad: actor.wheelSpinRad,
        pitchLean: 0,
        rollLean: 0,
      },
      appearance: {
        headlightsOn: this.timeOfDay === 'night',
        hazardsOn: false,
        leftDoorOpen: true,
        rightDoorOpen: false,
        hoodOpen: false,
        rearOpen: false,
        paintId: actor.paintId,
      },
      anim: { leftDoor: 0.94, rightDoor: 0, hood: 0, rear: 0 },
      cargo: 'none',
      fuel: 88,
      dirt: 10,
      atDealership: false,
      isRented: false,
      attachedImplementId: attachedSemiId,
      nivaRig: actor.nivaRig,
      zilRig: actor.zilRig,
      kamazRig: actor.kamazRig,
      t25Rig: actor.t25Rig,
      additionalRig: actor.additionalRig,
    };

    this.fleet.push(converted);
    return converted;
  }

  /**
   * Purchases OR Rents a machine/implement from the Shop in a chosen Paint Color,
   * deducting price or rentPrice and spawning it physically at the SW Town Dealership bays.
   */
  public claimShopVehicle(
    catalogId: string,
    paintId?: PaintPresetId,
    mode: 'buy' | 'rent' = 'buy',
  ): boolean {
    const item = SHOP_CATALOG.find((c) => c.id === catalogId);
    if (!item) return false;

    const chosenPaint = paintId ?? item.defaultPaintId;
    const cost = mode === 'rent' ? item.rentPrice : item.price;
    if (this.money < cost) {
      this.showBanner(`Недостатньо коштів! Потрібно ${cost} ₴`);
      this.emitHud();
      return false;
    }

    this.money -= cost;

    const bayIdx = (this.nextShopCounter - 1) % DEALERSHIP_SPAWN_BAYS.length;
    const bay = DEALERSHIP_SPAWN_BAYS[bayIdx];
    const id = `shop_${this.nextShopCounter++}`;

    let sx = bay.x;
    let sz = bay.z;
    for (const existing of this.fleet) {
      if (Math.hypot(existing.pose.x - sx, existing.pose.z - sz) < 4.5) {
        sx -= 5.2;
      }
    }
    for (const imp of this.implements) {
      if (Math.hypot(imp.x - sx, imp.z - sz) < 4.5) {
        sx -= 5.2;
      }
    }

    if (item.category === 'implement') {
      const impKind = item.kind as ImplementKind;
      const paintHex = getPaintPreset(chosenPaint).hex;
      if (impKind === 'trailer_2pts4') {
        const trailerRig = buildTrailer2Pts4(this.materials, { paintHex });
        this.scene.add(trailerRig.root);
        this.implements.push({
          id,
          kind: 'trailer_2pts4',
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          trailerRig,
        });
      } else if (impKind === 'seeder_sz36') {
        const seederRig = buildSeederSz36(this.materials, { paintHex });
        this.scene.add(seederRig.root);
        this.implements.push({
          id,
          kind: 'seeder_sz36',
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          seederRig,
        });
      } else if (impKind === 'semi_trailer_grain') {
        const semiTrailerRig = buildSemiTrailerGrain(paintHex);
        this.scene.add(semiTrailerRig.root);
        this.implements.push({
          id,
          kind: 'semi_trailer_grain',
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          semiTrailerRig,
        });
      } else if (impKind === 'baler_square_wheat' || impKind === 'baler_round_silage') {
        const balerRig =
          impKind === 'baler_square_wheat'
            ? buildSquareWheatBaler(paintHex)
            : buildRoundSilageBaler(paintHex);
        this.scene.add(balerRig.root);
        this.implements.push({
          id,
          kind: impKind,
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          balerRig,
        });
      } else if (impKind === 'livestock_trailer') {
        const livestockRig = buildLivestockTrailer(paintHex);
        this.scene.add(livestockRig.root);
        this.implements.push({
          id,
          kind: 'livestock_trailer',
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          livestockRig,
        });
      } else if (impKind === 'header_grain_7m' || impKind === 'header_corn_8row') {
        const headerRig = buildCombineHeader(impKind, paintHex);
        this.scene.add(headerRig.root);
        this.implements.push({
          id,
          kind: impKind,
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: true,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 1,
          isRented: mode === 'rent',
          headerRig,
        });
      } else if (impKind === 'tanker_water' || impKind === 'tanker_manure' || impKind === 'tanker_milk') {
        const tankerRig = buildTankerTrailer(impKind, paintHex);
        this.scene.add(tankerRig.root);
        this.implements.push({
          id,
          kind: impKind,
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          tankerRig,
        });
      } else if (
        impKind === 'cultivator_wide_8m' ||
        impKind === 'seeder_amazone_6m' ||
        impKind === 'semi_trailer_timber' ||
        impKind === 'semi_trailer_lowloader' ||
        impKind === 'bale_collector_square' ||
        impKind === 'bale_collector_round'
      ) {
        const specialtyRig =
          impKind === 'cultivator_wide_8m'
            ? buildWideCultivator8m(paintHex)
            : impKind === 'seeder_amazone_6m'
              ? buildAmazoneSeeder6m(paintHex)
              : impKind === 'semi_trailer_timber'
                ? buildTimberSemiTrailer(paintHex)
                : impKind === 'semi_trailer_lowloader'
                  ? buildLowloaderSemiTrailer(paintHex)
                  : impKind === 'bale_collector_square'
                    ? buildSquareBaleCollector(paintHex)
                    : buildRoundBaleCollector(paintHex);
        this.scene.add(specialtyRig.root);
        this.implements.push({
          id,
          kind: impKind,
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          specialtyRig,
          carriedVehicleId: null,
        });
      } else if (impKind === 'plow_5furrow' || impKind === 'cultivator_kps4') {
        const tillageRig = buildTillageImplement(impKind, paintHex);
        this.scene.add(tillageRig.root);
        this.implements.push({
          id,
          kind: impKind,
          name: item.name,
          paintId: chosenPaint,
          x: sx,
          z: sz,
          yaw: bay.yaw,
          wheelSpinRad: 0,
          cargo: 'none',
          dumpOpen: false,
          seederLowered: false,
          seederLidOpen: false,
          animDump: 0,
          animLid: 0,
          animDrop: 0,
          isRented: mode === 'rent',
          tillageRig,
        });
      }
    } else {
      const vKind = item.kind as VehicleKind;
      const rigs = this.buildVehicleRig(vKind, chosenPaint, true);
      const fleetItem: FleetVehicle = {
        id,
        kind: vKind,
        name: mode === 'rent' ? `${item.name} (Оренда)` : item.name,
        pose: {
          x: sx,
          z: sz,
          yaw: bay.yaw,
          speed: 0,
          steerAngle: 0,
          wheelSpinRad: 0,
          pitchLean: 0,
          rollLean: 0,
        },
        appearance: {
          headlightsOn: false,
          hazardsOn: false,
          leftDoorOpen: false,
          rightDoorOpen: false,
          hoodOpen: false,
          rearOpen: false,
          paintId: chosenPaint,
        },
        anim: { leftDoor: 0, rightDoor: 0, hood: 0, rear: 0 },
        cargo: 'none',
        fuel: 100,
        dirt: 0,
        atDealership: true,
        isRented: mode === 'rent',
        attachedImplementId: null,
        ...rigs,
      };
      this.fleet.push(fleetItem);
    }

    this.pendingDelivery = {
      vehicleId: id,
      x: sx,
      z: sz,
      label: `${item.name} на Майданчику техніки`,
    };
    this.audio.playChime(false);
    this.syncVehicleVisuals();
    this.syncAllTransforms();
    this.saveGameState(false);
    this.showBanner(
      `${mode === 'rent' ? 'Орендовано' : 'Куплено'} (-${cost} ₴): ${item.name}! Заберіть у Магазині`,
    );
    this.emitHud();
    return true;
  }

  public toggleHitchImplement() {
    if (this.playerMode !== 'driving' || this.drivingTrain) return;
    const av = this.getActiveVehicle();
    if (!isTractorKind(av.kind) && av.kind !== 'man' && !isCombineKind(av.kind)) {
      this.triggerHorn();
      return;
    }

    if (av.attachedImplementId) {
      const prev = this.getAttachedImplement(av);
      prev?.semiTrailerRig?.setHitched(false);
      prev?.specialtyRig?.setHitched?.(false);
      av.attachedImplementId = null;
      this.audio.playHitchSound();
      this.saveGameState(false);
      this.showBanner(`Відчеплено: ${prev?.name ?? 'інвентар'}`);
      this.emitHud();
      return;
    }

    const hitchPos = this.getTractorHitchWorldPos(av);
    let closest: WorldImplement | null = null;
    let bestD = av.kind === 'man' || isCombineKind(av.kind) ? 6.8 : 5.5;
    for (const imp of this.implements) {
      if (!canVehicleHitchImplement(av.kind, imp.kind)) continue;
      const d = Math.hypot(imp.x - hitchPos.x, imp.z - hitchPos.z);
      if (d < bestD) {
        bestD = d;
        closest = imp;
      }
    }

    if (closest) {
      av.attachedImplementId = closest.id;
      if (isHeaderImplement(closest.kind)) {
        closest.x = hitchPos.x;
        closest.z = hitchPos.z;
        closest.yaw = av.pose.yaw;
      } else {
        // Couple kingpin / drawbar eye cleanly onto fifth-wheel / hitch without fake movement spike!
        closest.x = hitchPos.x;
        closest.z = hitchPos.z;
        let diff = av.pose.yaw - closest.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 1.22) {
          closest.yaw = av.pose.yaw - Math.sign(diff) * 1.22;
        }
      }
      closest.semiTrailerRig?.setHitched(true);
      closest.specialtyRig?.setHitched?.(true);
      this.audio.playHitchSound();
      this.saveGameState(false);
      this.showBanner(`Причеплено: ${closest.name}`);
      this.emitHud();
    } else {
      this.showBanner(
        isCombineKind(av.kind)
          ? 'Під’їдьте передом комбайна до зернової чи кукурудзяної жатки [G]'
          : av.kind === 'man'
            ? 'Під’їдьте сідлом MAN TGX під напівпричіп Wielton [G]'
            : 'Під’їдьте задом трактора до плуга, культиватора, причепа, бочки чи тюкувача [G]',
      );
      this.emitHud();
    }
  }

  public buyAnimal(animalId: 'cow' | 'sheep' | 'pig', loadToTrailer = false): boolean {
    const spec = ZOO_CATALOG.find((a) => a.id === animalId);
    if (!spec) return false;
    if (this.money < spec.price) {
      this.showBanner(`Недостатньо коштів! ${spec.name} коштує ${spec.price} ₴`);
      this.emitHud();
      return false;
    }

    const av = this.getActiveVehicle();
    const imp = this.getAttachedImplement(av);
    if (loadToTrailer) {
      if (!imp || imp.kind !== 'livestock_trailer') {
        this.showBanner('Спочатку причепіть Скотовоз-причіп Fliegl [G] до трактора!');
        this.emitHud();
        return false;
      }
      if (imp.cargo !== 'none') {
        this.showBanner('Скотовоз уже завантажений — спочатку вивантажте тварин у звіринці [X]!');
        this.emitHud();
        return false;
      }
      this.money -= spec.price;
      imp.cargo = spec.cargoType;
      imp.livestockRig?.setCargo(spec.cargoType);
      this.audio.playChime(true);
      this.showBanner(`Завантажено у скотовоз: ${spec.name}! Везіть у «${spec.targetPastureLabel}» [X]`);
      this.emitHud();
      return true;
    }

    this.money -= spec.price;
    this.farmWorld.addLivestockAnimal(animalId);
    if (animalId === 'cow') this.ownedAnimals.cows += 1;
    else if (animalId === 'sheep') this.ownedAnimals.sheep += 1;
    else this.ownedAnimals.pigs += 1;
    this.audio.playChime(true);
    this.showBanner(`Куплено: ${spec.name} (-${spec.price} ₴)! Доставлено в «${spec.targetPastureLabel}»`);
    this.emitHud();
    return true;
  }

  public sellAnimal(animalId: 'cow' | 'sheep' | 'pig'): boolean {
    const spec = ZOO_CATALOG.find((a) => a.id === animalId);
    if (!spec) return false;
    const currentCount =
      animalId === 'cow'
        ? this.ownedAnimals.cows
        : animalId === 'sheep'
          ? this.ownedAnimals.sheep
          : this.ownedAnimals.pigs;
    if (currentCount <= 0) {
      this.showBanner(`У загоні немає тварин для продажу (${spec.name})!`);
      this.emitHud();
      return false;
    }

    const sellPrice = Math.round(spec.price * 0.75);
    if (animalId === 'cow') this.ownedAnimals.cows -= 1;
    else if (animalId === 'sheep') this.ownedAnimals.sheep -= 1;
    else this.ownedAnimals.pigs -= 1;

    this.farmWorld.removeLivestockAnimal(animalId);
    this.addMoney(sellPrice);
    this.audio.playChime(true);
    this.showBanner(`Продано тварину: ${spec.name} (+${sellPrice.toLocaleString('uk-UA')} ₴)!`);
    this.emitHud();
    return true;
  }

  public teleportToZooShop() {
    if (this.playerMode !== 'onFoot') {
      const av = this.getActiveVehicle();
      av.pose.speed = 0;
      av.appearance.leftDoorOpen = false;
      this.playerMode = 'onFoot';
      this.enterExitTimer = 0;
    }
    this.farmerPose.x = ZOO_SHOP_POS.x;
    this.farmerPose.z = ZOO_SHOP_POS.z + 10;
    this.farmerPose.yaw = Math.PI;
    this.farmerPose.speed = 0;
    this.camDistance = 5.2;
    this.camOrbitYaw = 0;
    this.cameraSnapPending = true;
    this.syncAllTransforms();
    this.showBanner('Локація: Зоомагазин — натисніть [Z], щоб купити тварин');
    this.emitHud();
  }

  public deliverBalesToDepot(): boolean {
    if (this.playerMode !== 'driving') return false;
    const av = this.getActiveVehicle();
    if (Math.hypot(av.pose.x - BALE_DEPOT_POS.x, av.pose.z - BALE_DEPOT_POS.z) > BALE_DEPOT_POS.radius + 8) {
      return false;
    }
    const imp = this.getAttachedImplement(av);
    const holderIsImp = isCargoTrailerImplement(imp);
    const activeCargo = holderIsImp && imp ? imp.cargo : av.cargo;
    if (activeCargo !== 'hay' && activeCargo !== 'silage' && activeCargo !== 'straw_bales') {
      this.showBanner('Сюди везіть Тюки соломи, Сіно або Силос із поля №3!');
      this.emitHud();
      return false;
    }
    const basePay = activeCargo === 'silage' ? 3200 : activeCargo === 'straw_bales' ? 2600 : 2100;
    const fillRatio = holderIsImp && imp ? Math.max(0.25, (imp.cargoFill ?? 100) / 100) : 1.0;
    const holderKind = holderIsImp && imp ? imp.kind : av.kind;
    const payout = Math.round(basePay * getCargoPayoutMultiplier(holderKind) * fillRatio);
    this.addMoney(payout);
    if (holderIsImp && imp) {
      imp.cargo = 'none';
      imp.cargoFill = 0;
      imp.trailerRig?.setCargo('none');
      imp.semiTrailerRig?.setCargo('none');
      imp.balerRig?.setCargo('none');
      imp.specialtyRig?.setCargo?.('none', 0);
      imp.dumpOpen = true;
      imp.baleUnloadCooldown = 2.5;
    } else {
      av.cargo = 'none';
      this.applyVehicleCargoVisual(av);
    }
    this.audio.playChime(true);
    this.showBanner(`Прийнято тюки/силос на складі: +${payout} ₴!`);
    this.emitHud();
    return true;
  }

  private addMoney(amount: number) {
    this.money += amount;
    if (!this.firstCapitalAwarded && this.money >= FIRST_CAPITAL_TARGET) {
      this.firstCapitalAwarded = true;
      this.showBanner(`ВІТАЄМО! Перший капітал ${FIRST_CAPITAL_TARGET.toLocaleString('uk-UA')} ₴ досягнуто!`);
    }
  }

  public deliverToSpecialStation(): boolean {
    if (this.drivingTrain) return this.handleTrainStationAction();
    if (this.playerMode !== 'driving') return false;
    const av = this.getActiveVehicle();
    const imp = this.getAttachedImplement(av);
    const activeCargo = isCargoTrailerImplement(imp) && imp ? imp.cargo : av.cargo;

    // 1. Water Tower Station -> Fill Water Tanker (МЖТ-10 or ZIL-130 Tanker!)
    if (Math.hypot(av.pose.x - WATER_STATION_POS.x, av.pose.z - WATER_STATION_POS.z) <= WATER_STATION_POS.radius + 7) {
      if (imp?.kind === 'tanker_water') {
        imp.cargo = 'water';
        imp.tankerRig?.setCargo('water');
        this.audio.playChime(false);
        this.showBanner('Бочку МЖТ-10 наповнено чистою водою! Везіть напувати тварин у звіринці [X]');
        this.emitHud();
        return true;
      }
      if (av.kind === 'zil130_tanker') {
        av.cargo = 'water';
        this.audio.playChime(false);
        this.showBanner('ЗІЛ-130 Молоковоз наповнено чистою водою! Везіть напувати тварин у звіринці [X]');
        this.emitHud();
        return true;
      }
      this.showBanner('Для забору води причепіть Бочку для води МЖТ-10 [G] або підʼїдьте ЗІЛ-130 Молоковозом!');
      this.emitHud();
      return false;
    }

    // 2. Dairy Station (Фермерський або Міський Молокозавод) -> Sell White Milk from Milk Tanker or ZIL-130 Milk Tanker!
    const atFarmDairy =
      Math.hypot(av.pose.x - DAIRY_STATION_POS.x, av.pose.z - DAIRY_STATION_POS.z) <= DAIRY_STATION_POS.radius + 7;
    const atCityDairy =
      Math.hypot(av.pose.x - CITY_DAIRY_PLANT_POS.x, av.pose.z - CITY_DAIRY_PLANT_POS.z) <= 24;
    if (atFarmDairy || atCityDairy) {
      if (activeCargo === 'milk') {
        const payout = atCityDairy ? 4600 : 3600;
        this.addMoney(payout);
        if (imp) {
          imp.cargo = 'none';
          imp.tankerRig?.setCargo('none');
        } else {
          av.cargo = 'none';
          this.applyVehicleCargoVisual(av);
        }
        this.audio.playChime(true);
        this.showBanner(
          atCityDairy
            ? `Біле молоко здано на Молокозавод Міста: +${payout.toLocaleString('uk-UA')} ₴!`
            : `Біле молоко здано на Молокозавод: +${payout.toLocaleString('uk-UA')} ₴!`,
        );
        this.emitHud();
        return true;
      }
      this.showBanner('На Молокозавод везіть біле молоко корів і овець у ЗІЛ-130 Молоковозі або Бочці-молоковозі!');
      this.emitHud();
      return false;
    }

    // 3. Manure & Compost Station -> Sell Manure/Slurry from Joskin Tanker!
    if (Math.hypot(av.pose.x - MANURE_STATION_POS.x, av.pose.z - MANURE_STATION_POS.z) <= MANURE_STATION_POS.radius + 7) {
      if (activeCargo === 'manure') {
        const payout = 2900;
        this.addMoney(payout);
        if (imp) {
          imp.cargo = 'none';
          imp.tankerRig?.setCargo('none');
        } else {
          av.cargo = 'none';
          this.applyVehicleCargoVisual(av);
        }
        this.audio.playChime(true);
        this.showBanner(`Перегній / гноївку здано на переробку: +${payout.toLocaleString('uk-UA')} ₴!`);
        this.emitHud();
        return true;
      }
      this.showBanner('Сюди везіть перегній у Бочці для гною Joskin зі звіринців!');
      this.emitHud();
      return false;
    }
    return false;
  }

  public deliverFeedToLivestock(): boolean {
    if (this.playerMode !== 'driving') return false;
    const av = this.getActiveVehicle();
    const nearLivestock = FARM_ZONES.find(
      (z) => z.kind === 'livestock' && Math.hypot(av.pose.x - z.x, av.pose.z - z.z) <= 38,
    );
    if (!nearLivestock) return false;
    const imp = this.getAttachedImplement(av);
    const holderIsTrailer = isCargoTrailerImplement(imp);
    const activeCargo = holderIsTrailer && imp ? imp.cargo : av.cargo;

    // 1. Unload live animals transported in Fliegl Livestock Trailer!
    if (
      imp?.kind === 'livestock_trailer' &&
      (activeCargo === 'livestock_cows' || activeCargo === 'livestock_sheep' || activeCargo === 'livestock_pigs')
    ) {
      const aKind =
        activeCargo === 'livestock_cows' ? 'cow' : activeCargo === 'livestock_sheep' ? 'sheep' : 'pig';
      this.farmWorld.addLivestockAnimal(aKind);
      if (aKind === 'cow') this.ownedAnimals.cows += 1;
      else if (aKind === 'sheep') this.ownedAnimals.sheep += 1;
      else this.ownedAnimals.pigs += 1;
      imp.cargo = 'none';
      imp.livestockRig?.setCargo('none');
      imp.dumpOpen = true;
      this.addMoney(500);
      this.audio.playChime(true);
      this.showBanner(`Тварин успішно доставлено у «${nearLivestock.label}»! (+500 ₴ за доставку)`);
      this.emitHud();
      return true;
    }

    // 2. Water Tanker (towed tanker_water OR ZIL-130 Tanker!) -> Refill livestock water troughs!
    if ((imp?.kind === 'tanker_water' || av.kind === 'zil130_tanker') && activeCargo === 'water') {
      if (imp?.kind === 'tanker_water') {
        imp.cargo = 'none';
        imp.tankerRig?.setCargo('none');
      } else {
        av.cargo = 'none';
      }
      this.livestockCare.waterLevel = 100;
      this.livestockCare.cowsMilkReady = Math.min(8, this.livestockCare.cowsMilkReady + 2);
      this.livestockCare.sheepMilkReady = Math.min(8, this.livestockCare.sheepMilkReady + 2);
      this.audio.playChime(true);
      this.showBanner(`Тварин напоєно водою (${nearLivestock.label})! Надої білого молока зросли!`);
      this.emitHud();
      return true;
    }

    // 3. White Milk Tanker (towed tanker_milk OR self-propelled ZIL-130 Milk Tanker!) -> Pump white milk from Cows or Sheep!
    if ((imp?.kind === 'tanker_milk' || av.kind === 'zil130_tanker') && activeCargo === 'none') {
      if (nearLivestock.id === 'pasture_cows' || nearLivestock.id === 'sheepfold') {
        const isCows = nearLivestock.id === 'pasture_cows';
        const avail = isCows ? this.livestockCare.cowsMilkReady : this.livestockCare.sheepMilkReady;
        if (avail <= 0) {
          this.showBanner('Молоко ще накопичується — підвезіть воду або сіно тваринам!');
          this.emitHud();
          return false;
        }
        if (isCows) this.livestockCare.cowsMilkReady -= 1;
        else this.livestockCare.sheepMilkReady -= 1;
        if (imp?.kind === 'tanker_milk') {
          imp.cargo = 'milk';
          imp.tankerRig?.setCargo('milk');
        } else {
          av.cargo = 'milk';
        }
        this.audio.playChime(false);
        this.showBanner('Завантажено свіже біле молоко! Везіть на Молокозавод Міста (+4 600 ₴) або Ферми [X]!');
        this.emitHud();
        return true;
      }
      this.showBanner('Біле молоко можна набрати у Коровнику або Кошарі овець!');
      this.emitHud();
      return false;
    }

    // 4. Manure Tanker (Joskin) -> Pump manure/slurry from Cows/Pigs/Sheep!
    if (imp?.kind === 'tanker_manure' && activeCargo === 'none') {
      if (this.livestockCare.manureReady <= 0) {
        this.showBanner('Перегною ще замало — підвезіть солому чи корм тваринам!');
        this.emitHud();
        return false;
      }
      this.livestockCare.manureReady -= 1;
      imp.cargo = 'manure';
      imp.tankerRig?.setCargo('manure');
      this.audio.playChime(false);
      this.showBanner('Завантажено перегній у Joskin! Везіть на станцію «Прийом перегною» (+2 900 ₴)!');
      this.emitHud();
      return true;
    }

    // 5. Feed / Hay / Silage / Straw delivery to animals!
    if (
      activeCargo !== 'hay' &&
      activeCargo !== 'grain' &&
      activeCargo !== 'corn' &&
      activeCargo !== 'barley' &&
      activeCargo !== 'silage' &&
      activeCargo !== 'straw_bales'
    ) {
      this.showBanner(`Для «${nearLivestock.label}» привезіть Воду, Сіно, Силос, Солому або Зерно!`);
      this.emitHud();
      return false;
    }
    const basePay =
      activeCargo === 'silage'
        ? 2800
        : activeCargo === 'grain' || activeCargo === 'corn'
          ? 2400
          : activeCargo === 'straw_bales'
            ? 2100
            : 1800;
    const holderKind = holderIsTrailer && imp ? imp.kind : av.kind;
    const fillRatio = holderIsTrailer && imp ? Math.max(0.25, (imp.cargoFill ?? 100) / 100) : 1.0;
    const payout = Math.round(basePay * getCargoPayoutMultiplier(holderKind) * fillRatio);
    this.addMoney(payout);
    this.livestockCare.feedLevel = 100;
    this.livestockCare.manureReady = Math.min(8, this.livestockCare.manureReady + 2);
    this.livestockCare.cowsMilkReady = Math.min(8, this.livestockCare.cowsMilkReady + 1);
    this.livestockCare.sheepMilkReady = Math.min(8, this.livestockCare.sheepMilkReady + 1);
    if (holderIsTrailer && imp) {
      imp.cargo = 'none';
      imp.cargoFill = 0;
      imp.trailerRig?.setCargo('none');
      imp.semiTrailerRig?.setCargo('none');
      imp.balerRig?.setCargo('none');
      imp.specialtyRig?.setCargo?.('none', 0);
      imp.dumpOpen = true;
      imp.baleUnloadCooldown = 2.5;
    } else {
      av.cargo = 'none';
      this.applyVehicleCargoVisual(av);
    }
    this.audio.playChime(true);
    this.showBanner(`Тварин нагодовано (${nearLivestock.label}): +${payout} ₴! Молоко й перегній готові до вивезення!`);
    this.emitHud();
    return true;
  }

  public toggleTrailerDump() {
    if (this.drivingTrain) {
      this.handleTrainStationAction();
      return;
    }
    const av = this.getActiveVehicle();
    if (isCombineKind(av.kind)) {
      this.toggleCombineTransfer();
      return;
    }
    if (this.deliverToSpecialStation()) return;
    const imp = this.getAttachedImplement(av);
    const activeCargo = isCargoTrailerImplement(imp) && imp ? imp.cargo : av.cargo;

    // 1. If near Bale & Silage Depot with hay/silage/straw_bales, [X] sells bales immediately!
    if (
      Math.hypot(av.pose.x - BALE_DEPOT_POS.x, av.pose.z - BALE_DEPOT_POS.z) <= BALE_DEPOT_POS.radius + 8 &&
      (activeCargo === 'hay' || activeCargo === 'silage' || activeCargo === 'straw_bales')
    ) {
      this.deliverBalesToDepot();
      return;
    }

    // 2. If near a livestock pasture with feed, tanker, or transported livestock, [X] interacts immediately!
    const nearLivestock = FARM_ZONES.find(
      (z) => z.kind === 'livestock' && Math.hypot(av.pose.x - z.x, av.pose.z - z.z) <= 38,
    );
    if (
      nearLivestock &&
      (isTankerImplement(imp?.kind) ||
        activeCargo === 'hay' ||
        activeCargo === 'grain' ||
        activeCargo === 'corn' ||
        activeCargo === 'barley' ||
        activeCargo === 'silage' ||
        activeCargo === 'straw_bales' ||
        activeCargo === 'livestock_cows' ||
        activeCargo === 'livestock_sheep' ||
        activeCargo === 'livestock_pigs')
    ) {
      this.deliverFeedToLivestock();
      return;
    }

    // 0. Timber Loading in Pine Forest / Selling at Sawmill (-564, 30) or Port Elevator!
    const isTimberHauler = av.kind === 'forestry_forwarder' || imp?.kind === 'semi_trailer_timber';
    if (isTimberHauler) {
      const forestZone = FARM_ZONES.find((z) => z.id === 'forest');
      const nearForest = forestZone && Math.hypot(av.pose.x - forestZone.x, av.pose.z - forestZone.z) <= 55;
      const nearSawmill = Math.hypot(av.pose.x - -564, av.pose.z - 30) <= 38;
      const nearPort = Math.hypot(av.pose.x - 630, av.pose.z - 462) <= 38;
      if (activeCargo === 'none' && nearForest) {
        if (imp?.kind === 'semi_trailer_timber') {
          imp.cargo = 'timber';
          imp.specialtyRig?.setCargo?.('timber');
        } else {
          av.cargo = 'timber';
          av.additionalRig?.setCargo?.('timber');
        }
        this.audio.playChime(false);
        this.showBanner('Колоди завантажено! Везіть деревину на Лісопилку (Захід) або в Порт [X]!');
        this.emitHud();
        return;
      }
      if (activeCargo === 'timber' && (nearSawmill || nearPort)) {
        const payout = imp?.kind === 'semi_trailer_timber' ? 5600 : 3800;
        this.addMoney(payout);
        this.completedMissions += 1;
        if (imp?.kind === 'semi_trailer_timber') {
          imp.cargo = 'none';
          imp.specialtyRig?.setCargo?.('none');
        } else {
          av.cargo = 'none';
          av.additionalRig?.setCargo?.('none');
        }
        this.audio.playChime(true);
        this.showBanner(`Деревину здано на Лісопилку/Порт: +${payout.toLocaleString('uk-UA')} ₴!`);
        this.emitHud();
        return;
      }
    }

    // 0b. Low-Loader Equipment Carrier Semi-Trailer: toggle ramps + load/unload nearby vehicle onto the flatbed!
    if (imp?.kind === 'semi_trailer_lowloader') {
      imp.dumpOpen = !imp.dumpOpen;
      if (imp.carriedVehicleId) {
        // Unload carried machine safely behind ramps!
        const carried = this.fleet.find((v) => v.id === imp.carriedVehicleId);
        if (carried) {
          carried.pose.x = imp.x - Math.sin(imp.yaw) * 12.2;
          carried.pose.z = imp.z - Math.cos(imp.yaw) * 12.2;
          carried.pose.yaw = imp.yaw;
          this.showBanner(`Техніку «${carried.name}» знято з трала!`);
        }
        imp.carriedVehicleId = null;
      } else {
        // Find any nearby owned vehicle (not active MAN TGX) within 11m of the lowloader and load it onto the deck!
        const candidate = this.fleet.find(
          (v) =>
            v.id !== av.id &&
            v.kind !== 'man' &&
            Math.hypot(v.pose.x - (imp.x - Math.sin(imp.yaw) * 6.0), v.pose.z - (imp.z - Math.cos(imp.yaw) * 6.0)) <= 11.5,
        );
        if (candidate) {
          imp.carriedVehicleId = candidate.id;
          imp.dumpOpen = false;
          this.showBanner(`Техніку «${candidate.name}» завантажено на низькорамний трал!`);
        } else {
          this.showBanner(
            imp.dumpOpen
              ? 'Трал: апарелі опущено! Підженіть техніку поруч і натисніть [X] для погрузки!'
              : 'Трал: апарелі піднято',
          );
        }
      }
      this.audio.playHitchSound();
      this.emitHud();
      return;
    }

    if (
      imp &&
      (imp.kind === 'bale_collector_square' || imp.kind === 'bale_collector_round') &&
      (imp.cargo === 'straw_bales' || imp.cargo === 'silage' || imp.cargo === 'hay')
    ) {
      // Unload collected bales neatly onto the ground right behind the tilted bale-collector bed!
      const isSq = imp.kind === 'bale_collector_square';
      const maxBales = isSq ? 12 : 8;
      const curBales = Math.max(1, Math.round(((imp.cargoFill ?? 100) / 100) * maxBales));
      const sinI = Math.sin(imp.yaw);
      const cosI = Math.cos(imp.yaw);
      const rightX = cosI;
      const rightZ = -sinI;
      for (let b = 0; b < curBales; b++) {
        const col = (b % 2 === 0 ? -0.78 : 0.78);
        const row = Math.floor(b / 2);
        const backDist = 8.4 + row * 1.65;
        const bx = imp.x - sinI * backDist + rightX * col;
        const bz = imp.z - cosI * backDist + rightZ * col;
        this.farmWorld.spawnWorldBale(bx, bz, imp.yaw, isSq ? 'wheat_square' : 'silage_round');
      }
      imp.cargo = 'none';
      imp.cargoFill = 0;
      imp.specialtyRig?.setCargo?.('none', 0);
      imp.dumpOpen = true;
      imp.baleUnloadCooldown = 4.5;
      this.audio.playChime(true);
      this.showBanner(`Вивантажено тюків на землю: ${curBales} шт.! Від’їдьте вперед або натисніть [X], щоб опустити платформу.`);
      this.emitHud();
      return;
    }

    if (
      imp &&
      (imp.kind === 'trailer_2pts4' ||
        imp.kind === 'semi_trailer_grain' ||
        imp.kind === 'livestock_trailer' ||
        imp.kind === 'baler_round_silage' ||
        imp.kind === 'bale_collector_square' ||
        imp.kind === 'bale_collector_round' ||
        isTankerImplement(imp.kind))
    ) {
      imp.dumpOpen = !imp.dumpOpen;
      this.audio.playHitchSound();
      this.showBanner(
        imp.kind === 'livestock_trailer'
          ? imp.dumpOpen
            ? 'Скотовоз: трап опущено!'
            : 'Скотовоз: трап закрито'
          : imp.kind === 'baler_round_silage'
            ? imp.dumpOpen
              ? 'Тюкувач Krone: камеру відкрито!'
              : 'Тюкувач Krone: камеру закрито'
            : imp.kind === 'bale_collector_square' || imp.kind === 'bale_collector_round'
              ? imp.dumpOpen
                ? 'Тюкопідбирач: платформу перекинуто для розвантаження!'
                : 'Тюкопідбирач: платформу опущено'
              : imp.kind === 'semi_trailer_grain'
                ? imp.dumpOpen
                  ? 'Напівпричіп Wielton: піднято кузов!'
                  : 'Напівпричіп Wielton: кузов опущено'
                : isTankerImplement(imp.kind)
                  ? imp.dumpOpen
                    ? 'Клапан бочки відкрито!'
                    : 'Клапан бочки закрито'
                  : imp.dumpOpen
                    ? '2ПТС-4: висипання праворуч!'
                    : '2ПТС-4: борт закрито',
      );
      this.emitHud();
      return;
    }
    if (av.kind === 'zil130' || av.kind === 'kamaz') {
      av.appearance.rearOpen = !av.appearance.rearOpen;
      this.emitHud();
    }
  }

  public toggleCombineAuger() {
    const av = this.getActiveVehicle();
    if (!isCombineKind(av.kind)) return;
    av.combineAugerOpen = !av.combineAugerOpen;
    if (!av.combineAugerOpen) {
      av.combineTransferring = false;
    }
    this.audio.playHitchSound();
    this.showBanner(
      av.combineAugerOpen
        ? 'Шнек пересипу ВІДКРИТО — підженіть причіп/вантажівку і натисніть «Запустити пересип [X]»!'
        : 'Шнек пересипу СКЛАДЕНО',
    );
    this.emitHud();
  }

  private getReceiverBedWorldPos(imp?: WorldImplement, veh?: FleetVehicle): { x: number; z: number } | null {
    const tmp = new THREE.Vector3();
    if (imp) {
      if (imp.trailerRig) {
        imp.trailerRig.root.updateMatrixWorld(true);
        imp.trailerRig.cargoGrainMesh.getWorldPosition(tmp);
        return { x: tmp.x, z: tmp.z };
      }
      if (imp.semiTrailerRig) {
        imp.semiTrailerRig.root.updateMatrixWorld(true);
        // Semi-trailer grain bed center sits ~4.8m behind fifth-wheel kingpin
        return {
          x: imp.x - Math.sin(imp.yaw) * 4.8,
          z: imp.z - Math.cos(imp.yaw) * 4.8,
        };
      }
      return { x: imp.x, z: imp.z };
    }
    if (veh) {
      // Truck bed sits slightly behind vehicle origin
      const backOffset = veh.kind === 'kamaz' ? 1.2 : veh.kind === 'zil130' ? 0.9 : 0.4;
      return {
        x: veh.pose.x - Math.sin(veh.pose.yaw) * backOffset,
        z: veh.pose.z - Math.cos(veh.pose.yaw) * backOffset,
      };
    }
    return null;
  }

  private getCombineAugerSpoutWorldPos(combine: FleetVehicle): { x: number; z: number } {
    if (combine.additionalRig?.grainStreamMesh && (combine.animAuger ?? 0) > 0.72) {
      combine.additionalRig.root.updateMatrixWorld(true);
      const tmp = new THREE.Vector3();
      combine.additionalRig.grainStreamMesh.getWorldPosition(tmp);
      return { x: tmp.x, z: tmp.z };
    }
    const cosY = Math.cos(combine.pose.yaw);
    const sinY = Math.sin(combine.pose.yaw);
    return {
      x: combine.pose.x + cosY * 5.35 + sinY * 0.98,
      z: combine.pose.z - sinY * 5.35 + cosY * 0.98,
    };
  }

  private findCombineTransferTarget(combine: FleetVehicle): {
    type: 'implement' | 'vehicle';
    imp?: WorldImplement;
    veh?: FleetVehicle;
    label: string;
    fillPct: number;
  } | null {
    const spout = this.getCombineAugerSpoutWorldPos(combine);

    // Realistic bed hitbox (checks full 9m open top of semi-trailer as well as 2PTS-4 bed center!)
    let bestDist = Infinity;
    let bestImp: WorldImplement | null = null;
    for (const imp of this.implements) {
      if (imp.kind !== 'trailer_2pts4' && imp.kind !== 'semi_trailer_grain') continue;
      if (imp.kind === 'semi_trailer_grain') {
        const sinI = Math.sin(imp.yaw);
        const cosI = Math.cos(imp.yaw);
        const relX = (spout.x - imp.x) * cosI - (spout.z - imp.z) * sinI;
        const relBack = -((spout.x - imp.x) * sinI + (spout.z - imp.z) * cosI);
        // Open top of Wielton semi-trailer spans 0.2m..8.4m behind kingpin, width ±1.45m
        if (Math.abs(relX) <= 1.65 && relBack >= -0.4 && relBack <= 8.5) {
          const d = Math.abs(relX);
          if (d < bestDist) {
            bestDist = d;
            bestImp = imp;
          }
        }
        continue;
      }
      const bed = this.getReceiverBedWorldPos(imp);
      if (!bed) continue;
      const d = Math.hypot(bed.x - spout.x, bed.z - spout.z);
      if (d < 2.35 && d < bestDist) {
        bestDist = d;
        bestImp = imp;
      }
    }
    if (bestImp) {
      const fillPct = bestImp.cargo === 'none' ? 0 : (bestImp.cargoFill ?? 100);
      return { type: 'implement', imp: bestImp, label: bestImp.name, fillPct };
    }

    let bestVeh: FleetVehicle | null = null;
    for (const v of this.fleet) {
      if (v.id === combine.id) continue;
      if (v.kind !== 'zil130' && v.kind !== 'kamaz' && v.kind !== 'uaz452') continue;
      const bed = this.getReceiverBedWorldPos(undefined, v);
      if (!bed) continue;
      const d = Math.hypot(bed.x - spout.x, bed.z - spout.z);
      if (d < bestDist) {
        bestDist = d;
        bestVeh = v;
      }
    }
    if (bestVeh) {
      const fillPct = bestVeh.cargo === 'none' ? 0 : (bestVeh.cargoFill ?? 100);
      return { type: 'vehicle', veh: bestVeh, label: bestVeh.name, fillPct };
    }
    return null;
  }

  public toggleCombineTransfer() {
    const av = this.getActiveVehicle();
    if (!isCombineKind(av.kind)) return;
    if (av.combineTransferring) {
      av.combineTransferring = false;
      this.showBanner('Пересип зерна зупинено');
      this.emitHud();
      return;
    }
    if (!av.combineAugerOpen) {
      this.showBanner('Спочатку відкрийте шнек пересипу [O]!');
      this.emitHud();
      return;
    }
    if ((av.combineTankFill ?? 0) <= 0.5) {
      this.showBanner('Бункер комбайна порожній (0%) — накосіть зерна на полі!');
      this.emitHud();
      return;
    }
    const target = this.findCombineTransferTarget(av);
    if (!target) {
      this.showBanner('Поруч немає причепа (2ПТС-4 / Wielton) чи вантажівки під шнеком — підженіть ближче!');
      this.emitHud();
      return;
    }
    av.combineTransferring = true;
    this.audio.playHitchSound();
    this.showBanner(`Запущено пересип зерна у «${target.label}»!`);
    this.emitHud();
  }

  public selectNavElevator(elevatorId: string) {
    const elv = ELEVATORS.find((e) => e.id === elevatorId);
    if (!elv) return;
    this.selectedElevatorId = elv.id;
    this.userPickedElevator = true;
    this.gpsEnabled = true;
    this.updateRoadGpsRoute(0, true);
    this.showBanner(`GPS: ${elv.name} (${this.navRouteDistM} м)`);
    this.emitHud();
  }

  public toggleGpsNavigator() {
    this.gpsEnabled = !this.gpsEnabled;
    if (this.gpsEnabled) {
      this.updateRoadGpsRoute(0, true);
      const elv = ELEVATORS.find((e) => e.id === this.selectedElevatorId) ?? ELEVATORS[0];
      this.showBanner(`GPS: ${elv.name} (${this.navRouteDistM} м)`);
    } else {
      this.navRoutePoints = [];
      this.navRouteDistM = 0;
      this.showBanner('GPS: OFF');
    }
    this.emitHud();
  }

  public toggleHiredWorker() {
    if (this.playerMode !== 'driving' || this.drivingTrain) return;
    const av = this.getActiveVehicle();
    if (av.workerTask) {
      av.workerTask = null;
      av.pose.speed = 0;
      this.showBanner(`AI: ${av.name} — зупинено`);
      this.emitHud();
      return;
    }

    const imp = this.getAttachedImplement(av);
    const holderCargo = isCargoTrailerImplement(imp) && imp ? imp.cargo : av.cargo;
    const hasSellableGrain =
      holderCargo === 'grain' ||
      holderCargo === 'corn' ||
      holderCargo === 'sunflower' ||
      holderCargo === 'barley' ||
      holderCargo === 'rapeseed' ||
      holderCargo === 'soybeans' ||
      holderCargo === 'hay';

    // 1. If carrying grain/crop in trailer/truck (NOT a combine!), hire worker to drive to Elevator & sell!
    if (hasSellableGrain && !isCombineKind(av.kind)) {
      const targetElv = ELEVATORS.find((e) => e.id === this.selectedElevatorId) ?? ELEVATORS[0];
      const route = computeRoadRoute(av.pose.x, av.pose.z, targetElv.x, targetElv.z);
      av.workerTask = {
        mode: 'deliver',
        rowDir: 1,
        rowStepX: 0,
        targetElevatorId: targetElv.id,
        originX: av.pose.x,
        originZ: av.pose.z,
        routePoints: applyRightLaneTrafficRules(route.points),
        routeIdx: 1,
        wageTimer: 0,
        workCooldown: 0,
      };
      this.gpsEnabled = true;
      this.selectedElevatorId = targetElv.id;
      this.updateRoadGpsRoute(0, true);
      this.audio.playChime(false);
      this.showBanner(`AI: ${av.name} → ${targetElv.name} (${route.totalDistanceM} m)`);
      this.emitHud();
      return;
    }

    // 1b. If Combine tank is already >= 95% full, immediately send AI worker to unload into nearest trailer!
    if (isCombineKind(av.kind) && (av.combineTankFill ?? 0) >= 95) {
      const target = this.findNearestGrainReceiverAnyRange(av.pose.x, av.pose.z, av.id);
      if (target) {
        av.combineHeaderActive = false;
        av.workerTask = {
          mode: 'unload_to_trailer',
          rowDir: 1,
          rowStepX: 5.6,
          targetTrailerId: target.type === 'implement' ? target.id : undefined,
          targetTruckId: target.type === 'vehicle' ? target.id : undefined,
          resumeX: av.pose.x,
          resumeZ: av.pose.z,
          resumeDir: Math.cos(av.pose.yaw) >= 0 ? 1 : -1,
          routeIdx: 0,
          wageTimer: 0,
          workCooldown: 0,
        };
        this.audio.playChime(false);
        this.showBanner(`AI (${av.name}) → ${target.label}`);
        this.emitHud();
        return;
      }
    }

    // 2. Otherwise if Combine OR Tractor with field implement, hire worker to work the nearest owned field!
    const isFieldImp =
      imp &&
      (imp.kind === 'plow_5furrow' ||
        imp.kind === 'cultivator_kps4' ||
        imp.kind === 'cultivator_wide_8m' ||
        imp.kind === 'seeder_sz36' ||
        imp.kind === 'seeder_amazone_6m' ||
        imp.kind === 'baler_square_wheat' ||
        imp.kind === 'baler_round_silage' ||
        imp.kind === 'mower_kuhn_4m' ||
        imp.kind === 'bale_collector_square' ||
        imp.kind === 'bale_collector_round');

    if (isCombineKind(av.kind) || (isTractorKind(av.kind) && isFieldImp)) {
      const wantGrass =
        imp?.kind === 'baler_round_silage' || imp?.kind === 'bale_collector_round';
      let bestField = null as (typeof MAP_FIELDS)[number] | null;
      let bestD = 260;
      for (const f of MAP_FIELDS) {
        if (!this.ownedFieldIds.has(f.id)) continue;
        if (wantGrass ? f.kind !== 'grass' : f.kind !== 'crop') continue;
        const d = Math.hypot(av.pose.x - f.x, av.pose.z - f.z);
        if (d < bestD) {
          bestD = d;
          bestField = f;
        }
      }
      if (!bestField) {
        this.showBanner('AI: під’їдьте ближче до власного поля!');
        this.emitHud();
        return;
      }

      if (av.kind === 'combine') av.combineHeaderActive = true;
      if (imp) {
        imp.seederLowered = true;
        if (isHeaderImplement(imp.kind)) av.combineHeaderActive = true;
      }

      const margin = 2.6;
      const minX = bestField.x - bestField.width * 0.5 + margin;
      const maxX = bestField.x + bestField.width * 0.5 - margin;
      const startLaneX = Math.max(minX, Math.min(maxX, av.pose.x));
      // Pick direction toward the FARTHER Z edge so worker sweeps full field length first!
      const distToNorth = Math.abs(bestField.z - bestField.length * 0.5 - av.pose.z);
      const distToSouth = Math.abs(bestField.z + bestField.length * 0.5 - av.pose.z);
      const rowDir: 1 | -1 = distToSouth >= distToNorth ? 1 : -1;
      const stepX =
        isCombineKind(av.kind)
          ? 5.6
          : imp?.kind === 'cultivator_wide_8m'
            ? 7.2
            : imp?.kind === 'seeder_amazone_6m'
              ? 5.4
              : 4.0;

      av.workerTask = {
        mode: 'field',
        fieldId: bestField.id,
        laneX: startLaneX,
        rowDir,
        rowStepX: startLaneX <= bestField.x ? stepX : -stepX,
        routeIdx: 0,
        wageTimer: 0,
        workCooldown: 0,
      };
      this.audio.playChime(false);
      this.showBanner(`AI: ${av.name} → ${bestField.label}`);
      this.emitHud();
      return;
    }

    // 3. Fallback for any other vehicle (truck, car, empty tractor): road autopilot to selected GPS Elevator!
    const targetElv = ELEVATORS.find((e) => e.id === this.selectedElevatorId) ?? ELEVATORS[0];
    const route = computeRoadRoute(av.pose.x, av.pose.z, targetElv.x, targetElv.z);
    av.workerTask = {
      mode: 'deliver',
      rowDir: 1,
      rowStepX: 0,
      targetElevatorId: targetElv.id,
      cruiseOnly: true,
      routePoints: route.points,
      routeIdx: 1,
      wageTimer: 0,
      workCooldown: 0,
    };
    this.gpsEnabled = true;
    this.updateRoadGpsRoute(0, true);
    this.audio.playChime(false);
    this.showBanner(`AI: ${av.name} → ${targetElv.name} (${route.totalDistanceM} m)`);
    this.emitHud();
  }

  public toggleSeederDrop() {
    const av = this.getActiveVehicle();
    // Combine Harvesters: toggle built-in header (John Deere S780) OR attached header (Claas / New Holland) ON/OFF!
    if (av.kind === 'combine') {
      av.combineHeaderActive = !av.combineHeaderActive;
      this.audio.playHitchSound();
      this.showBanner(
        av.combineHeaderActive
          ? 'Жатку комбайна УВІМКНЕНО — їдьте по полю збирати урожай!'
          : 'Жатку комбайна ВИМКНЕНО та піднято',
      );
      this.emitHud();
      return;
    }

    // Forestry Harvester John Deere 1270G: [V] cuts & processes timber logs in the Forest Zone!
    if (av.kind === 'forestry_harvester') {
      const forestZone = FARM_ZONES.find((z) => z.id === 'forest');
      const nearForest = forestZone && Math.hypot(av.pose.x - forestZone.x, av.pose.z - forestZone.z) <= 85;
      if (nearForest) {
        const pay = 480;
        this.addMoney(pay);
        av.cargo = 'timber';
        this.audio.playChime(false);
        this.showBanner(`Харвестер 1270G заготовив соснову деревину: +${pay} ₴! Вивозьте форвардером або лісовозом!`);
      } else {
        this.showBanner('Заїдьте в Сосновий ліс (ПнСх), щоб валити дерева харвестером [V]!');
      }
      this.emitHud();
      return;
    }

    const imp = this.getAttachedImplement(av);
    if ((av.kind === 'combine_claas' || av.kind === 'combine_nh') && !isHeaderImplement(imp?.kind)) {
      this.showBanner('Спочатку причепіть зернову або кукурудзяну жатку [G]!');
      this.emitHud();
      return;
    }
    if (
      imp &&
      (imp.kind === 'seeder_sz36' ||
        imp.kind === 'seeder_amazone_6m' ||
        imp.kind === 'plow_5furrow' ||
        imp.kind === 'cultivator_kps4' ||
        imp.kind === 'cultivator_wide_8m' ||
        imp.kind === 'baler_square_wheat' ||
        imp.kind === 'baler_round_silage' ||
        imp.kind === 'mower_kuhn_4m' ||
        imp.kind === 'bale_collector_square' ||
        imp.kind === 'bale_collector_round' ||
        isHeaderImplement(imp.kind))
    ) {
      imp.seederLowered = !imp.seederLowered;
      if (isHeaderImplement(imp.kind)) {
        av.combineHeaderActive = imp.seederLowered;
      }
      this.audio.playHitchSound();
      const name =
        imp.kind === 'seeder_sz36'
          ? 'Сівалку'
          : imp.kind === 'seeder_amazone_6m'
            ? 'Пневмосівалку Amazone 6м'
            : imp.kind === 'plow_5furrow'
              ? 'Плуг'
              : imp.kind === 'cultivator_kps4'
                ? 'Культиватор'
                : imp.kind === 'cultivator_wide_8m'
                  ? 'Широкий культиватор 8м'
                  : imp.kind === 'baler_square_wheat'
                    ? 'Тюкувач пшениці'
                    : imp.kind === 'baler_round_silage'
                      ? 'Тюкувач силосу'
                      : imp.kind === 'mower_kuhn_4m'
                        ? 'Косарку Kuhn GMD 400'
                        : imp.kind === 'bale_collector_square'
                        ? 'Тюкопідбирач прямокутних тюків'
                        : imp.kind === 'bale_collector_round'
                          ? 'Тюкопідбирач круглих тюків'
                          : 'Жатку комбайна';
      this.showBanner(
        imp.seederLowered ? `${name} увімкнено — їдьте по полю!` : `${name} піднято / вимкнено`,
      );
      this.emitHud();
    }
  }

  public toggleSeederLid() {
    const av = this.getActiveVehicle();
    const imp = this.getAttachedImplement(av);
    if (imp && imp.kind === 'seeder_sz36') {
      imp.seederLidOpen = !imp.seederLidOpen;
      this.emitHud();
    }
  }

  public washActiveVehicle() {
    const av = this.getActiveVehicle();
    if (
      this.playerMode !== 'driving' ||
      Math.hypot(av.pose.x - CAR_WASH_POS.x, av.pose.z - CAR_WASH_POS.z) > CAR_WASH_POS.radius + 3
    ) {
      this.showBanner('Заїдьте під портал Автомийки у Місті!');
      this.emitHud();
      return;
    }
    const cost = 40;
    if (this.money < cost) {
      this.showBanner(`Потрібно ${cost} ₴ для мийки`);
      this.emitHud();
      return;
    }
    this.money -= cost;
    av.dirt = 0;
    this.audio.playChime(false);
    this.showBanner(`${av.name} чисто вимито! (-${cost} ₴)`);
    this.emitHud();
  }

  public refuelActiveVehicle() {
    const av = this.getActiveVehicle();
    const nearFuel =
      this.playerMode === 'driving' &&
      FUEL_STATIONS.some((fs) => Math.hypot(av.pose.x - fs.x, av.pose.z - fs.z) <= fs.radius + 3);
    if (!nearFuel) {
      this.showBanner('Під’їдьте до колонки АЗС!');
      this.emitHud();
      return;
    }
    const needed = Math.max(0, Math.round(100 - av.fuel));
    if (needed <= 1) {
      this.showBanner('Бак уже повний (100%)');
      this.emitHud();
      return;
    }
    const cost = Math.max(25, Math.round(needed * 1.5));
    if (this.money < cost) {
      this.showBanner(`Недостатньо коштів для заправки (${cost} ₴)`);
      this.emitHud();
      return;
    }
    this.money -= cost;
    av.fuel = 100;
    this.audio.playChime(false);
    this.showBanner(`Повний бак! (-${cost} ₴)`);
    this.emitHud();
  }

  public storeCargoInOwnSilo() {
    const av = this.getActiveVehicle();
    if (
      this.playerMode !== 'driving' ||
      Math.hypot(av.pose.x - OWN_STORAGE_SILO.x, av.pose.z - OWN_STORAGE_SILO.z) >
        OWN_STORAGE_SILO.radius + 3.5
    ) {
      this.showBanner('Під’їдьте до власного елеватора на головній базі!');
      this.emitHud();
      return;
    }
    const imp = this.getAttachedImplement(av);
    const activeCargo = av.cargo !== 'none' ? av.cargo : imp?.cargo ?? 'none';
    const storable: readonly StorageCropKey[] = [
      'grain',
      'corn',
      'sunflower',
      'barley',
      'rapeseed',
      'soybeans',
      'hay',
      'silage',
    ];
    if (!storable.includes(activeCargo as StorageCropKey)) {
      this.showBanner('Кузов порожній або цей вантаж не зберігається в зерносховищі!');
      this.emitHud();
      return;
    }
    const key = activeCargo as StorageCropKey;
    this.farmStorage[key] += 1;
    const savedLabel =
      CROP_CATALOG.find((c) => c.id === key)?.label ?? (key === 'silage' ? 'Силос' : 'Сіно');
    if (av.cargo !== 'none') {
      av.cargo = 'none';
      this.applyVehicleCargoVisual(av);
    } else if (imp) {
      imp.cargo = 'none';
      imp.trailerRig?.setCargo('none');
      imp.semiTrailerRig?.setCargo('none');
    }
    this.audio.playChime(true);
    this.showBanner(`${savedLabel} висипано у власне сховище!`);
    this.emitHud();
  }

  public withdrawCargoFromOwnSilo(crop: StorageCropKey) {
    const av = this.getActiveVehicle();
    if (
      this.playerMode !== 'driving' ||
      Math.hypot(av.pose.x - OWN_STORAGE_SILO.x, av.pose.z - OWN_STORAGE_SILO.z) >
        OWN_STORAGE_SILO.radius + 3.5
    ) {
      this.showBanner('Під’їдьте до власного елеватора на головній базі!');
      this.emitHud();
      return;
    }
    if (this.farmStorage[crop] <= 0) {
      this.showBanner('Цієї культури зараз немає у вашому сховищі');
      this.emitHud();
      return;
    }
    const visualCargo: CargoType =
      crop === 'hay' || crop === 'silage'
        ? 'hay'
        : crop === 'sunflower'
          ? 'sunflower'
          : 'grain';
    const imp = this.getAttachedImplement(av);
    if (imp && (imp.kind === 'trailer_2pts4' || imp.kind === 'semi_trailer_grain')) {
      if (imp.cargo !== 'none') {
        this.showBanner('Причіп уже завантажений!');
        this.emitHud();
        return;
      }
      this.farmStorage[crop] -= 1;
      imp.cargo = crop;
      imp.trailerRig?.setCargo(visualCargo);
      imp.semiTrailerRig?.setCargo(crop === 'silage' ? 'hay' : crop, 100);
    } else {
      if (av.cargo !== 'none') {
        this.showBanner('Спочатку розвантажте поточний вантаж із кузова!');
        this.emitHud();
        return;
      }
      this.farmStorage[crop] -= 1;
      av.cargo = crop;
      this.applyVehicleCargoVisual(av);
    }
    this.audio.playChime(false);
    const cropName = CROP_CATALOG.find((c) => c.id === crop)?.label ?? (crop === 'silage' ? 'Силос' : 'Сіно');
    this.showBanner(`Завантажено зі сховища: ${cropName} — везіть на найвигідніший елеватор [Tab]!`);
    this.emitHud();
  }

  public selectVehicle(id: VehicleId) {
    const occ = this.remoteVehicleDrivers.get(id);
    if (occ) {
      this.showBanner(`Техніка зайнята: ${occ.name}`);
      this.emitHud();
      return;
    }
    const target = this.fleet.find((v) => v.id === id);
    if (!target) return;
    const prev = this.getActiveVehicle();
    if (!prev.workerTask) {
      prev.pose.speed = 0;
    }
    prev.appearance.leftDoorOpen = false;
    this.activeVehicleId = id;
    this.playerMode = 'driving';
    this.enterExitTimer = 0;
    target.appearance.leftDoorOpen = false;
    target.atDealership = false;
    if (this.pendingDelivery?.vehicleId === target.id) {
      this.pendingDelivery = null;
    }
    this.doorMarkerGroup.visible = false;
    this.camDistance = getDefaultCameraDist(target.kind);
    this.camOrbitYaw = target.pose.yaw + Math.PI;
    this.cameraSnapPending = true;
    this.displayedSpeedKmh = Math.abs(target.pose.speed) * 3.6;
    this.syncActiveHeadlightBeams();
    this.showBanner(`Перемикання техніки: ${target.name}`);
    this.emitHud();
  }

  public cycleToNextVehicle() {
    if (!this.fleet.length) return;
    const currentIndex = this.fleet.findIndex((v) => v.id === this.activeVehicleId);
    for (let step = 1; step <= this.fleet.length; step++) {
      const cand = this.fleet[(currentIndex + step + this.fleet.length) % this.fleet.length];
      if (!this.remoteVehicleDrivers.has(cand.id)) {
        this.selectVehicle(cand.id);
        return;
      }
    }
  }

  public teleportToShop() {
    // Works both on foot AND while driving (exits vehicle smoothly and moves farmer to the Shop Dealership!)
    if (this.playerMode !== 'onFoot') {
      const av = this.getActiveVehicle();
      av.pose.speed = 0;
      av.appearance.leftDoorOpen = false;
      this.playerMode = 'onFoot';
      this.enterExitTimer = 0;
    }
    this.farmerPose.x = SHOP_DEALERSHIP_POS.x;
    this.farmerPose.z = SHOP_DEALERSHIP_POS.z + 12;
    this.farmerPose.yaw = Math.PI;
    this.farmerPose.speed = 0;
    this.farmerPose.walkDist = 0;
    this.camDistance = 5.2;
    this.camOrbitYaw = 0;
    this.cameraSnapPending = true;
    this.syncAllTransforms();
    this.showBanner('Локація: Магазин техніки — натисніть [B], щоб відкрити каталог');
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.fpLookYaw = mode === 'hood' && this.playerMode === 'onFoot' ? this.farmerPose.yaw : 0;
    this.fpLookPitch = -0.04;
    this.cameraSnapPending = true;
    if (mode === 'thirdPerson') {
      this.camDistance = this.drivingTrain
        ? 28.5
        : this.playerMode === 'onFoot'
          ? 4.4
          : getDefaultCameraDist(this.getActiveVehicle().kind);
    }
    this.emitHud();
  }

  public cycleCameraMode() {
    this.setCameraMode(this.cameraMode === 'thirdPerson' ? 'hood' : 'thirdPerson');
  }

  public setTimeOfDay(id: TimeOfDayId) {
    const targetHours = id === 'day' ? 12.5 : id === 'sunset' ? 19.4 : 23.0;
    this.setGameTimeHours(targetHours);
  }

  public setGameTimeHours(hours: number) {
    this.gameTimeHours = ((hours % 24) + 24) % 24;
    this.timeOfDay = this.farmWorld.applyTimeHours(this.gameTimeHours, this.scene, this.renderer);
    if (this.timeOfDay === 'night') {
      this.getActiveVehicle().appearance.headlightsOn = true;
    }
    this.syncVehicleVisuals();
    this.emitHud();
  }

  public setTimeScale(scale: number) {
    this.timeScale = Math.max(0, Math.min(30, scale));
    this.emitHud();
  }

  public toggleLights() {
    const av = this.getActiveVehicle();
    av.appearance.headlightsOn = !av.appearance.headlightsOn;
    this.syncVehicleVisuals();
    this.emitHud();
  }

  public toggleHazards() {
    const av = this.getActiveVehicle();
    av.appearance.hazardsOn = !av.appearance.hazardsOn;
    this.syncVehicleVisuals();
    this.emitHud();
  }

  public toggleBodyPart(part: 'doors' | 'hood' | 'rear' | 'all') {
    const av = this.getActiveVehicle();
    if (part === 'doors') {
      const next = !(av.appearance.leftDoorOpen && av.appearance.rightDoorOpen);
      av.appearance.leftDoorOpen = next;
      av.appearance.rightDoorOpen = next;
    } else if (part === 'hood') av.appearance.hoodOpen = !av.appearance.hoodOpen;
    else if (part === 'rear') av.appearance.rearOpen = !av.appearance.rearOpen;
    else {
      const bothDoors = av.appearance.leftDoorOpen && av.appearance.rightDoorOpen;
      const next = !(bothDoors && av.appearance.hoodOpen && av.appearance.rearOpen);
      av.appearance.leftDoorOpen = next;
      av.appearance.rightDoorOpen = next;
      av.appearance.hoodOpen = next;
      av.appearance.rearOpen = next;
    }
    this.emitHud();
  }

  public setPaint(paintId: PaintPresetId) {
    const av = this.getActiveVehicle();
    av.appearance.paintId = paintId;
    const preset = getPaintPreset(paintId);
    if (av.nivaRig) {
      av.nivaRig.paintMat.color.set(preset.hex);
      av.nivaRig.paintMat.metalness = preset.metalness;
      av.nivaRig.paintMat.roughness = preset.roughness;
      av.nivaRig.paintMat.clearcoat = preset.clearcoat;
    } else if (av.zilRig) {
      const hex = paintId === 'cobalt' ? ZIL_DEFAULT_COLORS.cabBlue : preset.hex;
      av.zilRig.cabPaintMat.color.set(hex);
      av.zilRig.cabInnerMat.color.set(hex).multiplyScalar(0.82);
    } else if (av.kamazRig) {
      const hex = paintId === 'ochre' ? KAMAZ_DEFAULT_COLORS.cabOrange : preset.hex;
      av.kamazRig.cabPaintMat.color.set(hex);
      av.kamazRig.cabInnerMat.color.set(hex).multiplyScalar(0.82);
      av.kamazRig.bedPaintMat.color.set(hex).multiplyScalar(0.94);
    } else if (av.t25Rig) {
      const hex = paintId === 'cherry' ? '#D1421F' : preset.hex;
      av.t25Rig.setPaintHex(hex);
    } else if (av.additionalRig) {
      av.additionalRig.paintMaterial.color.set(this.resolveAdditionalPaintHex(av.kind, paintId));
    }
    this.emitHud();
  }

  public resetVehicles() {
    this.farmerPose = { ...INITIAL_FARMER_POSE };
    this.activeVehicleId = 'combine_starter';
    this.playerMode = 'driving';
    const resetMap: [string, VehiclePose][] = [
      ['niva_starter', INITIAL_VEHICLE_POSES.niva],
      ['zil_starter', INITIAL_VEHICLE_POSES.zil130],
      ['kamaz_starter', INITIAL_VEHICLE_POSES.kamaz],
      ['t25_starter', INITIAL_VEHICLE_POSES.t25],
      ['t150k_starter', INITIAL_VEHICLE_POSES.t150k],
      ['k700_starter', INITIAL_VEHICLE_POSES.k700],
      ['john_deere_starter', INITIAL_VEHICLE_POSES.johnDeere],
      ['man_starter', INITIAL_VEHICLE_POSES.man],
      ['combine_starter', INITIAL_VEHICLE_POSES.combine],
    ];
    for (const [vid, pose] of resetMap) {
      const fv = this.fleet.find((v) => v.id === vid);
      if (fv) {
        fv.pose = { ...pose };
        fv.attachedImplementId = vid === 't25_starter' ? 'imp_trailer_starter' : null;
      }
    }
    const tImp = this.implements.find((i) => i.id === 'imp_trailer_starter');
    const sImp = this.implements.find((i) => i.id === 'imp_seeder_starter');
    const pImp = this.implements.find((i) => i.id === 'imp_plow_starter');
    const cImp = this.implements.find((i) => i.id === 'imp_cultivator_starter');
    if (tImp) {
      tImp.x = INITIAL_IMPLEMENT_POSES.trailer_2pts4.x;
      tImp.z = INITIAL_IMPLEMENT_POSES.trailer_2pts4.z;
      tImp.yaw = INITIAL_IMPLEMENT_POSES.trailer_2pts4.yaw;
    }
    if (sImp) {
      sImp.x = INITIAL_IMPLEMENT_POSES.seeder_sz36.x;
      sImp.z = INITIAL_IMPLEMENT_POSES.seeder_sz36.z;
      sImp.yaw = INITIAL_IMPLEMENT_POSES.seeder_sz36.yaw;
    }
    if (pImp) {
      pImp.x = INITIAL_IMPLEMENT_POSES.plow_5furrow.x;
      pImp.z = INITIAL_IMPLEMENT_POSES.plow_5furrow.z;
      pImp.yaw = INITIAL_IMPLEMENT_POSES.plow_5furrow.yaw;
    }
    if (cImp) {
      cImp.x = INITIAL_IMPLEMENT_POSES.cultivator_kps4.x;
      cImp.z = INITIAL_IMPLEMENT_POSES.cultivator_kps4.z;
      cImp.yaw = INITIAL_IMPLEMENT_POSES.cultivator_kps4.yaw;
    }
    this.camDistance = getDefaultCameraDist('combine');
    this.camOrbitYaw = INITIAL_VEHICLE_POSES.combine.yaw + Math.PI;
    this.cameraSnapPending = true;
    this.syncAllTransforms();
    this.showBanner('Стартову техніку повернуто на ваші 3 поля');
    this.emitHud();
  }

  public resetForSharedMultiplayerWorld(joiningExisting = false): void {
    this.resetVehicles();
    if (joiningExisting) {
      this.playerMode = 'onFoot';
    }
    this.syncAllTransforms();
    this.showBanner('Спільна мультиплеєр-карта: техніка синхронізована');
    this.emitHud();
  }

  public setCraneInput(patch: { yaw?: number; boom?: number; stick?: number; action?: boolean; reset?: boolean }) {
    if (patch.yaw !== undefined) this.craneInput.yaw = Math.max(-1, Math.min(1, patch.yaw));
    if (patch.boom !== undefined) this.craneInput.boom = Math.max(-1, Math.min(1, patch.boom));
    if (patch.stick !== undefined) this.craneInput.stick = Math.max(-1, Math.min(1, patch.stick));
    if (patch.reset) {
      this.craneYaw = 0;
      this.craneBoom = 0;
      this.craneStick = 0;
    }
    if (patch.action) {
      this.craneActionTimer = 1.2;
      const av = this.getActiveVehicle();
      if (av.kind === 'forestry_harvester') this.toggleSeederDrop();
      else if (av.kind === 'forestry_forwarder') this.toggleTrailerDump();
    }
  }

  public setTouchInput(patch: Partial<DriveInputState>) {
    this.touchInput = { ...this.touchInput, ...patch };
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.onMutedChange?.(next);
    return next;
  }

  public triggerHorn() {
    this.audio.playHorn(this.getActiveVehicle().kind);
  }

  // =========================================================================
  // INTERNAL SIMULATION & ANIMATION LOOP
  // =========================================================================

  private showBanner(text: string) {
    this.lastEventBanner = text;
    this.bannerTimer = 4.0;
  }

  private getTractorHitchWorldPos(v: FleetVehicle): THREE.Vector3 {
    const rearPivot = v.additionalRig?.rearFramePivot;
    if (rearPivot && (v.kind === 't150k' || v.kind === 'k700')) {
      rearPivot.updateWorldMatrix(true, false);
      const localZ = v.kind === 'k700' ? -2.95 : -2.42;
      _hitchWorld.set(0, 0, localZ).applyMatrix4(rearPivot.matrixWorld);
      _hitchWorld.y = driveSurfaceHeightAt(_hitchWorld.x, _hitchWorld.z);
      return _hitchWorld;
    }
    const sinY = Math.sin(v.pose.yaw);
    const cosY = Math.cos(v.pose.yaw);
    const rearHitchZ =
      isCombineKind(v.kind)
        ? 2.65 // Front feeder house header mount on Combines!
        : v.kind === 'man'
          ? -1.82 // Fifth-wheel saddle pivot on MAN TGX!
          : v.kind === 'ural_tractor'
            ? -2.52 // Fifth-wheel saddle behind Ural-44202 sleeper cab & upright spare!
            : v.kind === 'zil131_tractor'
              ? -2.32 // Fifth-wheel saddle behind ZIL-131V cab & twin upright spares!
              : v.kind === 'kamaz_tractor' || v.kind === 'maz_504'
                ? -1.96 // Fifth-wheel saddle on KAMAZ-5410 & MAZ-504V!
                : v.kind === 'fendt942' || v.kind === 'case380'
                  ? -2.35
                  : v.kind === 'johnDeere'
                    ? -2.35
                    : v.kind === 'mtz82'
                      ? -1.98
                      : T25_SPECS.rearHitchZ;
    _hitchWorld.set(
      v.pose.x + sinY * rearHitchZ,
      driveSurfaceHeightAt(v.pose.x, v.pose.z),
      v.pose.z + cosY * rearHitchZ,
    );
    return _hitchWorld;
  }

  private applyVehicleCargoVisual(v: FleetVehicle) {
    const truckVisual: CargoType =
      v.cargo === 'none'
        ? 'none'
        : v.cargo === 'hay' || v.cargo === 'silage' || v.cargo === 'straw_bales'
          ? 'hay'
          : v.cargo === 'sunflower'
            ? 'sunflower'
            : 'grain';
    v.zilRig?.setCargo(truckVisual);
    v.kamazRig?.setCargo(truckVisual);
    v.nivaRig?.setCargoVisual(v.cargo !== 'none');
  }

  private findNearestVehicle(maxDist: number): BoardableMatch | null {
    const candidates = [
      ...this.fleet.map((v) => {
        const door = this.getDriverDoorWorldSpot(v);
        const imp = this.getAttachedImplement(v);
        return {
          source: 'fleet' as const,
          id: v.id,
          name: v.name,
          kind: v.kind,
          x: v.pose.x,
          z: v.pose.z,
          yaw: v.pose.yaw,
          isMoving: Math.abs(v.pose.speed) > 0.6,
          doorX: door.x,
          doorZ: door.z,
          impX: imp?.x,
          impZ: imp?.z,
        };
      }),
      ...this.traffic
        .filter((t) => t.respawnCooldown <= 0 && Math.abs(t.z) < 682) // cannot hijack inside deep dark mountain tunnel
        .map((t) => {
          const door = this.getDriverDoorWorldSpot({ kind: t.kind, pose: { x: t.x, z: t.z, yaw: t.yaw } });
          return {
            source: 'traffic' as const,
            id: t.id,
            name: t.name,
            kind: t.kind,
            x: t.x,
            z: t.z,
            yaw: t.yaw,
            isMoving: t.speedMs > 0.6,
            doorX: door.x,
            doorZ: door.z,
            impX: t.attachedSemiTrailer?.x,
            impZ: t.attachedSemiTrailer?.z,
          };
        }),
      ...this.fieldWorkers.map((w) => {
        const door = this.getDriverDoorWorldSpot({ kind: w.kind, pose: { x: w.x, z: w.z, yaw: w.yaw } });
        return {
          source: 'traffic' as const,
          id: w.id,
          name: w.name,
          kind: w.kind,
          x: w.x,
          z: w.z,
          yaw: w.yaw,
          isMoving: true,
          doorX: door.x,
          doorZ: door.z,
          impX: w.attachedImplement?.x,
          impZ: w.attachedImplement?.z,
        };
      }),
    ];
    return findNearestBoardableTarget(this.farmerPose.x, this.farmerPose.z, candidates, maxDist);
  }

  private getDriverDoorWorldSpot(v: {
    kind: VehicleKind;
    pose: { x: number; z: number; yaw: number };
  }): { x: number; z: number; yaw: number } {
    const sinY = Math.sin(v.pose.yaw);
    const cosY = Math.cos(v.pose.yaw);
    const sideOffset =
      v.kind === 'kamaz' ? 1.62 : v.kind === 'zil130' ? 1.52 : v.kind === 't25' ? 1.05
        : v.kind === 'mtz82' || v.kind === 'yumz6' ? 1.18 : v.kind === 'uaz452' ? 1.32
          : v.kind === 'man' ? 1.52 : isCombineKind(v.kind) ? 1.48 : v.kind === 'k700' ? 1.45
            : v.kind === 't150k' ? 1.38 : v.kind === 'fendt942' || v.kind === 'case380' ? 1.36
              : v.kind === 'johnDeere' ? 1.28 : 1.28;
    const fwdOffset =
      v.kind === 'kamaz' ? 2.12 : v.kind === 'zil130' ? 0.55 : v.kind === 't25' ? -0.38
        : v.kind === 'mtz82' || v.kind === 'yumz6' ? -0.55 : v.kind === 'uaz452' ? 1.16
          : v.kind === 'man' ? 1.55 : isCombineKind(v.kind) ? 1.15 : v.kind === 'k700' ? -0.45
            : v.kind === 't150k' ? -0.25 : v.kind === 'fendt942' || v.kind === 'case380' ? -0.82
              : v.kind === 'johnDeere' ? -0.75 : 0.12;
    return {
      x: v.pose.x + cosY * sideOffset + sinY * fwdOffset,
      z: v.pose.z - sinY * sideOffset + cosY * fwdOffset,
      yaw: v.pose.yaw,
    };
  }

  private getCurrentMoveAxes(): { forward: number; steerOrRight: number; sprintOrBrake: boolean } {
    let forward = this.touchInput.throttle;
    let steerOrRight = this.touchInput.steer;
    let sprintOrBrake = this.touchInput.handbrake;

    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forward += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forward -= 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) steerOrRight += 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) steerOrRight -= 1;
    if (
      this.heldKeys.has('Space') ||
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight')
    ) {
      sprintOrBrake = true;
    }

    return {
      forward: Math.max(-1, Math.min(1, forward)),
      steerOrRight: Math.max(-1, Math.min(1, steerOrRight)),
      sprintOrBrake,
    };
  }

  private stepSimulation(dt: number) {
    this.elapsedSec += dt;
    if (this.elevatorCooldown > 0) this.elevatorCooldown = Math.max(0, this.elevatorCooldown - dt);
    if (this.fieldWorkCooldown > 0) this.fieldWorkCooldown = Math.max(0, this.fieldWorkCooldown - dt);
    if (this.userDragCooldown > 0) this.userDragCooldown = Math.max(0, this.userDragCooldown - dt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.lastEventBanner = null;
        this.emitHud();
      }
    }

    if (this.craneActionTimer > 0) {
      this.craneActionTimer = Math.max(0, this.craneActionTimer - dt);
    }

    this.farmWorld.updateWorld(this.elapsedSec);

    const dxLod = this.camera.position.x - this.lastLodCamX;
    const dzLod = this.camera.position.z - this.lastLodCamZ;
    if (
      this.lastLodLowEnd !== this.lowEndGl ||
      Number.isNaN(dxLod) ||
      dxLod * dxLod + dzLod * dzLod > 36
    ) {
      this.lastLodCamX = this.camera.position.x;
      this.lastLodCamZ = this.camera.position.z;
      this.lastLodLowEnd = this.lowEndGl;
      this.farmWorld.updateDynamicWorldLod(
        this.lastLodCamX,
        this.lastLodCamZ,
        this.lowEndGl,
      );
    }
    this.stepExhaustSmoke(dt);

    // Continuous flowing 24-hour in-game clock: 1x = EXACTLY 1 in-game hour per 3 real minutes (180 real seconds)!
    if (this.phase === 'playing' && this.timeScale > 0) {
      this.gameTimeHours = (this.gameTimeHours + (dt / 180) * this.timeScale) % 24;
      this.timeApplyCooldown -= dt;
      if (this.timeApplyCooldown <= 0) {
        this.timeApplyCooldown = 0.15;
        const nextTod = this.farmWorld.applyTimeHours(this.gameTimeHours, this.scene, this.renderer);
        if (nextTod !== this.timeOfDay) {
          this.timeOfDay = nextTod;
          if (nextTod === 'night') {
            this.getActiveVehicle().appearance.headlightsOn = true;
          }
          this.syncVehicleVisuals();
        }
      }
    }

    // Smoothly animate articulated left/right doors, hoods & beds
    for (const v of this.fleet) {
      const ap = v.appearance;
      const tLeftDoor = ap.leftDoorOpen ? 0.94 : 0;
      const tRightDoor = ap.rightDoorOpen ? 0.94 : 0;
      const tHood = ap.hoodOpen
        ? v.kind === 'zil130' || v.kind === 'kamaz'
          ? 0.68
          : 0.92
        : 0;
      const tRear = ap.rearOpen ? 1.12 : 0;
      v.anim.leftDoor = THREE.MathUtils.damp(v.anim.leftDoor, tLeftDoor, 8.5, dt);
      v.anim.rightDoor = THREE.MathUtils.damp(v.anim.rightDoor, tRightDoor, 8.5, dt);
      v.anim.hood = THREE.MathUtils.damp(v.anim.hood, tHood, 7.5, dt);
      v.anim.rear = THREE.MathUtils.damp(v.anim.rear, tRear, 6.5, dt);

      if (v.nivaRig) {
        v.nivaRig.body.doorLeftPivot.rotation.y = -v.anim.leftDoor;
        v.nivaRig.body.doorRightPivot.rotation.y = v.anim.rightDoor;
        v.nivaRig.body.hoodPivot.rotation.x = v.anim.hood;
        v.nivaRig.body.tailgatePivot.rotation.x = v.anim.rear;
      } else if (v.zilRig) {
        v.zilRig.doorLeftPivot.rotation.y = -v.anim.leftDoor;
        v.zilRig.doorRightPivot.rotation.y = v.anim.rightDoor;
        v.zilRig.hoodPivot.rotation.x = -v.anim.hood;
        v.zilRig.bedPivot.rotation.x = v.kind === 'zil130_tanker' ? 0 : -v.anim.rear * 0.42;
        v.zilRig.tailgatePivot.rotation.x = v.kind === 'zil130_tanker' ? 0 : v.anim.rear * 0.68;
      } else if (v.kamazRig) {
        v.kamazRig.doorLeftPivot.rotation.y = -v.anim.leftDoor;
        v.kamazRig.doorRightPivot.rotation.y = v.anim.rightDoor;
        v.kamazRig.cabTiltPivot.rotation.x = v.anim.hood * 0.62;
        v.kamazRig.bedPivot.rotation.x = -v.anim.rear * 0.42;
        v.kamazRig.tailgatePivot.rotation.x = v.anim.rear * 0.68;
      } else if (v.t25Rig) {
        v.t25Rig.leftDoorPivot.rotation.y = v.anim.leftDoor;
        v.t25Rig.rightDoorPivot.rotation.y = -v.anim.rightDoor;
        v.t25Rig.hoodPivot.rotation.x = -v.anim.hood * 0.55;
        v.t25Rig.blowerGroup.rotation.z -= dt * (6.0 + Math.abs(v.pose.speed) * 2.5);
      } else if (v.additionalRig) {
        if (v.kind === 't150k') {
          // T-150K: left door rear-hinged (opens outward backward), right door front-hinged (opens outward forward)
          if (v.additionalRig.leftDoorPivot) {
            v.additionalRig.leftDoorPivot.rotation.y = v.anim.leftDoor * 0.92;
          }
          if (v.additionalRig.rightDoorPivot) {
            v.additionalRig.rightDoorPivot.rotation.y = v.anim.rightDoor * 0.92;
          }
        } else {
          // Door swing: YuMZ-6 & MTZ-82 have rear-hinged cab doors (+swing); cars/trucks/buses have front-hinged doors (-swing)
          const doorSwing = v.kind === 'yumz6' ? 0.42 : v.kind === 'mtz82' ? 0.8 : v.kind === 'johnDeere' ? 0.85 : -0.95;
          if (v.additionalRig.leftDoorPivot) {
            v.additionalRig.leftDoorPivot.rotation.y = v.anim.leftDoor * doorSwing;
          }
          if (v.additionalRig.rightDoorPivot) {
            v.additionalRig.rightDoorPivot.rotation.y = -v.anim.rightDoor * doorSwing;
          }
        }
        if (v.additionalRig.craneRig && v === this.getActiveVehicle() && this.playerMode === 'driving') {
          const hk = this.heldKeys;
          const kYaw = (hk.has('KeyQ') || hk.has('Numpad4') ? 1 : 0) - (hk.has('KeyZ') || hk.has('Numpad6') ? 1 : 0);
          const kBoom = (hk.has('Digit7') || hk.has('Numpad8') ? 1 : 0) - (hk.has('Digit8') || hk.has('Numpad2') ? 1 : 0);
          const kStick = (hk.has('Digit9') || hk.has('Numpad7') ? 1 : 0) - (hk.has('Digit0') || hk.has('Numpad9') ? 1 : 0);
          this.craneYaw = THREE.MathUtils.clamp(this.craneYaw + (kYaw + this.craneInput.yaw) * 1.15 * dt, -1.1, 1.1);
          this.craneBoom = THREE.MathUtils.clamp(this.craneBoom + (kBoom + this.craneInput.boom) * 0.85 * dt, -0.55, 0.95);
          this.craneStick = THREE.MathUtils.clamp(this.craneStick + (kStick + this.craneInput.stick) * 0.95 * dt, -0.95, 0.95);
          v.additionalRig.craneRig.turretPivot.rotation.y = this.craneYaw;
          if (v.kind === 'forestry_harvester') {
            v.additionalRig.craneRig.boomPivot.rotation.x = -this.craneBoom;
            v.additionalRig.craneRig.stickPivot.rotation.x = this.craneStick;
            v.additionalRig.craneRig.headPivot.rotation.x =
              -(v.additionalRig.craneRig.boomPivot.rotation.x + v.additionalRig.craneRig.stickPivot.rotation.x) * 0.75;
          } else {
            v.additionalRig.craneRig.boomPivot.rotation.x = this.craneBoom;
            v.additionalRig.craneRig.stickPivot.rotation.x = this.craneStick;
          }
          v.additionalRig.craneRig.setHeadAction?.(this.craneActionTimer > 0, this.elapsedSec);
        }
        if (v.additionalRig.headerGroup) {
          v.animHeaderDrop = THREE.MathUtils.damp(v.animHeaderDrop ?? 0, v.combineHeaderActive ? 1 : 0, 6.2, dt);
          v.additionalRig.headerGroup.position.y = 0.88 - v.animHeaderDrop * 0.40;
        }
        if (v.additionalRig.augerPivot) {
          v.animAuger = THREE.MathUtils.damp(v.animAuger ?? 0, v.combineAugerOpen ? 1 : 0, 4.4, dt);
          v.additionalRig.augerPivot.rotation.y = -v.animAuger * (Math.PI * 0.52);
        }
        if (v.additionalRig.hopperGrainMesh) {
          const fill = Math.max(0, Math.min(100, v.combineTankFill ?? 0)) / 100;
          v.additionalRig.hopperGrainMesh.visible = fill > 0.02;
          v.additionalRig.hopperGrainMesh.position.y = 3.16 + fill * 0.30;
        }
        if (v.additionalRig.grainStreamMesh) {
          const pouring = Boolean(v.combineTransferring && (v.animAuger ?? 0) > 0.72 && (v.combineTankFill ?? 0) > 0);
          v.additionalRig.grainStreamMesh.visible = pouring;
          if (pouring) {
            const pulse = 0.92 + Math.sin(this.elapsedSec * 28) * 0.1;
            v.additionalRig.grainStreamMesh.scale.set(pulse, 1, pulse);
            const target = this.findCombineTransferTarget(v);
            if (!target) {
              v.combineTransferring = false;
              v.additionalRig.grainStreamMesh.visible = false;
              this.showBanner('Пересип зупинено: причіп/вантажівка від’їхала від шнека');
              this.emitHud();
            } else if (target.fillPct >= 99.9) {
              v.combineTransferring = false;
              v.additionalRig.grainStreamMesh.visible = false;
              this.audio.playChime(true);
              this.showBanner(TRANSLATIONS[loadSavedLanguage()].trailerFullBanner);
              this.emitHud();
            } else {
              const cargoToLoad: CargoType = v.cargo !== 'none' ? v.cargo : 'grain';
              const visualCargo: CargoType =
                cargoToLoad === 'sunflower' ? 'sunflower' : cargoToLoad === 'hay' || cargoToLoad === 'silage' ? 'hay' : 'grain';
              const pourRate = dt * 24;
              const combineCap = getCargoCapacityTons(v.kind);
              const receiverKind =
                target.type === 'implement' && target.imp
                  ? target.imp.kind
                  : target.veh?.kind ?? 'zil130';
              const targetCap = getCargoCapacityTons(receiverKind);
              const capFactor = Math.max(0.18, Math.min(2.5, combineCap / Math.max(0.5, targetCap)));
              const prevFill = target.fillPct;
              const roomLeft = Math.max(0, 100 - prevFill);
              const tankUsed = Math.min(v.combineTankFill ?? 0, pourRate, roomLeft / capFactor);
              const nextFill = Math.min(100, prevFill + tankUsed * capFactor);
              v.combineTankFill = Math.max(0, (v.combineTankFill ?? 0) - tankUsed);

              if (target.type === 'implement' && target.imp) {
                target.imp.cargo = cargoToLoad;
                target.imp.cargoFill = nextFill;
                target.imp.trailerRig?.setCargo(visualCargo, nextFill);
                target.imp.semiTrailerRig?.setCargo(visualCargo, nextFill);
              } else if (target.type === 'vehicle' && target.veh) {
                target.veh.cargo = cargoToLoad;
                target.veh.cargoFill = nextFill;
                this.applyVehicleCargoVisual(target.veh);
              }

              if (nextFill >= 99.9) {
                v.combineTransferring = false;
                v.additionalRig.grainStreamMesh.visible = false;
                this.audio.playChime(true);
                this.showBanner(TRANSLATIONS[loadSavedLanguage()].trailerFullBanner);
                this.emitHud();
              } else if (v.combineTankFill <= 0.1) {
                v.combineTankFill = 0;
                v.combineTransferring = false;
                v.cargo = 'none';
                v.additionalRig.grainStreamMesh.visible = false;
                this.audio.playChime(true);
                this.showBanner(`${target.label}: ${Math.round(nextFill)}%`);
                this.emitHud();
              }
            }
          }
        }
      }
    }

    // Dynamic market price fluctuations every 55s & care-based milk/manure production (ZERO free passive money!)
    if (this.phase === 'playing') {
      this.priceTickTimer += dt;
      if (this.priceTickTimer >= 55) {
        this.priceTickTimer = 0;
        this.elevatorPrices = rollDynamicElevatorPrices(Date.now() + Math.floor(this.elapsedSec * 100));
      }
      this.livestockCareTimer += dt;
      if (this.livestockCareTimer >= 25) {
        this.livestockCareTimer = 0;
        if (this.livestockCare.waterLevel > 10 && this.livestockCare.feedLevel > 10) {
          this.livestockCare.waterLevel = Math.max(0, this.livestockCare.waterLevel - 8);
          this.livestockCare.feedLevel = Math.max(0, this.livestockCare.feedLevel - 8);
          if (this.ownedAnimals.cows > 0) {
            this.livestockCare.cowsMilkReady = Math.min(8, this.livestockCare.cowsMilkReady + 1);
          }
          if (this.ownedAnimals.sheep > 0) {
            this.livestockCare.sheepMilkReady = Math.min(8, this.livestockCare.sheepMilkReady + 1);
          }
          this.livestockCare.manureReady = Math.min(8, this.livestockCare.manureReady + 1);
        }
      }
    }

    // Step Live 4-Track Railway Trains (2 NPC Trains + 1 Drivable Player Freight Train!)
    this.stepRailwayTrains(dt);

    // Smoothly animate implements (2ПТС-4 / Wielton / Balers / Livestock Trailer / Headers / Tankers / Auto Bale Collectors)
    for (const imp of this.implements) {
      if ((imp.baleUnloadCooldown ?? 0) > 0) {
        imp.baleUnloadCooldown = Math.max(0, (imp.baleUnloadCooldown ?? 0) - dt);
        if (imp.baleUnloadCooldown === 0 && imp.dumpOpen && (imp.kind === 'bale_collector_square' || imp.kind === 'bale_collector_round')) {
          imp.dumpOpen = false;
        }
      }
      if ((imp.baleScoopTimer ?? 0) > 0) {
        imp.baleScoopTimer = Math.max(0, (imp.baleScoopTimer ?? 0) - dt);
        const scoopP = imp.baleScoopTimer > 0 ? 1 - imp.baleScoopTimer / 0.68 : 0;
        imp.specialtyRig?.setScoopProgress?.(scoopP);
      }
      imp.animDump = THREE.MathUtils.damp(imp.animDump, imp.dumpOpen ? 1 : 0, 5.2, dt);
      imp.animDrop = THREE.MathUtils.damp(imp.animDrop, imp.seederLowered ? 1 : 0, 6.5, dt);
      imp.animLid = THREE.MathUtils.damp(imp.animLid, imp.seederLidOpen ? 1 : 0, 7.0, dt);
      imp.trailerRig?.setDumpProgress(imp.animDump);
      imp.semiTrailerRig?.setDumpProgress(imp.animDump);
      imp.seederRig?.setDropProgress(imp.animDrop);
      imp.seederRig?.setLidProgress(imp.animLid);
      imp.tillageRig?.setDropProgress(imp.animDrop);
      imp.balerRig?.setDropProgress(imp.animDrop);
      imp.balerRig?.setDumpProgress(imp.animDump);
      if (imp.balerRig && imp.seederLowered) {
        imp.balerRig.setPickupSpin(this.elapsedSec * 7.5);
      }
      imp.livestockRig?.setDumpProgress(imp.animDump);
      imp.headerRig?.setDropProgress(imp.animDrop);
      if (imp.headerRig && imp.seederLowered) {
        imp.headerRig.setSpin(this.elapsedSec * 5.2);
      }
      imp.tankerRig?.setDumpProgress(imp.animDump);
      imp.specialtyRig?.setDropProgress?.(imp.animDrop);
      imp.specialtyRig?.setDumpProgress?.(imp.animDump);
    }

    this.stepTraffic(dt);
    this.stepNpcFieldWorkers(dt);
    this.stepEjectedNpcs(dt);

    if (this.hijackDoorCloseTimer > 0) {
      this.hijackDoorCloseTimer -= dt;
      if (this.hijackDoorCloseTimer <= 0) {
        this.hijackDoorCloseTimer = 0;
        this.getActiveVehicle().appearance.leftDoorOpen = false;
      }
    }

    const blinkOn = Math.floor(this.elapsedSec * 2.2) % 2 === 0;
    if (this.fleet.some((v) => v.appearance.hazardsOn)) {
      this.syncVehicleVisuals(blinkOn);
    }

    if (this.phase === 'playing') {
      const av = this.getActiveVehicle();
      const axes = this.getCurrentMoveAxes();

      const allTrafficColliders = [
        ...this.traffic
          .filter((t) => t.respawnCooldown <= 0)
          .map((t) => ({
            x: t.x,
            z: t.z,
            yaw: t.yaw,
            kind: t.kind,
            radius: DRIVE_SPECS[t.kind].collisionRadius,
          })),
        ...this.fieldWorkers.map((w) => ({
          x: w.x,
          z: w.z,
          yaw: w.yaw,
          kind: w.kind,
          radius: DRIVE_SPECS[w.kind].collisionRadius,
        })),
      ];

      if (this.playerMode === 'onFoot') {
        const vehObstacles = [
          ...this.fleet.map((v) => ({
            x: v.pose.x,
            z: v.pose.z,
            radius: DRIVE_SPECS[v.kind].collisionRadius,
          })),
          ...allTrafficColliders,
        ];
        const camViewYaw = this.camOrbitYaw + Math.PI;
        this.farmerPose = stepFarmerPhysics(
          this.farmerPose,
          axes.forward,
          -axes.steerOrRight,
          camViewYaw,
          axes.sprintOrBrake,
          this.farmWorld.colliders,
          vehObstacles,
          dt,
        );
        this.audio.updateEngine(false, av.kind, 0);
      } else if (this.playerMode === 'entering') {
        this.enterExitTimer += dt;
        const p = Math.min(1, this.enterExitTimer / 0.72);
        const doorSpot = this.getDriverDoorWorldSpot(av);
        const seatWorld = this.getDriverSeatWorldPos(av);
        if (p < 0.45) {
          const t = p / 0.45;
          this.farmerPose.x = THREE.MathUtils.lerp(this.enterStartX, doorSpot.x, t);
          this.farmerPose.z = THREE.MathUtils.lerp(this.enterStartZ, doorSpot.z, t);
          this.farmerPose.yaw = doorSpot.yaw;
          this.farmerPose.walkDist += dt * 4.2;
        } else {
          const t = (p - 0.45) / 0.55;
          this.farmerPose.x = THREE.MathUtils.lerp(doorSpot.x, seatWorld.x, t);
          this.farmerPose.z = THREE.MathUtils.lerp(doorSpot.z, seatWorld.z, t);
          this.farmerPose.yaw = av.pose.yaw;
        }
        if (p >= 1) {
          av.appearance.leftDoorOpen = false;
          this.playerMode = 'driving';
          this.showBanner(`За кермом: ${av.name}`);
          this.emitHud();
        }
      } else if (this.playerMode === 'exiting') {
        this.enterExitTimer += dt;
        const p = Math.min(1, this.enterExitTimer / 0.65);
        const seatWorld = this.getDriverSeatWorldPos(av);
        const doorSpot = this.getDriverDoorWorldSpot(av);
        this.farmerPose.x = THREE.MathUtils.lerp(seatWorld.x, doorSpot.x, p);
        this.farmerPose.z = THREE.MathUtils.lerp(seatWorld.z, doorSpot.z, p);
        this.farmerPose.yaw = doorSpot.yaw + Math.PI * 0.4;
        if (p >= 1) {
          av.appearance.leftDoorOpen = false;
          this.playerMode = 'onFoot';
          this.camDistance = 4.4;
          this.emitHud();
        }
      } else if (this.playerMode === 'driving' && !this.drivingTrain) {
        const otherVehicles = [
          ...this.fleet
            .filter((v) => v.id !== av.id)
            .map((v) => ({
              x: v.pose.x,
              z: v.pose.z,
              yaw: v.pose.yaw,
              kind: v.kind,
              radius: DRIVE_SPECS[v.kind].collisionRadius,
            })),
          ...allTrafficColliders,
        ];

        const activeSpec = DRIVE_SPECS[av.kind];
        const activeSlope = terrainSlopeAt(
          av.pose.x,
          av.pose.z,
          av.pose.yaw,
          activeSpec.wheelbase,
          getVehicleTrackWidth(av.kind),
        );

        // Manual player input cancels active vehicle's hired worker immediately
        if (
          av.workerTask &&
          (Math.abs(axes.forward) > 0.1 || Math.abs(axes.steerOrRight) > 0.1 || axes.sprintOrBrake)
        ) {
          av.workerTask = null;
          this.showBanner(`AI: ${av.name} — ручне керування`);
          this.emitHud();
        }

        const hasFuel = av.fuel > 0.2;
        if (!av.workerTask) {
          const physRes = stepVehiclePhysics(
            av.pose,
            {
              throttle: hasFuel ? axes.forward : 0,
              steer: axes.steerOrRight,
              handbrake: axes.sprintOrBrake || !hasFuel,
            },
            activeSpec,
            this.farmWorld.colliders,
            otherVehicles,
            dt,
            activeSlope.pitch,
            this.computeVehicleMassRatio(av),
          );
          av.pose = physRes.next;
          if (physRes.collided && Math.abs(physRes.next.speed) > 2.0) {
            this.cameraShakeTrauma = Math.min(0.65, this.cameraShakeTrauma + 0.28);
          }
        }
        const rawKmh = Math.abs(av.pose.speed) * 3.6;
        this.displayedSpeedKmh += (rawKmh - this.displayedSpeedKmh) * (1 - Math.exp(-10 * dt));
        if (this.displayedSpeedKmh < 0.4) this.displayedSpeedKmh = 0;

        // Gentle fuel burn & mud buildup when driving
        if (Math.abs(av.pose.speed) > 0.4) {
          av.fuel = Math.max(0, av.fuel - dt * 0.14);
          av.dirt = Math.min(100, av.dirt + dt * 0.35);
          if (av.fuel <= 0.2) {
            this.showBanner('Закінчилось пальне! Прямуйте до АЗС!');
          }
        }

        const towed = this.getAttachedImplement(av);

        if (
          this.cameraMode === 'thirdPerson' &&
          !this.isDraggingCam &&
          this.userDragCooldown <= 0 &&
          Math.abs(av.pose.speed) > 0.8
        ) {
          // Speed-adaptive auto-follow yaw: stays smoothly locked behind the vehicle on high-speed corners!
          const behindYaw = av.pose.yaw + Math.PI;
          let diff = behindYaw - this.camOrbitYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const followRate = Math.min(7.4, 2.8 + Math.abs(av.pose.speed) * 0.24);
          this.camOrbitYaw += diff * (1 - Math.exp(-followRate * dt));
        }

        const headerWorking =
          av.kind === 'combine'
            ? Boolean(av.combineHeaderActive)
            : Boolean(isHeaderImplement(towed?.kind) && towed?.seederLowered);
        this.audio.updateEngine(true, av.kind, av.pose.speed, { headerActive: headerWorking });
        this.checkZonesAndMissions(av);
      }

      // Step ALL autonomous Hired AI Workers across the entire fleet!
      this.stepHiredWorkers(dt);

      // Passive brake settle on inactive owned vehicles (skip vehicles driven by Hired AI Workers!)
      for (const other of this.fleet) {
        if (this.playerMode === 'driving' && other.id === av.id) continue;
        if (other.workerTask) continue;
        if (Math.abs(other.pose.speed) > 0.02) {
          const peers = [
            ...this.fleet
              .filter((f) => f.id !== other.id)
              .map((f) => ({
                x: f.pose.x,
                z: f.pose.z,
                yaw: f.pose.yaw,
                kind: f.kind,
                radius: DRIVE_SPECS[f.kind].collisionRadius,
              })),
            ...allTrafficColliders,
          ];
          other.pose = stepVehiclePhysics(
            other.pose,
            { throttle: 0, steer: 0, handbrake: true },
            DRIVE_SPECS[other.kind],
            this.farmWorld.colliders,
            peers,
            dt,
          ).next;
        }
      }

      // Unified True Kingpin-to-Bogie Articulated Kinematics for ALL hitched semi-trailers & farm trailers!
      for (const veh of this.fleet) {
        const hitched = this.getAttachedImplement(veh);
        if (!hitched) continue;
        const hitch = this.getTractorHitchWorldPos(veh);
        if (isHeaderImplement(hitched.kind)) {
          hitched.x = hitch.x;
          hitched.z = hitch.z;
          hitched.yaw = veh.pose.yaw;
        } else {
          const isSemi = isSemiTrailerKind(hitched.kind);
          const nextSt = stepArticulatedTrailer({
            prevHitchX: hitched.x,
            prevHitchZ: hitched.z,
            nextHitchX: hitch.x,
            nextHitchZ: hitch.z,
            tractorYaw: veh.pose.yaw,
            trailerYaw: hitched.yaw,
            wheelSpinRad: hitched.wheelSpinRad,
            axleLength: getImplementAxleLength(hitched.kind),
            wheelRadius: getImplementWheelRadius(hitched.kind),
            maxArticulationRad: isSemi ? 1.28 : 1.18,
          });
          hitched.x = nextSt.x;
          hitched.z = nextSt.z;
          hitched.yaw = nextSt.yaw;
          hitched.wheelSpinRad = nextSt.wheelSpinRad;
        }
      }
    } else {
      this.audio.updateEngine(false, this.getActiveVehicle().kind, 0);
    }

    this.syncAllTransforms();
    this.updateRoadGpsRoute(dt, false);
    this.updateMissionBeacon();
    this.updateDoorInteractionMarker();
    this.stepCamera(dt);

    if (this.phase === 'playing') {
      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 8.0) {
        this.autoSaveTimer = 0;
        this.saveGameState(false);
      }
      const nearCheck = this.playerMode === 'onFoot' ? this.findNearestVehicle(9.5) : null;
      const nearId = nearCheck?.id ?? null;
      const nearMoving = nearCheck?.isMoving ?? false;
      this.hudSyncTimer += dt;
      if (
        this.hudSyncTimer >= 0.12 ||
        nearId !== this.lastNearVehicleId ||
        nearMoving !== this.lastNearVehicleMoving
      ) {
        this.hudSyncTimer = 0;
        this.lastNearVehicleId = nearId;
        this.lastNearVehicleMoving = nearMoving;
        this.emitHud();
      }
    }
  }

  private updateDoorInteractionMarker() {
    if (this.phase !== 'playing' || this.playerMode !== 'onFoot') {
      this.doorMarkerGroup.visible = false;
      return;
    }

    const nearest = this.findNearestVehicle(9.5);
    if (!nearest) {
      this.doorMarkerGroup.visible = false;
      return;
    }

    const spot = this.getDriverDoorWorldSpot({
      kind: nearest.kind,
      pose: { x: nearest.x, z: nearest.z, yaw: nearest.yaw },
    });
    const gy = driveSurfaceHeightAt(spot.x, spot.z);
    this.doorMarkerGroup.visible = true;
    this.doorMarkerGroup.position.set(spot.x, gy, spot.z);

    const pulse = 1 + Math.sin(this.elapsedSec * 5.2) * 0.14;
    this.doorMarkerRing.scale.set(pulse, 1, pulse);
    this.doorMarkerRingMat.opacity = 0.56 + Math.sin(this.elapsedSec * 5.2) * 0.24;

    const chevronBaseY =
      nearest.kind === 'kamaz'
        ? 3.05
        : nearest.kind === 'zil130'
          ? 2.68
          : nearest.kind === 't25'
            ? 2.55
            : 2.14;
    this.doorMarkerChevron.position.y = chevronBaseY + Math.sin(this.elapsedSec * 4.8) * 0.16;
    this.doorMarkerChevron.rotation.y = this.elapsedSec * 2.4;

    const hexColor = nearest.isMoving ? 0xf59e0b : 0x34d399;
    this.doorMarkerRingMat.color.setHex(hexColor);
    this.doorMarkerChevronMat.color.setHex(hexColor);
  }

  private stepRailwayTrains(dt: number) {
    // 1. Update 2 Live Articulated NPC Trains cruising across the 4-Track Multi-Branch Elevated Grid!
    for (const nt of this.npcTrains) {
      this.advanceTrainOnGraph(nt, nt.speed * dt, nt.switchPref);
      this.positionArticulatedTrainOnGraph(nt.rig, nt.trail, nt.s, RAIL_LANE_OFFSETS[nt.trackIdx]);
      nt.rig.setHeadlights(this.timeOfDay !== 'day');
      nt.wheelSpin = (nt.wheelSpin + (nt.speed * dt) / 0.46) % (Math.PI * 2);
      for (const w of nt.rig.wheels) w.rotation.x = nt.wheelSpin;
    }

    // 2. Update Drivable Player Freight Train across ALL 4 tracks & switchable junctions!
    if (this.phase === 'playing' && this.drivingTrain) {
      const axes = this.getCurrentMoveAxes();
      if (axes.sprintOrBrake) {
        this.playerTrainSpeed = THREE.MathUtils.damp(this.playerTrainSpeed, 0, 5.5, dt);
      } else if (Math.abs(axes.forward) > 0.05) {
        this.playerTrainSpeed = THREE.MathUtils.clamp(
          this.playerTrainSpeed + axes.forward * 15.0 * dt,
          -38,
          38,
        );
      } else {
        this.playerTrainSpeed = THREE.MathUtils.damp(this.playerTrainSpeed, 0, 1.4, dt);
      }
      this.audio.updateEngine(true, 'kamaz', this.playerTrainSpeed * 0.6);
    } else {
      this.playerTrainSpeed = THREE.MathUtils.damp(this.playerTrainSpeed, 0, 3.2, dt);
    }

    // Smooth lateral transition when player switches between Tracks 1..4!
    this.playerTrainLaneSmooth = THREE.MathUtils.damp(
      this.playerTrainLaneSmooth,
      RAIL_LANE_OFFSETS[this.playerTrainTrackIdx],
      6.0,
      dt,
    );

    const trainState = {
      edgeId: this.playerTrainEdgeId,
      s: this.playerTrainS,
      dir: this.playerTrainDir,
      trail: this.playerTrainTrail,
    };
    this.advanceTrainOnGraph(trainState, this.playerTrainSpeed * dt, this.playerTrainSwitchPref);
    this.playerTrainEdgeId = trainState.edgeId;
    this.playerTrainS = trainState.s;
    this.playerTrainDir = trainState.dir;
    this.playerTrainTrail = trainState.trail;

    const head = sampleRailEdge(
      this.playerTrainEdgeId,
      this.playerTrainS,
      this.playerTrainLaneSmooth,
      this.playerTrainDir,
    );
    this.playerTrainX = head.x;
    this.playerTrainY = head.y + 0.16;
    this.playerTrainZ = head.z;
    this.playerTrainYaw = head.yaw;

    this.positionArticulatedTrainOnGraph(
      this.playerTrainRig,
      this.playerTrainTrail,
      this.playerTrainS,
      this.playerTrainLaneSmooth,
    );
    this.playerTrainRig.setHeadlights(this.drivingTrain || this.timeOfDay !== 'day');
    this.playerTrainWheelSpin =
      (this.playerTrainWheelSpin + (this.playerTrainSpeed * dt) / 0.46) % (Math.PI * 2);
    for (const w of this.playerTrainRig.wheels) w.rotation.x = this.playerTrainWheelSpin;
  }

  private stepTraffic(dt: number) {
    const activeVeh = this.getActiveVehicle();
    const pedRefX = this.playerMode === 'onFoot' ? this.farmerPose.x : activeVeh.pose.x;
    const pedRefZ = this.playerMode === 'onFoot' ? this.farmerPose.z : activeVeh.pose.z;
    const pedRefSpeed = this.playerMode === 'onFoot' ? this.farmerPose.speed : activeVeh.pose.speed;
    const hornActive = this.heldKeys.has('KeyK');
    const nearCity = pedRefX < (this.lowEndGl ? -640 : -520);
    this.cityPedestrians.group.visible = nearCity;
    if (nearCity) {
      this.cityPedestrians.update(dt, this.elapsedSec, pedRefX, pedRefZ, pedRefSpeed, hornActive);
    }
    this.stepPlantedTrees(dt);

    if (this.pendingTrafficRespawns.length > 0) {
      this.pendingTrafficRespawns[0].delay -= dt;
      if (this.pendingTrafficRespawns[0].delay <= 0) {
        const nextReq = this.pendingTrafficRespawns.shift()!;
        const rLen = this.getRouteLength(nextReq.route);
        const refX = this.playerMode === 'onFoot' ? this.farmerPose.x : this.getActiveVehicle().pose.x;
        const refZ = this.playerMode === 'onFoot' ? this.farmerPose.z : this.getActiveVehicle().pose.z;
        let spawnDist = rLen * 0.5;
        for (let k = 0; k < 5; k++) {
          const cand = (rLen * (0.18 + k * 0.19)) % rLen;
          const s = this.sampleTrafficRoute(nextReq.route, cand);
          if (Math.hypot(s.x - refX, s.z - refZ) > 220) {
            spawnDist = cand;
            break;
          }
        }
        this.spawnTrafficActorAt(
          { kind: nextReq.kind, paintId: nextReq.paintId, hex: nextReq.hex },
          nextReq.route,
          spawnDist,
        );
      }
    }

    const fleetObstacles = this.fleetObstaclesCache;
    fleetObstacles.length = this.fleet.length;
    for (let i = 0; i < this.fleet.length; i++) {
      const v = this.fleet[i];
      const entry = fleetObstacles[i];
      if (entry) {
        entry.x = v.pose.x;
        entry.z = v.pose.z;
        entry.kind = v.kind;
      } else {
        fleetObstacles[i] = { x: v.pose.x, z: v.pose.z, kind: v.kind };
      }
    }

    let hydratedTrafficThisFrame = 0;
    const trafficCullRadius = this.lowEndGl ? 165 : 265;
    const trafficCullRadiusSq = trafficCullRadius * trafficCullRadius;

    for (let i = 0; i < this.traffic.length; i++) {
      const t = this.traffic[i];
      if (t.respawnCooldown > 0) {
        t.respawnCooldown -= dt;
        const rigRoot =
          t.nivaRig?.root ?? t.zilRig?.root ?? t.kamazRig?.root ?? t.t25Rig?.root ?? t.additionalRig?.root;
        if (rigRoot) rigRoot.visible = false;
        if (t.attachedSemiTrailer) t.attachedSemiTrailer.rig.root.visible = false;
        if (t.respawnCooldown <= 0) {
          t.distMeters = 0;
          t.speedMs = t.baseSpeedMs;
          const s0 = this.sampleTrafficRoute(t.route, 0, t.direction);
          t.x = s0.x;
          t.z = s0.z;
          t.yaw = s0.yaw;
          if (t.attachedSemiTrailer) {
            t.attachedSemiTrailer.x = s0.x + Math.sin(s0.yaw) * -1.82;
            t.attachedSemiTrailer.z = s0.z + Math.cos(s0.yaw) * -1.82;
            t.attachedSemiTrailer.yaw = s0.yaw;
          }
        }
        continue;
      }

      const routeLen = this.getRouteLength(t.route);
      const otherTraffic = this.traffic
        .filter(
          (other, idx) =>
            idx !== i &&
            other.respawnCooldown <= 0 &&
            other.route === t.route &&
            other.direction === t.direction,
        )
        .map((other) =>
          t.direction === -1
            ? { ...other, distMeters: (routeLen - other.distMeters) % routeLen }
            : other,
        );
      const selfForYield =
        t.direction === -1 ? { ...t, distMeters: (routeLen - t.distMeters) % routeLen } : t;
      const blocked = shouldTrafficVehicleYield(
        selfForYield,
        otherTraffic,
        fleetObstacles,
        this.farmerPose,
        routeLen,
      );

      // Smart City Bus Stop Behavior: NPC buses pause for 3.5s at City Bus Stops to board/alight passengers!
      const isBus =
        t.kind === 'bogdan_a092' ||
        t.kind === 'laz_695' ||
        t.kind === 'paz_3205';
      if (t.busStopCooldown && t.busStopCooldown > 0) {
        t.busStopCooldown = Math.max(0, t.busStopCooldown - dt);
      }
      if (t.busStopDwellTimer && t.busStopDwellTimer > 0) {
        t.busStopDwellTimer = Math.max(0, t.busStopDwellTimer - dt);
        if (t.busStopDwellTimer <= 0) {
          t.busStopCooldown = 20.0;
        }
      } else if (isBus && (t.route === 'city_loop' || t.route === 'city_inner') && !(t.busStopCooldown && t.busStopCooldown > 0)) {
        for (const bs of CITY_BUS_STOPS) {
          if (Math.hypot(t.x - bs.x, t.z - bs.z) < 13.5) {
            t.busStopDwellTimer = 3.5;
            break;
          }
        }
      }

      // Yield for walking City Pedestrians right ahead of the bumper
      let pedBlocked = false;
      if (t.route === 'city_loop' || t.route === 'city_inner') {
        const fx = Math.sin(t.yaw);
        const fz = Math.cos(t.yaw);
        for (const p of this.cityPedestrians.pedestrians) {
          const dx = p.x - t.x;
          const dz = p.z - t.z;
          const fwd = dx * fx + dz * fz;
          const lat = Math.abs(dx * fz - dz * fx);
          if (fwd > 1.5 && fwd < 8.5 && lat < 2.1) {
            pedBlocked = true;
            break;
          }
        }
      }

      const busDwelling = Boolean(t.busStopDwellTimer && t.busStopDwellTimer > 0);
      const shouldStop = blocked || pedBlocked || busDwelling;
      const targetSpeed = shouldStop ? 0 : t.baseSpeedMs;
      t.speedMs = THREE.MathUtils.damp(t.speedMs, targetSpeed, shouldStop ? 8.0 : 2.8, dt);

      const stepDist = t.speedMs * dt;
      if (t.route === 'loop' || t.route === 'city_loop' || t.route === 'city_inner') {
        t.distMeters = ((t.distMeters + stepDist * t.direction) % routeLen + routeLen) % routeLen;
      } else {
        t.distMeters += stepDist;
      }

      let visualSteer = 0;
      const remoteTrafficTarget =
        this.isMultiplayerGuest && this.remoteNpcTrafficTargets.size > 0
          ? this.remoteNpcTrafficTargets.get(`tr_${i}`)
          : undefined;
      if (remoteTrafficTarget) {
        const alpha = Math.min(1, dt * 7);
        t.x += (remoteTrafficTarget.x - t.x) * alpha;
        t.z += (remoteTrafficTarget.z - t.z) * alpha;
        let tYawDiff = remoteTrafficTarget.yaw - t.yaw;
        while (tYawDiff > Math.PI) tYawDiff -= Math.PI * 2;
        while (tYawDiff < -Math.PI) tYawDiff += Math.PI * 2;
        t.yaw += tYawDiff * alpha;
        t.speedMs = remoteTrafficTarget.speed;
        visualSteer = Math.max(-0.5, Math.min(0.5, tYawDiff * 0.9));
        const wr = DRIVE_SPECS[t.kind].wheelRadius;
        t.wheelSpinRad = (t.wheelSpinRad + (t.speedMs * dt) / wr) % (Math.PI * 2);
      } else {
        const sample = this.sampleTrafficRoute(t.route, t.distMeters, t.direction);
        if (sample.finished) {
          t.respawnCooldown = 1.6;
          const rigRoot =
            t.nivaRig?.root ?? t.zilRig?.root ?? t.kamazRig?.root ?? t.t25Rig?.root ?? t.additionalRig?.root;
          if (rigRoot) rigRoot.visible = false;
          if (t.attachedSemiTrailer) t.attachedSemiTrailer.rig.root.visible = false;
          continue;
        }

        t.x = sample.x;
        t.z = sample.z;
        let tYawDiff = sample.yaw - t.yaw;
        while (tYawDiff > Math.PI) tYawDiff -= Math.PI * 2;
        while (tYawDiff < -Math.PI) tYawDiff += Math.PI * 2;
        if (Math.abs(tYawDiff) > 1.8) {
          t.yaw = sample.yaw;
        } else {
          const turnRate = t.speedMs > 0.2 ? 4.2 : 0;
          t.yaw += tYawDiff * (1 - Math.exp(-turnRate * dt));
        }
        visualSteer = Math.max(-0.5, Math.min(0.5, tYawDiff * 0.9));
        const wr = DRIVE_SPECS[t.kind].wheelRadius;
        t.wheelSpinRad = (t.wheelSpinRad + stepDist / wr) % (Math.PI * 2);
      }

      // Hide smoothly deep inside mountain tunnel tubes (|z| > 696) OR when far from player to keep 60 FPS!
      const insideTunnelMouth = t.route !== 'loop' && Math.abs(t.z) > 696;
      const dxP = t.x - pedRefX;
      const dzP = t.z - pedRefZ;
      const isFarTraffic = dxP * dxP + dzP * dzP > trafficCullRadiusSq;
      if (insideTunnelMouth || isFarTraffic) {
        if (t.nivaRig) t.nivaRig.root.visible = false;
        else if (t.zilRig) t.zilRig.root.visible = false;
        else if (t.kamazRig) t.kamazRig.root.visible = false;
        else if (t.t25Rig) t.t25Rig.root.visible = false;
        else if (t.additionalRig) t.additionalRig.root.visible = false;
        if (t.attachedSemiTrailer) t.attachedSemiTrailer.rig.root.visible = false;
        continue;
      }
      if (!t.rigHydrated) {
        if (hydratedTrafficThisFrame >= (this.lowEndGl ? 1 : 2)) continue;
        this.hydrateTrafficActorRig(t);
        hydratedTrafficThisFrame += 1;
      }
      const gy = driveSurfaceHeightAt(t.x, t.z);
      const slope = terrainSlopeAt(
        t.x,
        t.z,
        t.yaw,
        DRIVE_SPECS[t.kind].wheelbase,
        getVehicleTrackWidth(t.kind),
      );

      if (t.nivaRig) {
        t.nivaRig.root.visible = !insideTunnelMouth;
        t.nivaRig.root.position.set(t.x, gy, t.z);
        t.nivaRig.root.rotation.set(0, t.yaw, 0);
        t.nivaRig.tiltGroup.rotation.set(slope.pitch, 0, slope.roll);
        for (const w of t.nivaRig.wheels) {
          w.steerPivot.rotation.y = w.isFront ? visualSteer : 0;
          w.spinGroup.rotation.x = t.wheelSpinRad;
        }
      } else if (t.zilRig) {
        t.zilRig.root.visible = !insideTunnelMouth;
        t.zilRig.root.position.set(t.x, gy, t.z);
        t.zilRig.root.rotation.set(0, t.yaw, 0);
        t.zilRig.tiltGroup.rotation.set(slope.pitch, 0, slope.roll);
        for (const w of t.zilRig.wheels) {
          w.steerPivot.rotation.y = w.isFront ? visualSteer : 0;
          w.spinGroup.rotation.x = t.wheelSpinRad;
        }
      } else if (t.kamazRig) {
        t.kamazRig.root.visible = !insideTunnelMouth;
        t.kamazRig.root.position.set(t.x, gy, t.z);
        t.kamazRig.root.rotation.set(0, t.yaw, 0);
        t.kamazRig.tiltGroup.rotation.set(slope.pitch, 0, slope.roll);
        for (const w of t.kamazRig.wheels) {
          w.steerPivot.rotation.y = w.isFront ? visualSteer : 0;
          w.spinGroup.rotation.x = t.wheelSpinRad;
        }
      } else if (t.t25Rig) {
        t.t25Rig.root.visible = !insideTunnelMouth;
        t.t25Rig.root.position.set(t.x, gy, t.z);
        t.t25Rig.root.rotation.set(0, t.yaw, 0);
        t.t25Rig.tiltGroup.rotation.set(slope.pitch, 0, slope.roll);
        const frontSpin = (t.wheelSpinRad * T25_SPECS.rearWheelRadius) / T25_SPECS.frontWheelRadius;
        t.t25Rig.rearWheelL.rotation.x = t.wheelSpinRad;
        t.t25Rig.rearWheelR.rotation.x = t.wheelSpinRad;
        t.t25Rig.frontWheelL.rotation.x = frontSpin;
        t.t25Rig.frontWheelR.rotation.x = frontSpin;
      } else if (t.additionalRig) {
        t.additionalRig.root.visible = !insideTunnelMouth;
        t.additionalRig.root.position.set(t.x, gy, t.z);
        t.additionalRig.root.rotation.set(0, t.yaw, 0);
        t.additionalRig.tiltGroup.rotation.set(slope.pitch, 0, slope.roll);
        for (const pivot of t.additionalRig.frontSteerPivots) {
          pivot.rotation.y = visualSteer;
        }
        for (const wheel of t.additionalRig.wheels) wheel.rotation.x = t.wheelSpinRad;
      }

      if (t.attachedSemiTrailer) {
        const st = t.attachedSemiTrailer;
        const aiHitchZ =
          t.kind === 'ural_tractor'
            ? -2.52
            : t.kind === 'zil131_tractor'
              ? -2.32
              : t.kind === 'kamaz_tractor' || t.kind === 'maz_504'
                ? -1.96
                : -1.82;
        const nextHitchX = t.x + Math.sin(t.yaw) * aiHitchZ;
        const nextHitchZ = t.z + Math.cos(t.yaw) * aiHitchZ;
        const nextSemi = stepArticulatedTrailer({
          prevHitchX: st.x,
          prevHitchZ: st.z,
          nextHitchX,
          nextHitchZ,
          tractorYaw: t.yaw,
          trailerYaw: st.yaw,
          wheelSpinRad: st.wheelSpinRad,
          axleLength: 6.65,
          wheelRadius: 0.51,
          maxArticulationRad: 1.28,
        });
        st.x = nextSemi.x;
        st.z = nextSemi.z;
        st.yaw = nextSemi.yaw;
        st.wheelSpinRad = nextSemi.wheelSpinRad;

        const sinS = Math.sin(st.yaw);
        const cosS = Math.cos(st.yaw);
        const frontY = gy;
        const rearY = driveSurfaceHeightAt(st.x - sinS * 6.65, st.z - cosS * 6.65);
        const semiPitch = Math.atan2(rearY - frontY, 6.65);
        const semiSlope = terrainSlopeAt(st.x - sinS * 3.3, st.z - cosS * 3.3, st.yaw, 6.65, 1.9);
        st.rig.root.visible = !insideTunnelMouth;
        st.rig.root.position.set(st.x, frontY, st.z);
        st.rig.root.rotation.set(semiPitch, st.yaw, semiSlope.roll, 'YXZ');
        for (const w of st.rig.wheels) w.rotation.x = st.wheelSpinRad;
      }
    }
  }

  private stepNpcFieldWorkers(dt: number) {
    const playerX = this.playerMode === 'onFoot' ? this.farmerPose.x : this.getActiveVehicle().pose.x;
    const playerZ = this.playerMode === 'onFoot' ? this.farmerPose.z : this.getActiveVehicle().pose.z;
    const workerCullRadius = this.lowEndGl ? 175 : 380;
    let hydratedWorkerThisFrame = 0;

    for (let wi = 0; wi < this.fieldWorkers.length; wi++) {
      const w = this.fieldWorkers[wi];
      // Gently pause when player or active car gets super close so GTA-style boarding [E] is effortless!
      const distPlayer = Math.hypot(playerX - w.x, playerZ - w.z);
      let effectiveSpeed = distPlayer < 7.5 ? w.speedMs * 0.12 : w.speedMs;
      const remoteWorkerTarget =
        this.isMultiplayerGuest && this.remoteNpcWorkerTargets.size > 0
          ? this.remoteNpcWorkerTargets.get(`wk_${wi}`)
          : undefined;
      if (remoteWorkerTarget) {
        effectiveSpeed = remoteWorkerTarget.speed;
        const alpha = Math.min(1, dt * 7);
        w.x += (remoteWorkerTarget.x - w.x) * alpha;
        w.z += (remoteWorkerTarget.z - w.z) * alpha;
        let yawDiff = remoteWorkerTarget.yaw - w.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        w.yaw += yawDiff * alpha;
        w.steerAngle = Math.max(-0.42, Math.min(0.42, yawDiff * 0.85));
        const wr = DRIVE_SPECS[w.kind].wheelRadius;
        w.wheelSpinRad = (w.wheelSpinRad + (remoteWorkerTarget.speed * dt) / wr) % (Math.PI * 2);
      } else {
        const targetLaneX =
          w.fieldX - w.halfW + (w.laneIndex / Math.max(1, w.laneCount - 1)) * (w.halfW * 2);
        const stepZ = effectiveSpeed * dt * w.dir;
        const nextZ = w.z + stepZ;

        let targetYaw = w.dir > 0 ? 0 : Math.PI;
        if (Math.abs(nextZ - w.fieldZ) >= w.halfL) {
          // Reached headland -> turn onto next parallel furrow lane!
          w.dir = w.dir > 0 ? -1 : 1;
          w.laneIndex = (w.laneIndex + 1) % w.laneCount;
          w.z = w.fieldZ + Math.sign(nextZ - w.fieldZ) * (w.halfL - 0.3);
          targetYaw = w.dir > 0 ? 0 : Math.PI;
        } else {
          w.z = nextZ;
        }

        // Smoothly steer laterally into target furrow lane
        const dxLane = targetLaneX - w.x;
        const lateralStep = Math.max(-effectiveSpeed * 0.7 * dt, Math.min(effectiveSpeed * 0.7 * dt, dxLane));
        w.x += lateralStep;
        if (Math.abs(dxLane) > 0.4) {
          targetYaw = Math.atan2(dxLane, w.dir * 6.0);
        }

        let yawDiff = targetYaw - w.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        w.yaw += yawDiff * (1 - Math.exp(-3.5 * dt));
        w.steerAngle = Math.max(-0.42, Math.min(0.42, yawDiff * 0.85));

        const wr = DRIVE_SPECS[w.kind].wheelRadius;
        w.wheelSpinRad = (w.wheelSpinRad + (effectiveSpeed * dt) / wr) % (Math.PI * 2);
      }

      // Distance-cull 3D worker rigs & implements on far fields while keeping full map simulation!
      if (distPlayer > workerCullRadius) {
        if (w.t25Rig) w.t25Rig.root.visible = false;
        if (w.additionalRig) w.additionalRig.root.visible = false;
        if (w.attachedImplement) {
          const impRig =
            w.attachedImplement.trailerRig ??
            w.attachedImplement.semiTrailerRig ??
            w.attachedImplement.seederRig ??
            w.attachedImplement.tillageRig ??
            w.attachedImplement.balerRig ??
            w.attachedImplement.livestockRig ??
            w.attachedImplement.headerRig ??
            w.attachedImplement.tankerRig ??
            w.attachedImplement.specialtyRig;
          if (impRig) impRig.root.visible = false;
        }
        continue;
      }

      if (!w.rigHydrated) {
        if (hydratedWorkerThisFrame >= (this.lowEndGl ? 1 : 2)) continue;
        this.hydrateFieldWorkerRig(w);
        hydratedWorkerThisFrame += 1;
      }

      if (w.t25Rig) w.t25Rig.root.visible = true;
      if (w.additionalRig) w.additionalRig.root.visible = true;
      if (w.attachedImplement) {
        const impRig =
          w.attachedImplement.trailerRig ??
          w.attachedImplement.semiTrailerRig ??
          w.attachedImplement.seederRig ??
          w.attachedImplement.tillageRig ??
          w.attachedImplement.balerRig ??
          w.attachedImplement.livestockRig ??
          w.attachedImplement.headerRig ??
          w.attachedImplement.tankerRig ??
          w.attachedImplement.specialtyRig;
        if (impRig) impRig.root.visible = true;
      }

      const gy = driveSurfaceHeightAt(w.x, w.z);
      const slope = terrainSlopeAt(w.x, w.z, w.yaw, DRIVE_SPECS[w.kind].wheelbase, getVehicleTrackWidth(w.kind));

      if (w.t25Rig) {
        w.t25Rig.root.position.set(w.x, gy, w.z);
        w.t25Rig.root.rotation.set(0, w.yaw, 0);
        w.t25Rig.tiltGroup.rotation.set(slope.pitch, 0, slope.roll);
        w.t25Rig.frontPivotL.rotation.y = w.steerAngle;
        w.t25Rig.frontPivotR.rotation.y = w.steerAngle;
        const frontSpin = (w.wheelSpinRad * T25_SPECS.rearWheelRadius) / T25_SPECS.frontWheelRadius;
        w.t25Rig.rearWheelL.rotation.x = w.wheelSpinRad;
        w.t25Rig.rearWheelR.rotation.x = w.wheelSpinRad;
        w.t25Rig.frontWheelL.rotation.x = frontSpin;
        w.t25Rig.frontWheelR.rotation.x = frontSpin;
      } else if (w.additionalRig) {
        w.additionalRig.root.position.set(w.x, gy, w.z);
        w.additionalRig.root.rotation.set(0, w.yaw, 0);
        w.additionalRig.tiltGroup.rotation.set(slope.pitch, 0, slope.roll);
        if (w.additionalRig.frontFramePivot && w.additionalRig.rearFramePivot) {
          w.additionalRig.frontFramePivot.rotation.y = w.steerAngle * 0.72;
          w.additionalRig.rearFramePivot.rotation.y = -w.steerAngle * 0.45;
        } else {
          const steerSign = isCombineKind(w.kind) ? -1 : 1;
          for (const pivot of w.additionalRig.frontSteerPivots) {
            pivot.rotation.y = w.steerAngle * steerSign;
          }
        }
        for (const wheel of w.additionalRig.wheels) wheel.rotation.x = w.wheelSpinRad;
        if (w.additionalRig.reelGroup) {
          w.additionalRig.reelGroup.rotation.x = this.elapsedSec * 4.8;
        }
      }

      if (w.attachedImplement) {
        const imp = w.attachedImplement;
        if (isHeaderImplement(imp.kind)) {
          imp.x = w.x + Math.sin(w.yaw) * 2.65;
          imp.z = w.z + Math.cos(w.yaw) * 2.65;
          imp.yaw = w.yaw;
          imp.headerRig?.setSpin(this.elapsedSec * 5.2);
        } else {
          const hitchBack =
            w.kind === 'k700'
              ? -2.6
              : w.kind === 't150k'
                ? -2.5
                : w.kind === 'johnDeere'
                  ? -2.45
                  : w.kind === 'fendt942' || w.kind === 'case380'
                    ? -2.35
                    : -2.05;
          const nextHx = w.x + Math.sin(w.yaw) * hitchBack;
          const nextHz = w.z + Math.cos(w.yaw) * hitchBack;
          const nextImp = stepArticulatedTrailer({
            prevHitchX: imp.x,
            prevHitchZ: imp.z,
            nextHitchX: nextHx,
            nextHitchZ: nextHz,
            tractorYaw: w.yaw,
            trailerYaw: imp.yaw,
            wheelSpinRad: imp.wheelSpinRad,
            axleLength: getImplementAxleLength(imp.kind),
            wheelRadius: getImplementWheelRadius(imp.kind),
            maxArticulationRad: 1.18,
          });
          imp.x = nextImp.x;
          imp.z = nextImp.z;
          imp.yaw = nextImp.yaw;
          imp.wheelSpinRad = nextImp.wheelSpinRad;
          imp.balerRig?.setPickupSpin(this.elapsedSec * 7.5);
        }
        const rig =
          imp.trailerRig ??
          imp.semiTrailerRig ??
          imp.seederRig ??
          imp.tillageRig ??
          imp.balerRig ??
          imp.livestockRig ??
          imp.headerRig ??
          imp.tankerRig ??
          imp.specialtyRig;
        if (rig) {
          const sinI = Math.sin(imp.yaw);
          const cosI = Math.cos(imp.yaw);
          const igy = driveSurfaceHeightAt(imp.x, imp.z) + 0.03;
          const impSlope = terrainSlopeAt(imp.x - sinI * 1.2, imp.z - cosI * 1.2, imp.yaw, 2.4, 1.8);
          rig.root.position.set(imp.x, igy, imp.z);
          rig.root.rotation.set(impSlope.pitch, imp.yaw, impSlope.roll, 'YXZ');
          for (const iw of rig.wheels) iw.rotation.x = imp.wheelSpinRad;
        }
      }

      // Truthful NPC field work: harvest standing crops + drop straw windrows, press swaths/grass into real 3D bales, and collect real bales!
      w.workCooldown -= dt;
      if (w.workCooldown <= 0 && effectiveSpeed > 1.2) {
        w.workCooldown = 1.65;
        if (isCombineKind(w.kind)) {
          const res = this.farmWorld.stampFieldWork(
            w.x + Math.sin(w.yaw) * 2.6,
            w.z + Math.cos(w.yaw) * 2.6,
            w.yaw,
            6.8,
            'harvest',
          );
          if (w.additionalRig?.hopperGrainMesh) {
            w.additionalRig.hopperGrainMesh.visible = true;
          }
          // Leave real 3D golden straw windrow swaths behind wheat combine!
          if (res.stamped && w.attachedImplement?.kind !== 'header_corn_8row') {
            this.farmWorld.spawnStrawSwath(
              w.x - Math.sin(w.yaw) * 3.85,
              w.z - Math.cos(w.yaw) * 3.85,
              w.yaw,
            );
          }
        } else if (w.attachedImplement && w.attachedImplement.kind !== 'trailer_2pts4') {
          const imp = w.attachedImplement;
          const ik = imp.kind;
          if (
            ik === 'plow_5furrow' ||
            ik === 'cultivator_kps4' ||
            ik === 'cultivator_wide_8m' ||
            ik === 'seeder_sz36' ||
            ik === 'seeder_amazone_6m' ||
            ik === 'tanker_manure'
          ) {
            const wt =
              ik === 'plow_5furrow' || ik === 'tanker_manure'
                ? 'plow'
                : ik === 'cultivator_kps4' || ik === 'cultivator_wide_8m'
                  ? 'cultivate'
                  : 'seed';
            const wWidth = ik === 'cultivator_wide_8m' ? 7.8 : ik === 'seeder_amazone_6m' ? 6.0 : 4.6;
            this.farmWorld.stampFieldWork(
              imp.x - Math.sin(imp.yaw) * 1.8,
              imp.z - Math.cos(imp.yaw) * 1.8,
              imp.yaw,
              wWidth,
              wt,
            );
          } else if (ik === 'baler_square_wheat') {
            const px = imp.x - Math.sin(imp.yaw) * 1.8;
            const pz = imp.z - Math.cos(imp.yaw) * 1.8;
            const ate = this.farmWorld.consumeStrawSwathNear(px, pz, 5.4);
            if (ate) {
              imp.balerRig?.setCargo('straw_bales');
              this.farmWorld.spawnWorldBale(
                imp.x - Math.sin(imp.yaw) * 5.2,
                imp.z - Math.cos(imp.yaw) * 5.2,
                imp.yaw,
                'wheat_square',
              );
              w.workCooldown = 2.6;
            } else if (this.farmWorld.countFieldSwaths(w.fieldId) < 6) {
              // Replenish a fresh windrow lane on the opposite side so NPC baling stays truthful indefinitely
              const refillLane = (w.laneIndex + 2) % Math.max(1, w.laneCount);
              const rx = w.fieldX - w.halfW + (refillLane / Math.max(1, w.laneCount - 1)) * (w.halfW * 2);
              for (let rz = w.fieldZ - w.halfL + 4; rz <= w.fieldZ + w.halfL - 4; rz += 4.6) {
                this.farmWorld.spawnStrawSwath(rx, rz, 0);
              }
            }
          } else if (ik === 'baler_round_silage') {
            const px = imp.x - Math.sin(imp.yaw) * 1.7;
            const pz = imp.z - Math.cos(imp.yaw) * 1.7;
            this.farmWorld.cutGrassNear(px, pz, 3.0);
            imp.balerRig?.setCargo('silage');
            if (this.farmWorld.countFieldBales(w.fieldId, 'silage_round') < 22) {
              this.farmWorld.spawnWorldBale(
                imp.x - Math.sin(imp.yaw) * 5.0,
                imp.z - Math.cos(imp.yaw) * 5.0,
                imp.yaw,
                'silage_round',
              );
            }
            w.workCooldown = 3.4;
          } else if (ik === 'bale_collector_square' || ik === 'bale_collector_round') {
            const isSq = ik === 'bale_collector_square';
            const baleKind = isSq ? 'wheat_square' : 'silage_round';
            const picked = this.farmWorld.pickupWorldBaleNear(
              imp.x - Math.sin(imp.yaw) * 2.4,
              imp.z - Math.cos(imp.yaw) * 2.4,
              6.4,
              baleKind,
            );
            if (picked) {
              imp.specialtyRig?.setCargo?.(isSq ? 'straw_bales' : 'silage');
            }
            // Keep realistic rows of uncollected bales ahead on adjacent lanes so collectors never drive an empty field
            if (this.farmWorld.countFieldBales(w.fieldId, baleKind) < 5) {
              const refillLane = (w.laneIndex + 2) % Math.max(1, w.laneCount);
              const rx = w.fieldX - w.halfW + (refillLane / Math.max(1, w.laneCount - 1)) * (w.halfW * 2);
              for (let rz = w.fieldZ - w.halfL + 6; rz <= w.fieldZ + w.halfL - 6; rz += 15.0) {
                this.farmWorld.spawnWorldBale(rx, rz, 0, baleKind);
              }
            }
          }
        }
      }
    }
  }

  private stepEjectedNpcs(dt: number) {
    for (const ej of this.ejectedNpcs) {
      if (!ej.active) continue;
      ej.timer += dt;
      if (ej.timer <= ej.fallDuration) {
        const p = Math.min(1, ej.timer / ej.fallDuration);
        // Parabolic throw out of cab door onto ground during first 40% of fallDuration
        const airT = Math.min(1, p / 0.40);
        const smoothAir = airT * (2 - airT);
        ej.x = THREE.MathUtils.lerp(ej.startX, ej.landX, smoothAir);
        ej.z = THREE.MathUtils.lerp(ej.startZ, ej.landZ, smoothAir);
        const groundY = driveSurfaceHeightAt(ej.x, ej.z);
        const arcLift = Math.sin(airT * Math.PI) * 0.44;
        const curY =
          p < 0.40
            ? THREE.MathUtils.lerp(ej.startY, groundY, airT * airT) + arcLift
            : groundY;

        if (p > 0.74) {
          const turnT = (p - 0.74) / 0.26;
          let diff = ej.fleeYaw - ej.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ej.yaw += diff * Math.min(1, turnT * 0.35);
        }

        ej.rig.root.visible = true;
        ej.rig.root.position.set(ej.x, curY, ej.z);
        ej.rig.root.rotation.set(0, ej.yaw, 0);
        updateFarmerAnimation(ej.rig, {
          mode: 'ejectedFall',
          walkDist: 0,
          elapsedSec: this.elapsedSec,
          transitionProgress: p,
        });
      } else if (ej.timer <= ej.fallDuration + ej.fleeDuration) {
        // Sprint away in panic across field / roadside!
        const fleeSpeed = 6.6;
        const stepX = Math.sin(ej.fleeYaw) * fleeSpeed * dt;
        const stepZ = Math.cos(ej.fleeYaw) * fleeSpeed * dt;
        const nx = ej.x + stepX;
        const nz = ej.z + stepZ;
        if (isDeepWaterAt(nx, nz)) {
          ej.fleeYaw += Math.PI * 0.75;
        } else {
          ej.x = nx;
          ej.z = nz;
        }
        ej.yaw = ej.fleeYaw;
        ej.walkDist += fleeSpeed * dt;
        const gy = driveSurfaceHeightAt(ej.x, ej.z);
        ej.rig.root.visible = true;
        ej.rig.root.position.set(ej.x, gy, ej.z);
        ej.rig.root.rotation.set(0, ej.yaw, 0);
        updateFarmerAnimation(ej.rig, {
          mode: 'sprint',
          walkDist: ej.walkDist,
          elapsedSec: this.elapsedSec,
        });
      } else {
        ej.active = false;
        ej.rig.root.visible = false;
      }
    }
  }

  private getDriverSeatWorldPos(v: FleetVehicle): THREE.Vector3 {
    const articulatedFront = v.additionalRig?.frontFramePivot;
    const rigTilt = getRigTiltGroup(v);
    this.setLocalSeatOffsetForKind(v.kind);
    const anchor = articulatedFront ?? rigTilt;
    if (anchor) {
      anchor.updateWorldMatrix(true, false);
      _worldSeatPos.copy(_localSeatPos).applyMatrix4(anchor.matrixWorld);
      return _worldSeatPos;
    }
    const gy = driveSurfaceHeightAt(v.pose.x, v.pose.z);
    const sinY = Math.sin(v.pose.yaw);
    const cosY = Math.cos(v.pose.yaw);
    _worldSeatPos.set(
      v.pose.x + _localSeatPos.x * cosY + _localSeatPos.z * sinY,
      gy + _localSeatPos.y,
      v.pose.z - _localSeatPos.x * sinY + _localSeatPos.z * cosY,
    );
    return _worldSeatPos;
  }

  private checkZonesAndMissions(av: FleetVehicle) {
    const imp = this.getAttachedImplement(av);

    // Interactive Field Work: Plowing, Cultivating (4m & 8m!) & Seeding (3.6m & Amazone 6m!) on OWNED fields!
    if (
      isTractorKind(av.kind) &&
      imp?.seederLowered &&
      (imp.kind === 'plow_5furrow' ||
        imp.kind === 'cultivator_kps4' ||
        imp.kind === 'cultivator_wide_8m' ||
        imp.kind === 'seeder_sz36' ||
        imp.kind === 'seeder_amazone_6m') &&
      Math.abs(av.pose.speed) > 0.55 &&
      this.fieldWorkCooldown <= 0
    ) {
      const workType =
        imp.kind === 'plow_5furrow'
          ? 'plow'
          : imp.kind === 'cultivator_kps4' || imp.kind === 'cultivator_wide_8m'
            ? 'cultivate'
            : 'seed';
      const width =
        imp.kind === 'cultivator_wide_8m'
          ? 8.2
          : imp.kind === 'seeder_amazone_6m'
            ? 6.2
            : imp.kind === 'plow_5furrow'
              ? 4.4
              : imp.kind === 'cultivator_kps4'
                ? 5.4
                : 4.2;
      const workX = imp.x - Math.sin(imp.yaw) * 2.4;
      const workZ = imp.z - Math.cos(imp.yaw) * 2.4;
      const currentField = MAP_FIELDS.find(
        (f) => f.kind === 'crop' && Math.abs(workX - f.x) < f.width * 0.5 && Math.abs(workZ - f.z) < f.length * 0.5,
      );
      if (currentField && !this.ownedFieldIds.has(currentField.id)) {
        this.fieldWorkCooldown = 2.8;
        this.showBanner(`Чуже поле «${currentField.label}» — купіть за ${currentField.price} ₴ [U]!`);
        this.emitHud();
      } else if (currentField) {
        const res = this.farmWorld.stampFieldWork(workX, workZ, imp.yaw, width, workType);
        if (res.stamped) {
          const pay =
            imp.kind === 'cultivator_wide_8m'
              ? 145
              : imp.kind === 'seeder_amazone_6m'
                ? 165
                : workType === 'plow'
                  ? 35
                  : workType === 'cultivate'
                    ? 30
                    : 45;
          this.money += pay;
          this.fieldWorkCooldown = 0.65;
          const verb =
            workType === 'plow'
              ? 'Зорано ділянку'
              : workType === 'cultivate'
                ? 'Культивація'
                : `Посів (${CROP_CATALOG.find((c) => c.id === this.seederCrop)?.label ?? 'Пшениця'})`;
          this.showBanner(`${verb} (${res.fieldLabel}): +${pay} ₴`);
          this.emitHud();
        }
      }
    }

    // Automatic Bale Pickup: simply drive near ANY bale with a Bale Collector — it grabs & loads it automatically one by one!
    if (
      isTractorKind(av.kind) &&
      imp &&
      (imp.kind === 'bale_collector_square' || imp.kind === 'bale_collector_round') &&
      (imp.baleUnloadCooldown ?? 0) <= 0 &&
      (imp.baleScoopTimer ?? 0) <= 0
    ) {
      const isSq = imp.kind === 'bale_collector_square';
      const maxBales = isSq ? 12 : 8;
      const curBales =
        imp.cargo === 'none'
          ? 0
          : Math.max(1, Math.min(maxBales, Math.round(((imp.cargoFill ?? 100) / 100) * maxBales)));
      const sinI = Math.sin(imp.yaw);
      const cosI = Math.cos(imp.yaw);
      // Probe around both the 90° side grabber arm and the collector body so approaching a bale from any natural angle picks it up!
      const armX = imp.x - sinI * 2.35 - cosI * 1.45;
      const armZ = imp.z - cosI * 2.35 + sinI * 1.45;
      const midX = imp.x - sinI * 3.2;
      const midZ = imp.z - cosI * 3.2;
      const targetKind = isSq ? 'wheat_square' : 'silage_round';
      const altKind = isSq ? 'silage_round' : 'wheat_square';

      if (curBales < maxBales) {
        const picked =
          this.farmWorld.pickupWorldBaleNear(armX, armZ, 5.6, targetKind) ||
          this.farmWorld.pickupWorldBaleNear(midX, midZ, 5.8, targetKind) ||
          this.farmWorld.pickupWorldBaleNear(av.pose.x, av.pose.z, 5.8, targetKind) ||
          this.farmWorld.pickupWorldBaleNear(armX, armZ, 5.6, altKind) ||
          this.farmWorld.pickupWorldBaleNear(midX, midZ, 5.8, altKind) ||
          this.farmWorld.pickupWorldBaleNear(av.pose.x, av.pose.z, 5.8, altKind);
        if (picked) {
          const nextBales = curBales + 1;
          const cargoKind: CargoType = isSq ? 'straw_bales' : 'silage';
          imp.cargo = cargoKind;
          imp.cargoFill = Math.round((nextBales / maxBales) * 100);
          imp.seederLowered = true;
          imp.dumpOpen = false;
          imp.baleScoopTimer = 0.68;
          imp.specialtyRig?.setCargo?.(cargoKind, imp.cargoFill);
          this.balesMadeCount += 1;
          this.addMoney(165);
          this.audio.playChime(false);
          this.showBanner(
            `Тюк підібрано автоматично (${nextBales}/${maxBales}, +165 ₴)! [X] — вивантажити або здати на склад`,
          );
          this.emitHud();
        }
      } else if (this.fieldWorkCooldown <= 0 && Math.abs(av.pose.speed) > 0.6) {
        this.fieldWorkCooldown = 4.0;
        this.showBanner(
          `Тюкопідбирач повний (${maxBales}/${maxBales})! Натисніть [X], щоб вивантажити тюки або здати на Прийом тюків!`,
        );
        this.emitHud();
      }
    }

    // Active Baling: Claas Quadrant (picks up WHEAT straw swaths -> drops 3D straw bales!) & Krone Comprima (grass/silage round bales)!
    if (
      isTractorKind(av.kind) &&
      imp?.seederLowered &&
      (imp.kind === 'baler_square_wheat' || imp.kind === 'baler_round_silage') &&
      Math.abs(av.pose.speed) > 0.55 &&
      this.fieldWorkCooldown <= 0
    ) {
      const isWheat = imp.kind === 'baler_square_wheat';
      const pickupX = imp.x - Math.sin(imp.yaw) * 1.8;
      const pickupZ = imp.z - Math.cos(imp.yaw) * 1.8;
      const dropX = imp.x - Math.sin(imp.yaw) * 5.2;
      const dropZ = imp.z - Math.cos(imp.yaw) * 5.2;
      if (isWheat) {
        const ateSwath = this.farmWorld.consumeStrawSwathNear(pickupX, pickupZ, 5.2);
        if (ateSwath) {
          this.farmWorld.spawnWorldBale(dropX, dropZ, imp.yaw, 'wheat_square');
          this.balesMadeCount += 1;
          imp.cargo = 'straw_bales';
          imp.balerRig?.setCargo('straw_bales');
          this.addMoney(220);
          this.fieldWorkCooldown = 1.25;
          this.audio.playChime(false);
          this.showBanner('Валок соломи → зроблено прямокутний тюк пшениці (+220 ₴)!');
          this.emitHud();
        } else {
          const hitField = MAP_FIELDS.find(
            (f) => f.kind === 'crop' && Math.abs(pickupX - f.x) < f.width * 0.5 && Math.abs(pickupZ - f.z) < f.length * 0.5,
          );
          if (hitField) {
            this.fieldWorkCooldown = 3.0;
            this.showBanner(
              !this.ownedFieldIds.has(hitField.id)
                ? `Чуже поле «${hitField.label}» — купіть за ${hitField.price} ₴ [U]!`
                : 'Тут немає валків соломи — спершу скосіть ПШЕНИЦЮ комбайном із увімкненою жаткою [V]!',
            );
            this.emitHud();
          }
        }
      } else {
        const hitField = MAP_FIELDS.find(
          (f) => f.kind === 'grass' && Math.abs(dropX - f.x) < f.width * 0.5 && Math.abs(dropZ - f.z) < f.length * 0.5,
        );
        if (hitField && !this.ownedFieldIds.has(hitField.id)) {
          this.fieldWorkCooldown = 2.6;
          this.showBanner(`Чуже поле «${hitField.label}» — купіть за ${hitField.price} ₴ [U]!`);
          this.emitHud();
        } else if (hitField) {
          this.farmWorld.cutGrassNear(pickupX, pickupZ, 3.2);
          this.farmWorld.spawnWorldBale(dropX, dropZ, imp.yaw, 'silage_round');
          this.balesMadeCount += 1;
          imp.cargo = 'silage';
          imp.balerRig?.setCargo('silage');
          this.addMoney(280);
          this.fieldWorkCooldown = 1.85;
          this.audio.playChime(false);
          this.showBanner('Зроблено рулон силосу в плівці (+280 ₴) · Підбирайте Anderson RBM або везіть у Прийом силосу!');
          this.emitHud();
        }
      }
    }

    // Combine Harvester active field harvesting on OWNED fields (requires Header toggled ON [V] for ALL combines!)
    const canHarvestCombine =
      (av.kind === 'combine' && Boolean(av.combineHeaderActive)) ||
      ((av.kind === 'combine_claas' || av.kind === 'combine_nh') &&
        isHeaderImplement(imp?.kind) &&
        Boolean(imp?.seederLowered));
    if (canHarvestCombine && Math.abs(av.pose.speed) > 0.5 && this.fieldWorkCooldown <= 0) {
      const headX = av.pose.x + Math.sin(av.pose.yaw) * 2.8;
      const headZ = av.pose.z + Math.cos(av.pose.yaw) * 2.8;
      const hitField = MAP_FIELDS.find(
        (f) => f.kind === 'crop' && Math.abs(headX - f.x) < f.width * 0.5 && Math.abs(headZ - f.z) < f.length * 0.5,
      );
      if (hitField && !this.ownedFieldIds.has(hitField.id)) {
        this.fieldWorkCooldown = 2.8;
        this.showBanner(`Чуже поле «${hitField.label}» — купіть за ${hitField.price} ₴ [U]!`);
        this.emitHud();
      } else if (hitField) {
        if ((av.combineTankFill ?? 0) >= 100) {
          this.fieldWorkCooldown = 2.6;
          this.showBanner('Бункер комбайна 100% повний! Відкрийте шнек [O] та пересипте зерно в причіп [X]!');
          this.emitHud();
        } else {
          const cutW = imp?.kind === 'header_grain_7m' ? 7.4 : imp?.kind === 'header_corn_8row' ? 6.4 : 6.2;
          const res = this.farmWorld.stampFieldWork(headX, headZ, av.pose.yaw, cutW, 'harvest');
          if (res.stamped) {
            this.addMoney(160);
            this.fieldWorkCooldown = 0.65;
            const harvestedCrop: CargoType = imp?.kind === 'header_corn_8row' ? 'corn' : hitField.cropType;
            av.cargo = harvestedCrop;
            av.combineTankFill = Math.min(100, Math.round(((av.combineTankFill ?? 0) + 7.5) * 10) / 10);
            // ONLY when harvesting WHEAT ('grain') -> drop golden straw windrow swath behind combine for the square baler!
            const isWheatHarvest = harvestedCrop === 'grain' && hitField.cropType === 'grain';
            if (isWheatHarvest) {
              const rearX = av.pose.x - Math.sin(av.pose.yaw) * 3.85;
              const rearZ = av.pose.z - Math.cos(av.pose.yaw) * 3.85;
              this.farmWorld.spawnStrawSwath(rearX, rearZ, av.pose.yaw);
            }
            this.showBanner(
              av.combineTankFill >= 100
                ? 'Бункер комбайна 100%! Відкрийте шнек [O] та запустіть пересип [X] у причіп!'
                : isWheatHarvest
                  ? `Комбайн косить пшеницю (${Math.round(av.combineTankFill)}% бункера) · Залишає валок соломи!`
                  : `Комбайн косить урожай (${res.fieldLabel}): ${Math.round(av.combineTankFill)}% бункера`,
            );
            this.emitHud();
          }
        }
      }
    }

    // 1. Active scripted mission progression
    const mission = FARM_MISSIONS[this.missionIndex % FARM_MISSIONS.length];
    const targetZoneId =
      this.missionStage === 'pickup' ? mission.pickupZoneId : mission.dropoffZoneId;
    const zone = FARM_ZONES.find((z) => z.id === targetZoneId);
    if (zone && Math.hypot(av.pose.x - zone.x, av.pose.z - zone.z) <= zone.radius + 3.0) {
      if (this.missionStage === 'pickup') {
        this.missionStage = 'deliver';
        if (isCargoTrailerImplement(imp) && imp) {
          imp.cargo = mission.cargoRewardType;
          imp.trailerRig?.setCargo(imp.cargo);
          imp.semiTrailerRig?.setCargo(imp.cargo);
        } else {
          av.cargo = mission.cargoRewardType;
          this.applyVehicleCargoVisual(av);
        }
        this.audio.playChime(false);
        this.showBanner(
          `Завантажено! Ведіть до: ${FARM_ZONES.find((z) => z.id === mission.dropoffZoneId)?.label ?? 'бази'}`,
        );
        this.emitHud();
        return;
      } else {
        const elv = ELEVATORS.find((e) => e.zoneId === zone.id);
        let payout = mission.rewardMoney;
        if (elv) {
          const fee = Math.round((payout * elv.feePercent) / 100);
          payout -= fee;
          this.showBanner(`Рейс виконано! +${payout} ₴ (збір ${elv.feePercent}%: -${fee} ₴)`);
        } else {
          this.showBanner(`Завдання виконано! +${payout} ₴`);
        }
        this.addMoney(payout);
        this.completedMissions += 1;
        this.missionStage = 'pickup';
        av.cargo = 'none';
        this.applyVehicleCargoVisual(av);
        if (imp) {
          imp.cargo = 'none';
          imp.trailerRig?.setCargo('none');
          imp.semiTrailerRig?.setCargo('none');
        }
        this.missionIndex = (this.missionIndex + 1) % FARM_MISSIONS.length;
        this.elevatorCooldown = 4.0;
        this.audio.playChime(true);
        this.emitHud();
        return;
      }
    }

    // 2. Dynamic free-trade hauling: load at ANY OWNED field (including via 2PTS-4 or Wielton Semi-Trailer!), sell at ANY Elevator!
    const holderCargo = isCargoTrailerImplement(imp) && imp ? imp.cargo : av.cargo;
    const skipAutoFieldLoad =
      isCombineKind(av.kind) ||
      av.kind === 'forestry_harvester' ||
      av.kind === 'forestry_forwarder' ||
      imp?.kind === 'livestock_trailer' ||
      imp?.kind === 'baler_square_wheat' ||
      imp?.kind === 'baler_round_silage' ||
      imp?.kind === 'bale_collector_square' ||
      imp?.kind === 'bale_collector_round' ||
      imp?.kind === 'semi_trailer_timber' ||
      imp?.kind === 'semi_trailer_lowloader' ||
      isTankerImplement(imp?.kind) ||
      isHeaderImplement(imp?.kind);
    if (holderCargo === 'none' && !skipAutoFieldLoad) {
      for (const f of MAP_FIELDS) {
        if (
          this.ownedFieldIds.has(f.id) &&
          Math.hypot(av.pose.x - f.x, av.pose.z - f.z) <= Math.min(f.width, f.length) * 0.45
        ) {
          if (imp && (imp.kind === 'trailer_2pts4' || imp.kind === 'semi_trailer_grain')) {
            imp.cargo = f.cropType;
            imp.trailerRig?.setCargo(f.cropType === 'silage' ? 'hay' : f.cropType);
            imp.semiTrailerRig?.setCargo(f.cropType === 'silage' ? 'hay' : f.cropType);
          } else if (isTractorKind(av.kind) && imp?.seederLowered && (imp.kind === 'seeder_sz36' || imp.kind === 'plow_5furrow' || imp.kind === 'cultivator_kps4')) {
            return;
          } else {
            av.cargo = f.cropType;
            this.applyVehicleCargoVisual(av);
          }
          this.audio.playChime(false);
          this.showBanner(`Взято вантаж на "${f.label}" — везіть на Елеватор, Прийом тюків або Тваринам!`);
          this.emitHud();
          return;
        }
      }
    } else if (
      this.elevatorCooldown <= 0 &&
      holderCargo !== 'none' &&
      holderCargo !== 'milk' &&
      holderCargo !== 'water' &&
      holderCargo !== 'manure' &&
      holderCargo !== 'livestock_cows' &&
      holderCargo !== 'livestock_sheep' &&
      holderCargo !== 'livestock_pigs'
    ) {
      for (const elv of ELEVATORS) {
        if (Math.hypot(av.pose.x - elv.x, av.pose.z - elv.z) <= 10.5) {
          const priceRow = this.elevatorPrices[elv.id];
          const cropKey: StorageCropKey =
            holderCargo === 'corn' ||
            holderCargo === 'sunflower' ||
            holderCargo === 'barley' ||
            holderCargo === 'rapeseed' ||
            holderCargo === 'soybeans' ||
            holderCargo === 'hay' ||
            holderCargo === 'silage'
              ? holderCargo
              : holderCargo === 'straw_bales'
                ? 'hay'
                : 'grain';
          const baseGross = priceRow ? priceRow[cropKey] : elv.grainPrice;
          const gross = imp?.kind === 'semi_trailer_grain' ? Math.round(baseGross * 1.55) : baseGross;
          const fee = Math.round((gross * elv.feePercent) / 100);
          const net = gross - fee;
          this.addMoney(net);
          // Dynamically shift elevator market prices after every sale!
          this.elevatorPrices = rollDynamicElevatorPrices(Date.now() + Math.floor(this.elapsedSec * 777));
          if (isCargoTrailerImplement(imp) && imp) {
            imp.cargo = 'none';
            imp.trailerRig?.setCargo('none');
            imp.semiTrailerRig?.setCargo('none');
            imp.balerRig?.setCargo('none');
          } else {
            av.cargo = 'none';
            this.applyVehicleCargoVisual(av);
          }
          this.elevatorCooldown = 4.0;
          this.audio.playChime(true);
          this.showBanner(`Продано на ${elv.name}: +${net} ₴ (збір ${elv.feePercent}%: -${fee} ₴ · ціни оновлено!)`);
          this.emitHud();
          return;
        }
      }
    }
  }

  private getActiveNavGoal(): { x: number; z: number; color: string } {
    if (this.pendingDelivery) {
      return { x: this.pendingDelivery.x, z: this.pendingDelivery.z, color: '#06B6D4' };
    }
    const av = this.getActiveVehicle();
    const imp = this.getAttachedImplement(av);
    const activeCargo = isCargoTrailerImplement(imp) && imp ? imp.cargo : av.cargo;

    if (!this.userPickedElevator) {
      if (activeCargo === 'milk') return { x: DAIRY_STATION_POS.x, z: DAIRY_STATION_POS.z, color: '#38BDF8' };
      if (activeCargo === 'manure') return { x: MANURE_STATION_POS.x, z: MANURE_STATION_POS.z, color: '#D97706' };
      if (activeCargo === 'timber') return { x: -564, z: 30, color: '#84CC16' }; // Sawmill
      if (activeCargo === 'straw_bales' || activeCargo === 'silage') {
        return { x: BALE_DEPOT_POS.x, z: BALE_DEPOT_POS.z, color: '#EAB308' };
      }
      // Auto-select highest-paying elevator for active cargo (or wheat by default)
      const cropKey: StorageCropKey =
        activeCargo === 'corn' ||
        activeCargo === 'sunflower' ||
        activeCargo === 'barley' ||
        activeCargo === 'rapeseed' ||
        activeCargo === 'soybeans' ||
        activeCargo === 'hay'
          ? activeCargo
          : 'grain';
      let best = ELEVATORS[0];
      let bestNet = -1;
      for (const elv of ELEVATORS) {
        const gross = this.elevatorPrices[elv.id]?.[cropKey] ?? elv.grainPrice;
        const net = gross * (1 - elv.feePercent / 100);
        if (net > bestNet) {
          bestNet = net;
          best = elv;
        }
      }
      this.selectedElevatorId = best.id;
    }

    const chosen = ELEVATORS.find((e) => e.id === this.selectedElevatorId) ?? ELEVATORS[0];
    return { x: chosen.x, z: chosen.z, color: chosen.accentHex };
  }

  private findNearestGrainReceiverAnyRange(
    fromX: number,
    fromZ: number,
    excludeVehId: string,
  ): { type: 'implement' | 'vehicle'; id: string; x: number; z: number; yaw: number; label: string } | null {
    let bestDist = Infinity;
    let best: { type: 'implement' | 'vehicle'; id: string; x: number; z: number; yaw: number; label: string } | null =
      null;
    for (const imp of this.implements) {
      if (imp.kind !== 'trailer_2pts4' && imp.kind !== 'semi_trailer_grain') continue;
      const fill = imp.cargo === 'none' ? 0 : (imp.cargoFill ?? 100);
      if (fill >= 99.5) continue; // skip already-FULL trailers!
      const d = Math.hypot(imp.x - fromX, imp.z - fromZ);
      if (d < bestDist) {
        bestDist = d;
        best = { type: 'implement', id: imp.id, x: imp.x, z: imp.z, yaw: imp.yaw, label: imp.name };
      }
    }
    for (const veh of this.fleet) {
      if (veh.id === excludeVehId) continue;
      if (veh.kind !== 'zil130' && veh.kind !== 'kamaz' && veh.kind !== 'uaz452') continue;
      const fill = veh.cargo === 'none' ? 0 : (veh.cargoFill ?? 100);
      if (fill >= 99.5) continue; // skip already-FULL trucks!
      const d = Math.hypot(veh.pose.x - fromX, veh.pose.z - fromZ);
      if (d < bestDist) {
        bestDist = d;
        best = {
          type: 'vehicle',
          id: veh.id,
          x: veh.pose.x,
          z: veh.pose.z,
          yaw: veh.pose.yaw,
          label: veh.name,
        };
      }
    }
    return best;
  }

  /**
   * Drives an AI-hired vehicle using REAL Ackermann steering physics (`stepVehiclePhysics`),
   * smooth human-like steering, corner braking, water avoidance, and 3-point reverse turns!
   */
  private driveAiHumanLike(
    v: FleetVehicle,
    targetX: number,
    targetZ: number,
    maxSpeed: number,
    dt: number,
    roadOpts?: { onRoad?: boolean; nextWp?: { x: number; z: number } },
  ) {
    const task = v.workerTask;
    const spec = DRIVE_SPECS[v.kind];
    const dx = targetX - v.pose.x;
    const dz = targetZ - v.pose.z;
    const dist = Math.hypot(dx, dz);
    const desiredYaw = Math.atan2(dx, dz);
    let diff = desiredYaw - v.pose.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    // Road rules: obey road-class speed limits (expressway / asphalt / dirt / city / bridge) and auto night headlights
    let effectiveMaxSpeed = maxSpeed;
    if (roadOpts?.onRoad) {
      const roadCtx = sampleRoadContextAt(v.pose.x, v.pose.z);
      effectiveMaxSpeed = Math.min(effectiveMaxSpeed, roadCtx.speedLimitMs);
      v.appearance.headlightsOn = this.timeOfDay === 'night' || this.timeOfDay === 'sunset';

      // Look-ahead braking before T-junctions & sharp corners
      if (roadOpts.nextWp && dist < 22) {
        const ndx = roadOpts.nextWp.x - targetX;
        const ndz = roadOpts.nextWp.z - targetZ;
        const nLen = Math.hypot(ndx, ndz);
        if (nLen > 1 && dist > 0.5) {
          const dot = Math.max(-1, Math.min(1, (dx * ndx + dz * ndz) / (dist * nLen)));
          const turnAngle = Math.acos(dot);
          if (turnAngle > 0.35) {
            effectiveMaxSpeed = Math.min(
              effectiveMaxSpeed,
              Math.max(4.0, 9.0 - turnAngle * 3.2),
            );
          }
        }
      }
    }

    // Look-ahead water sensor so human-like AI brakes & backs up instead of ever entering water!
    const probeX = v.pose.x + Math.sin(v.pose.yaw) * 5.2;
    const probeZ = v.pose.z + Math.cos(v.pose.yaw) * 5.2;
    const waterAhead = isDeepWaterAt(probeX, probeZ);

    // Trigger realistic 3-point reverse turn if target is sharply behind or water is directly ahead
    if (task && (task.reverseTimer ?? 0) <= 0) {
      if (waterAhead || (Math.abs(diff) > 1.78 && dist < 20)) {
        task.reverseTimer = waterAhead ? 1.8 : 1.35;
        task.reverseSteer = diff >= 0 ? -1 : 1;
      }
    }

    // Traffic & right-of-way ("перешкода праворуч") yielding sensor
    let yieldBrake = false;
    let yieldSpeedCap = Infinity;
    if (roadOpts?.onRoad) {
      const sinY = Math.sin(v.pose.yaw);
      const cosY = Math.cos(v.pose.yaw);
      const checkActor = (ax: number, az: number, spd: number) => {
        const rx = ax - v.pose.x;
        const rz = az - v.pose.z;
        const d = Math.hypot(rx, rz);
        if (d > 26 || d < 0.5) return;
        const fwd = rx * sinY + rz * cosY;
        // Right-hand perpendicular in Three.js (+Z forward, +X left, -X right)
        const right = -rx * cosY + rz * sinY;
        // Vehicle ahead in our lane
        if (fwd > 1.5 && fwd < 22 && Math.abs(right) < 3.1) {
          if (fwd < 11.0) {
            yieldBrake = true;
            yieldSpeedCap = 0;
          } else {
            yieldSpeedCap = Math.min(yieldSpeedCap, Math.max(2.5, (fwd - 9.0) * 0.65));
          }
        }
        // Cross-traffic approaching from the right at an intersection
        if (fwd > 0 && fwd < 16 && right > 2.2 && right < 14 && spd > 1.5) {
          yieldBrake = true;
          yieldSpeedCap = 0;
        }
      };
      for (const o of this.fleet) {
        if (o.id !== v.id) checkActor(o.pose.x, o.pose.z, Math.abs(o.pose.speed));
      }
      for (const tr of this.traffic) {
        checkActor(tr.x, tr.z, Math.abs(tr.speedMs));
      }
    }

    let throttle = 0;
    let steer = 0;
    let handbrake = false;

    if (task && (task.reverseTimer ?? 0) > 0) {
      task.reverseTimer = Math.max(0, (task.reverseTimer ?? 0) - dt);
      throttle = -0.68;
      steer = task.reverseSteer ?? 1;
      // Exit reverse early once nose has turned enough toward target and no water ahead
      if (!waterAhead && Math.abs(diff) < 1.15) {
        task.reverseTimer = 0;
      }
    } else if (yieldBrake) {
      steer = Math.max(-1, Math.min(1, diff * 1.4));
      throttle = 0;
      handbrake = true;
    } else {
      // Smooth human steering input: steer rate is physically limited inside stepVehiclePhysics!
      steer = Math.max(-1, Math.min(1, diff * 1.55));
      // Slow down realistically before sharp corners (like a real driver easing off the gas)
      const turnFactor = Math.max(0.28, 1 - Math.abs(diff) * 0.62);
      const distFactor = Math.min(1, Math.max(0.32, dist / 9.5));
      const desiredSpd = Math.min(
        Math.min(effectiveMaxSpeed, spec.maxForwardSpeed * 0.78) * turnFactor * distFactor,
        yieldSpeedCap,
      );

      if (v.pose.speed > desiredSpd + 1.3) {
        throttle = 0;
        handbrake = true;
      } else if (v.pose.speed < desiredSpd - 0.35) {
        throttle = Math.min(1, Math.max(0.35, (desiredSpd - v.pose.speed) * 0.32));
      } else {
        throttle = 0.25;
      }
    }

    const otherVehicles = this.fleet
      .filter((o) => o.id !== v.id)
      .map((o) => ({
        x: o.pose.x,
        z: o.pose.z,
        radius: DRIVE_SPECS[o.kind].collisionRadius,
      }));
    const slope = terrainSlopeAt(
      v.pose.x,
      v.pose.z,
      v.pose.yaw,
      spec.wheelbase,
      getVehicleTrackWidth(v.kind),
    );
    const physRes = stepVehiclePhysics(
      v.pose,
      { throttle, steer, handbrake },
      spec,
      this.farmWorld.colliders,
      otherVehicles,
      dt,
      slope.pitch,
      this.computeVehicleMassRatio(v),
    );
    v.pose = physRes.next;

    // If bumped into a static obstacle while moving forward, initiate a short reverse maneuver to steer around it
    if (physRes.collided && task && (task.reverseTimer ?? 0) <= 0 && throttle > 0) {
      task.reverseTimer = 1.25;
      task.reverseSteer = diff >= 0 ? -1 : 1;
    }
  }

  private computeVehicleMassRatio(v: FleetVehicle): number {
    const k = v.kind;
    let baseTons = 7.0;
    if (k === 'niva' || k === 'luaz_969' || k === 'vaz_2101' || k === 'vaz_2103' || k === 'vaz_2104' || k === 'vaz_2105' || k === 'vaz_2106' || k === 'vaz_2107' || k === 'vis_2345') baseTons = 1.3;
    else if (k === 'uaz452') baseTons = 2.2;
    else if (k === 't25' || k === 'mtz82' || k === 'yumz6') baseTons = 3.0;
    else if (k === 't150k' || k === 'k700' || k === 'johnDeere' || k === 'fendt942' || k === 'case380') baseTons = 7.5;
    else if (k === 'man' || k === 'ural_tractor' || k === 'zil131_tractor' || k === 'kamaz_tractor' || k === 'maz_504') baseTons = 8.5;
    else if (isCombineKind(k)) baseTons = 13.0;

    let totalTons = baseTons;
    if (v.cargo !== 'none') {
      totalTons += getCargoCapacityTons(v.kind);
    }
    const imp = this.getAttachedImplement(v);
    if (imp) {
      const impTare =
        imp.kind === 'semi_trailer_grain'
          ? 6.5
          : imp.kind === 'tanker_water' || imp.kind === 'tanker_milk' || imp.kind === 'tanker_manure'
            ? 2.6
            : imp.kind === 'trailer_2pts4' || imp.kind === 'livestock_trailer'
              ? 2.0
              : 1.5;
      totalTons += impTare;
      const fillPct = imp.cargoFill ?? 0;
      if (imp.cargo !== 'none' && fillPct > 0) {
        totalTons += getCargoCapacityTons(imp.kind) * (fillPct / 100);
      }
    }
    return Math.min(2.8, Math.max(1.0, totalTons / baseTons));
  }

  private stepHiredWorkers(dt: number) {
    for (const v of this.fleet) {
      const task = v.workerTask;
      if (!task) continue;

      // Small fair wage every 10s
      task.wageTimer += dt;
      if (task.wageTimer >= 10) {
        task.wageTimer = 0;
        if (this.money >= 15) this.money -= 15;
      }

      const imp = this.getAttachedImplement(v);
      const spec = DRIVE_SPECS[v.kind];

      if (task.mode === 'unload_to_trailer') {
        // Combine AI Worker drives right alongside the nearest Trailer/Truck, swings out 3D auger, pours grain, then returns to field!
        const targetImp = task.targetTrailerId
          ? this.implements.find((i) => i.id === task.targetTrailerId)
          : undefined;
        const targetVeh = task.targetTruckId
          ? this.fleet.find((f) => f.id === task.targetTruckId)
          : undefined;
        const bedPos = this.getReceiverBedWorldPos(targetImp, targetVeh);
        const tyaw = targetImp ? targetImp.yaw : targetVeh?.pose.yaw ?? 0;
        if (!bedPos) {
          v.workerTask = null;
          v.pose.speed = 0;
          continue;
        }

        // Exact park spot so the extended auger spout (+5.35 local X, +0.98 local Z) hangs DEAD-CENTER over the actual 3D trailer bed!
        const stopX = bedPos.x - Math.cos(tyaw) * 5.35 - Math.sin(tyaw) * 0.98;
        const stopZ = bedPos.z + Math.sin(tyaw) * 5.35 - Math.cos(tyaw) * 0.98;
        const dx = stopX - v.pose.x;
        const dz = stopZ - v.pose.z;
        const dist = Math.hypot(dx, dz);

        const targetFill = targetImp
          ? targetImp.cargo === 'none'
            ? 0
            : (targetImp.cargoFill ?? 100)
          : targetVeh
            ? targetVeh.cargo === 'none'
              ? 0
              : (targetVeh.cargoFill ?? 100)
            : 100;

        if (targetFill >= 99.5) {
          // Current trailer is FULL! Try finding another non-full trailer/truck, otherwise stop & notify player
          v.combineTransferring = false;
          v.combineAugerOpen = false;
          const nextReceiver = this.findNearestGrainReceiverAnyRange(v.pose.x, v.pose.z, v.id);
          if (nextReceiver) {
            task.targetTrailerId = nextReceiver.type === 'implement' ? nextReceiver.id : undefined;
            task.targetTruckId = nextReceiver.type === 'vehicle' ? nextReceiver.id : undefined;
          } else {
            v.workerTask = null;
            v.pose.speed = 0;
            this.showBanner(TRANSLATIONS[loadSavedLanguage()].trailerFullBanner);
          }
          this.emitHud();
          continue;
        }

        if (dist > 2.6) {
          // Drive via road network if far or if straight line crosses water; otherwise smooth human-like Ackermann approach!
          v.combineAugerOpen = false;
          v.combineTransferring = false;
          if (!task.routePoints && (dist > 45 || segmentCrossesWater(v.pose.x, v.pose.z, stopX, stopZ))) {
            const r = computeRoadRoute(v.pose.x, v.pose.z, stopX, stopZ);
            task.routePoints = applyRightLaneTrafficRules(r.points);
            task.routeIdx = 1;
          }
          let navX = stopX;
          let navZ = stopZ;
          let nextWp: { x: number; z: number } | undefined;
          const onRoadSeg = Boolean(task.routePoints && task.routeIdx < task.routePoints.length);
          if (task.routePoints && task.routeIdx < task.routePoints.length) {
            const wp = task.routePoints[task.routeIdx];
            if (Math.hypot(wp.x - v.pose.x, wp.z - v.pose.z) <= 5.2) {
              task.routeIdx += 1;
            }
            const curWp = task.routePoints[Math.min(task.routeIdx, task.routePoints.length - 1)];
            navX = curWp.x;
            navZ = curWp.z;
            nextWp = task.routePoints[task.routeIdx + 1];
          }
          this.driveAiHumanLike(v, navX, navZ, 7.6, dt, { onRoad: onRoadSeg, nextWp });
        } else {
          task.routePoints = undefined;
          // Precision closed-loop alignment: align yaw parallel to trailer & center the actual 3D grain stream directly over bedPos!
          v.pose.speed = THREE.MathUtils.damp(v.pose.speed, 0, 6.0, dt);
          let yawDiff = tyaw - v.pose.yaw;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          v.pose.yaw += yawDiff * Math.min(1, dt * 5.0);

          if ((v.animAuger ?? 0) > 0.78 && v.additionalRig?.grainStreamMesh) {
            // Closed-loop 3D world-space correction so the falling golden stream lands DEAD-CENTER inside the green bed!
            const spoutNow = this.getCombineAugerSpoutWorldPos(v);
            v.pose.x += (bedPos.x - spoutNow.x) * Math.min(1, dt * 5.0);
            v.pose.z += (bedPos.z - spoutNow.z) * Math.min(1, dt * 5.0);
          } else {
            v.pose.x = THREE.MathUtils.damp(v.pose.x, stopX, 4.5, dt);
            v.pose.z = THREE.MathUtils.damp(v.pose.z, stopZ, 4.5, dt);
          }

          const spoutCheck = this.getCombineAugerSpoutWorldPos(v);
          const spoutErr = Math.hypot(bedPos.x - spoutCheck.x, bedPos.z - spoutCheck.z);
          const aligned = spoutErr <= 0.75 && Math.abs(yawDiff) < 0.14;
          v.combineAugerOpen = dist <= 1.2 && Math.abs(yawDiff) < 0.2;
          if (aligned && (v.animAuger ?? 0) > 0.82 && (v.combineTankFill ?? 0) > 0) {
            v.combineTransferring = true;
          } else {
            v.combineTransferring = false;
          }
          if ((v.combineTankFill ?? 0) <= 0.2) {
            // Unloading complete! Clear combine cargo, fold auger, and return to field!
            v.combineTankFill = 0;
            v.cargo = 'none';
            v.combineTransferring = false;
            v.combineAugerOpen = false;
            if (task.fieldId && task.resumeX !== undefined && task.resumeZ !== undefined) {
              task.mode = 'return_to_field';
              task.routePoints = undefined;
            } else {
              v.workerTask = null;
            }
            this.emitHud();
          }
        }
        continue;
      }

      if (task.mode === 'return_to_field') {
        const rx = task.resumeX ?? v.pose.x;
        const rz = task.resumeZ ?? v.pose.z;
        const dist = Math.hypot(rx - v.pose.x, rz - v.pose.z);
        if (dist <= 4.2) {
          task.mode = 'field';
          task.routePoints = undefined;
          task.rowDir = task.resumeDir ?? 1;
          if (v.kind === 'combine') v.combineHeaderActive = true;
          if (imp && isHeaderImplement(imp.kind)) {
            imp.seederLowered = true;
            v.combineHeaderActive = true;
          }
          continue;
        }
        if (!task.routePoints && (dist > 45 || segmentCrossesWater(v.pose.x, v.pose.z, rx, rz))) {
          const r = computeRoadRoute(v.pose.x, v.pose.z, rx, rz);
          task.routePoints = applyRightLaneTrafficRules(r.points);
          task.routeIdx = 1;
        }
        let navX = rx;
        let navZ = rz;
        let nextWp: { x: number; z: number } | undefined;
        const onRoadSeg = Boolean(task.routePoints && task.routeIdx < task.routePoints.length);
        if (task.routePoints && task.routeIdx < task.routePoints.length) {
          const wp = task.routePoints[task.routeIdx];
          if (Math.hypot(wp.x - v.pose.x, wp.z - v.pose.z) <= 5.2) {
            task.routeIdx += 1;
          }
          const curWp = task.routePoints[Math.min(task.routeIdx, task.routePoints.length - 1)];
          navX = curWp.x;
          navZ = curWp.z;
          nextWp = task.routePoints[task.routeIdx + 1];
        }
        this.driveAiHumanLike(v, navX, navZ, 7.6, dt, { onRoad: onRoadSeg, nextWp });
        continue;
      }

      if (task.mode === 'deliver') {
        const pts = task.routePoints ?? [];
        const targetElv = ELEVATORS.find((e) => e.id === task.targetElevatorId) ?? ELEVATORS[0];
        if (pts.length === 0 || task.routeIdx >= pts.length) {
          if (task.cruiseOnly) {
            v.workerTask = null;
            v.pose.speed = 0;
            this.audio.playChime(false);
            this.showBanner(`AI (${v.name}): ${targetElv.name}`);
            this.emitHud();
            continue;
          }
          // Arrived at Elevator -> sell cargo automatically!
          const holderCargo = isCargoTrailerImplement(imp) && imp ? imp.cargo : v.cargo;
          const cropKey: StorageCropKey =
            holderCargo === 'corn' ||
            holderCargo === 'sunflower' ||
            holderCargo === 'barley' ||
            holderCargo === 'rapeseed' ||
            holderCargo === 'soybeans' ||
            holderCargo === 'hay' ||
            holderCargo === 'silage'
              ? holderCargo
              : 'grain';
          const baseGross = this.elevatorPrices[targetElv.id]?.[cropKey] ?? targetElv.grainPrice;
          const holderKind = isCargoTrailerImplement(imp) && imp ? imp.kind : v.kind;
          const holderFill = isCargoTrailerImplement(imp) && imp ? (imp.cargoFill ?? 100) : (v.cargoFill ?? 100);
          const fillRatio = Math.max(0.2, holderFill / 100);
          const gross = Math.round(baseGross * getCargoPayoutMultiplier(holderKind) * fillRatio);
          const fee = Math.round((gross * targetElv.feePercent) / 100);
          const net = gross - fee;
          this.addMoney(net);
          this.completedMissions += 1;
          if (imp) {
            imp.cargo = 'none';
            imp.cargoFill = 0;
            imp.trailerRig?.setCargo('none');
            imp.semiTrailerRig?.setCargo('none');
          }
          v.cargo = 'none';
          v.cargoFill = 0;
          v.combineTankFill = 0;
          this.applyVehicleCargoVisual(v);
          this.audio.playChime(true);
          this.showBanner(`AI (${v.name}) → ${targetElv.name}: +${net} ₴!`);
          if (task.originX !== undefined && task.originZ !== undefined) {
            // Return smoothly along dry roads back to the exact spot where the worker was hired!
            const backRoute = computeRoadRoute(v.pose.x, v.pose.z, task.originX, task.originZ);
            task.mode = 'return_to_origin';
            task.routePoints = applyRightLaneTrafficRules(backRoute.points);
            task.routeIdx = 1;
          } else {
            v.workerTask = null;
            v.pose.speed = 0;
          }
          this.emitHud();
          continue;
        }

        const wp = pts[task.routeIdx];
        const dist = Math.hypot(wp.x - v.pose.x, wp.z - v.pose.z);
        if (dist <= 5.2) {
          task.routeIdx += 1;
          continue;
        }
        this.driveAiHumanLike(
          v,
          wp.x,
          wp.z,
          Math.min(spec.maxForwardSpeed * 0.85, 18.0),
          dt,
          { onRoad: true, nextWp: pts[task.routeIdx + 1] },
        );
      } else if (task.mode === 'return_to_origin') {
        const pts = task.routePoints ?? [];
        const ox = task.originX ?? v.pose.x;
        const oz = task.originZ ?? v.pose.z;
        const distOrigin = Math.hypot(ox - v.pose.x, oz - v.pose.z);
        if (distOrigin <= 5.5 || pts.length === 0 || task.routeIdx >= pts.length) {
          v.workerTask = null;
          v.pose.speed = 0;
          this.audio.playChime(false);
          this.showBanner(`AI (${v.name}): `);
          this.emitHud();
          continue;
        }
        const wp = pts[task.routeIdx];
        if (Math.hypot(wp.x - v.pose.x, wp.z - v.pose.z) <= 5.2) {
          task.routeIdx += 1;
          continue;
        }
        this.driveAiHumanLike(
          v,
          wp.x,
          wp.z,
          Math.min(spec.maxForwardSpeed * 0.85, 18.0),
          dt,
          { onRoad: true, nextWp: pts[task.routeIdx + 1] },
        );
      } else {
        // True Edge-to-Edge Autonomous Field Work Mode with REAL Human-Like Ackermann Turning!
        const field = MAP_FIELDS.find((f) => f.id === task.fieldId);
        if (!field) {
          v.workerTask = null;
          continue;
        }
        const margin = 2.6;
        const minZ = field.z - field.length * 0.5 + margin;
        const maxZ = field.z + field.length * 0.5 - margin;
        const minX = field.x - field.width * 0.5 + margin;
        const maxX = field.x + field.width * 0.5 - margin;

        const laneX = Math.max(minX, Math.min(maxX, task.laneX ?? v.pose.x));
        task.laneX = laneX;
        const targetZ = task.rowDir > 0 ? maxZ : minZ;
        const dxLane = laneX - v.pose.x;
        const dzEnd = targetZ - v.pose.z;
        const distToEnd = Math.abs(dzEnd);

        if (distToEnd < 3.0 && Math.abs(dxLane) < 3.2) {
          // Reached field edge -> shift to next parallel lane & reverse direction (real human arc/3-point turn!)
          const nextX = laneX + task.rowStepX;
          if (nextX < minX || nextX > maxX) {
            // Reached far side edge — entire field completed edge-to-edge!
            v.workerTask = null;
            v.pose.speed = 0;
            if (isCombineKind(v.kind)) v.combineHeaderActive = false;
            if (imp) imp.seederLowered = false;
            this.audio.playChime(true);
            this.showBanner(`AI (${v.name}): ${field.label}`);
            this.emitHud();
            continue;
          }
          task.laneX = nextX;
          task.rowDir = task.rowDir > 0 ? -1 : 1;
          continue;
        }

        // Aim a realistic look-ahead carrot along the target lane so Ackermann steering guides smoothly onto the row
        const lookAheadZ =
          Math.abs(dxLane) > 2.2
            ? v.pose.z + Math.max(-10, Math.min(10, dzEnd))
            : v.pose.z + task.rowDir * Math.min(15, Math.max(5.5, distToEnd));
        const baseSpeed = isCombineKind(v.kind) ? 5.8 : 6.4;
        this.driveAiHumanLike(v, laneX, lookAheadZ, baseSpeed, dt);

        // Execute field work periodically (even if player is driving another vehicle!)
        task.workCooldown -= dt;
        if (task.workCooldown <= 0) {
          task.workCooldown = 0.65;
          if (isCombineKind(v.kind)) {
            const headX = v.pose.x + Math.sin(v.pose.yaw) * 2.8;
            const headZ = v.pose.z + Math.cos(v.pose.yaw) * 2.8;
            const res = this.farmWorld.stampFieldWork(headX, headZ, v.pose.yaw, 6.2, 'harvest');
            if (res.stamped) {
              this.addMoney(160);
              v.cargo = field.cropType;
              v.combineTankFill = Math.min(100, (v.combineTankFill ?? 0) + 7.5);
              if (field.cropType === 'grain') {
                this.farmWorld.spawnStrawSwath(
                  v.pose.x - Math.sin(v.pose.yaw) * 3.85,
                  v.pose.z - Math.cos(v.pose.yaw) * 3.85,
                  v.pose.yaw,
                );
              }
              if (v.combineTankFill >= 100) {
                // Combine bunker 100% FULL -> locate nearest TRAILER/TRUCK and auto-unload into it (NOT elevator!)
                const receiver = this.findNearestGrainReceiverAnyRange(v.pose.x, v.pose.z, v.id);
                v.combineHeaderActive = false;
                if (imp && isHeaderImplement(imp.kind)) imp.seederLowered = false;
                if (receiver) {
                  task.resumeX = v.pose.x;
                  task.resumeZ = v.pose.z;
                  task.resumeDir = task.rowDir;
                  task.mode = 'unload_to_trailer';
                  task.targetTrailerId = receiver.type === 'implement' ? receiver.id : undefined;
                  task.targetTruckId = receiver.type === 'vehicle' ? receiver.id : undefined;
                  this.showBanner(`AI (${v.name}): 100% → ${receiver.label}`);
                } else {
                  v.workerTask = null;
                  v.pose.speed = 0;
                  this.showBanner(`AI (${v.name}): 100% — немає причепа поруч!`);
                }
                this.emitHud();
              }
            }
          } else if (imp) {
            const workType =
              imp.kind === 'plow_5furrow'
                ? 'plow'
                : imp.kind === 'cultivator_kps4' || imp.kind === 'cultivator_wide_8m'
                  ? 'cultivate'
                  : 'seed';
            const w =
              imp.kind === 'cultivator_wide_8m'
                ? 8.2
                : imp.kind === 'seeder_amazone_6m'
                  ? 6.2
                  : 4.8;
            const res = this.farmWorld.stampFieldWork(
              imp.x - Math.sin(imp.yaw) * 2.4,
              imp.z - Math.cos(imp.yaw) * 2.4,
              imp.yaw,
              w,
              workType,
            );
            if (res.stamped) {
              this.addMoney(workType === 'seed' ? 65 : 45);
            }
          }
        }
      }
    }
  }

  private updateRoadGpsRoute(dt: number, force = false) {
    if (!this.gpsEnabled) {
      if (this.navRoutePoints.length > 0) {
        this.navRoutePoints = [];
        this.navRouteDistM = 0;
      }
      return;
    }
    this.navRouteCooldown -= dt;
    if (!force && this.navRouteCooldown > 0) return;
    this.navRouteCooldown = 0.55;

    const av = this.getActiveVehicle();
    const px = this.drivingTrain
      ? this.playerTrainX
      : this.playerMode === 'onFoot'
        ? this.farmerPose.x
        : av.pose.x;
    const pz = this.drivingTrain
      ? this.playerTrainZ
      : this.playerMode === 'onFoot'
        ? this.farmerPose.z
        : av.pose.z;
    const goal = this.getActiveNavGoal();

    const route = computeRoadRoute(px, pz, goal.x, goal.z);
    this.navRoutePoints = route.points;
    this.navRouteDistM = route.totalDistanceM;
  }

  private updateMissionBeacon() {
    const goal = this.getActiveNavGoal();
    this.farmWorld.updateBeacon(goal.x, goal.z, goal.color, this.elapsedSec);
  }

  private sampleFourWheelContactY(
    x: number,
    z: number,
    yaw: number,
    wheelbase: number,
    trackWidth: number,
  ): number {
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const halfWb = wheelbase * 0.5;
    const halfTr = trackWidth * 0.5;
    const hCenter = driveSurfaceHeightAt(x, z);
    const hF = driveSurfaceHeightAt(x + sinY * halfWb, z + cosY * halfWb);
    const hR = driveSurfaceHeightAt(x - sinY * halfWb, z - cosY * halfWb);
    const hL = driveSurfaceHeightAt(x + cosY * halfTr, z - sinY * halfTr);
    const hRi = driveSurfaceHeightAt(x - cosY * halfTr, z + sinY * halfTr);
    return Math.max(hCenter, (hF + hR) * 0.5, (hL + hRi) * 0.5) + 0.028;
  }

  private syncAllTransforms() {
    const activeVeh = this.getActiveVehicle();
    const refX = this.playerMode === 'onFoot' ? this.farmerPose.x : activeVeh.pose.x;
    const refZ = this.playerMode === 'onFoot' ? this.farmerPose.z : activeVeh.pose.z;
    for (const v of this.fleet) {
      const p = v.pose;
      const vRoot =
        v.nivaRig?.root ??
        v.zilRig?.root ??
        v.kamazRig?.root ??
        v.t25Rig?.root ??
        v.additionalRig?.root;
      const isDistantParked =
        v !== activeVeh &&
        Math.abs(p.speed) < 0.05 &&
        (p.x - refX) * (p.x - refX) + (p.z - refZ) * (p.z - refZ) > 290 * 290;
      if (vRoot) vRoot.visible = !isDistantParked;
      if (isDistantParked) continue;
      const wb = DRIVE_SPECS[v.kind].wheelbase;
      const tw = getVehicleTrackWidth(v.kind);
      const gy = this.sampleFourWheelContactY(p.x, p.z, p.yaw, wb, tw);
      const slope = terrainSlopeAt(p.x, p.z, p.yaw, wb, tw);

      if (v.nivaRig) {
        v.nivaRig.root.position.set(p.x, gy, p.z);
        v.nivaRig.root.rotation.set(0, p.yaw, 0);
        v.nivaRig.tiltGroup.rotation.set(slope.pitch + p.pitchLean, 0, slope.roll + p.rollLean);
        for (const w of v.nivaRig.wheels) {
          w.steerPivot.rotation.y = w.isFront ? p.steerAngle : 0;
          w.spinGroup.rotation.x = p.wheelSpinRad;
        }
      } else if (v.zilRig) {
        v.zilRig.root.position.set(p.x, gy, p.z);
        v.zilRig.root.rotation.set(0, p.yaw, 0);
        v.zilRig.tiltGroup.rotation.set(slope.pitch + p.pitchLean, 0, slope.roll + p.rollLean);
        for (const w of v.zilRig.wheels) {
          w.steerPivot.rotation.y = w.isFront ? p.steerAngle : 0;
          w.spinGroup.rotation.x = p.wheelSpinRad;
        }
      } else if (v.kamazRig) {
        v.kamazRig.root.position.set(p.x, gy, p.z);
        v.kamazRig.root.rotation.set(0, p.yaw, 0);
        v.kamazRig.tiltGroup.rotation.set(slope.pitch + p.pitchLean, 0, slope.roll + p.rollLean);
        for (const w of v.kamazRig.wheels) {
          w.steerPivot.rotation.y = w.isFront ? p.steerAngle : 0;
          w.spinGroup.rotation.x = p.wheelSpinRad;
        }
      } else if (v.t25Rig) {
        v.t25Rig.root.position.set(p.x, gy, p.z);
        v.t25Rig.root.rotation.set(0, p.yaw, 0);
        v.t25Rig.tiltGroup.rotation.set(slope.pitch + p.pitchLean, 0, slope.roll + p.rollLean);
        v.t25Rig.frontPivotL.rotation.y = p.steerAngle;
        v.t25Rig.frontPivotR.rotation.y = p.steerAngle;
        const frontSpin = (p.wheelSpinRad * T25_SPECS.rearWheelRadius) / T25_SPECS.frontWheelRadius;
        v.t25Rig.rearWheelL.rotation.x = p.wheelSpinRad;
        v.t25Rig.rearWheelR.rotation.x = p.wheelSpinRad;
        v.t25Rig.frontWheelL.rotation.x = frontSpin;
        v.t25Rig.frontWheelR.rotation.x = frontSpin;
      } else if (v.additionalRig) {
        v.additionalRig.root.position.set(p.x, gy, p.z);
        v.additionalRig.root.rotation.set(0, p.yaw, 0);
        v.additionalRig.tiltGroup.rotation.set(slope.pitch + p.pitchLean, 0, slope.roll + p.rollLean);
        // True articulated center-frame bending ("переломка") for ХТЗ Т-150К and К-700!
        if (v.additionalRig.frontFramePivot && v.additionalRig.rearFramePivot) {
          v.additionalRig.frontFramePivot.rotation.y = p.steerAngle * 0.72;
          v.additionalRig.rearFramePivot.rotation.y = -p.steerAngle * 0.45;
        } else {
          const steerSign = isCombineKind(v.kind) ? -1 : 1;
          for (const pivot of v.additionalRig.frontSteerPivots) {
            pivot.rotation.y = p.steerAngle * steerSign;
          }
        }
        for (const wheel of v.additionalRig.wheels) wheel.rotation.x = p.wheelSpinRad;
        if (v.additionalRig.reelGroup && v.combineHeaderActive) {
          v.additionalRig.reelGroup.rotation.x = this.elapsedSec * (2.6 + Math.abs(p.speed) * 0.9);
        }
      }
    }

    // Sync world implements flush on road/concrete/grass surface WITH true kingpin-to-bogie pitch/roll so wheels NEVER sink or float!
    for (const imp of this.implements) {
      const sinI = Math.sin(imp.yaw);
      const cosI = Math.cos(imp.yaw);
      const isSemi = isSemiTrailerKind(imp.kind);
      const wheelBack = getImplementAxleLength(imp.kind);
      const towingVeh = this.fleet.find((fv) => fv.attachedImplementId === imp.id);
      const frontY =
        isSemi && towingVeh
          ? this.sampleFourWheelContactY(
              towingVeh.pose.x,
              towingVeh.pose.z,
              towingVeh.pose.yaw,
              DRIVE_SPECS[towingVeh.kind].wheelbase,
              getVehicleTrackWidth(towingVeh.kind),
            )
          : driveSurfaceHeightAt(imp.x, imp.z) + 0.03;
      const rearY = driveSurfaceHeightAt(imp.x - sinI * wheelBack, imp.z - cosI * wheelBack) + 0.03;
      const igy = isSemi ? frontY : Math.max(frontY, rearY);
      const impSlope = terrainSlopeAt(
        imp.x - sinI * (wheelBack * 0.5),
        imp.z - cosI * (wheelBack * 0.5),
        imp.yaw,
        Math.max(2.0, wheelBack),
        1.8,
      );
      const impPitch = isSemi ? Math.atan2(rearY - frontY, wheelBack) : impSlope.pitch;
      const rig =
        imp.trailerRig ??
        imp.semiTrailerRig ??
        imp.seederRig ??
        imp.tillageRig ??
        imp.balerRig ??
        imp.livestockRig ??
        imp.headerRig ??
        imp.tankerRig ??
        imp.specialtyRig;
      if (rig) {
        rig.root.position.set(imp.x, igy, imp.z);
        rig.root.rotation.set(impPitch, imp.yaw, impSlope.roll, 'YXZ');
        for (const w of rig.wheels) {
          w.rotation.x = imp.wheelSpinRad;
        }
      }
      // Keep any vehicle loaded on the Low-Loader Semi-Trailer riding cleanly on the flatbed deck!
      if (imp.kind === 'semi_trailer_lowloader' && imp.carriedVehicleId) {
        const carried = this.fleet.find((v) => v.id === imp.carriedVehicleId);
        if (carried) {
          const deckX = imp.x - sinI * 5.6;
          const deckZ = imp.z - cosI * 5.6;
          const deckY = igy + 0.98;
          carried.pose.x = deckX;
          carried.pose.z = deckZ;
          carried.pose.yaw = imp.yaw;
          carried.pose.speed = 0;
          const rootObj =
            carried.nivaRig?.root ??
            carried.zilRig?.root ??
            carried.kamazRig?.root ??
            carried.t25Rig?.root ??
            carried.additionalRig?.root;
          if (rootObj) {
            rootObj.position.set(deckX, deckY, deckZ);
            rootObj.rotation.set(impSlope.pitch, imp.yaw, impSlope.roll, 'YXZ');
          }
        }
      }
    }

    // Sync Farmer Rig
    const av = this.getActiveVehicle();
    if (this.playerMode === 'driving') {
      const seat = this.getDriverSeatWorldPos(av);
      this.farmerRig.root.position.copy(seat);
      const seatAnchor = av.additionalRig?.frontFramePivot ?? getRigTiltGroup(av);
      if (seatAnchor) {
        seatAnchor.getWorldQuaternion(this.farmerRig.root.quaternion);
      } else {
        this.farmerRig.root.rotation.set(0, av.pose.yaw, 0);
      }
      this.farmerPose.x = seat.x;
      this.farmerPose.z = seat.z;
      this.farmerPose.yaw = av.pose.yaw;
      updateFarmerAnimation(this.farmerRig, {
        mode: 'seated',
        walkDist: 0,
        elapsedSec: this.elapsedSec,
        steerAngle: av.pose.steerAngle,
        vehicleKind: av.kind,
      });
    } else if (this.playerMode === 'entering') {
      const p = Math.min(1, this.enterExitTimer / 0.72);
      const gy =
        p < 0.45
          ? driveSurfaceHeightAt(this.farmerPose.x, this.farmerPose.z)
          : THREE.MathUtils.lerp(
              driveSurfaceHeightAt(this.farmerPose.x, this.farmerPose.z),
              this.getDriverSeatWorldPos(av).y,
              (p - 0.45) / 0.55,
            );
      this.farmerRig.root.position.set(this.farmerPose.x, gy, this.farmerPose.z);
      this.farmerRig.root.rotation.set(0, this.farmerPose.yaw, 0);
      updateFarmerAnimation(this.farmerRig, {
        mode: p < 0.45 ? 'walk' : 'climbIn',
        walkDist: this.farmerPose.walkDist,
        elapsedSec: this.elapsedSec,
        transitionProgress: Math.max(0, (p - 0.45) / 0.55),
      });
    } else if (this.playerMode === 'exiting') {
      const p = Math.min(1, this.enterExitTimer / 0.65);
      const gy = THREE.MathUtils.lerp(
        this.getDriverSeatWorldPos(av).y,
        driveSurfaceHeightAt(this.farmerPose.x, this.farmerPose.z),
        p,
      );
      this.farmerRig.root.position.set(this.farmerPose.x, gy, this.farmerPose.z);
      this.farmerRig.root.rotation.set(0, this.farmerPose.yaw, 0);
      updateFarmerAnimation(this.farmerRig, {
        mode: 'climbOut',
        walkDist: 0,
        elapsedSec: this.elapsedSec,
        transitionProgress: p,
      });
    } else {
      const fy = driveSurfaceHeightAt(this.farmerPose.x, this.farmerPose.z);
      this.farmerRig.root.position.set(this.farmerPose.x, fy, this.farmerPose.z);
      this.farmerRig.root.rotation.set(0, this.farmerPose.yaw, 0);
      const mode =
        this.farmerPose.speed > 0.35
          ? this.farmerPose.sprinting
            ? 'sprint'
            : 'walk'
          : 'idle';
      updateFarmerAnimation(this.farmerRig, {
        mode,
        walkDist: this.farmerPose.walkDist,
        elapsedSec: this.elapsedSec,
      });
    }

    this.syncNpcDrivers();
    this.syncActiveHeadlightBeams();
  }

  /**
   * Places visible pre-allocated NPC drivers behind the steering wheel of nearby AI traffic
   * cars, trucks, tractors & field combines (zero per-frame allocations, zero shader stalls!).
   */
  private syncNpcDrivers() {
    const refX = this.camera.position.x;
    const refZ = this.camera.position.z;
    const maxRangeSq = 185 * 185;

    const visibleNpcs: {
      distSq: number;
      kind: VehicleKind;
      x: number;
      z: number;
      yaw: number;
      steer: number;
      anchor?: THREE.Group;
    }[] = [];

    for (const w of this.fieldWorkers) {
      const dx = w.x - refX;
      const dz = w.z - refZ;
      const dSq = dx * dx + dz * dz;
      if (dSq <= maxRangeSq) {
        visibleNpcs.push({
          distSq: dSq,
          kind: w.kind,
          x: w.x,
          z: w.z,
          yaw: w.yaw,
          steer: w.steerAngle,
          anchor: w.additionalRig?.frontFramePivot ?? w.additionalRig?.tiltGroup ?? w.t25Rig?.tiltGroup,
        });
      }
    }
    for (const t of this.traffic) {
      if (t.respawnCooldown > 0 || (t.route !== 'loop' && Math.abs(t.z) > 692)) continue;
      const dx = t.x - refX;
      const dz = t.z - refZ;
      const dSq = dx * dx + dz * dz;
      if (dSq <= maxRangeSq) {
        visibleNpcs.push({
          distSq: dSq,
          kind: t.kind,
          x: t.x,
          z: t.z,
          yaw: t.yaw,
          steer: 0,
          anchor:
            t.additionalRig?.frontFramePivot ??
            t.nivaRig?.tiltGroup ??
            t.zilRig?.tiltGroup ??
            t.kamazRig?.tiltGroup ??
            t.t25Rig?.tiltGroup ??
            t.additionalRig?.tiltGroup,
        });
      }
    }

    visibleNpcs.sort((a, b) => a.distSq - b.distSq);

    for (let i = 0; i < this.npcDriverPool.length; i++) {
      const drv = this.npcDriverPool[i];
      const target = visibleNpcs[i];
      if (!target) {
        drv.root.visible = false;
        continue;
      }
      this.setLocalSeatOffsetForKind(target.kind);
      if (target.anchor) {
        target.anchor.updateWorldMatrix(true, false);
        _worldSeatPos.copy(_localSeatPos).applyMatrix4(target.anchor.matrixWorld);
        drv.root.position.copy(_worldSeatPos);
        target.anchor.getWorldQuaternion(drv.root.quaternion);
      } else {
        const gy = driveSurfaceHeightAt(target.x, target.z);
        const sinY = Math.sin(target.yaw);
        const cosY = Math.cos(target.yaw);
        drv.root.position.set(
          target.x + _localSeatPos.x * cosY + _localSeatPos.z * sinY,
          gy + _localSeatPos.y,
          target.z - _localSeatPos.x * sinY + _localSeatPos.z * cosY,
        );
        drv.root.rotation.set(0, target.yaw, 0);
      }
      drv.root.visible = true;
      updateFarmerAnimation(drv, {
        mode: 'seated',
        walkDist: 0,
        elapsedSec: this.elapsedSec,
        steerAngle: target.steer,
        vehicleKind: target.kind,
      });
    }
  }

  private setLocalSeatOffsetForKind(kind: VehicleKind) {
    if (kind === 'kamaz') _localSeatPos.set(0.64, 1.80, 2.86);
    else if (kind === 'zil130' || kind === 'zil130_tanker') _localSeatPos.set(0.44, 1.38, 1.15);
    else if (kind === 'uaz452') _localSeatPos.set(0.44, 1.06, 1.24);
    else if (kind === 't25') _localSeatPos.set(0.0, 1.24, -0.56);
    else if (kind === 'mtz82') _localSeatPos.set(0, 1.76, -0.84);
    else if (kind === 'yumz6') _localSeatPos.set(0, 1.72, -0.82);
    else if (kind === 't150k') _localSeatPos.set(0.22, 1.92, 0.43);
    else if (kind === 'k700') _localSeatPos.set(0, 2.25, 1.05);
    else if (kind === 'johnDeere' || kind === 'fendt942' || kind === 'case380') _localSeatPos.set(0, 1.84, -0.70);
    else if (kind === 'man') _localSeatPos.set(0.58, 2.16, 2.02);
    else if (kind === 'forestry_harvester') _localSeatPos.set(0.07, 2.18, 0.54);
    else if (kind === 'forestry_forwarder') _localSeatPos.set(0, 1.673, 1.167);
    else if (kind === 'bogdan_a092') _localSeatPos.set(0.66, 1.32, 2.50);
    else if (kind === 'laz_695') _localSeatPos.set(0.68, 1.42, 4.02);
    else if (kind === 'paz_3205') _localSeatPos.set(0.62, 1.38, 2.75);
    else if (kind === 'vaz_2101') _localSeatPos.set(0.35, 0.48, 0.14);
    else if (
      kind === 'vaz_2103' ||
      kind === 'vaz_2104' ||
      kind === 'vaz_2105' ||
      kind === 'vaz_2106' ||
      kind === 'vaz_2107'
    ) _localSeatPos.set(0.34, 0.46, 0.06);
    else if (kind === 'vis_2345') _localSeatPos.set(0.34, 0.48, 0.38);
    else if (kind === 'luaz_969') _localSeatPos.set(0.38, 0.94, 0.04);
    else if (kind === 'kraz_255') _localSeatPos.set(0.52, 1.72, 0.72);
    else if (kind === 'gaz_66' || kind === 'gaz_66_kung' || kind === 'gaz_66_open') _localSeatPos.set(0.50, 1.48, 1.72);
    else if (kind === 'gaz_52') _localSeatPos.set(0.42, 1.34, 0.96);
    else if (kind === 'ural_tractor' || kind === 'ural_tipper') _localSeatPos.set(0.46, 1.56, 0.92);
    else if (kind === 'zil131_tractor' || kind === 'zil131_tanker') _localSeatPos.set(0.50, 1.48, 1.04);
    else if (kind === 'kamaz_tractor') _localSeatPos.set(0.64, 1.80, 2.86);
    else if (kind === 'maz_500' || kind === 'maz_503' || kind === 'maz_504') _localSeatPos.set(0.58, 1.66, 1.72);
    else if (isCombineKind(kind)) _localSeatPos.set(0, 1.86, 1.90);
    else if (kind === 'niva') _localSeatPos.set(0.35, 0.56, -0.12);
    else _localSeatPos.set(0.35, 0.62, -0.18);
  }

  private syncActiveHeadlightBeams() {
    const av = this.getActiveVehicle();
    const activeLit = !this.drivingTrain && av.appearance.headlightsOn;
    const [spotL, spotR] = this.activeHeadlightSpots;
    const [targetL, targetR] = this.activeHeadlightTargets;
    if (!activeLit) {
      spotL.intensity = 0;
      spotR.intensity = 0;
      return;
    }

    const spreadX =
      av.kind === 'niva'
        ? 0.56
        : av.kind === 'vaz_2101'
          ? 0.62
          : av.kind === 'uaz452'
            ? 0.64
            : av.kind === 'luaz_969'
              ? 0.58
              : av.kind === 'vaz_2103' ||
              av.kind === 'vaz_2104' ||
              av.kind === 'vaz_2105' ||
              av.kind === 'vaz_2106' ||
              av.kind === 'vaz_2107' ||
              av.kind === 'vis_2345'
            ? 0.60
            : av.kind === 't25'
            ? 0.4
            : av.kind === 'johnDeere' || av.kind === 'fendt942' || av.kind === 'case380'
              ? 0.44
            : av.kind === 'mtz82'
              ? 0.16
              : av.kind === 't150k'
                ? 0.58
                : av.kind === 'forestry_harvester'
                  ? 0.46
                  : av.kind === 'forestry_forwarder'
                    ? 0.56
                : av.kind === 'bogdan_a092'
                  ? 0.75
                  : av.kind === 'paz_3205'
                    ? 0.88
                    : av.kind === 'laz_695'
                      ? 0.86
                      : av.kind === 'k700'
                        ? 0.64
                  : av.kind === 'gaz_52'
                    ? 0.71
                    : av.kind === 'maz_500' || av.kind === 'maz_503' || av.kind === 'maz_504'
                      ? 0.795
              : av.kind === 'zil130' || av.kind === 'zil130_tanker'
              ? 0.769
              : av.kind === 'kamaz' || av.kind === 'kamaz_tractor'
                ? 0.72
                : av.kind === 'ural_tractor' || av.kind === 'ural_tipper' || av.kind === 'zil131_tractor' || av.kind === 'zil131_tanker'
                  ? 0.86
                : av.kind === 'gaz_66' || av.kind === 'gaz_66_kung' || av.kind === 'gaz_66_open'
                  ? 0.78
                : av.kind === 'man'
                  ? 0.98
                  : 0.72;
    const mountY =
      av.kind === 'niva'
        ? 0.69
        : av.kind === 'vaz_2101'
          ? 0.65
          : av.kind === 'vaz_2103' ||
              av.kind === 'vaz_2104' ||
              av.kind === 'vaz_2105' ||
              av.kind === 'vaz_2106' ||
              av.kind === 'vaz_2107' ||
              av.kind === 'vis_2345'
            ? 0.62
            : av.kind === 't25'
            ? 0.86
            : av.kind === 'johnDeere' || av.kind === 'fendt942' || av.kind === 'case380'
              ? 1.52
            : av.kind === 'mtz82'
              ? 1.31
              : av.kind === 't150k'
                ? 1.56
                : av.kind === 'forestry_harvester'
                  ? 1.12
                  : av.kind === 'forestry_forwarder'
                    ? 1.14
                : av.kind === 'bogdan_a092'
                  ? 0.67
                  : av.kind === 'paz_3205'
                    ? 0.76
                    : av.kind === 'laz_695'
                      ? 0.72
                      : av.kind === 'k700'
                        ? 1.48
                  : av.kind === 'gaz_52'
                    ? 1.11
                    : av.kind === 'maz_500' || av.kind === 'maz_503' || av.kind === 'maz_504'
                      ? 1.231
              : av.kind === 'ural_tractor' || av.kind === 'ural_tipper'
              ? 1.02
              : av.kind === 'man'
                ? 1.07
                : av.kind === 'uaz452'
                  ? 0.98
                  : av.kind === 'luaz_969'
                    ? 1.02
                    : av.kind === 'kamaz' || av.kind === 'kamaz_tractor'
                    ? 0.84
                    : av.kind === 'zil131_tractor' || av.kind === 'zil131_tanker'
                      ? 1.24
                    : av.kind === 'gaz_66' || av.kind === 'gaz_66_kung' || av.kind === 'gaz_66_open'
                      ? 1.32
                    : av.kind === 'zil130' || av.kind === 'zil130_tanker'
                      ? 1.07
                    : isCombineKind(av.kind)
                      ? 3.20
                    : 1.18;
    const mountZ =
      av.kind === 'niva'
        ? 1.74
        : av.kind === 'vaz_2101'
          ? 1.98
          : av.kind === 'uaz452'
            ? 2.12
            : av.kind === 'luaz_969'
              ? 1.85
              : av.kind === 'vaz_2103' ||
              av.kind === 'vaz_2104' ||
              av.kind === 'vaz_2105' ||
              av.kind === 'vaz_2106' ||
              av.kind === 'vaz_2107' ||
              av.kind === 'vis_2345'
            ? 1.95
            : av.kind === 't25'
            ? 1.45
            : av.kind === 'johnDeere' || av.kind === 'fendt942' || av.kind === 'case380'
              ? 2.38
            : av.kind === 'mtz82'
              ? 1.72
              : av.kind === 't150k'
                ? 3.78
                : av.kind === 'forestry_harvester'
                  ? 3.21
                  : av.kind === 'forestry_forwarder'
                    ? 3.58
                : av.kind === 'bogdan_a092'
                  ? 3.58
                  : av.kind === 'paz_3205'
                    ? 3.45
                    : av.kind === 'laz_695'
                      ? 5.06
                      : av.kind === 'k700'
                        ? 3.38
                  : av.kind === 'gaz_52'
                    ? 3.05
                    : av.kind === 'maz_500' || av.kind === 'maz_503' || av.kind === 'maz_504'
                      ? 2.58
              : av.kind === 'zil130' || av.kind === 'zil130_tanker'
              ? 3.02
              : av.kind === 'kamaz' || av.kind === 'kamaz_tractor'
                ? 3.92
                : av.kind === 'ural_tractor' || av.kind === 'ural_tipper'
                  ? 3.25
                  : av.kind === 'zil131_tractor' || av.kind === 'zil131_tanker'
                    ? 3.24
                  : av.kind === 'gaz_66' || av.kind === 'gaz_66_kung' || av.kind === 'gaz_66_open'
                    ? 2.74
                  : isCombineKind(av.kind)
                    ? 2.96
                  : av.kind === 'man'
                    ? 3.05
                    : 2.35;

    const anchor = av.additionalRig?.frontFramePivot ?? getRigTiltGroup(av);
    if (anchor) {
      anchor.updateWorldMatrix(true, false);
      _spotPosL.set(spreadX, mountY, mountZ).applyMatrix4(anchor.matrixWorld);
      _spotPosR.set(-spreadX, mountY, mountZ).applyMatrix4(anchor.matrixWorld);
      _spotTargetL.set(spreadX * 1.05, 0.08, mountZ + 15).applyMatrix4(anchor.matrixWorld);
      _spotTargetR.set(-spreadX * 1.05, 0.08, mountZ + 15).applyMatrix4(anchor.matrixWorld);
    } else {
      const gy = driveSurfaceHeightAt(av.pose.x, av.pose.z);
      const sinY = Math.sin(av.pose.yaw);
      const cosY = Math.cos(av.pose.yaw);
      _spotPosL.set(av.pose.x + cosY * spreadX + sinY * mountZ, gy + mountY, av.pose.z - sinY * spreadX + cosY * mountZ);
      _spotPosR.set(av.pose.x - cosY * spreadX + sinY * mountZ, gy + mountY, av.pose.z + sinY * spreadX + cosY * mountZ);
      _spotTargetL.set(av.pose.x + cosY * spreadX + sinY * (mountZ + 15), gy + 0.08, av.pose.z - sinY * spreadX + cosY * (mountZ + 15));
      _spotTargetR.set(av.pose.x - cosY * spreadX + sinY * (mountZ + 15), gy + 0.08, av.pose.z + sinY * spreadX + cosY * (mountZ + 15));
    }

    spotL.position.copy(_spotPosL);
    spotR.position.copy(_spotPosR);
    targetL.position.copy(_spotTargetL);
    targetR.position.copy(_spotTargetR);
    spotL.intensity = 62;
    spotR.intensity = 62;
  }

  private syncVehicleVisuals(blinkState?: boolean) {
    const blinkOn = blinkState ?? Math.floor(this.elapsedSec * 2.2) % 2 === 0;
    const av = this.getActiveVehicle();

    const nivaLit = av.kind === 'niva' && av.appearance.headlightsOn;
    const nivaBlink = av.kind === 'niva' && av.appearance.hazardsOn && blinkOn;
    this.materials.setLightingState({
      headlightsOn: nivaLit || this.timeOfDay === 'night',
      blinkOn: nivaBlink,
      nightMode: this.timeOfDay === 'night',
    });

    const zilLit = av.kind === 'zil130' && av.appearance.headlightsOn;
    const zilBlink = av.kind === 'zil130' && av.appearance.hazardsOn && blinkOn;
    this.materials.setZilLightingState({
      headlightsOn: zilLit || this.timeOfDay === 'night',
      blinkOn: zilBlink,
    });

    for (const v of this.fleet) {
      const lit = v.appearance.headlightsOn;
      const blink = v.appearance.hazardsOn && blinkOn;
      v.kamazRig?.setLightingState(lit, blink);
      v.zilRig?.setLightingState?.(lit, blink);
      v.t25Rig?.setLightingState(lit, blink);
      v.additionalRig?.setLightingState(lit, blink);
    }
    this.syncActiveHeadlightBeams();
  }

  private stepCamera(dt: number) {
    if (this.phase === 'title') {
      // Showcase the Combine Harvester poised right in front of the golden wheat Field #1!
      const cx = INITIAL_VEHICLE_POSES.combine.x;
      const cz = INITIAL_VEHICLE_POSES.combine.z - 6;
      const gy = groundHeightAt(cx, cz);
      const angle = 0.42 + this.elapsedSec * 0.14;
      const radius = 17.5;
      _camGoalPos.set(cx + Math.sin(angle) * radius, gy + 5.6, cz + Math.cos(angle) * radius);
      _camGoalLook.set(cx, gy + 1.8, cz);
      this.camera.position.copy(_camGoalPos);
      this.camera.lookAt(_camGoalLook);
      return;
    }

    if (this.phase === 'paused') return;

    const isFirstPerson = this.cameraMode === 'hood';
    // Hide the farmer's own 3D mesh in 1st-person eye view (or inside locomotive) so the hat/head NEVER blocks the camera!
    this.farmerRig.root.visible = !isFirstPerson && !this.drivingTrain;

    // Make glass sleek dark-tinted from OUTSIDE, and crystal-clear transparent when seated INSIDE 1st-person cab!
    const insideActiveCab = isFirstPerson && this.playerMode === 'driving' && !this.drivingTrain;
    const activeVeh = this.getActiveVehicle();
    const sharedMatsInside =
      insideActiveCab &&
      (activeVeh.kind === 'niva' || activeVeh.kind === 'zil130' || activeVeh.kind === 'kamaz');
    this.materials.glass.color.setHex(sharedMatsInside ? 0xdff3fc : 0x16222c);
    this.materials.glass.opacity = sharedMatsInside ? 0.11 : this.isSoftwareGl ? 0.32 : 0.56;
    this.materials.glass.metalness = sharedMatsInside ? 0.04 : 0.16;
    for (const v of this.fleet) {
      const insideThis = insideActiveCab && v.id === activeVeh.id;
      const gMat = v.t25Rig?.glassMat ?? v.additionalRig?.glassMat;
      if (gMat) {
        gMat.color.setHex(insideThis ? 0xdff3fc : 0x16222c);
        gMat.opacity = insideThis ? 0.11 : 0.54;
        gMat.metalness = insideThis ? 0.04 : 0.16;
      }
    }

    if (this.drivingTrain) {
      const tx = this.playerTrainX;
      const tz = this.playerTrainZ;
      const trackY = this.playerTrainY;

      if (isFirstPerson) {
        // TRUE 1ST-PERSON ENGINEER CAB CAMERA looking straight out the front windshield of ТЕП70!
        const sinT = Math.sin(this.playerTrainYaw);
        const cosT = Math.cos(this.playerTrainYaw);
        const eyeX = tx + sinT * 5.75;
        const eyeY = trackY + 3.02;
        const eyeZ = tz + cosT * 5.75;
        const lookYaw = this.playerTrainYaw + this.fpLookYaw;
        const cosP = Math.cos(this.fpLookPitch);
        _camGoalPos.set(eyeX, eyeY, eyeZ);
        _camGoalLook.set(
          eyeX + Math.sin(lookYaw) * cosP * 24,
          eyeY + Math.sin(this.fpLookPitch) * 24,
          eyeZ + Math.cos(lookYaw) * cosP * 24,
        );
      } else {
        const ty = trackY + 2.9;
        if (this.userDragCooldown <= 0 && Math.abs(this.playerTrainSpeed) > 1.5) {
          const desiredYaw = this.playerTrainYaw + Math.PI + 0.32;
          const delta = Math.atan2(Math.sin(desiredYaw - this.camOrbitYaw), Math.cos(desiredYaw - this.camOrbitYaw));
          this.camOrbitYaw += delta * Math.min(1, dt * 2.2);
        }
        const dist = Math.max(16.5, Math.min(34, this.camDistance));
        const horizDist = dist * Math.cos(this.camOrbitPitch);
        const vertDist = dist * Math.sin(this.camOrbitPitch);
        _camGoalPos.set(
          tx + Math.sin(this.camOrbitYaw) * horizDist,
          ty + vertDist,
          tz + Math.cos(this.camOrbitYaw) * horizDist,
        );
        const camGround = groundHeightAt(_camGoalPos.x, _camGoalPos.z);
        if (_camGoalPos.y < camGround + 1.8) {
          _camGoalPos.y = camGround + 1.8;
        }
        _camGoalLook.set(tx, ty + 0.3, tz);
      }
    } else {
      const av = this.getActiveVehicle();
      const isFoot = this.playerMode === 'onFoot' || this.playerMode === 'exiting';

      if (isFirstPerson && isFoot) {
        // TRUE 1ST-PERSON FARMER EYE CAMERA ON FOOT!
        const eyeX = this.farmerPose.x;
        const eyeZ = this.farmerPose.z;
        const eyeY = driveSurfaceHeightAt(eyeX, eyeZ) + 1.62;
        const lookYaw = this.fpLookYaw;
        const cosP = Math.cos(this.fpLookPitch);
        _camGoalPos.set(eyeX, eyeY, eyeZ);
        _camGoalLook.set(
          eyeX + Math.sin(lookYaw) * cosP * 18,
          eyeY + Math.sin(this.fpLookPitch) * 18,
          eyeZ + Math.cos(lookYaw) * cosP * 18,
        );
      } else if (isFirstPerson && this.playerMode === 'driving') {
        // TRUE 1ST-PERSON SEATED DRIVER EYE CAMERA INSIDE EVERY CAB (Car, Truck, Tractor, Combine)!
        const seat = this.getDriverSeatWorldPos(av);
        const sinY = Math.sin(av.pose.yaw);
        const cosY = Math.cos(av.pose.yaw);
        // Eye height ~0.62m above seated pelvis + slight forward nudge so windshield & steering wheel frame cleanly!
        const fwdNudge =
          av.kind === 'niva'
            ? 0.30
            : av.kind === 'uaz452'
              ? 0.24
              : av.kind === 'luaz_969'
                ? 0.24
                : av.kind === 'vaz_2101' ||
          av.kind === 'vaz_2103' ||
          av.kind === 'vaz_2104' ||
          av.kind === 'vaz_2105' ||
          av.kind === 'vaz_2106' ||
          av.kind === 'vaz_2107' ||
          av.kind === 'vis_2345'
            ? 0.22
            : isCombineKind(av.kind)
              ? 0.42
              : av.kind === 'bogdan_a092' ||
                  av.kind === 'laz_695' ||
                  av.kind === 'paz_3205'
                ? 0.36
                : av.kind === 'man' || av.kind === 'kamaz' || av.kind === 'kamaz_tractor' || av.kind === 'gaz_66' || av.kind === 'gaz_66_kung' || av.kind === 'gaz_66_open' || av.kind === 'maz_500' || av.kind === 'maz_503' || av.kind === 'maz_504'
                  ? 0.34
                  : av.kind === 'johnDeere'
                    ? 0.32
                    : 0.20;
        const eyeLift =
          av.kind === 'niva'
            ? 0.76
            : av.kind === 'uaz452'
              ? 0.54
            : av.kind === 'vaz_2101' ||
                av.kind === 'vaz_2103' ||
                av.kind === 'vaz_2104' ||
                av.kind === 'vaz_2105' ||
                av.kind === 'vaz_2106' ||
                av.kind === 'vaz_2107' ||
                av.kind === 'vis_2345'
              ? 0.68
              : av.kind === 'luaz_969'
                ? 0.62
                : av.kind === 't25' || av.kind === 'mtz82' || av.kind === 'yumz6'
                  ? 0.64
                  : av.kind === 'johnDeere'
                    ? 0.32
                    : isCombineKind(av.kind)
                      ? 0.70
                      : 0.62;
        const eyeX = seat.x + sinY * fwdNudge;
        const eyeY = seat.y + eyeLift;
        const eyeZ = seat.z + cosY * fwdNudge;
        const lookYaw = av.pose.yaw + this.fpLookYaw;
        const cosP = Math.cos(this.fpLookPitch);
        _camGoalPos.set(eyeX, eyeY, eyeZ);
        _camGoalLook.set(
          eyeX + Math.sin(lookYaw) * cosP * 20,
          eyeY + Math.sin(this.fpLookPitch) * 20,
          eyeZ + Math.cos(lookYaw) * cosP * 20,
        );
      } else {
        const tx = isFoot ? this.farmerPose.x : av.pose.x;
        const tz = isFoot ? this.farmerPose.z : av.pose.z;
        const yOff = isFoot
          ? 1.32
          : isCombineKind(av.kind)
            ? 1.85
            : av.kind === 'kamaz'
              ? 1.75
              : av.kind === 'zil130'
                ? 1.48
                : av.kind === 't25'
                  ? 1.35
                  : 1.08;
        const ty = driveSurfaceHeightAt(tx, tz) + yOff;
        const vehSpeed = isFoot ? 0 : Math.abs(av.pose.speed);
        const speedRatio = Math.min(1, vehSpeed / 22);

        // Subtle speed pull-back + smooth corner look-ahead so turns at high speed feel clear & effortless!
        const dynamicDist = this.camDistance + (isFoot ? 0 : speedRatio * 1.35);
        const horizDist = dynamicDist * Math.cos(this.camOrbitPitch);
        const vertDist = dynamicDist * Math.sin(this.camOrbitPitch);

        _camGoalPos.set(
          tx + Math.sin(this.camOrbitYaw) * horizDist,
          ty + vertDist,
          tz + Math.cos(this.camOrbitYaw) * horizDist,
        );

        const camGround = groundHeightAt(_camGoalPos.x, _camGoalPos.z);
        if (_camGoalPos.y < camGround + 0.95) {
          _camGoalPos.y = camGround + 0.95;
        }

        if (isFoot) {
          _camGoalLook.set(tx, ty + 0.12, tz);
        } else {
          const forwardSign = av.pose.speed >= -0.3 ? 1 : -0.6;
          const lookAhead = speedRatio * 2.4 * forwardSign;
          const steerLead = av.pose.steerAngle * speedRatio * 1.4;
          const sinY = Math.sin(av.pose.yaw);
          const cosY = Math.cos(av.pose.yaw);
          _camGoalLook.set(
            tx + sinY * lookAhead + cosY * steerLead,
            ty + 0.22,
            tz + cosY * lookAhead - sinY * steerLead,
          );
        }
      }
    }

    // Dynamic speed FOV widening for smooth high-speed sense of motion & wider corner vision
    const activeSpeed =
      this.playerMode === 'driving' && !this.drivingTrain
        ? Math.abs(this.getActiveVehicle().pose.speed)
        : this.drivingTrain
          ? Math.abs(this.playerTrainSpeed)
          : 0;
    const targetFov = isFirstPerson
      ? this.baseCamFov + 4
      : this.baseCamFov + Math.min(7.5, activeSpeed * 0.34);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5.5 * dt));
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraSnapPending || this.isSoftwareGl || isFirstPerson) {
      this.camera.position.copy(_camGoalPos);
      this.camCurLook.copy(_camGoalLook);
      this.camera.lookAt(this.camCurLook);
      this.cameraSnapPending = false;
    } else {
      const posAlpha = 1 - Math.exp(-(12.5 + activeSpeed * 0.38) * dt);
      const lookAlpha = 1 - Math.exp(-(15.0 + activeSpeed * 0.35) * dt);
      this.camera.position.lerp(_camGoalPos, posAlpha);
      this.camCurLook.lerp(_camGoalLook, lookAlpha);
      this.camera.lookAt(this.camCurLook);
    }

    if (this.cameraShakeTrauma > 0.001) {
      const shake = this.cameraShakeTrauma * this.cameraShakeTrauma * 0.08;
      this.camera.rotation.z += Math.sin(this.elapsedSec * 52) * shake;
      this.cameraShakeTrauma = Math.max(0, this.cameraShakeTrauma - dt * 1.9);
    }
  }

  private emitHud() {
    const av = this.getActiveVehicle();
    const attached = this.getAttachedImplement(av);
    const refX = this.playerMode === 'onFoot' ? this.farmerPose.x : av.pose.x;
    const refZ = this.playerMode === 'onFoot' ? this.farmerPose.z : av.pose.z;

    const nearest = this.playerMode === 'onFoot' ? this.findNearestVehicle(9.5) : null;

    let nearZoneLabel: string | null = null;
    let nearZoneId: string | null = null;
    for (const z of FARM_ZONES) {
      if (Math.hypot(refX - z.x, refZ - z.z) <= z.radius + 2.5) {
        nearZoneLabel = z.label;
        nearZoneId = z.id;
        break;
      }
    }

    const nearStorageSilo =
      this.playerMode === 'driving' &&
      Math.hypot(av.pose.x - OWN_STORAGE_SILO.x, av.pose.z - OWN_STORAGE_SILO.z) <=
        OWN_STORAGE_SILO.radius + 3.5;
    const nearShop =
      Math.hypot(refX - SHOP_DEALERSHIP_POS.x, refZ - SHOP_DEALERSHIP_POS.z) <= SHOP_DEALERSHIP_POS.radius + 12;
    const nearZooShop =
      Math.hypot(refX - ZOO_SHOP_POS.x, refZ - ZOO_SHOP_POS.z) <= ZOO_SHOP_POS.radius + 10;
    const nearBaleDepot =
      this.playerMode === 'driving' &&
      !this.drivingTrain &&
      Math.hypot(av.pose.x - BALE_DEPOT_POS.x, av.pose.z - BALE_DEPOT_POS.z) <= BALE_DEPOT_POS.radius + 8;
    const nearDairyStation =
      this.playerMode === 'driving' &&
      !this.drivingTrain &&
      (Math.hypot(av.pose.x - DAIRY_STATION_POS.x, av.pose.z - DAIRY_STATION_POS.z) <=
        DAIRY_STATION_POS.radius + 7 ||
        Math.hypot(av.pose.x - CITY_DAIRY_PLANT_POS.x, av.pose.z - CITY_DAIRY_PLANT_POS.z) <= 24);
    const nearManureStation =
      this.playerMode === 'driving' &&
      !this.drivingTrain &&
      Math.hypot(av.pose.x - MANURE_STATION_POS.x, av.pose.z - MANURE_STATION_POS.z) <=
        MANURE_STATION_POS.radius + 7;
    const nearWaterStation =
      this.playerMode === 'driving' &&
      !this.drivingTrain &&
      Math.hypot(av.pose.x - WATER_STATION_POS.x, av.pose.z - WATER_STATION_POS.z) <=
        WATER_STATION_POS.radius + 7;
    const nearTrain =
      !this.drivingTrain &&
      Math.hypot(refX - this.playerTrainX, refZ - this.playerTrainZ) <= 26;
    const matchedStation = this.getTrainStationAt(this.playerTrainEdgeId, this.playerTrainS);
    const trainAtStation = matchedStation
      ? { id: matchedStation.id, label: matchedStation.shortLabel, elevatorId: matchedStation.elevatorId }
      : null;
    const trainNextJunction = this.drivingTrain ? this.getNextTrainJunction() : null;

    const nearCarWash =
      this.playerMode === 'driving' &&
      !this.drivingTrain &&
      Math.hypot(av.pose.x - CAR_WASH_POS.x, av.pose.z - CAR_WASH_POS.z) <=
        CAR_WASH_POS.radius + 3.0;

    const nearFuelStation =
      this.playerMode === 'driving' &&
      !this.drivingTrain &&
      FUEL_STATIONS.some((fs) => Math.hypot(av.pose.x - fs.x, av.pose.z - fs.z) <= fs.radius + 3.0);

    let canHitchImplementName: string | null = null;
    if (
      this.playerMode === 'driving' &&
      !this.drivingTrain &&
      (isTractorKind(av.kind) || isSemiTractorKind(av.kind) || isCombineKind(av.kind)) &&
      !attached
    ) {
      const hitch = this.getTractorHitchWorldPos(av);
      let bestD = isSemiTractorKind(av.kind) || isCombineKind(av.kind) ? 6.8 : 5.5;
      for (const imp of this.implements) {
        if (!canVehicleHitchImplement(av.kind, imp.kind)) continue;
        const d = Math.hypot(imp.x - hitch.x, imp.z - hitch.z);
        if (d < bestD) {
          bestD = d;
          canHitchImplementName = imp.name;
        }
      }
    }

    const nearLivestockZone =
      this.playerMode === 'driving' && !this.drivingTrain
        ? FARM_ZONES.find(
            (z) => z.kind === 'livestock' && Math.hypot(av.pose.x - z.x, av.pose.z - z.z) <= 38,
          )
        : undefined;

    const activeSpeed = this.drivingTrain
      ? this.playerTrainSpeed
      : this.playerMode === 'driving'
        ? av.pose.speed
        : this.playerMode === 'onFoot'
          ? this.farmerPose.speed
          : 0;

    const nearUnownedSpec = MAP_FIELDS.find(
      (f) =>
        !this.ownedFieldIds.has(f.id) &&
        Math.abs(refX - f.x) <= f.width * 0.5 + 14 &&
        Math.abs(refZ - f.z) <= f.length * 0.5 + 14,
    );

    const displayCargo =
      (isCargoTrailerImplement(attached) || isTankerImplement(attached?.kind)) && attached
        ? attached.cargo
        : av.cargo;

    // Clone dynamic elevator prices cleanly for React state diffing
    const pricesCopy: Record<string, Record<StorageCropKey, number>> = {};
    for (const [eId, row] of Object.entries(this.elevatorPrices)) {
      pricesCopy[eId] = { ...row };
    }

    this.onHudUpdate({
      phase: this.phase,
      playerMode: this.playerMode,
      activeVehicleId: av.id,
      activeVehicleKind: av.kind,
      activeVehicleName: this.drivingTrain ? 'Вантажний Поїзд (ТЕП70)' : av.name,
      activeVehicleRented: av.isRented,
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      gameTimeHours: this.gameTimeHours,
      timeScale: this.timeScale,
      speedKmh: Math.round(
        this.playerMode === 'driving' ? this.displayedSpeedKmh : Math.abs(activeSpeed) * 3.6,
      ),
      money: this.money,
      firstCapitalTarget: FIRST_CAPITAL_TARGET,
      balesMadeCount: this.balesMadeCount,
      ownedAnimals: { ...this.ownedAnimals },
      completedMissions: this.completedMissions,
      missionIndex: this.missionIndex,
      missionStage: this.missionStage,
      cargo: displayCargo,
      farmStorage: { ...this.farmStorage },
      nearStorageSilo,
      nearCarWash,
      nearFuelStation,
      nearZooShop,
      nearBaleDepot,
      nearDairyStation,
      nearManureStation,
      nearWaterStation,
      nearLivestockFeed: nearLivestockZone
        ? { id: nearLivestockZone.id, label: nearLivestockZone.label }
        : null,
      canPlantTreeHere:
        this.playerMode === 'onFoot' &&
        this.canPlantTreeAt(
          this.farmerPose.x + Math.sin(this.farmerPose.yaw) * 2.2,
          this.farmerPose.z + Math.cos(this.farmerPose.yaw) * 2.2,
        ),
      nearPlantedTree: (() => {
        if (this.playerMode !== 'onFoot') return null;
        const pt = this.findNearestPlantedTree(this.farmerPose.x, this.farmerPose.z, 6.5);
        if (!pt) return null;
        return {
          id: pt.id,
          growthPct: Math.round(pt.growth),
          watered: pt.watered,
          fertilized: pt.fertilized,
          mature: pt.growth >= 100,
        };
      })(),
      seederCrop: this.seederCrop,
      elevatorPrices: pricesCopy,
      livestockCare: { ...this.livestockCare },
      drivingTrain: this.drivingTrain,
      nearTrain,
      trainCargo: this.playerTrainCargo,
      trainSpeedKmh: Math.round(Math.abs(this.playerTrainSpeed) * 3.6),
      trainAtStation,
      trainSwitchPref: this.playerTrainSwitchPref,
      trainTrackIndex: this.playerTrainTrackIdx,
      trainNextJunction,
      playerTrainPos: {
        x: this.playerTrainX,
        z: this.playerTrainZ,
        yaw: this.playerTrainYaw,
      },
      activeVehicleFuel: Math.round(av.fuel),
      activeVehicleDirt: Math.round(av.dirt),
      attachedImplementId: attached?.id ?? null,
      attachedImplementKind: attached?.kind ?? null,
      attachedImplementName: attached?.name ?? null,
      canHitchImplementName,
      trailerDumping: attached?.dumpOpen ?? false,
      seederLowered: attached?.seederLowered ?? false,
      seederLidOpen: attached?.seederLidOpen ?? false,
      combineHeaderActive:
        av.kind === 'combine'
          ? Boolean(av.combineHeaderActive)
          : Boolean(isHeaderImplement(attached?.kind) && attached?.seederLowered),
      combineTankFill: Math.round(av.combineTankFill ?? 0),
      combineAugerOpen: Boolean(av.combineAugerOpen),
      combineTransferring: Boolean(av.combineTransferring),
      cargoFillPct: Math.round(
        isCombineKind(av.kind)
          ? (av.combineTankFill ?? 0)
          : isCargoTrailerImplement(attached) && attached
            ? attached.cargo === 'none'
              ? 0
              : (attached.cargoFill ?? 100)
            : av.cargo === 'none'
              ? 0
              : (av.cargoFill ?? 100),
      ),
      ...(() => {
        if (!isCombineKind(av.kind)) {
          return { combineTargetTrailerName: null, combineTargetTrailerFill: 0 };
        }
        const under = this.findCombineTransferTarget(av);
        if (under) {
          return { combineTargetTrailerName: under.label, combineTargetTrailerFill: Math.round(under.fillPct) };
        }
        if (av.workerTask?.mode === 'unload_to_trailer') {
          const tImp = av.workerTask.targetTrailerId
            ? this.implements.find((i) => i.id === av.workerTask?.targetTrailerId)
            : undefined;
          const tVeh = av.workerTask.targetTruckId
            ? this.fleet.find((f) => f.id === av.workerTask?.targetTruckId)
            : undefined;
          if (tImp) {
            return {
              combineTargetTrailerName: tImp.name,
              combineTargetTrailerFill: Math.round(tImp.cargoFill ?? (tImp.cargo !== 'none' ? 100 : 0)),
            };
          }
          if (tVeh) {
            return {
              combineTargetTrailerName: tVeh.name,
              combineTargetTrailerFill: Math.round(tVeh.cargoFill ?? (tVeh.cargo !== 'none' ? 100 : 0)),
            };
          }
        }
        return { combineTargetTrailerName: null, combineTargetTrailerFill: 0 };
      })(),
      selectedElevatorId: this.selectedElevatorId,
      gpsEnabled: this.gpsEnabled,
      navRoutePoints: this.gpsEnabled ? this.navRoutePoints : [],
      navRouteDistM: this.gpsEnabled ? this.navRouteDistM : 0,
      activeVehicleHasWorker: Boolean(av.workerTask),
      activeWorkersCount: this.fleet.filter((f) => Boolean(f.workerTask)).length,
      nearZoneLabel,
      nearZoneId,
      nearShop,
      nearVehicleId: nearest?.id ?? null,
      nearVehicleName: nearest?.name ?? null,
      nearVehicleIsMoving: nearest?.isMoving ?? false,
      farmerPos: {
        x: this.farmerPose.x,
        z: this.farmerPose.z,
        yaw: this.farmerPose.yaw,
      },
      ownedVehicles: this.fleet.map((v) => ({
        id: v.id,
        kind: v.kind,
        name: v.name,
        paintId: v.appearance.paintId,
        x: v.pose.x,
        z: v.pose.z,
        yaw: v.pose.yaw,
        atDealership: v.atDealership,
        isRented: v.isRented,
      })),
      hijackedAssets: [
        ...this.fleet
          .filter((v) => this.isHijackedVehicle(v))
          .map((v) => ({
            id: v.id,
            category: 'vehicle' as const,
            kind: v.kind,
            name: v.name,
            paintId: v.appearance.paintId,
            sellPrice: this.getHijackedSellPrice(v.kind, 'vehicle'),
          })),
        ...this.implements
          .filter((imp) => this.isHijackedImplement(imp))
          .map((imp) => ({
            id: imp.id,
            category: 'implement' as const,
            kind: imp.kind,
            name: imp.name,
            paintId: imp.paintId,
            sellPrice: this.getHijackedSellPrice(imp.kind, 'implement'),
          })),
      ],
      ownedFieldIds: Array.from(this.ownedFieldIds),
      nearUnownedField: nearUnownedSpec
        ? { id: nearUnownedSpec.id, label: nearUnownedSpec.label, price: nearUnownedSpec.price }
        : null,
      npcWorkerDots: this.fieldWorkers.map((w) => ({
        id: w.id,
        x: w.x,
        z: w.z,
        yaw: w.yaw,
        name: w.name,
      })),
      // AI highway vehicles stay uncluttered on minimap; field NPC workers appear via npcWorkerDots!
      trafficDots: [],
      activeVehicleAppearance: { ...av.appearance },
      pendingDeliveryZonePos: this.pendingDelivery
        ? {
            x: this.pendingDelivery.x,
            z: this.pendingDelivery.z,
            label: this.pendingDelivery.label,
          }
        : null,
      lastEventBanner: this.lastEventBanner,
    });
  }

  // =========================================================================
  // 360 CAMERA MOUSE/TOUCH HANDLERS + KEYBOARD & SOFTWARE-WEBGL PACING
  // =========================================================================

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.ensureStarted();
    if (this.phase !== 'playing' || this.activeCamPointerId !== null) return;
    if (e.pointerType === 'touch' || e.button === 0 || e.button === 2) {
      this.isDraggingCam = true;
      this.activeCamPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCam || this.phase !== 'playing' || e.pointerId !== this.activeCamPointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.cameraMode === 'hood') {
      this.fpLookYaw -= dx * 0.0068;
      if (this.playerMode !== 'driving') {
        // Sync walking direction with 1st-person eye look direction on foot!
        this.camOrbitYaw = this.fpLookYaw + Math.PI;
      }
      // Full 360° head-turn inside ANY cab (look forward, sideways, or straight back out the rear window at implements!)
      this.fpLookPitch = Math.max(-0.65, Math.min(0.50, this.fpLookPitch - dy * 0.0052));
    } else {
      this.camOrbitYaw -= dx * 0.0075;
      this.camOrbitPitch = Math.max(0.08, Math.min(1.18, this.camOrbitPitch + dy * 0.0055));
    }
    this.userDragCooldown = 1.6;
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.activeCamPointerId) {
      this.isDraggingCam = false;
      this.activeCamPointerId = null;
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    this.camDistance = Math.max(2.8, Math.min(26.0, this.camDistance + e.deltaY * 0.005));
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }

    const code = e.code;
    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (!e.repeat) {
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.setPhase(this.phase === 'playing' ? 'paused' : 'playing');
        return;
      }
      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }
    }

    if (this.phase !== 'playing') return;

    this.heldKeys.add(code);
    if (code === 'Space' || code.startsWith('Arrow')) {
      e.preventDefault();
    }

    if (e.repeat) return;
    this.audio.ensureStarted();

    if (code === 'KeyE') this.toggleEnterExitVehicle();
    else if (code === 'KeyF') this.cycleToNextVehicle();
    else if (code === 'KeyC') this.cycleCameraMode();
    else if (code === 'KeyL') this.toggleLights();
    else if (code === 'KeyO') {
      if (isCombineKind(this.getActiveVehicle().kind)) this.toggleCombineAuger();
      else this.toggleBodyPart('all');
    }
    else if (code === 'KeyG') this.toggleHitchImplement();
    else if (code === 'KeyB' || code === 'Numpad5') {
      if (this.getActiveVehicle().additionalRig?.craneRig) {
        this.setCraneInput({ action: true });
      }
    }
    else if (code === 'KeyR' || code === 'Numpad0') {
      if (this.getActiveVehicle().additionalRig?.craneRig) {
        this.setCraneInput({ reset: true });
      }
    }
    else if (code === 'KeyX') this.toggleTrailerDump();
    else if (code === 'KeyY') this.toggleHiredWorker();
    else if (code === 'KeyN') {
      const imp = this.getAttachedImplement(this.getActiveVehicle());
      if (imp && (imp.kind === 'seeder_sz36' || imp.kind === 'seeder_amazone_6m')) {
        this.toggleSeederLid();
      } else {
        this.toggleGpsNavigator();
      }
    }
    else if (code === 'KeyV') {
      if (this.playerMode === 'onFoot') this.cycleToNextVehicle();
      else this.toggleSeederDrop();
    }
    else if (code === 'KeyN') this.toggleSeederLid();
    else if (code === 'KeyK') this.triggerHorn();
    else if (code === 'KeyT') this.teleportToShop();
    else if (code === 'KeyU') this.buyField();
    else if (code === 'KeyJ') this.toggleDriveTrain();
    else if (code === 'KeyQ' && this.drivingTrain) this.cycleTrainSwitchPref();
    else if (this.drivingTrain && (code === 'KeyA' || code === 'ArrowLeft')) {
      this.setTrainTrackIndex(this.playerTrainTrackIdx - 1);
    } else if (this.drivingTrain && (code === 'KeyD' || code === 'ArrowRight')) {
      this.setTrainTrackIndex(this.playerTrainTrackIdx + 1);
    } else if (this.drivingTrain && code === 'Digit1') this.setTrainTrackIndex(0);
    else if (this.drivingTrain && code === 'Digit2') this.setTrainTrackIndex(1);
    else if (this.drivingTrain && code === 'Digit3') this.setTrainTrackIndex(2);
    else if (this.drivingTrain && code === 'Digit4') this.setTrainTrackIndex(3);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private handleWindowBlur = () => {
    this.heldKeys.clear();
    this.isDraggingCam = false;
    this.touchInput = { throttle: 0, steer: 0, handbrake: false };
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.isDraggingCam = false;
      this.touchInput = { throttle: 0, steer: 0, handbrake: false };
    } else {
      this.audio.ensureStarted();
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostCb?.();
  };

  private handleContextRestored = () => {
    if (this.disposed) return;
    this.onContextRestoredCb?.();
    this.renderer.render(this.scene, this.camera);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(76, 48 / Math.pow(aspect, 0.55)) : 48;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private smoothedDt = 1 / 60;

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.05);
    this.lastTime = now;
    // Smooth frame delta + single simulation step per render frame eliminates driving hitches & GC spikes!
    this.smoothedDt = this.smoothedDt * 0.65 + rawDt * 0.35;
    this.stepSimulation(Math.min(this.smoothedDt, 0.04));

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.scheduleNextFrame());
    } else {
      this.scheduleNextFrame();
    }
  };

  private static readonly SAVE_KEY = 'molodetska_ferma_save_v1';
  private resettingSave = false;

  private handleBeforeUnload = () => {
    if (!this.resettingSave) this.saveGameState(false);
  };

  public saveGameState(showToast = false) {
    if (this.resettingSave || this.inMultiplayerRoom) return;
    try {
      const safeMode: PlayerControlMode =
        this.playerMode === 'onFoot' || this.playerMode === 'exiting' ? 'onFoot' : 'driving';
      const payload = {
        v: 1,
        savedAt: Date.now(),
        money: Math.round(this.money),
        completedMissions: this.completedMissions,
        missionIndex: this.missionIndex,
        missionStage: this.missionStage,
        gameTimeHours: this.gameTimeHours,
        gpsEnabled: this.gpsEnabled,
        selectedElevatorId: this.selectedElevatorId,
        playerMode: safeMode,
        activeVehicleId: this.activeVehicleId,
        nextShopCounter: this.nextShopCounter,
        nextTrafficCounter: this.nextTrafficCounter,
        hijackedWorkerIds: Array.from(this.hijackedWorkerIds),
        farmerPose: { x: this.farmerPose.x, z: this.farmerPose.z, yaw: this.farmerPose.yaw },
        ownedFieldIds: Array.from(this.ownedFieldIds),
        farmStorage: { ...this.farmStorage },
        ownedAnimals: { ...this.ownedAnimals },
        livestockCare: { ...this.livestockCare },
        fleet: this.fleet.map((v) => ({
          id: v.id,
          kind: v.kind,
          name: v.name,
          isRented: v.isRented,
          atDealership: v.atDealership,
          x: v.pose.x,
          z: v.pose.z,
          yaw: v.pose.yaw,
          paintId: v.appearance.paintId,
          headlightsOn: v.appearance.headlightsOn,
          hazardsOn: v.appearance.hazardsOn,
          fuel: v.fuel,
          dirt: v.dirt,
          cargo: v.cargo,
          cargoFill: v.cargoFill ?? (v.cargo !== 'none' ? 100 : 0),
          combineTankFill: v.combineTankFill ?? 0,
          combineHeaderActive: v.combineHeaderActive ?? false,
          combineAugerOpen: v.combineAugerOpen ?? false,
          attachedImplementId: v.attachedImplementId,
        })),
        implements: this.implements.map((imp) => ({
          id: imp.id,
          kind: imp.kind,
          name: imp.name,
          paintId: imp.paintId,
          x: imp.x,
          z: imp.z,
          yaw: imp.yaw,
          cargo: imp.cargo,
          cargoFill: imp.cargoFill ?? (imp.cargo !== 'none' ? 100 : 0),
          seederLowered: imp.seederLowered,
          isRented: imp.isRented,
          carriedVehicleId: imp.carriedVehicleId ?? null,
        })),
        worldState: this.farmWorld.exportWorldState(),
      };
      localStorage.setItem(FarmSceneManager.SAVE_KEY, JSON.stringify(payload));
      if (showToast) {
        this.showBanner(TRANSLATIONS[loadSavedLanguage()].savedBanner);
        this.emitHud();
      }
    } catch {
      // ignore storage quota errors
    }
  }

  public resetSavedGame() {
    this.resettingSave = true;
    try {
      localStorage.removeItem(FarmSceneManager.SAVE_KEY);
    } catch {
      // ignore
    }
    window.location.reload();
  }

  private loadSavedGameState() {
    try {
      const raw = localStorage.getItem(FarmSceneManager.SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1) return;

      if (typeof data.money === 'number' && Number.isFinite(data.money)) this.money = data.money;
      if (typeof data.completedMissions === 'number') this.completedMissions = data.completedMissions;
      if (typeof data.missionIndex === 'number') this.missionIndex = data.missionIndex;
      if (data.missionStage === 'pickup' || data.missionStage === 'deliver') {
        this.missionStage = data.missionStage;
      }
      if (typeof data.gameTimeHours === 'number') this.gameTimeHours = data.gameTimeHours;
      if (typeof data.gpsEnabled === 'boolean') this.gpsEnabled = data.gpsEnabled;
      if (typeof data.selectedElevatorId === 'string') this.selectedElevatorId = data.selectedElevatorId;
      if (typeof data.nextShopCounter === 'number' && data.nextShopCounter > this.nextShopCounter) {
        this.nextShopCounter = data.nextShopCounter;
      }
      if (typeof data.nextTrafficCounter === 'number' && data.nextTrafficCounter > this.nextTrafficCounter) {
        this.nextTrafficCounter = data.nextTrafficCounter;
      }
      if (Array.isArray(data.hijackedWorkerIds)) {
        this.hijackedWorkerIds = new Set<string>(data.hijackedWorkerIds);
      }

      if (Array.isArray(data.ownedFieldIds)) {
        this.ownedFieldIds = new Set<string>(data.ownedFieldIds);
      }
      if (data.farmStorage && typeof data.farmStorage === 'object') {
        Object.assign(this.farmStorage, data.farmStorage);
      }
      if (data.ownedAnimals && typeof data.ownedAnimals === 'object') {
        Object.assign(this.ownedAnimals, data.ownedAnimals);
      }
      if (data.livestockCare && typeof data.livestockCare === 'object') {
        Object.assign(this.livestockCare, data.livestockCare);
      }
      if (data.worldState && typeof data.worldState === 'object') {
        this.farmWorld.importWorldState(data.worldState);
      }

      // 1. Restore ALL implements (including starter, shop-bought & hijacked NPC field/highway implements!)
      if (Array.isArray(data.implements)) {
        for (const simp of data.implements) {
          let imp = this.implements.find((i) => i.id === simp.id);
          if (!imp && simp.kind) {
            const paintId: PaintPresetId = simp.paintId ?? 'taiga';
            const kind = simp.kind as ImplementKind;
            const lowered = Boolean(simp.seederLowered);
            const impRigs = this.buildImplementRigByKind(kind, paintId);
            const base: WorldImplement = {
              id: simp.id,
              kind,
              name: simp.name ?? kind,
              paintId,
              x: simp.x ?? 0,
              z: simp.z ?? 0,
              yaw: simp.yaw ?? 0,
              wheelSpinRad: 0,
              cargo: 'none',
              cargoFill: 0,
              dumpOpen: false,
              seederLowered: lowered,
              seederLidOpen: false,
              animDump: 0,
              animLid: 0,
              animDrop: lowered ? 1 : 0,
              isRented: Boolean(simp.isRented),
              carriedVehicleId: simp.carriedVehicleId ?? null,
              ...impRigs,
            };
            this.implements.push(base);
            imp = base;
          }
          if (!imp) continue;
          imp.x = typeof simp.x === 'number' ? simp.x : imp.x;
          imp.z = typeof simp.z === 'number' ? simp.z : imp.z;
          imp.yaw = typeof simp.yaw === 'number' ? simp.yaw : imp.yaw;
          if (typeof simp.seederLowered === 'boolean') {
            imp.seederLowered = simp.seederLowered;
            imp.animDrop = simp.seederLowered ? 1 : 0;
          }
          imp.seederRig?.setDropProgress(imp.animDrop);
          imp.tillageRig?.setDropProgress(imp.animDrop);
          imp.balerRig?.setDropProgress(imp.animDrop);
          imp.headerRig?.setDropProgress(imp.animDrop);
          imp.specialtyRig?.setDropProgress?.(imp.animDrop);
          if (simp.cargo !== undefined) {
            imp.cargo = simp.cargo;
            imp.cargoFill = typeof simp.cargoFill === 'number' ? simp.cargoFill : imp.cargo !== 'none' ? 100 : 0;
            const visCargo: CargoType =
              imp.cargo === 'silage' || imp.cargo === 'straw_bales' ? 'hay' : imp.cargo;
            imp.trailerRig?.setCargo(visCargo, imp.cargoFill);
            imp.semiTrailerRig?.setCargo(visCargo, imp.cargoFill);
            imp.balerRig?.setCargo(imp.cargo);
            imp.livestockRig?.setCargo(imp.cargo);
            imp.tankerRig?.setCargo?.(imp.cargo);
            imp.specialtyRig?.setCargo?.(imp.cargo, imp.cargoFill);
          }
        }
      }

      // 2. Restore ALL fleet vehicles (starter, shop-bought/rented, AND hijacked NPC cars/trucks/tractors/combines!)
      if (Array.isArray(data.fleet)) {
        for (const sv of data.fleet) {
          // Migrate legacy static NPC field worker IDs so they also suppress duplicate field worker spawns
          if (typeof sv.id === 'string' && sv.id.startsWith('npc_field_') && !sv.id.startsWith('npc_field_owned_')) {
            this.hijackedWorkerIds.add(sv.id);
          }
          let v = this.fleet.find((fv) => fv.id === sv.id);
          if (!v && sv.kind) {
            const rawKind = sv.kind as string;
            const wasTavria = rawKind === 'zaz_tavria';
            const wasBogdan91 = rawKind === 'bogdan_a091' || rawKind === 'etalon_a079';
            const migratedKind = (wasTavria ? 'vaz_2104' : wasBogdan91 ? 'bogdan_a092' : rawKind) as VehicleKind;
            const migratedName = wasTavria
              ? sv.id === 'city_starter_tavria'
                ? 'ВАЗ-2104 (Місто)'
                : 'ВАЗ-2104 «Жигулі»'
              : wasBogdan91
                ? rawKind === 'etalon_a079'
                  ? sv.isRented
                    ? 'Автобус Богдан А092 (Оренда)'
                    : 'Автобус Богдан А092'
                  : String(sv.name ?? 'Автобус Богдан А092').replace('А091', 'А092')
                : (sv.name ?? migratedKind);
            const paintId: PaintPresetId = sv.paintId ?? 'cobalt';
            const rigs = this.buildVehicleRig(migratedKind, paintId, false);
            const newV: FleetVehicle = {
              id: sv.id,
              kind: migratedKind,
              name: migratedName,
              pose: {
                x: sv.x ?? 0,
                z: sv.z ?? 0,
                yaw: sv.yaw ?? 0,
                speed: 0,
                steerAngle: 0,
                wheelSpinRad: 0,
                pitchLean: 0,
                rollLean: 0,
              },
              appearance: {
                paintId,
                headlightsOn: Boolean(sv.headlightsOn),
                hazardsOn: Boolean(sv.hazardsOn),
                leftDoorOpen: false,
                rightDoorOpen: false,
                hoodOpen: false,
                rearOpen: false,
              },
              anim: { leftDoor: 0, rightDoor: 0, hood: 0, rear: 0 },
              cargo: 'none',
              fuel: 100,
              dirt: 0,
              atDealership: Boolean(sv.atDealership),
              isRented: Boolean(sv.isRented),
              attachedImplementId: null,
              ...rigs,
            };
            this.fleet.push(newV);
            v = newV;
          }
          if (!v) continue;
          v.pose.x = typeof sv.x === 'number' ? sv.x : v.pose.x;
          v.pose.z = typeof sv.z === 'number' ? sv.z : v.pose.z;
          v.pose.yaw = typeof sv.yaw === 'number' ? sv.yaw : v.pose.yaw;
          v.pose.speed = 0;
          if (typeof sv.fuel === 'number') v.fuel = sv.fuel;
          if (typeof sv.dirt === 'number') v.dirt = sv.dirt;
          if (typeof sv.headlightsOn === 'boolean') v.appearance.headlightsOn = sv.headlightsOn;
          if (typeof sv.hazardsOn === 'boolean') v.appearance.hazardsOn = sv.hazardsOn;
          if (sv.cargo !== undefined) {
            v.cargo = sv.cargo;
            v.cargoFill = typeof sv.cargoFill === 'number' ? sv.cargoFill : v.cargo !== 'none' ? 100 : 0;
            this.applyVehicleCargoVisual(v);
          }
          if (typeof sv.combineTankFill === 'number') v.combineTankFill = sv.combineTankFill;
          if (typeof sv.combineHeaderActive === 'boolean') v.combineHeaderActive = sv.combineHeaderActive;
          if (typeof sv.combineAugerOpen === 'boolean') v.combineAugerOpen = sv.combineAugerOpen;
          if (sv.paintId && sv.paintId !== v.appearance.paintId) {
            v.appearance.paintId = sv.paintId;
            const preset = getPaintPreset(sv.paintId);
            if (v.nivaRig) v.nivaRig.paintMat.color.set(preset.hex);
            else if (v.zilRig) v.zilRig.cabPaintMat.color.set(sv.paintId === 'cobalt' ? ZIL_DEFAULT_COLORS.cabBlue : preset.hex);
            else if (v.kamazRig) v.kamazRig.cabPaintMat.color.set(sv.paintId === 'ochre' ? KAMAZ_DEFAULT_COLORS.cabOrange : preset.hex);
            else if (v.t25Rig) v.t25Rig.setPaintHex(sv.paintId === 'cherry' ? '#D1421F' : preset.hex);
            else if (v.additionalRig) {
              v.additionalRig.paintMaterial.color.set(this.resolveAdditionalPaintHex(v.kind, sv.paintId));
            }
          }
          v.attachedImplementId = sv.attachedImplementId ?? null;
          if (v.attachedImplementId) {
            const attachedImp = this.implements.find((i) => i.id === v!.attachedImplementId);
            attachedImp?.semiTrailerRig?.setHitched(true);
            attachedImp?.specialtyRig?.setHitched?.(true);
          }
        }
      }

      // Ensure counters strictly exceed any numeric suffix in saved fleet & implements so future IDs never collide!
      for (const item of [...this.fleet, ...this.implements]) {
        const m = /(\d+)$/.exec(item.id);
        if (m) {
          const num = Number.parseInt(m[1], 10);
          if (Number.isFinite(num) && num >= this.nextShopCounter) {
            this.nextShopCounter = num + 1;
          }
          if (Number.isFinite(num) && num >= this.nextTrafficCounter) {
            this.nextTrafficCounter = num + 1;
          }
        }
      }

      // Restore farmer position, active vehicle & camera framing
      if (data.farmerPose) {
        this.farmerPose.x = typeof data.farmerPose.x === 'number' ? data.farmerPose.x : this.farmerPose.x;
        this.farmerPose.z = typeof data.farmerPose.z === 'number' ? data.farmerPose.z : this.farmerPose.z;
        this.farmerPose.yaw = typeof data.farmerPose.yaw === 'number' ? data.farmerPose.yaw : this.farmerPose.yaw;
      }
      if (data.activeVehicleId && this.fleet.some((fv) => fv.id === data.activeVehicleId)) {
        this.activeVehicleId = data.activeVehicleId;
      }
      if (data.playerMode === 'onFoot' || data.playerMode === 'driving') {
        this.playerMode = data.playerMode;
      }
      const av = this.getActiveVehicle();
      this.camDistance = this.playerMode === 'onFoot' ? 4.4 : getDefaultCameraDist(av.kind);
      this.camOrbitYaw = (this.playerMode === 'onFoot' ? this.farmerPose.yaw : av.pose.yaw) + Math.PI;
    } catch {
      // ignore corrupted save
    }
  }

  public getLocalPlayerState(): {
    x: number;
    y: number;
    z: number;
    yaw: number;
    vehicleId: string | null;
    vehicleKind: VehicleKind | null;
    vehiclePaintId: PaintPresetId | null;
    vehicleName: string | null;
    cargo: string | null;
    cargoFill: number;
    combineTankFill?: number;
    combineHeaderActive?: boolean;
    combineAugerOpen?: boolean;
    attachedImplementId: string | null;
    attachedImplementCargo: string | null;
    attachedImplementCargoFill: number;
    attachedImplementDumped?: boolean;
    attachedImplementDropped?: boolean;
  } {
    if (this.playerMode === 'driving') {
      const av = this.getActiveVehicle();
      const imp = av.attachedImplementId
        ? (this.implements.find((i) => i.id === av.attachedImplementId) ?? null)
        : null;
      const impAny = imp as unknown as Record<string, unknown> | null;
      return {
        x: av.pose.x,
        y: groundHeightAt(av.pose.x, av.pose.z),
        z: av.pose.z,
        yaw: av.pose.yaw,
        vehicleId: av.id,
        vehicleKind: av.kind,
        vehiclePaintId: av.appearance.paintId,
        vehicleName: av.name,
        cargo: av.cargo ?? 'none',
        cargoFill: av.cargoFill ?? 0,
        combineTankFill: av.combineTankFill,
        combineHeaderActive: av.combineHeaderActive,
        combineAugerOpen: av.combineAugerOpen,
        attachedImplementId: av.attachedImplementId ?? null,
        attachedImplementCargo: imp ? (imp.cargo ?? 'none') : null,
        attachedImplementCargoFill: imp ? (imp.cargoFill ?? 0) : 0,
        attachedImplementDumped:
          impAny && typeof impAny.dumped === 'boolean' ? impAny.dumped : undefined,
        attachedImplementDropped:
          impAny && typeof impAny.dropped === 'boolean' ? impAny.dropped : undefined,
      };
    }
    return {
      x: this.farmerPose.x,
      y: groundHeightAt(this.farmerPose.x, this.farmerPose.z),
      z: this.farmerPose.z,
      yaw: this.farmerPose.yaw,
      vehicleId: null,
      vehicleKind: null,
      vehiclePaintId: null,
      vehicleName: null,
      cargo: null,
      cargoFill: 0,
      attachedImplementId: null,
      attachedImplementCargo: null,
      attachedImplementCargoFill: 0,
    };
  }

  private ensureSyncedRemoteVehicle(
    vehicleId: string,
    vehicleKind: string | null | undefined,
    vehiclePaintId: string | null | undefined,
    vehicleName: string | null | undefined,
    x: number,
    z: number,
    yaw: number,
  ): FleetVehicle | null {
    const validKind =
      vehicleKind && vehicleKind in DRIVE_SPECS ? (vehicleKind as VehicleKind) : null;
    const validPaint = (vehiclePaintId || 'cobalt') as PaintPresetId;

    let fleetVeh = this.fleet.find((f) => f.id === vehicleId) ?? null;

    if (fleetVeh && validKind && fleetVeh.kind !== validKind) {
      // Replace rig so both players ALWAYS see the exact same vehicle model
      const oldRoot =
        fleetVeh.nivaRig?.root ??
        fleetVeh.zilRig?.root ??
        fleetVeh.kamazRig?.root ??
        fleetVeh.additionalRig?.root;
      if (oldRoot) {
        this.scene.remove(oldRoot);
      }
      const nextRigs = this.buildVehicleRig(validKind, validPaint, false);
      fleetVeh.kind = validKind;
      fleetVeh.name = vehicleName || fleetVeh.name;
      fleetVeh.appearance.paintId = validPaint;
      fleetVeh.nivaRig = nextRigs.nivaRig;
      fleetVeh.zilRig = nextRigs.zilRig;
      fleetVeh.kamazRig = nextRigs.kamazRig;
      fleetVeh.additionalRig = nextRigs.additionalRig;
    } else if (!fleetVeh && validKind) {
      const rigs = this.buildVehicleRig(validKind, validPaint, false);
      const newV: FleetVehicle = {
        id: vehicleId,
        kind: validKind,
        name: vehicleName || validKind,
        pose: {
          x,
          z,
          yaw,
          speed: 0,
          steerAngle: 0,
          wheelSpinRad: 0,
          pitchLean: 0,
          rollLean: 0,
        },
        appearance: {
          paintId: validPaint,
          headlightsOn: false,
          hazardsOn: false,
          leftDoorOpen: false,
          rightDoorOpen: false,
          hoodOpen: false,
          rearOpen: false,
        },
        anim: { leftDoor: 0, rightDoor: 0, hood: 0, rear: 0 },
        cargo: 'none',
        fuel: 100,
        dirt: 0,
        atDealership: false,
        isRented: false,
        attachedImplementId: null,
        ...rigs,
      };
      this.fleet.push(newV);
      fleetVeh = newV;

      // Remove matching local NPC traffic twin if this vehicle was hijacked from traffic
      for (let i = this.traffic.length - 1; i >= 0; i--) {
        const npc = this.traffic[i];
        if (npc.kind === validKind && Math.hypot(npc.x - x, npc.z - z) < 9) {
          const npcRoot =
            npc.nivaRig?.root ??
            npc.zilRig?.root ??
            npc.kamazRig?.root ??
            npc.t25Rig?.root ??
            npc.additionalRig?.root;
          if (npcRoot) this.scene.remove(npcRoot);
          if (npc.attachedSemiTrailer?.rig?.root) {
            this.scene.remove(npc.attachedSemiTrailer.rig.root);
          }
          this.traffic.splice(i, 1);
          break;
        }
      }
    }

    return fleetVeh;
  }

  private createRemoteNameplateTexture(label: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = 'bold 40px sans-serif';
      const metrics = ctx.measureText(label);
      const padX = 28;
      const boxW = Math.min(canvas.width - 16, Math.max(180, metrics.width + padX * 2));
      const boxH = 74;
      const bx = (canvas.width - boxW) * 0.5;
      const by = (canvas.height - boxH) * 0.5;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, canvas.width * 0.5, canvas.height * 0.5 + 2, boxW - 24);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  private disposeRemotePlayerActor(actor: {
    group: THREE.Group;
    farmerRig: FarmerRig;
    sprite: THREE.Sprite;
    texture: THREE.CanvasTexture;
  }): void {
    this.scene.remove(actor.group);
    actor.farmerRig.dispose();
    actor.texture.dispose();
    actor.sprite.material.dispose();
  }

  public getNpcWorldSnapshot(): { traffic: SyncedNpcActor[]; workers: SyncedNpcActor[] } {
    const traffic: SyncedNpcActor[] = this.traffic.slice(0, 80).map((t, i) => ({
      id: `tr_${i}`,
      x: Math.round(t.x * 10) / 10,
      z: Math.round(t.z * 10) / 10,
      yaw: Math.round(t.yaw * 100) / 100,
      speed: Math.round(t.speedMs * 10) / 10,
    }));
    const workers: SyncedNpcActor[] = this.fieldWorkers.slice(0, 40).map((w, i) => ({
      id: `wk_${i}`,
      x: Math.round(w.x * 10) / 10,
      z: Math.round(w.z * 10) / 10,
      yaw: Math.round(w.yaw * 100) / 100,
      speed: Math.round(w.speedMs * 10) / 10,
    }));
    return { traffic, workers };
  }

  public syncRemoteNpcs(npcWorld: NpcWorldState | null, isGuest: boolean): void {
    this.isMultiplayerGuest = Boolean(isGuest && npcWorld);
    this.remoteNpcTrafficTargets.clear();
    this.remoteNpcWorkerTargets.clear();
    if (!npcWorld || !isGuest) return;
    for (const actor of npcWorld.traffic) {
      if (actor && actor.id) this.remoteNpcTrafficTargets.set(actor.id, actor);
    }
    for (const actor of npcWorld.workers) {
      if (actor && actor.id) this.remoteNpcWorkerTargets.set(actor.id, actor);
    }
  }

  public syncRemoteVehicles(
    vehicles: Record<string, SyncedVehicleState>,
    localUid: string | null,
  ): void {
    this.remoteVehicleDrivers.clear();
    for (const vState of Object.values(vehicles)) {
      if (!vState || !vState.vehicleId) continue;
      const isFreshDriver = Boolean(
        vState.driverUid &&
          vState.driverUid !== localUid &&
          Date.now() - (vState.updatedAt || 0) < 15_000,
      );
      if (isFreshDriver && vState.driverUid) {
        this.remoteVehicleDrivers.set(vState.vehicleId, {
          uid: vState.driverUid,
          name: vState.driverName || 'Гравець',
        });
      }
      const isLocalDriving = this.playerMode === 'driving' && this.activeVehicleId === vState.vehicleId;
      if (!isLocalDriving) {
        const hasValidPos = Math.abs(vState.x) > 0.01 || Math.abs(vState.z) > 0.01;
        const fleetVeh = hasValidPos
          ? this.ensureSyncedRemoteVehicle(
              vState.vehicleId,
              vState.vehicleKind,
              vState.vehiclePaintId,
              vState.vehicleName,
              vState.x,
              vState.z,
              vState.yaw,
            )
          : (this.fleet.find((f) => f.id === vState.vehicleId) ?? null);
        if (fleetVeh && hasValidPos) {
          const dist = Math.hypot(vState.x - fleetVeh.pose.x, vState.z - fleetVeh.pose.z);
          if (isFreshDriver || dist > 0.25) {
            if (!isFreshDriver && dist > 6) {
              fleetVeh.pose.x = vState.x;
              fleetVeh.pose.z = vState.z;
              fleetVeh.pose.yaw = vState.yaw;
            } else {
              fleetVeh.pose.x += (vState.x - fleetVeh.pose.x) * 0.55;
              fleetVeh.pose.z += (vState.z - fleetVeh.pose.z) * 0.55;
              let dYaw = vState.yaw - fleetVeh.pose.yaw;
              while (dYaw > Math.PI) dYaw -= Math.PI * 2;
              while (dYaw < -Math.PI) dYaw += Math.PI * 2;
              fleetVeh.pose.yaw += dYaw * 0.55;
            }
            fleetVeh.pose.speed = isFreshDriver ? vState.speed : 0;
            if (isFreshDriver) {
              const wr = DRIVE_SPECS[fleetVeh.kind].wheelRadius;
              fleetVeh.pose.wheelSpinRad =
                (fleetVeh.pose.wheelSpinRad + (vState.speed * 0.08) / wr) % (Math.PI * 2);
            }
          }
        }
        if (fleetVeh) {
          let cargoChanged = false;
          if (vState.cargo !== undefined) {
            const nextCargo = (vState.cargo ?? 'none') as CargoType;
            if (fleetVeh.cargo !== nextCargo) {
              fleetVeh.cargo = nextCargo;
              cargoChanged = true;
            }
          }
          if (typeof vState.cargoFill === 'number' && fleetVeh.cargoFill !== vState.cargoFill) {
            fleetVeh.cargoFill = vState.cargoFill;
            cargoChanged = true;
          }
          if (cargoChanged) {
            this.applyVehicleCargoVisual(fleetVeh);
          }
          if (typeof vState.combineTankFill === 'number') {
            fleetVeh.combineTankFill = vState.combineTankFill;
          }
          if (typeof vState.combineHeaderActive === 'boolean') {
            fleetVeh.combineHeaderActive = vState.combineHeaderActive;
          }
          if (typeof vState.combineAugerOpen === 'boolean') {
            fleetVeh.combineAugerOpen = vState.combineAugerOpen;
          }
          if (vState.attachedImplementId === null) {
            fleetVeh.attachedImplementId = null;
          } else if (typeof vState.attachedImplementId === 'string') {
            fleetVeh.attachedImplementId = vState.attachedImplementId;
            const imp = this.implements.find((i) => i.id === vState.attachedImplementId);
            if (imp) {
              if (vState.attachedImplementCargo !== undefined) {
                imp.cargo = (vState.attachedImplementCargo ?? 'none') as CargoType;
              }
              if (typeof vState.attachedImplementCargoFill === 'number') {
                imp.cargoFill = vState.attachedImplementCargoFill;
              }
              const impAny = imp as unknown as Record<string, unknown>;
              if (typeof vState.attachedImplementDumped === 'boolean') {
                impAny.dumped = vState.attachedImplementDumped;
              }
              if (typeof vState.attachedImplementDropped === 'boolean') {
                impAny.dropped = vState.attachedImplementDropped;
              }
            }
          }
        }
      }
    }
  }

  public setMultiplayerMode(active: boolean): void {
    this.inMultiplayerRoom = active;
  }

  public applyLocalPlayerSkin(skin: PlayerSkinConfig): void {
    this.farmerRig.applySkin(skin);
  }

  public syncRemotePlayers(players: RemotePlayer[], localUid?: string | null): void {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (localUid && p.uid === localUid) continue;
      activeIds.add(p.uid);

      const fleetVeh = p.vehicleId
        ? this.ensureSyncedRemoteVehicle(
            p.vehicleId,
            p.vehicleKind,
            p.vehiclePaintId,
            p.vehicleName,
            p.x,
            p.z,
            p.yaw,
          )
        : null;
      const labelText = p.vehicleId
        ? `${p.name}${fleetVeh ? ` · ${fleetVeh.name.split(' ')[0]}` : ''}`
        : p.name;
      const skinKey = p.skin
        ? `${p.skin.hatStyle}:${p.skin.hatColor}:${p.skin.shirtColor}:${p.skin.overallsColor}:${p.skin.skinColor}:${p.skin.bootsColor}`
        : 'default';

      let actor = this.remotePlayerActors.get(p.uid);
      if (!actor) {
        const group = new THREE.Group();
        const farmerRig = buildFarmer(this.textures, p.skin
          ? {
              hatStyle: p.skin.hatStyle,
              hatHex: p.skin.hatColor,
              shirtHex: p.skin.shirtColor,
              overallsHex: p.skin.overallsColor,
              skinHex: p.skin.skinColor,
              bootsHex: p.skin.bootsColor,
            }
          : undefined);
        group.add(farmerRig.root);

        const texture = this.createRemoteNameplateTexture(labelText);
        const spriteMat = new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(4.2, 1.05, 1);
        sprite.position.y = 2.65;
        group.add(sprite);

        this.scene.add(group);
        actor = { group, farmerRig, sprite, texture, labelKey: labelText, skinKey };
        this.remotePlayerActors.set(p.uid, actor);
      } else {
        if (actor.labelKey !== labelText) {
          actor.texture.dispose();
          const nextTex = this.createRemoteNameplateTexture(labelText);
          actor.texture = nextTex;
          actor.sprite.material.map = nextTex;
          actor.sprite.material.needsUpdate = true;
          actor.labelKey = labelText;
        }
        if (actor.skinKey !== skinKey && p.skin) {
          actor.farmerRig.applySkin(p.skin);
          actor.skinKey = skinKey;
        }
      }

      const inVehicle = Boolean(p.vehicleId);
      actor.farmerRig.root.visible = true;
      updateFarmerAnimation(actor.farmerRig, {
        mode: inVehicle ? 'seated' : 'idle',
        walkDist: 0,
        elapsedSec: this.elapsedSec,
        vehicleKind: fleetVeh?.kind,
      });
      actor.sprite.position.y = inVehicle ? 3.8 : 2.65;
      actor.farmerRig.root.position.y = inVehicle ? 0.95 : 0;
      const rx = fleetVeh ? fleetVeh.pose.x : p.x;
      const rz = fleetVeh ? fleetVeh.pose.z : p.z;
      const ry = groundHeightAt(rx, rz);
      const rYaw = fleetVeh ? fleetVeh.pose.yaw : p.yaw;
      actor.group.position.set(rx, ry, rz);
      actor.group.rotation.y = rYaw;
    }

    for (const [uid, actor] of this.remotePlayerActors.entries()) {
      if (!activeIds.has(uid)) {
        this.disposeRemotePlayerActor(actor);
        this.remotePlayerActors.delete(uid);
      }
    }
  }

  private initExhaustSmokePool() {
    try {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
        g.addColorStop(0, 'rgba(38, 40, 44, 0.72)');
        g.addColorStop(0.55, 'rgba(65, 68, 74, 0.36)');
        g.addColorStop(1, 'rgba(90, 94, 100, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      }
      this.exhaustSmokeTexture = new THREE.CanvasTexture(c);
      for (let i = 0; i < 20; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.exhaustSmokeTexture,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.visible = false;
        this.scene.add(sprite);
        this.exhaustPuffs.push({ sprite, age: 0, life: 1, vx: 0, vy: 0, vz: 0, active: false });
      }
    } catch {
      // Ignore if canvas unavailable
    }
  }

  private stepExhaustSmoke(dt: number) {
    if (this.exhaustPuffs.length === 0) return;

    const av = this.playerMode === 'driving' && !this.drivingTrain ? this.getActiveVehicle() : null;
    const isDiesel =
      av &&
      (isTractorKind(av.kind) ||
        isCombineKind(av.kind) ||
        isSemiTractorKind(av.kind) ||
        av.kind === 'kamaz' ||
        av.kind === 'zil130' ||
        av.kind === 'kraz_255' ||
        av.kind === 'ural_tipper' ||
        av.kind === 'forestry_harvester' ||
        av.kind === 'forestry_forwarder');

    if (isDiesel && av && this.phase === 'playing') {
      const throttling =
        this.heldKeys.has('KeyW') ||
        this.heldKeys.has('ArrowUp') ||
        this.heldKeys.has('KeyS') ||
        this.heldKeys.has('ArrowDown') ||
        Math.abs(this.touchInput.throttle) > 0.12;
      const speedAbs = Math.abs(av.pose.speed);
      const emitInterval = throttling ? 0.085 : speedAbs > 1.2 ? 0.16 : 0.34;
      this.exhaustEmitTimer += dt;
      if (this.exhaustEmitTimer >= emitInterval) {
        this.exhaustEmitTimer = 0;
        const slot = this.exhaustPuffs.find((p) => !p.active);
        if (slot) {
          const sinY = Math.sin(av.pose.yaw);
          const cosY = Math.cos(av.pose.yaw);
          const gy = driveSurfaceHeightAt(av.pose.x, av.pose.z);
          const stackSide = isCombineKind(av.kind) ? -0.95 : 0.72;
          const stackFwd = isTractorKind(av.kind) ? 0.95 : isCombineKind(av.kind) ? -1.4 : 1.1;
          const stackY = isCombineKind(av.kind) ? 3.55 : isTractorKind(av.kind) ? 2.85 : 2.75;
          slot.active = true;
          slot.age = 0;
          slot.life = throttling ? 1.15 : 0.85;
          slot.sprite.visible = true;
          slot.sprite.position.set(
            av.pose.x + cosY * stackSide + sinY * stackFwd,
            gy + stackY,
            av.pose.z - sinY * stackSide + cosY * stackFwd,
          );
          slot.sprite.scale.set(0.32, 0.32, 1);
          slot.vx = (Math.random() - 0.5) * 0.45 - sinY * (speedAbs * 0.25);
          slot.vy = throttling ? 2.4 + Math.random() * 0.7 : 1.35 + Math.random() * 0.4;
          slot.vz = (Math.random() - 0.5) * 0.45 - cosY * (speedAbs * 0.25);
          (slot.sprite.material as THREE.SpriteMaterial).opacity = throttling ? 0.62 : 0.26;
        }
      }
    }

    for (const p of this.exhaustPuffs) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      p.vy *= 1 - Math.min(0.9, dt * 0.75);
      const sz = 0.32 + t * 1.45;
      p.sprite.scale.set(sz, sz, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = (1 - t) * (1 - t) * 0.52;
    }
  }

  private createWebGLRendererWithFallback(lightweightGl: boolean): THREE.WebGLRenderer {
    try {
      return new THREE.WebGLRenderer({
        antialias: !lightweightGl,
        alpha: false,
        depth: true,
        stencil: !lightweightGl,
        powerPreference: this.isMobileDevice ? 'default' : 'high-performance',
        preserveDrawingBuffer: this.isSoftwareGl,
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      // Fallback 2: minimal mediump context
    }

    try {
      return new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        depth: true,
        stencil: false,
        precision: 'mediump',
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      // Fallback 3: explicit manual WebGL2 context acquisition
    }

    const canvas = document.createElement('canvas');
    const context =
      canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        depth: true,
        stencil: false,
        failIfMajorPerformanceCaveat: false,
      }) || canvas.getContext('webgl2');

    if (!context) {
      throw new Error('THREE.WebGLRenderer: Error creating WebGL context.');
    }

    return new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
  }

  private handlePageHide = () => {
    try {
      this.renderer.forceContextLoss();
    } catch {
      // ignore
    }
  };

  public dispose() {
    this.saveGameState(false);
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    window.removeEventListener('pagehide', this.handlePageHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    for (const v of this.fleet) {
      v.kamazRig?.dispose();
      v.t25Rig?.dispose();
      v.additionalRig?.dispose();
    }
    for (const t of this.traffic) {
      t.kamazRig?.dispose();
      t.t25Rig?.dispose();
      t.additionalRig?.dispose();
      t.attachedSemiTrailer?.rig.dispose();
    }
    for (const w of this.fieldWorkers) {
      w.t25Rig?.dispose();
      w.additionalRig?.dispose();
      w.attachedImplement?.trailerRig?.dispose();
      w.attachedImplement?.semiTrailerRig?.dispose();
      w.attachedImplement?.seederRig?.dispose();
      w.attachedImplement?.tillageRig?.dispose();
      w.attachedImplement?.balerRig?.dispose();
      w.attachedImplement?.livestockRig?.dispose();
      w.attachedImplement?.headerRig?.dispose();
      w.attachedImplement?.tankerRig?.dispose();
      w.attachedImplement?.specialtyRig?.dispose();
    }
    for (const drv of this.npcDriverPool) {
      drv.dispose();
    }
    for (const ej of this.ejectedNpcPool) {
      ej.dispose();
    }
    for (const imp of this.implements) {
      imp.trailerRig?.dispose();
      imp.semiTrailerRig?.dispose();
      imp.seederRig?.dispose();
      imp.tillageRig?.dispose();
      imp.balerRig?.dispose();
      imp.livestockRig?.dispose();
      imp.headerRig?.dispose();
      imp.tankerRig?.dispose();
      imp.specialtyRig?.dispose();
    }
    this.playerTrainRig?.dispose();
    for (const nt of this.npcTrains) {
      nt.rig.dispose();
    }

    for (const actor of this.remotePlayerActors.values()) {
      this.disposeRemotePlayerActor(actor);
    }
    this.remotePlayerActors.clear();
    for (const p of this.exhaustPuffs) {
      this.scene.remove(p.sprite);
      p.sprite.material.dispose();
    }
    this.exhaustPuffs.length = 0;
    this.exhaustSmokeTexture?.dispose();
    this.audio.dispose();
    this.farmerRig.dispose();
    this.cityPedestrians.dispose();
    this.farmWorld.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envRT?.dispose();

    try {
      this.renderer.forceContextLoss();
    } catch {
      // ignore
    }
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
