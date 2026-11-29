import * as THREE from 'three';
import type { CargoType } from '../game/types';
import { createDetailedWheel } from './wheelAndBadgeUtils';

export interface SemiTrailerRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  bedPivot: THREE.Group;
  tailgatePivot: THREE.Group;
  landingLegsGroup: THREE.Group;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  setCargo: (cargo: CargoType, fillPct?: number) => void;
  setDumpProgress: (progress: number) => void;
  setHitched: (hitched: boolean) => void;
  dispose: () => void;
}

// Semi-trailer uses shared makeCrispBadgeMaterial & createDetailedWheel from wheelAndBadgeUtils.

/**
 * 3-Axle European Grain Tipper Semi-Trailer ("Напівпричіп-зерновоз Wielton").
 * Root origin (0, 0, 0) sits directly under the front kingpin at ground level
 * so coupling to MAN TGX's fifth-wheel (y = 1.16) aligns with zero clipping.
 */
export function buildSemiTrailerGrain(paintHex = '#e2e6ec'): SemiTrailerRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };

  const root = new THREE.Group();
  root.name = 'SemiTrailer_Wielton_Grain';

  const bodyPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.34,
      metalness: 0.28,
      clearcoat: 0.45,
    }),
  );
  const chassisMat = track(
    new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.56, metalness: 0.62 }),
  );
  const aluminum = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.78 }),
  );
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.95 }));
  const rimSilver = track(
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.3, metalness: 0.55 }),
  );
  const tarpMat = track(new THREE.MeshStandardMaterial({ color: 0x2b5075, roughness: 0.78 }));
  const tailRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    }),
  );
  const amber = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    }),
  );
  const chrome = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.16, metalness: 0.92 }),
  );

  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const wheels: THREE.Group[] = [];
  const wheelR = 0.51;
  const axleZs = [-5.45, -6.65, -7.85];

  // 1. HEAVY STEEL GOOSENECK CHASSIS RAILS (spanning from kingpin +1.05 back to rear bumper -8.65)
  for (const sx of [-0.52, 0.52]) {
    add(root, track(new THREE.BoxGeometry(0.14, 0.24, 9.65)), chassisMat, sx, 1.34, -3.75);
  }
  // Crossmembers + Kingpin skid plate & steel kingpin pin engaging tractor fifth-wheel cleanly with zero floor clipping!
  for (const cz of [0.8, 0.0, -1.6, -3.4, -5.0, -6.6, -8.3]) {
    add(root, track(new THREE.BoxGeometry(1.22, 0.14, 0.14)), chassisMat, 0, 1.34, cz);
  }
  add(root, track(new THREE.BoxGeometry(1.18, 0.08, 1.35)), chassisMat, 0, 1.24, 0.12);
  add(root, track(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12)), chrome, 0, 1.15, 0);

  // 2. RETRACTABLE LANDING GEAR LEGS (at z = -2.1)
  const landingLegsGroup = new THREE.Group();
  landingLegsGroup.position.set(0, 0, -2.15);
  root.add(landingLegsGroup);
  for (const side of [-1, 1]) {
    add(landingLegsGroup, track(new THREE.BoxGeometry(0.14, 0.92, 0.14)), chassisMat, side * 0.64, 0.54, 0);
    add(landingLegsGroup, track(new THREE.BoxGeometry(0.26, 0.06, 0.34)), chassisMat, side * 0.64, 0.04, 0);
  }
  add(landingLegsGroup, track(new THREE.BoxGeometry(1.28, 0.08, 0.08)), chassisMat, 0, 0.62, 0);

  // 3. SIDE ALUMINUM UNDERRUN GUARDS, TOOLBOX & SPARE WHEEL CARRIER
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.06, 0.11, 3.05)), aluminum, side * 1.12, 0.72, -3.45);
    add(root, track(new THREE.BoxGeometry(0.06, 0.11, 3.05)), aluminum, side * 1.12, 0.48, -3.45);
    // Side amber marker LEDs
    for (const mz of [-0.6, -3.2, -6.2]) {
      add(root, track(new THREE.BoxGeometry(0.04, 0.06, 0.14)), amber, side * 1.16, 1.24, mz);
    }
    // 3-axle mudguards & rear rubber mudflaps
    add(root, track(new THREE.BoxGeometry(0.52, 0.06, 3.72)), chassisMat, side * 0.96, 1.09, -6.65);
    add(root, track(new THREE.BoxGeometry(0.50, 0.48, 0.04)), rubber, side * 0.96, 0.56, -8.52);
  }
  // Rear steel underrun bumper + Euro taillight cluster
  add(root, track(new THREE.BoxGeometry(2.36, 0.16, 0.14)), aluminum, 0, 0.58, -8.62);
  add(root, track(new THREE.BoxGeometry(2.32, 0.18, 0.12)), chassisMat, 0, 1.04, -8.58);
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.46, 0.14, 0.08)), chassisMat, side * 0.84, 1.04, -8.65);
    add(root, track(new THREE.BoxGeometry(0.24, 0.10, 0.04)), tailRed, side * 0.76, 1.04, -8.70);
    add(root, track(new THREE.BoxGeometry(0.14, 0.10, 0.04)), amber, side * 0.96, 1.04, -8.70);
  }

  // 4. THREE HEAVY REAR AXLES & 6 DETAILED LUGGED + BOLTED EURO WHEELS
  for (const az of axleZs) {
    add(root, track(new THREE.CylinderGeometry(0.08, 0.08, 2.04, 10)).rotateZ(Math.PI / 2), chassisMat, 0, wheelR, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wheelR,
        width: 0.38,
        side,
        style: 'truck',
        rimMat: rimSilver,
        tireMat: rubber,
        lugMat,
        hubMat: chassisMat,
        boltMat: chrome,
        lugCount: 20,
        boltCount: 10,
      });
      wg.position.set(side * 0.98, wheelR, az);
      root.add(wg);
      wheels.push(wg);
    }
  }

  // 5. REAR-TIPPING HIGH-VOLUME RIBBED ALUMINUM GRAIN BODY (pivots at rear hinge z = -8.35, sits cleanly above all tractor saddles!)
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 1.52, -8.35);
  root.add(bedPivot);

  // Body spans local z = +9.45 (front bulkhead at world z = +1.10) to z = -0.15 (rear gate at world z = -8.50)
  const bedLen = 9.6;
  const bedCenterZ = 4.65;
  const bedW = 2.42;
  const wallH = 1.98;

  // Floor & front hydraulic hoist ram cylinder
  add(bedPivot, track(new THREE.BoxGeometry(bedW, 0.12, bedLen)), aluminum, 0, 0.06, bedCenterZ);
  add(bedPivot, track(new THREE.CylinderGeometry(0.13, 0.15, 2.15, 12)), chrome, 0, 1.12, 9.35);
  // Front sloped bulkhead + operator inspection balcony ladder
  add(bedPivot, track(new THREE.BoxGeometry(bedW, wallH, 0.12)), bodyPaintMat, 0, wallH * 0.5 + 0.08, 9.40);
  add(bedPivot, track(new THREE.BoxGeometry(1.72, 0.06, 0.34)), aluminum, 0, 1.48, 9.62);
  // Left & Right ribbed grain walls + Wielton side decals
  for (const side of [-1, 1]) {
    add(bedPivot, track(new THREE.BoxGeometry(0.10, wallH, bedLen)), bodyPaintMat, side * (bedW * 0.5 - 0.05), wallH * 0.5 + 0.08, bedCenterZ);
    // Vertical structural ribs along outer sides
    for (let r = 0; r <= 9; r++) {
      const rz = 0.25 + r * 0.98;
      add(bedPivot, track(new THREE.BoxGeometry(0.04, wallH - 0.1, 0.09)), aluminum, side * (bedW * 0.5 + 0.01), wallH * 0.5 + 0.08, rz);
    }
    // Top rail bar
    add(bedPivot, track(new THREE.BoxGeometry(0.12, 0.10, bedLen + 0.04)), aluminum, side * (bedW * 0.5 - 0.02), wallH + 0.12, bedCenterZ);
  }
  // Rolled-up blue tarp along left top edge + 4 cross-bows
  add(bedPivot, track(new THREE.CylinderGeometry(0.11, 0.11, bedLen, 10)).rotateX(Math.PI / 2), tarpMat, 1.14, wallH + 0.22, bedCenterZ);
  for (const bz of [1.4, 3.8, 6.2, 8.4]) {
    add(bedPivot, track(new THREE.BoxGeometry(bedW - 0.14, 0.04, 0.05)), aluminum, 0, wallH + 0.16, bz);
  }

  // Rear top-hinged Grain Tailgate (swings open during dumping!)
  const tailgatePivot = new THREE.Group();
  tailgatePivot.position.set(0, wallH + 0.08, -0.12);
  bedPivot.add(tailgatePivot);
  add(tailgatePivot, track(new THREE.BoxGeometry(bedW - 0.06, wallH, 0.10)), bodyPaintMat, 0, -wallH * 0.5, 0);
  // Grain chute grain-hatch window on tailgate
  add(tailgatePivot, track(new THREE.BoxGeometry(0.56, 0.42, 0.05)), chassisMat, 0, -wallH + 0.36, -0.06);

  // 6. REALISTIC CROWNED GRAIN / CROP MOUND & STACKED BALES INSIDE SEMI-TRAILER!
  // Base sits on bed floor (y = 0.12) and rises up to y = 2.18m (peaking visibly above the 2.06m side walls!)
  const bulkMat = track(new THREE.MeshStandardMaterial({ color: 0xe5b949, roughness: 0.88 }));
  const hayMat = track(new THREE.MeshStandardMaterial({ color: 0xd6b15e, roughness: 0.95 }));

  const bulkCargoGroup = new THREE.Group();
  bulkCargoGroup.position.set(0, 0.12, 0);
  bedPivot.add(bulkCargoGroup);

  const fillBoxH = 1.86;
  add(bulkCargoGroup, track(new THREE.BoxGeometry(bedW - 0.22, fillBoxH, bedLen - 0.28)), bulkMat, 0, fillBoxH * 0.5, bedCenterZ);
  // Crowned heaped 3D grain ridge peeking above the top trailer rims so a loaded grain semi-truck looks unmistakably full!
  const crownGeo = track(new THREE.CylinderGeometry(0.88, 1.12, bedLen - 0.48, 7));
  crownGeo.rotateX(Math.PI / 2);
  crownGeo.scale(1.0, 0.32, 1.0);
  add(bulkCargoGroup, crownGeo, bulkMat, 0, fillBoxH + 0.02, bedCenterZ);
  const moundConeGeo = track(new THREE.ConeGeometry(1.04, 0.34, 14));
  for (const mz of [1.8, 4.65, 7.5]) {
    add(bulkCargoGroup, moundConeGeo, bulkMat, 0, fillBoxH + 0.16, mz);
  }

  const hayGroup = new THREE.Group();
  bedPivot.add(hayGroup);
  const baleGeo = track(new THREE.CylinderGeometry(0.58, 0.58, 1.06, 14));
  baleGeo.rotateZ(Math.PI / 2);
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < 6; i++) {
      for (const side of [-0.55, 0.55]) {
        add(hayGroup, baleGeo, hayMat, side, 0.72 + layer * 1.06, 0.95 + i * 1.48);
      }
    }
  }

  const bulkColors: Partial<Record<CargoType, number>> = {
    grain: 0xe5b949,
    corn: 0xf59e0b,
    barley: 0xdfc16d,
    rapeseed: 0x2f3324,
    soybeans: 0xd4b475,
    sunflower: 0x26252b,
  };

  const setCargo = (cargo: CargoType, fillPct = 100) => {
    const f = Math.max(0.18, Math.min(1, fillPct / 100));
    const isBales = cargo === 'hay' || cargo === 'silage' || cargo === 'straw_bales';
    const bulkHex = bulkColors[cargo];
    if (bulkHex !== undefined) {
      bulkMat.color.setHex(bulkHex);
      bulkCargoGroup.visible = true;
      bulkCargoGroup.scale.y = f;
    } else {
      bulkCargoGroup.visible = false;
    }
    hayGroup.visible = isBales;
  };
  setCargo('none');

  const setDumpProgress = (progress: number) => {
    const p = Math.max(0, Math.min(1, progress));
    // Tip bed backward up to 34 degrees around rear hinge (-X rotates +Z front upward!)
    bedPivot.rotation.x = -p * 0.56;
    tailgatePivot.rotation.x = p * 0.65;
  };

  const setHitched = (hitched: boolean) => {
    // Retract landing gear legs cleanly when hitched to MAN TGX!
    landingLegsGroup.position.y = hitched ? 0.36 : 0;
  };
  setHitched(false);

  return {
    root,
    wheels,
    bedPivot,
    tailgatePivot,
    landingLegsGroup,
    bodyPaintMat,
    setCargo,
    setDumpProgress,
    setHitched,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}
