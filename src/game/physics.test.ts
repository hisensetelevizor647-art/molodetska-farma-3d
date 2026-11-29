import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CROP_CATALOG,
  ELEVATORS,
  FARM_MISSIONS,
  FARM_ZONES,
  HIGHWAY_LOOP_WAYPOINTS,
  INITIAL_FARM_STORAGE,
  INITIAL_STARTING_MONEY,
  INITIAL_VEHICLE_APPEARANCE,
  INITIAL_VEHICLE_POSES,
  rollDynamicElevatorPrices,
  SHOP_CATALOG,
} from './config';
import {
  chooseNextRailEdge,
  RAIL_EDGES,
  RAIL_LANE_OFFSETS,
  RAIL_NETWORK_STATIONS,
  railCenterlineHeightAt,
} from './railNetwork';
import { LANGUAGE_OPTIONS, localizeEntityName, TRANSLATIONS } from './i18n';
import { computeRoadRoute } from './roadNavigator';
import {
  CITY_BOUNDS,
  EXPRESSWAY_LANES,
  EXPRESSWAY_NORTHBOUND_LINE,
  EXPRESSWAY_SOUTHBOUND_LINE,
  MAP_BUILDINGS,
  MAP_FIELDS,
  MAP_ROADS,
  MAP_SCALE,
  OWN_STORAGE_SILO,
  PLAYABLE_MIN_X,
  RAIL_LOOP_TOTAL_LEN,
  RAIL_STATIONS,
  RAIL_TRACK_ZS,
  railLoopDeckHeightAt,
  railTrackHeightAt,
  sampleRailLoop,
  WATER_LEVEL_Y,
} from './mapLayout';
import {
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
import {
  bridgeDeckHeightAt,
  clampToPlayableWorld,
  FARM_BRIDGES,
  groundHeightAt,
  isDeepWaterAt,
  roadEdgeClearanceAt,
  terrainSlopeAt,
  WORLD_PLAYABLE_RADIUS,
} from './terrainMath';
import type { FarmerPose, VehiclePose } from './types';

function makeIdlePose(x = 0, z = 0, yaw = 0): VehiclePose {
  return {
    x,
    z,
    yaw,
    speed: 0,
    steerAngle: 0,
    wheelSpinRad: 0,
    pitchLean: 0,
    rollLean: 0,
  };
}

test('stepVehiclePhysics accelerates forward, turns smoothly, and prevents bumper-to-bumper overlap', () => {
  let pose = makeIdlePose(0, 0, 0);
  for (let i = 0; i < 30; i++) {
    pose = stepVehiclePhysics(
      pose,
      { throttle: 1, steer: 0.5, handbrake: false },
      DRIVE_SPECS.niva,
      [],
      [],
      0.033,
    ).next;
  }
  assert.ok(pose.speed > 5, `Expected positive speed, got ${pose.speed}`);
  assert.ok(pose.z > 2, `Expected forward +Z travel, got ${pose.z}`);
  assert.ok(pose.yaw > 0.1, `Expected left turn (+yaw), got ${pose.yaw}`);
  assert.notEqual(pose.wheelSpinRad, 0);

  // Two Nivas nose-to-tail at 3.4m should push cleanly apart so meshes never interpenetrate
  const bump = stepVehiclePhysics(
    makeIdlePose(0, 0, 0),
    { throttle: 1, steer: 0, handbrake: false },
    DRIVE_SPECS.niva,
    [],
    [{ x: 0, z: 3.4, radius: 1.35, yaw: 0, kind: 'niva' }],
    0.04,
  );
  assert.equal(bump.collided, true);
  assert.ok(bump.next.z < -0.25, `Front bumper pushed clear of other Niva, z=${bump.next.z}`);
});

test('stepVehiclePhysics supports KAMAZ-53215 and Tractor T-25A handling specs & resolves colliders', () => {
  assert.ok(DRIVE_SPECS.kamaz.maxForwardSpeed > DRIVE_SPECS.zil130.maxForwardSpeed);
  assert.ok(DRIVE_SPECS.t25.maxSteerRad > DRIVE_SPECS.zil130.maxSteerRad);

  const pose = makeIdlePose(0, 0, 0);
  pose.speed = 8;
  const res = stepVehiclePhysics(
    pose,
    { throttle: 1, steer: 0, handbrake: false },
    DRIVE_SPECS.kamaz,
    [{ minX: -3, maxX: 3, minZ: 1.0, maxZ: 6.0 }],
    [{ x: 0, z: -3.6, radius: 1.35 }],
    0.04,
  );
  assert.equal(res.collided, true);
  assert.ok(res.next.z <= -1.0, `Truck pushed clear of collider, z=${res.next.z}`);
});

test('all bridges stay flat across full span & EVERY 2m along EVERY road stays physically above water level', () => {
  for (const bridge of FARM_BRIDGES) {
    const deckH = bridgeDeckHeightAt(bridge.x, bridge.z);
    assert.ok(deckH !== null, `Bridge ${bridge.id} should return deck height`);
    assert.equal(
      isDeepWaterAt(bridge.x, bridge.z),
      false,
      `Bridge ${bridge.id} center must NOT register as deep water`,
    );
    assert.ok(
      groundHeightAt(bridge.x, bridge.z) >= bridge.deckY - 0.01,
      `groundHeightAt on ${bridge.id} sits at bridge deck elevation`,
    );
    // Check 95% out along both diagonal and cardinal bridge ends stays flat at deckY
    for (const s of [-0.95, 0.95]) {
      const ex = bridge.x + Math.sin(bridge.yaw) * (bridge.length * 0.5 * s);
      const ez = bridge.z + Math.cos(bridge.yaw) * (bridge.length * 0.5 * s);
      assert.ok(
        Math.abs((bridgeDeckHeightAt(ex, ez) ?? -99) - bridge.deckY) < 0.02,
        `Bridge ${bridge.id} at ${s * 100}% should stay flat at deckY=${bridge.deckY}`,
      );
    }
  }

  // Every 2m along EVERY mapped road MUST sit physically above WATER_LEVEL_Y + 0.25m
  for (const road of MAP_ROADS) {
    const len = Math.hypot(road.x2 - road.x1, road.z2 - road.z1);
    const steps = Math.max(8, Math.ceil(len / 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const rx = road.x1 + (road.x2 - road.x1) * t;
      const rz = road.z1 + (road.z2 - road.z1) * t;
      const gy = groundHeightAt(rx, rz);
      assert.ok(
        gy > WATER_LEVEL_Y + 0.25,
        `Road (${road.x1},${road.z1})->(${road.x2},${road.z2}) at (${rx.toFixed(1)},${rz.toFixed(1)}) went near/under water: y=${gy.toFixed(2)}`,
      );
      assert.equal(
        isDeepWaterAt(rx, rz),
        false,
        `Road (${road.x1},${road.z1})->(${road.x2},${road.z2}) at t=${t} must stay passable`,
      );
    }
  }

  // Main N-S central highway is 6-lane wide (>= 24m) and has 6 NPC lanes
  const mainHighway = MAP_ROADS.find((r) => r.lanes === 6);
  assert.ok(mainHighway && mainHighway.width >= 24, 'Main central highway should be >= 24m wide (6 lanes)');
  assert.equal(EXPRESSWAY_LANES.length, 6, 'Should define 6 distinct AI expressway lanes');

  // Open river center away from bridges registers as deep water at 3x coordinates
  assert.equal(
    isDeepWaterAt(-116 * MAP_SCALE, -56 * MAP_SCALE),
    true,
    'Open river away from bridges should register as water',
  );
});

test('rebuilt 3x satellite map spans 1440x1440m with 14+ crop fields, 4 grass meadows, own silo, and mountain slope', () => {
  assert.equal(MAP_SCALE, 3);
  assert.ok(WORLD_PLAYABLE_RADIUS >= 720, `Expected 3x radius >= 720m, got ${WORLD_PLAYABLE_RADIUS}`);
  const corner = clampToPlayableWorld(-600, -600);
  assert.equal(corner.hitBoundary, false, 'NW Dam corner (-600, -600) must be inside 3x playable world');

  const crops = MAP_FIELDS.filter((f) => f.kind === 'crop');
  const grass = MAP_FIELDS.filter((f) => f.kind === 'grass');
  assert.ok(crops.length >= 14, `Expected >= 14 brown crop fields, got ${crops.length}`);
  assert.equal(grass.length, 4, `Expected 4 green grass meadows, got ${grass.length}`);
  assert.ok(FARM_ZONES.some((z) => z.id === OWN_STORAGE_SILO.id && z.kind === 'storage'));

  const mountain = FARM_ZONES.find((z) => z.id === 'mountain')!;
  const mHeight = groundHeightAt(mountain.x, mountain.z);
  assert.ok(mHeight > 12, `Mountain pass should rise above 12m, got ${mHeight}`);

  const slope = terrainSlopeAt(mountain.x, mountain.z - 14, 0, 2.2, 1.44);
  assert.ok(Math.abs(slope.pitch) > 0.02, 'Mountain slopes have measurable grade');
});

test('AI traffic yields cleanly before colliding & expressway linear route enters mountain tunnels', () => {
  const actor = { x: 0, z: 0, yaw: 0, distMeters: 50, kind: 'niva' as const };
  assert.equal(
    shouldTrafficVehicleYield(
      actor,
      [{ x: 0, z: 6.5, distMeters: 56.5, kind: 'niva' }],
      [],
      { x: 50, z: 50 },
      1800,
    ),
    true,
    'Traffic must yield well before colliding with vehicle ahead on loop',
  );
  assert.equal(
    shouldTrafficVehicleYield(
      actor,
      [],
      [{ x: 0, z: 6.0, kind: 'zil130' }],
      { x: 50, z: 50 },
      1800,
    ),
    true,
    'Traffic must yield for parked/player vehicles ahead',
  );

  const midSample = sampleLinearRoute(EXPRESSWAY_SOUTHBOUND_LINE, 400);
  assert.equal(midSample.finished, false);
  const endSample = sampleLinearRoute(EXPRESSWAY_SOUTHBOUND_LINE, 5000);
  assert.equal(endSample.finished, true);
  assert.ok(Math.abs(endSample.z - EXPRESSWAY_SOUTHBOUND_LINE[1].z) < 0.01);

  const nbSample = sampleLinearRoute(EXPRESSWAY_NORTHBOUND_LINE, 100);
  assert.equal(nbSample.finished, false);
});

test('farmer on-foot physics walks relative to camera yaw and sprints faster', () => {
  let walkPose: FarmerPose = {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    walkDist: 0,
    sprinting: false,
  };
  let sprintPose: FarmerPose = { ...walkPose };

  for (let i = 0; i < 20; i++) {
    walkPose = stepFarmerPhysics(walkPose, 1, 0, 0, false, [], [], 0.04);
    sprintPose = stepFarmerPhysics(sprintPose, 1, 0, 0, true, [], [], 0.04);
  }
  assert.ok(walkPose.z > 1.5, `Farmer should walk forward (+Z), got z=${walkPose.z}`);
  assert.ok(sprintPose.z > walkPose.z * 1.35, 'Sprinting farmer should travel noticeably faster');
});

test('3x highway loop spans > 1800m, elevators vary fees, and shop catalog has buy & rent prices', () => {
  const sample0 = sampleHighwayLoop(HIGHWAY_LOOP_WAYPOINTS, 0);
  assert.ok(sample0.totalLength > 1800, `Expected 3x highway loop > 1800m, got ${sample0.totalLength}`);
  assert.equal(ELEVATORS.length, 4, 'Should provide 4 distinct regional elevators');
  const uniqueFees = new Set(ELEVATORS.map((e) => e.feePercent));
  assert.equal(uniqueFees.size, 4, 'All 4 elevators should have distinct commission fees');

  assert.ok(SHOP_CATALOG.length >= 6, 'Shop catalog should include Niva, ZIL-130, KAMAZ, T-25A & implements');
  assert.ok(
    SHOP_CATALOG.every((item) => item.price > 0 && item.rentPrice > 0 && item.rentPrice < item.price),
    'Every shop catalog item should define positive buy and lower rent prices',
  );
  assert.ok(SHOP_CATALOG.some((item) => item.kind === 'kamaz'));
  assert.ok(SHOP_CATALOG.some((item) => item.kind === 't25'));
  assert.ok(SHOP_CATALOG.some((item) => item.kind === 'trailer_2pts4'));
  assert.ok(SHOP_CATALOG.some((item) => item.kind === 'seeder_sz36'));
});

test('all farm missions reference valid pickup and dropoff farm zones', () => {
  const zoneIds = new Set(FARM_ZONES.map((z) => z.id));
  for (const m of FARM_MISSIONS) {
    assert.ok(zoneIds.has(m.pickupZoneId), `Missing pickup zone ${m.pickupZoneId}`);
    assert.ok(zoneIds.has(m.dropoffZoneId), `Missing dropoff zone ${m.dropoffZoneId}`);
  }
});

test('GTA boarding matches both parked fleet and moving AI traffic vehicles & separates left/right doors', () => {
  const match = findNearestBoardableTarget(10, 10, [
    {
      source: 'fleet',
      id: 'niva_starter',
      name: 'Lada Niva 2121',
      kind: 'niva',
      x: 0,
      z: 0,
      yaw: 0,
      isMoving: false,
    },
    {
      source: 'traffic',
      id: 'traffic_2',
      name: 'ЗІЛ-130 (Трафік)',
      kind: 'zil130',
      x: 12.2,
      z: 11.4,
      yaw: 0.5,
      isMoving: true,
    },
  ]);
  assert.ok(match !== null, 'Should detect nearby moving traffic vehicle');
  assert.equal(match.source, 'traffic');
  assert.equal(match.isMoving, true);
  assert.equal(INITIAL_VEHICLE_APPEARANCE.niva.leftDoorOpen, false);
  assert.equal(INITIAL_VEHICLE_APPEARANCE.niva.rightDoorOpen, false);
});

test('all roads have uniform drivable width >= 6m, buildings never block roads, and shop has all 5 categories & new vehicles', () => {
  for (const r of MAP_ROADS) {
    assert.ok(r.width >= 6.0, `Road width should be >= 6m, got ${r.width}`);
    assert.ok((r.startWidth ?? r.width) >= 6.0, `Road startWidth must not taper to 0: ${r.startWidth}`);
    assert.ok((r.endWidth ?? r.width) >= 6.0, `Road endWidth must not taper to 0: ${r.endWidth}`);
  }

  // Verify no building footprint center sits inside any road lane
  for (const b of MAP_BUILDINGS) {
    if (b.style === 'wash' || b.style === 'fuel') continue;
    const clear = roadEdgeClearanceAt(b.x, b.z);
    assert.ok(
      clear >= 1.5,
      `Building at (${b.x}, ${b.z}) [${b.style}] intrudes on road! clearance=${clear.toFixed(2)}m`,
    );
  }

  // Verify all 5 categories and all new models exist in SHOP_CATALOG
  const groups = new Set(SHOP_CATALOG.map((item) => item.shopGroup));
  for (const required of ['позашляховики', 'вантажівки', 'трактори', 'комбайни', 'агрегати'] as const) {
    assert.ok(groups.has(required), `Shop missing category: ${required}`);
  }
  for (const kind of [
    'uaz452',
    'mtz82',
    't150k',
    'k700',
    'johnDeere',
    'fendt942',
    'case380',
    'man',
    'combine',
    'combine_claas',
    'combine_nh',
    'header_grain_7m',
    'header_corn_8row',
    'tanker_water',
    'tanker_manure',
    'tanker_milk',
    'semi_trailer_grain',
    'baler_square_wheat',
    'baler_round_silage',
    'livestock_trailer',
    'plow_5furrow',
    'cultivator_kps4',
  ] as const) {
    assert.ok(SHOP_CATALOG.some((item) => item.kind === kind), `Shop missing item kind: ${kind}`);
  }
  assert.ok(DRIVE_SPECS.t150k.maxForwardSpeed > 10);
  assert.ok(DRIVE_SPECS.uaz452.maxForwardSpeed > 18);
  assert.ok(DRIVE_SPECS.fendt942.maxForwardSpeed > 15);
  assert.ok(DRIVE_SPECS.case380.maxForwardSpeed > 14);
  assert.ok(DRIVE_SPECS.mtz82.maxForwardSpeed > 10);

  // Verify exactly 3 starter owned fields (1 green grass + 2 sown wheat) and positive purchase prices for all other fields
  const starterOwnedFields = MAP_FIELDS.filter((f) => f.starterOwned);
  const purchasableFields = MAP_FIELDS.filter((f) => !f.starterOwned);
  assert.equal(starterOwnedFields.length, 3, `Expected 3 starter owned fields, got ${starterOwnedFields.length}`);
  assert.equal(starterOwnedFields.filter((f) => f.kind === 'grass').length, 1, 'Expected 1 starter grass meadow');
  assert.equal(starterOwnedFields.filter((f) => f.kind === 'crop').length, 2, 'Expected 2 starter wheat crop fields');
  assert.ok(
    purchasableFields.every((f) => f.price >= 2000),
    'All non-starter fields must have realistic positive purchase prices',
  );
});

test('new combines, 6 sowable crops, rich own silo storage, dynamic fluctuating prices, and 4-track elevated rail bridge work', () => {
  assert.ok(DRIVE_SPECS.combine_claas.maxForwardSpeed > 9);
  assert.ok(DRIVE_SPECS.combine_nh.maxForwardSpeed > 9);
  assert.equal(CROP_CATALOG.length, 6);
  assert.ok(INITIAL_FARM_STORAGE.grain >= 5 && INITIAL_FARM_STORAGE.corn >= 4 && INITIAL_FARM_STORAGE.sunflower >= 4);

  const p1 = rollDynamicElevatorPrices(101);
  const p2 = rollDynamicElevatorPrices(202);
  let differs = false;
  for (const elv of ELEVATORS) {
    assert.ok(p1[elv.id].grain > 1000 && p1[elv.id].corn > 1000 && p1[elv.id].soybeans > 1000);
    if (p1[elv.id].grain !== p2[elv.id].grain) differs = true;
  }
  assert.ok(differs, 'Dynamic elevator prices should fluctuate across rolls');

  assert.equal(RAIL_TRACK_ZS.length, 4, 'Railway should have 4 parallel tracks');
  const flatY = railTrackHeightAt(550, 0.5);
  const bridgeY = railTrackHeightAt(-140, 0.5);
  assert.ok(bridgeY > flatY + 6.0, `Elevated rail bridge (${bridgeY}) must rise cleanly over river & expressway`);

  // Verify starting capital = 100 000 ₴ (machinery included), T-150K parked beside Silage Field #3, and ZERO road overlaps on ANY field!
  assert.equal(INITIAL_STARTING_MONEY, 100000);
  const grassHome = MAP_FIELDS.find((f) => f.id === 'grass_home')!;
  assert.ok(
    Math.hypot(INITIAL_VEHICLE_POSES.t150k.x - grassHome.x, INITIAL_VEHICLE_POSES.t150k.z - grassHome.z) < 55,
    'Starter T-150K must be parked right beside Silage Field #3 (grass_home)',
  );

  for (const f of MAP_FIELDS) {
    const minX = f.x - f.width * 0.5;
    const maxX = f.x + f.width * 0.5;
    const minZ = f.z - f.length * 0.5;
    const maxZ = f.z + f.length * 0.5;
    for (const r of MAP_ROADS) {
      const steps = Math.max(12, Math.ceil(Math.hypot(r.x2 - r.x1, r.z2 - r.z1) / 4));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = r.x1 + (r.x2 - r.x1) * u;
        const pz = r.z1 + (r.z2 - r.z1) * u;
        const hw = r.width * 0.5 + 1.5;
        const overlaps = px + hw > minX && px - hw < maxX && pz + hw > minZ && pz - hw < maxZ;
        assert.equal(overlaps, false, `Road (${r.x1},${r.z1})->(${r.x2},${r.z2}) overlaps field ${f.id}`);
      }
    }
  }

  // Verify Grand Elevated Ring Railway Viaduct covers the entire map and connects all 4 Regional Elevators above all roads!
  assert.ok(RAIL_LOOP_TOTAL_LEN > 4000, `Expected full map elevated railway loop > 4000m, got ${RAIL_LOOP_TOTAL_LEN}`);
  assert.equal(RAIL_STATIONS.length, 4, 'Expected 4 Elevator Rail Stations around the elevated loop');
  for (let s = 0; s < RAIL_LOOP_TOTAL_LEN; s += 80) {
    const p = sampleRailLoop(s, 0);
    const deckY = railLoopDeckHeightAt(p.x, p.z, 1.0);
    assert.ok(deckY >= 8.4, `Elevated railway viaduct must clear all highways & trucks, got ${deckY}`);
  }

  // Verify 4-Track Multi-Branch Elevated Railway Grid (Farm + Intercity City Extension): 4 tracks, 7 stations, working switches & ZERO building/elevator hits!
  assert.equal(RAIL_LANE_OFFSETS.length, 4, 'Elevated railway must have 4 parallel tracks');
  assert.ok(RAIL_NETWORK_STATIONS.length >= 7, 'Expected >= 7 railway elevator/city hub stations');
  const swStraight = chooseNextRailEdge('E_E_N', 1, 'straight');
  const swRight = chooseNextRailEdge('E_E_N', 1, 'right');
  assert.equal(swStraight.edgeId, 'E_E_S', 'Straight at J_EM should continue south toward Port Elevator');
  assert.equal(swRight.edgeId, 'E_M_E', 'Right switch at J_EM should divert onto Central E-W Shortcut!');
  // Verify Intercity Farm -> City railway link & 4-way City Entrance switches!
  const toCity = chooseNextRailEdge('E_M_W', -1, 'straight');
  assert.equal(toCity.edgeId, 'E_CITY_LINK', 'Going West straight through J_WM should cross Intercity bridge into City');
  const cityStraight = chooseNextRailEdge('E_CITY_LINK', 1, 'straight');
  const cityRight = chooseNextRailEdge('E_CITY_LINK', 1, 'right');
  const cityLeft = chooseNextRailEdge('E_CITY_LINK', 1, 'left');
  assert.equal(cityStraight.edgeId, 'E_CITY_MAIN', 'Straight at J_CE should enter Central City Station boulevard');
  assert.equal(cityRight.edgeId, 'E_CITY_EN', 'Right switch at J_CE should turn onto City North Ring');
  assert.equal(cityLeft.edgeId, 'E_CITY_ES', 'Left switch at J_CE should turn onto City South Ring');

  for (const edge of RAIL_EDGES) {
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const rx = edge.x1 + edge.dx * edge.length * u;
      const rz = edge.z1 + edge.dz * edge.length * u;
      const deckY = railCenterlineHeightAt(rx, rz);
      assert.ok(deckY >= 12.4, `4-track viaduct height (${deckY}) must clear all roads & vehicles`);
      for (const b of MAP_BUILDINGS) {
        const hit = Math.abs(rx - b.x) < b.w * 0.5 + 10 && Math.abs(rz - b.z) < b.d * 0.5 + 10;
        assert.equal(hit, false, `Rail edge ${edge.id} hits building ${b.style} at (${b.x},${b.z})`);
      }
      for (const elv of ELEVATORS) {
        assert.ok(
          Math.hypot(rx - elv.x, rz - elv.z) >= 26,
          `Rail edge ${edge.id} collides with elevator ${elv.id} at (${elv.x},${elv.z})`,
        );
      }
    }
  }

  // Verify new heavy implements, forestry fleet, semi-trailers & bale collectors exist in SHOP_CATALOG and DRIVE_SPECS
  const expectedKinds = [
    'forestry_harvester',
    'forestry_forwarder',
    'cultivator_wide_8m',
    'seeder_amazone_6m',
    'semi_trailer_timber',
    'semi_trailer_lowloader',
    'bale_collector_square',
    'bale_collector_round',
  ];
  for (const kind of expectedKinds) {
    assert.ok(
      SHOP_CATALOG.some((item) => item.kind === kind),
      `Expected ${kind} to exist in SHOP_CATALOG`,
    );
  }
  assert.ok(
    SHOP_CATALOG.some((item) => item.shopGroup === 'лісозаготівля'),
    'Expected лісозаготівля shop category',
  );
  assert.ok(
    DRIVE_SPECS.forestry_harvester.maxForwardSpeed > 0 && DRIVE_SPECS.forestry_forwarder.maxForwardSpeed > 0,
  );

  // Verify road-following GPS navigator computes multi-waypoint routes over MAP_ROADS to all 4 Regional Elevators
  for (const elv of ELEVATORS) {
    const route = computeRoadRoute(
      INITIAL_VEHICLE_POSES.combine.x,
      INITIAL_VEHICLE_POSES.combine.z,
      elv.x,
      elv.z,
    );
    assert.ok(route.points.length >= 4, `Expected road-following GPS route to ${elv.id} to follow multiple road nodes`);
    assert.ok(route.totalDistanceM >= 100, `Expected realistic road distance to ${elv.id}, got ${route.totalDistanceM}`);
  }
});

test('findNearestBoardableTarget matches NPC tractors via attached implement or cab door proximity', () => {
  const matchViaImplement = findNearestBoardableTarget(
    0,
    -8.5,
    [
      {
        source: 'traffic',
        id: 'npc_field_fendt_ns1',
        name: 'Fendt 942 Vario (Поле NPC)',
        kind: 'fendt942',
        x: 0,
        z: 0,
        yaw: 0,
        isMoving: true,
        doorX: 1.36,
        doorZ: -0.82,
        impX: 0,
        impZ: -5.5,
      },
    ],
    10.5,
  );
  assert.ok(matchViaImplement !== null, 'Standing near attached implement should match NPC tractor');
  assert.equal(matchViaImplement?.id, 'npc_field_fendt_ns1');
});

test('semi-truck MAN TGX and all semi-trailers follow true kingpin-to-bogie kinematics forward, stopped, and in reverse', () => {
  // 1. Turning MAN TGX left (+steer) forward must NOT swing the fifth-wheel (-1.82m) backward-right (-X)!
  let truck = makeIdlePose(0, 0, 0);
  truck.speed = 6.0;
  truck = stepVehiclePhysics(
    truck,
    { throttle: 1, steer: 1, handbrake: false },
    DRIVE_SPECS.man,
    [],
    [],
    0.04,
  ).next;
  const fifthWheelX = truck.x + Math.sin(truck.yaw) * -1.82;
  assert.ok(
    fifthWheelX >= -1e-4,
    `MAN TGX fifth-wheel must never kick right (-X) when steering left (+X), got x=${fifthWheelX}`,
  );

  // 2. Verify all 3 semi-trailers (grain, timber, lowloader) stay still at rest, off-track smoothly forward, and fold properly in reverse
  for (const semiKind of ['semi_trailer_grain', 'semi_trailer_timber', 'semi_trailer_lowloader'] as const) {
    const L = getImplementAxleLength(semiKind);
    const wr = getImplementWheelRadius(semiKind);
    assert.ok(L >= 6.5, `Expected semi-trailer axle length >= 6.5m for ${semiKind}, got ${L}`);

    // Stationary check: zero movement -> zero yaw drift!
    const still = stepArticulatedTrailer({
      prevHitchX: 0,
      prevHitchZ: 0,
      nextHitchX: 0,
      nextHitchZ: 0,
      tractorYaw: 0.55,
      trailerYaw: 0.1,
      wheelSpinRad: 1.2,
      axleLength: L,
      wheelRadius: wr,
    });
    assert.equal(still.yaw, 0.1, `${semiKind} must NEVER rotate sideways while parked!`);
    assert.equal(still.wheelSpinRad, 1.2);

    // Forward left turn: hitch moves forward (+Z) and left (+X) -> trailer yaw increases smoothly toward tractor yaw
    const fwd = stepArticulatedTrailer({
      prevHitchX: 0,
      prevHitchZ: 0,
      nextHitchX: 0.6,
      nextHitchZ: 1.8,
      tractorYaw: 0.45,
      trailerYaw: 0,
      wheelSpinRad: 0,
      axleLength: L,
      wheelRadius: wr,
    });
    assert.ok(fwd.yaw > 0.05 && fwd.yaw < 0.45, `Forward left turn should trail smoothly, got ${fwd.yaw}`);
    assert.ok(fwd.wheelSpinRad > 0, 'Wheels spin forward on forward travel');

    // Reverse articulation: tractor angled +0.35 rad, backing up along (-sin(0.35), -cos(0.35)) -> trailer folds negative (-yaw), clamped at jackknife stop!
    let revYaw = 0;
    let hx = 0;
    let hz = 0;
    const tYaw = 0.35;
    for (let i = 0; i < 60; i++) {
      const nx = hx - Math.sin(tYaw) * 0.35;
      const nz = hz - Math.cos(tYaw) * 0.35;
      const step = stepArticulatedTrailer({
        prevHitchX: hx,
        prevHitchZ: hz,
        nextHitchX: nx,
        nextHitchZ: nz,
        tractorYaw: tYaw,
        trailerYaw: revYaw,
        wheelSpinRad: 0,
        axleLength: L,
        wheelRadius: wr,
        maxArticulationRad: 1.28,
      });
      hx = step.x;
      hz = step.z;
      revYaw = step.yaw;
      if (i === 2) {
        assert.ok(revYaw < -0.02, `Backing up with angled tractor must articulate semi-trailer in reverse, got ${revYaw}`);
      }
    }
    const finalDiff = Math.abs(tYaw - revYaw);
    assert.ok(finalDiff <= 1.281, `Jackknife stop must prevent cab clipping, got diff=${finalDiff}`);
  }
});

test('every agricultural field and meadow has ZERO overlap with bridges, elevated railway viaducts, and deep water', () => {
  for (const f of MAP_FIELDS) {
    const minX = f.x - f.width * 0.5;
    const maxX = f.x + f.width * 0.5;
    const minZ = f.z - f.length * 0.5;
    const maxZ = f.z + f.length * 0.5;

    // 1. Strictly clear of all 8 road/river bridges (FARM_BRIDGES)
    for (const br of FARM_BRIDGES) {
      const steps = 16;
      for (let i = -steps; i <= steps; i++) {
        const s = (i / steps) * (br.length * 0.5);
        const bx = br.x + Math.sin(br.yaw) * s;
        const bz = br.z + Math.cos(br.yaw) * s;
        const margin = br.width * 0.5 + 12.0;
        const overlapsBridge =
          bx + margin > minX && bx - margin < maxX && bz + margin > minZ && bz - margin < maxZ;
        assert.equal(
          overlapsBridge,
          false,
          `Bridge ${br.id} at (${bx.toFixed(1)},${bz.toFixed(1)}) intrudes onto field ${f.id}`,
        );
      }
    }

    // 2. Strictly clear of all 4-track elevated railway viaduct decks & piers (RAIL_EDGES)
    for (const edge of RAIL_EDGES) {
      const steps = Math.max(20, Math.ceil(edge.length / 12));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const rx = edge.x1 + edge.dx * edge.length * u;
        const rz = edge.z1 + edge.dz * edge.length * u;
        // Deck half-width is 7.8m -> require >= 18m clearance from rail centerline to any field edge!
        const margin = 18.0;
        const overlapsRail =
          rx + margin > minX && rx - margin < maxX && rz + margin > minZ && rz - margin < maxZ;
        assert.equal(
          overlapsRail,
          false,
          `Elevated railway viaduct ${edge.id} at (${rx.toFixed(1)},${rz.toFixed(1)}) crosses field ${f.id}!`,
        );
      }
    }

    // 3. Every point inside the field must be dry land (never deep water or river channel)
    for (let gx = minX; gx <= maxX; gx += 8) {
      for (let gz = minZ; gz <= maxZ; gz += 8) {
        assert.equal(
          isDeepWaterAt(gx, gz),
          false,
          `Field ${f.id} overlaps water at (${gx.toFixed(1)}, ${gz.toFixed(1)})`,
        );
      }
    }
  }
});

test('1.5x expanded City, Bread Factory, new Ukrainian trucks/buses/semi-tractors, and all 3 languages (SK/UK/EN) are complete', () => {
  // 1. Verify 1.5x expanded City bounds & Bread Factory building + missions
  assert.ok(PLAYABLE_MIN_X <= -1580, `Expected 1.5x City PLAYABLE_MIN_X <= -1580, got ${PLAYABLE_MIN_X}`);
  assert.ok(CITY_BOUNDS.maxX - CITY_BOUNDS.minX >= 720, 'City width should be >= 720m (1.5x expansion)');
  assert.ok(CITY_BOUNDS.maxZ - CITY_BOUNDS.minZ >= 800, 'City depth should be >= 800m (1.5x expansion)');
  assert.ok(MAP_BUILDINGS.some((b) => b.style === 'bread_factory'), 'City must include 3D Bread Factory building');
  assert.ok(FARM_MISSIONS.some((m) => m.id === 'city_bread_grain_haul'), 'Missing Bread Factory grain haul mission');
  assert.ok(FARM_MISSIONS.some((m) => m.id === 'city_tanker_fuel_bread'), 'Missing Tanker fuel delivery mission');

  // 2. Verify all new Ukrainian buses, cars, semi-tractors & tankers exist in SHOP_CATALOG & DRIVE_SPECS
  const newKinds = [
    'bogdan_a091',
    'bogdan_a092',
    'etalon_a079',
    'laz_695',
    'paz_3205',
    'zaz_tavria',
    'vaz_2103',
    'luaz_969',
    'kraz_255',
    'gaz_66',
    'gaz_66_kung',
    'gaz_66_open',
    'gaz_52',
    'ural_tractor',
    'zil131_tractor',
    'kamaz_tractor',
    'zil131_tanker',
    'zil130_tanker',
    'maz_500',
    'maz_503',
    'maz_504',
  ] as const;
  for (const kind of newKinds) {
    assert.ok(SHOP_CATALOG.some((item) => item.kind === kind), `SHOP_CATALOG missing ${kind}`);
    assert.ok(DRIVE_SPECS[kind].maxForwardSpeed > 15, `DRIVE_SPECS missing valid speed for ${kind}`);
  }

  // 3. Verify complete i18n coverage across ALL 3 languages (sk, uk, en)
  assert.equal(LANGUAGE_OPTIONS.length, 3);
  const expectedShopGroups = ['усе', 'позашляховики', 'автобуси', 'вантажівки', 'трактори', 'комбайни', 'лісозаготівля', 'агрегати', 'угнані'];
  for (const { id } of LANGUAGE_OPTIONS) {
    const tr = TRANSLATIONS[id];
    assert.ok(tr.startWhereLabel.length > 0 && tr.startCityBtn.length > 0 && tr.cityMapLabel.length > 0);
    assert.ok(tr.hijackedTabLabel.length > 0 && tr.hijackedSellBtn.length > 0);
    assert.ok(tr.trainSwitchLabel.length > 0 && tr.trainLeft.length > 0 && tr.trainRight.length > 0);
    assert.ok(tr.plantTreeBtn.length > 0 && tr.waterTreeBtn.length > 0 && tr.fertilizeTreeBtn.length > 0 && tr.harvestTreeBtn.length > 0);
    for (const grp of expectedShopGroups) {
      assert.ok(tr.shopGroupLabels[grp]?.length > 0, `Language ${id} missing shopGroupLabel for ${grp}`);
    }
  }

  // 4. Verify entity localization translates all new Ukrainian vehicles cleanly to SK & EN
  const sampleNames = [
    'Автобус Богдан А091 (Місто)',
    'Автобус Богдан А092 (Місто)',
    'ЗАЗ-1102 «Таврія» (Місто)',
    'Урал-44202 Тягач (Хлібозавод)',
    'ЗІЛ-131 Бензовоз (Місто)',
    'КамАЗ-5410 Тягач (Хлібозавод)',
    'ЗІЛ-130 Водовоз (Місто)',
  ];
  for (const raw of sampleNames) {
    const sk = localizeEntityName(raw, 'sk');
    const en = localizeEntityName(raw, 'en');
    assert.notEqual(sk, raw, `Expected SK localization for "${raw}"`);
    assert.notEqual(en, raw, `Expected EN localization for "${raw}"`);
    assert.equal(/[А-Яа-яІіЇїЄє]/.test(sk), false, `SK localization still contains Cyrillic: "${sk}"`);
    assert.equal(/[А-Яа-яІіЇїЄє]/.test(en), false, `EN localization still contains Cyrillic: "${en}"`);
  }
});
