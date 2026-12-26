import type { PaintPresetId } from '../niva/config';

export type GamePhase = 'title' | 'playing' | 'paused';
export type VehicleKind =
  | 'niva'
  | 'uaz452'
  | 'zil130'
  | 'kamaz'
  | 't25'
  | 'mtz82'
  | 'yumz6'
  | 't150k'
  | 'k700'
  | 'johnDeere'
  | 'fendt942'
  | 'case380'
  | 'man'
  | 'combine'
  | 'combine_claas'
  | 'combine_nh'
  | 'forestry_harvester'
  | 'forestry_forwarder'
  | 'bogdan_a092'
  | 'laz_695'
  | 'paz_3205'
  | 'vaz_2101'
  | 'vaz_2103'
  | 'vaz_2104'
  | 'vaz_2105'
  | 'vaz_2106'
  | 'vaz_2107'
  | 'vis_2345'
  | 'luaz_969'
  | 'kraz_255'
  | 'gaz_66'
  | 'gaz_66_kung'
  | 'gaz_66_open'
  | 'gaz_52'
  | 'ural_tractor'
  | 'ural_tipper'
  | 'zil131_tractor'
  | 'kamaz_tractor'
  | 'zil131_tanker'
  | 'zil130_tanker'
  | 'maz_500'
  | 'maz_503'
  | 'maz_504';
export type ImplementKind =
  | 'trailer_2pts4'
  | 'seeder_sz36'
  | 'seeder_amazone_6m'
  | 'plow_5furrow'
  | 'cultivator_kps4'
  | 'cultivator_wide_8m'
  | 'semi_trailer_grain'
  | 'semi_trailer_timber'
  | 'semi_trailer_lowloader'
  | 'baler_square_wheat'
  | 'baler_round_silage'
  | 'mower_kuhn_4m'
  | 'bale_collector_square'
  | 'bale_collector_round'
  | 'livestock_trailer'
  | 'header_grain_7m'
  | 'header_corn_8row'
  | 'tanker_water'
  | 'tanker_manure'
  | 'tanker_milk';
export type VehicleId = string;
export type PlayerControlMode = 'onFoot' | 'entering' | 'driving' | 'exiting';
export type CameraMode = 'thirdPerson' | 'hood';
export type TimeOfDayId = 'day' | 'sunset' | 'night';
export type CropKind = 'grain' | 'corn' | 'sunflower' | 'barley' | 'rapeseed' | 'soybeans';
export type StorageCropKey = CropKind | 'hay' | 'silage';
export type CargoType =
  | 'none'
  | 'grain'
  | 'corn'
  | 'sunflower'
  | 'barley'
  | 'rapeseed'
  | 'soybeans'
  | 'hay'
  | 'silage'
  | 'straw_bales'
  | 'timber'
  | 'milk'
  | 'water'
  | 'manure'
  | 'livestock_cows'
  | 'livestock_sheep'
  | 'livestock_pigs';

export interface VehiclePose {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  wheelSpinRad: number;
  pitchLean: number;
  rollLean: number;
}

export interface FarmerPose {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  walkDist: number;
  sprinting: boolean;
}

export interface VehicleAppearance {
  headlightsOn: boolean;
  hazardsOn: boolean;
  leftDoorOpen: boolean;
  rightDoorOpen: boolean;
  hoodOpen: boolean;
  rearOpen: boolean; // tailgate on Niva, dump bed + rear board on ZIL-130/KAMAZ
  paintId: PaintPresetId;
}

export interface OwnedVehicleSummary {
  id: VehicleId;
  kind: VehicleKind;
  name: string;
  paintId: PaintPresetId;
  x: number;
  z: number;
  yaw: number;
  atDealership: boolean;
  isRented?: boolean;
}

export interface FarmZone {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  color: string;
  kind?:
    | 'base'
    | 'field'
    | 'elevator'
    | 'storage'
    | 'forest'
    | 'mountain'
    | 'livestock'
    | 'shop'
    | 'zoo'
    | 'bale_depot'
    | 'dairy'
    | 'manure_depot'
    | 'water_tower'
    | 'rail_terminal'
    | 'city'
    | 'wash'
    | 'fuel';
}

export interface ElevatorSpec {
  id: string;
  zoneId: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  grainPrice: number; // ₴ per load
  hayPrice: number;
  sunflowerPrice: number;
  feePercent: number; // e.g., 2, 4, 6, 10
  accentHex: string;
}

export interface ShopCatalogItem {
  id: string;
  kind: VehicleKind | ImplementKind;
  category: 'vehicle' | 'implement';
  name: string;
  subtitle: string;
  defaultPaintId: PaintPresetId;
  price: number;
  rentPrice: number;
  maxSpeedKmh: number;
  cargoNote: string;
  shopGroup: 'позашляховики' | 'вантажівки' | 'автобуси' | 'трактори' | 'комбайни' | 'лісозаготівля' | 'агрегати';
}

export interface FarmMission {
  id: string;
  title: string;
  stepText: string;
  recommendedVehicle: VehicleKind | 'any';
  pickupZoneId: string;
  dropoffZoneId: string;
  cargoRewardType: CargoType;
  rewardMoney: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TrafficDot {
  x: number;
  z: number;
  yaw: number;
  colorHex: string;
}

export interface BridgeSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  length: number;
  yaw: number; // 0 means span runs along Z axis
  deckY: number;
}

export interface MapFieldSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  length: number;
  kind: 'crop' | 'grass';
  cropType: CargoType;
  price: number;
  starterOwned?: boolean;
}

export interface MapRoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  surface: 'asphalt' | 'dirt';
  lanes?: 2 | 6;
  /** Optional local width at each endpoint for tapering junctions. */
  startWidth?: number;
  endWidth?: number;
}

export interface MapBuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotY?: number;
  style:
    | 'house'
    | 'barn'
    | 'industrial'
    | 'shop'
    | 'station'
    | 'sawmill'
    | 'windmill'
    | 'biogas'
    | 'wash'
    | 'fuel'
    | 'panelka'
    | 'market'
    | 'bus_station'
    | 'bread_factory'
    | 'dairy_plant'
    | 'construction_site';
}

export interface MapLandmarkIcon {
  id: string;
  x: number;
  z: number;
  icon:
    | 'pigs'
    | 'sheep'
    | 'cows'
    | 'storage'
    | 'shop'
    | 'elevator'
    | 'fuel'
    | 'wash'
    | 'sawmill'
    | 'train'
    | 'port'
    | 'windmill'
    | 'bakery'
    | 'spinnery'
    | 'biogas'
    | 'zoo'
    | 'bale_depot'
    | 'dairy'
    | 'manure_depot'
    | 'water_tower';
  label: string;
}

export interface FarmStorageInventory {
  grain: number;
  corn: number;
  sunflower: number;
  barley: number;
  rapeseed: number;
  soybeans: number;
  hay: number;
  silage: number;
}

export interface HijackedAssetSummary {
  id: string;
  category: 'vehicle' | 'implement';
  kind: VehicleKind | ImplementKind;
  name: string;
  paintId: PaintPresetId;
  sellPrice: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  playerMode: PlayerControlMode;
  activeVehicleId: VehicleId;
  activeVehicleKind: VehicleKind;
  activeVehicleName: string;
  activeVehicleRented: boolean;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDayId;
  /** Continuous 24-hour in-game clock (0..24), e.g., 9.5 = 09:30 */
  gameTimeHours: number;
  /** In-game clock speed multiplier (0 = paused, 1 = normal, 5 = fast, 15 = rapid) */
  timeScale: number;
  speedKmh: number;
  money: number;
  firstCapitalTarget: number;
  balesMadeCount: number;
  ownedAnimals: { cows: number; sheep: number; pigs: number };
  completedMissions: number;
  missionIndex: number;
  missionStage: 'pickup' | 'deliver';
  cargo: CargoType;
  farmStorage: FarmStorageInventory;
  nearStorageSilo: boolean;
  nearCarWash: boolean;
  nearFuelStation: boolean;
  nearZooShop: boolean;
  nearBaleDepot: boolean;
  nearDairyStation: boolean;
  nearManureStation: boolean;
  nearWaterStation: boolean;
  nearLivestockFeed: { id: string; label: string } | null;
  canPlantTreeHere: boolean;
  nearPlantedTree: {
    id: string;
    growthPct: number;
    watered: boolean;
    fertilized: boolean;
    mature: boolean;
  } | null;
  seederCrop: CropKind;
  elevatorPrices: Record<string, Record<StorageCropKey, number>>;
  livestockCare: {
    cowsMilkReady: number;
    sheepMilkReady: number;
    manureReady: number;
    waterLevel: number;
    feedLevel: number;
  };
  drivingTrain: boolean;
  nearTrain: boolean;
  trainCargo: number;
  trainSpeedKmh: number;
  trainAtStation: { id: string; label: string; elevatorId: string } | null;
  trainSwitchPref: 'straight' | 'left' | 'right';
  trainTrackIndex: number; // 0..3 (4 parallel tracks!)
  trainNextJunction: { label: string; distM: number; hasBranch: boolean } | null;
  playerTrainPos: { x: number; z: number; yaw: number };
  activeVehicleFuel: number;
  activeVehicleDirt: number;
  attachedImplementId: string | null;
  attachedImplementKind: ImplementKind | null;
  attachedImplementName: string | null;
  canHitchImplementName: string | null;
  trailerDumping: boolean;
  seederLowered: boolean;
  seederLidOpen: boolean;
  /** Whether the active combine's built-in or attached header is switched ON & lowered for harvesting. */
  combineHeaderActive: boolean;
  /** Combine grain bunker fill percentage (0..100). */
  combineTankFill: number;
  /** Whether the combine's unloading auger pipe is swung outward over the side. */
  combineAugerOpen: boolean;
  /** Whether the combine is actively pouring grain into a nearby trailer or truck. */
  combineTransferring: boolean;
  /** Fill percentage (0..100) of the active vehicle's cargo bed or attached trailer. */
  cargoFillPct: number;
  /** Name of the trailer/truck currently under the combine's auger (or targeted by AI worker). */
  combineTargetTrailerName: string | null;
  /** Fill percentage (0..100) of the trailer/truck currently under the combine's auger. */
  combineTargetTrailerFill: number;
  /** Currently selected destination elevator ID for road-following GPS navigation. */
  selectedElevatorId: string;
  /** Whether the map GPS navigator route overlay is switched ON. */
  gpsEnabled: boolean;
  /** Road-following GPS route polyline points from player to destination. */
  navRoutePoints: { x: number; z: number }[];
  /** Road-following GPS distance in meters. */
  navRouteDistM: number;
  /** Whether the active vehicle currently has an AI Hired Worker operating it. */
  activeVehicleHasWorker: boolean;
  /** Total number of active hired AI workers across the fleet. */
  activeWorkersCount: number;
  nearZoneLabel: string | null;
  nearZoneId: string | null;
  nearShop: boolean;
  nearVehicleId: VehicleId | null;
  nearVehicleName: string | null;
  nearVehicleIsMoving: boolean;
  farmerPos: { x: number; z: number; yaw: number };
  ownedVehicles: OwnedVehicleSummary[];
  hijackedAssets: HijackedAssetSummary[];
  ownedFieldIds: string[];
  nearUnownedField: { id: string; label: string; price: number } | null;
  npcWorkerDots: { id: string; x: number; z: number; yaw: number; name: string }[];
  trafficDots: TrafficDot[];
  activeVehicleAppearance: VehicleAppearance;
  pendingDeliveryZonePos: { x: number; z: number; label: string } | null;
  lastEventBanner: string | null;
}

export interface DriveInputState {
  throttle: number; // -1..1
  steer: number; // -1..1 (+1 left, -1 right)
  handbrake: boolean;
}
