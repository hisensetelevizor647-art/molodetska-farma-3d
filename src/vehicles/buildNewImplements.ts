import * as THREE from 'three';
import type { CargoType } from '../game/types';
import { createDetailedWheel } from './wheelAndBadgeUtils';

export interface BalerRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  pickupGroup: THREE.Group;
  tailgatePivot?: THREE.Group;
  wrapperArm?: THREE.Group;
  setDropProgress: (progress: number) => void;
  setDumpProgress: (progress: number) => void;
  setCargo: (cargo: CargoType) => void;
  setPickupSpin: (rad: number) => void;
  dispose: () => void;
}

export interface LivestockTrailerRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  rampPivot: THREE.Group;
  setCargo: (cargo: CargoType) => void;
  setDumpProgress: (progress: number) => void;
  dispose: () => void;
}

// New implements use shared makeCrispBadgeMaterial & createDetailedWheel from wheelAndBadgeUtils.

/**
 * 1. CLAAS QUADRANT — Rectangular Straw / Wheat Baler ("Тюкувач пшениці прямокутний").
 * Hitch eye at (0, 0.42, 0), extends backward along -Z.
 */
export function buildSquareWheatBaler(paintHex = '#74b82c'): BalerRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };

  const root = new THREE.Group();
  root.name = 'Baler_Claas_Quadrant_Wheat';

  const effectiveHex = paintHex.toLowerCase() === '#3d523a' ? '#6db32b' : paintHex;
  const bodyGreen = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(effectiveHex),
      roughness: 0.34,
      metalness: 0.2,
      clearcoat: 0.55,
    }),
  );
  const claasWhite = track(new THREE.MeshStandardMaterial({ color: 0xedeff2, roughness: 0.38 }));
  const claasRed = track(new THREE.MeshStandardMaterial({ color: 0xcf261e, roughness: 0.38 }));
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.52, metalness: 0.65 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));
  const strawMat = track(new THREE.MeshStandardMaterial({ color: 0xdcb14a, roughness: 0.94 }));
  const twineMat = track(new THREE.MeshStandardMaterial({ color: 0x7c4a1d, roughness: 0.9 }));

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
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Hitch eye, drawbar tongue & yellow PTO driveshaft
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.16, 0.14, 1.45)), darkSteel, 0, 0.52, -0.72, -0.1, 0, 0);
  add(root, track(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 10)).rotateX(Math.PI / 2), claasRed, 0, 0.72, -0.68);
  // Flywheel housing at front of main chamber
  add(root, track(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 18)).rotateX(Math.PI / 2), darkSteel, 0, 1.24, -1.42);

  // Main long rectangular baling chamber (Claas green top, crisp white side doors, red trim!)
  add(root, track(new THREE.BoxGeometry(1.96, 1.42, 3.25)), bodyGreen, 0, 1.56, -3.10);
  add(root, track(new THREE.BoxGeometry(2.02, 0.78, 2.85)), claasWhite, 0, 1.46, -3.12);
  add(root, track(new THREE.BoxGeometry(1.88, 0.16, 3.15)), claasRed, 0, 2.30, -3.10);
  for (const side of [-1, 1]) {
    // Mudguard over tandem wheels
    add(root, track(new THREE.BoxGeometry(0.44, 0.08, 1.98)), darkSteel, side * 1.10, 1.02, -3.45);
  }

  const wheels: THREE.Group[] = [];

  // Front Wide Rotating Straw Pickup Reel (lowers onto wheat stubble with [V]!)
  const pickupGroup = new THREE.Group();
  pickupGroup.position.set(0, 0.52, -1.78);
  root.add(pickupGroup);
  add(pickupGroup, track(new THREE.BoxGeometry(2.42, 0.36, 0.48)), darkSteel, 0, 0.08, 0);
  const pickupDrum = new THREE.Group();
  pickupGroup.add(pickupDrum);
  add(pickupDrum, track(new THREE.CylinderGeometry(0.18, 0.18, 2.28, 12)).rotateZ(Math.PI / 2), claasRed);
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    add(
      pickupDrum,
      track(new THREE.BoxGeometry(2.22, 0.03, 0.09)),
      claasWhite,
      0,
      Math.cos(a) * 0.21,
      Math.sin(a) * 0.21,
    );
  }
  // Detailed treaded + bolted gauge wheels on both ends of pickup!
  for (const side of [-1, 1] as const) {
    const gw = createDetailedWheel(track, {
      radius: 0.25,
      width: 0.16,
      side,
      style: 'implement',
      rimMat: claasRed,
      tireMat: rubber,
      lugMat,
      hubMat: darkSteel,
      boltMat: claasWhite,
      lugCount: 12,
      boltCount: 6,
    });
    gw.position.set(side * 1.32, -0.06, 0.18);
    pickupGroup.add(gw);
    wheels.push(gw);
  }

  // Rear Roller Bale Chute + Emerging Rectangular Golden Wheat Straw Bale!
  add(root, track(new THREE.BoxGeometry(1.36, 0.10, 1.35)), darkSteel, 0, 0.96, -5.22, 0.22, 0, 0);
  for (const rz of [-4.85, -5.25, -5.65]) {
    add(root, track(new THREE.CylinderGeometry(0.055, 0.055, 1.32, 10)).rotateZ(Math.PI / 2), claasWhite, 0, 0.96 + (rz + 4.85) * 0.22, rz);
  }
  const baleGroup = new THREE.Group();
  baleGroup.visible = false;
  baleGroup.position.set(0, 1.24, -5.05);
  baleGroup.rotation.x = 0.22;
  root.add(baleGroup);
  add(baleGroup, track(new THREE.BoxGeometry(1.18, 0.72, 1.48)), strawMat);
  for (const tx of [-0.36, 0.0, 0.36]) {
    add(baleGroup, track(new THREE.BoxGeometry(0.025, 0.74, 1.50)), twineMat, tx, 0, 0);
  }

  // Tandem 4-Wheel Detailed Treaded + Bolted Flotation Undercarriage
  const wr = 0.46;
  for (const az of [-2.95, -3.95]) {
    add(root, track(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 10)).rotateZ(Math.PI / 2), darkSteel, 0, wr, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wr,
        width: 0.36,
        side,
        style: 'implement',
        rimMat: claasRed,
        tireMat: rubber,
        lugMat,
        hubMat: darkSteel,
        boltMat: claasWhite,
        lugCount: 16,
        boltCount: 8,
      });
      wg.position.set(side * 1.10, wr, az);
      root.add(wg);
      wheels.push(wg);
    }
  }

  const setDropProgress = (p: number) => {
    const c = Math.max(0, Math.min(1, p));
    pickupGroup.position.y = 0.54 - c * 0.24;
  };
  const setDumpProgress = () => {};
  const setCargo = (cargo: CargoType) => {
    baleGroup.visible = cargo === 'straw_bales' || cargo === 'hay';
  };
  const setPickupSpin = (rad: number) => {
    pickupDrum.rotation.x = rad;
  };

  return {
    root,
    wheels,
    pickupGroup,
    setDropProgress,
    setDumpProgress,
    setCargo,
    setPickupSpin,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 2. KRONE COMPRIMA — Round Silage / Grass Baler + Wrapper ("Тюкувач силосу рулонний").
 * Hitch eye at (0, 0.42, 0), extends backward along -Z.
 */
export function buildRoundSilageBaler(paintHex = '#d1932c'): BalerRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };

  const root = new THREE.Group();
  root.name = 'Baler_Krone_Comprima_Silage';

  const kroneGreen = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1d6c37,
      roughness: 0.34,
      metalness: 0.22,
      clearcoat: 0.55,
    }),
  );
  const effectiveYellow = paintHex.toLowerCase() === '#d1932c' ? '#ebd483' : paintHex;
  const kroneCream = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(effectiveYellow),
      roughness: 0.36,
      metalness: 0.16,
      clearcoat: 0.45,
    }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.54, metalness: 0.65 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));
  const silageWrapMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xe8f5e9, roughness: 0.28, clearcoat: 0.7 }),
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
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Drawbar hitch & chassis
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.18, 0.14, 1.55)), darkSteel, 0, 0.52, -0.76, -0.08, 0, 0);
  add(root, track(new THREE.BoxGeometry(1.72, 0.16, 3.45)), darkSteel, 0, 0.78, -2.95);

  // Front Wide Grass Pickup Reel
  const pickupGroup = new THREE.Group();
  pickupGroup.position.set(0, 0.50, -1.68);
  root.add(pickupGroup);
  add(pickupGroup, track(new THREE.BoxGeometry(2.38, 0.34, 0.44)), darkSteel, 0, 0.08, 0);
  const pickupDrum = new THREE.Group();
  pickupGroup.add(pickupDrum);
  add(pickupDrum, track(new THREE.CylinderGeometry(0.17, 0.17, 2.24, 12)).rotateZ(Math.PI / 2), kroneGreen);
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    add(pickupDrum, track(new THREE.BoxGeometry(2.18, 0.03, 0.08)), kroneCream, 0, Math.cos(a) * 0.2, Math.sin(a) * 0.2);
  }

  const wheels: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const gw = createDetailedWheel(track, {
      radius: 0.24,
      width: 0.16,
      side,
      style: 'implement',
      rimMat: kroneCream,
      tireMat: rubber,
      lugMat,
      hubMat: darkSteel,
      boltMat: kroneCream,
      lugCount: 12,
      boltCount: 6,
    });
    gw.position.set(side * 1.28, -0.06, 0.16);
    pickupGroup.add(gw);
    wheels.push(gw);
  }

  // Front Round Chamber Half (Green + Cream-Yellow Rounded Body!)
  const chamberCyl = track(new THREE.CylinderGeometry(1.06, 1.06, 1.96, 22)).rotateZ(Math.PI / 2);
  add(root, chamberCyl, kroneGreen, 0, 1.72, -2.68);
  add(root, track(new THREE.BoxGeometry(2.04, 1.08, 1.25)), kroneCream, 0, 1.62, -2.25);

  // Rear Hinged Tailgate + Silage Film Wrapper Table with Wrapped Round Silage Bale!
  const tailgatePivot = new THREE.Group();
  tailgatePivot.position.set(0, 2.68, -2.85);
  root.add(tailgatePivot);
  add(tailgatePivot, track(new THREE.BoxGeometry(1.94, 1.48, 0.82)), kroneCream, 0, -0.82, -0.58);

  // Rear Integrated Silage Wrapper Cradle & Rotating Film Arm
  add(root, track(new THREE.BoxGeometry(1.56, 0.14, 1.45)), darkSteel, 0, 0.88, -4.45);
  const wrappedBale = add(
    root,
    track(new THREE.CylinderGeometry(0.66, 0.66, 1.24, 20)).rotateZ(Math.PI / 2),
    silageWrapMat,
    0,
    1.56,
    -4.45,
  );
  wrappedBale.visible = false;
  const wrapperArm = new THREE.Group();
  wrapperArm.position.set(0, 1.56, -4.45);
  root.add(wrapperArm);
  add(wrapperArm, track(new THREE.BoxGeometry(0.08, 1.48, 0.08)), kroneGreen, 0.82, 0.05, 0);
  add(wrapperArm, track(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 10)), silageWrapMat, 0.82, 0.18, 0.14);

  // Heavy Detailed Treaded + Bolted Flotation Wheels
  const wr = 0.54;
  add(root, track(new THREE.CylinderGeometry(0.08, 0.08, 2.28, 10)).rotateZ(Math.PI / 2), darkSteel, 0, wr, -2.92);
  for (const side of [-1, 1] as const) {
    const wg = createDetailedWheel(track, {
      radius: wr,
      width: 0.42,
      side,
      style: 'agri',
      rimMat: kroneCream,
      tireMat: rubber,
      lugMat,
      hubMat: darkSteel,
      boltMat: darkSteel,
      lugCount: 16,
      boltCount: 8,
    });
    wg.position.set(side * 1.18, wr, -2.92);
    root.add(wg);
    wheels.push(wg);
  }

  const setDropProgress = (p: number) => {
    const c = Math.max(0, Math.min(1, p));
    pickupGroup.position.y = 0.52 - c * 0.22;
  };
  const setDumpProgress = (p: number) => {
    const c = Math.max(0, Math.min(1, p));
    tailgatePivot.rotation.x = c * 0.72;
  };
  const setCargo = (cargo: CargoType) => {
    wrappedBale.visible = cargo === 'silage' || cargo === 'hay';
  };
  const setPickupSpin = (rad: number) => {
    pickupDrum.rotation.x = rad;
    wrapperArm.rotation.y = rad * 0.55;
  };

  return {
    root,
    wheels,
    pickupGroup,
    tailgatePivot,
    wrapperArm,
    setDropProgress,
    setDumpProgress,
    setCargo,
    setPickupSpin,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 3. FLIEGL LIVESTOCK TRANSPORT TRAILER ("Скотовоз-причіп для перевезення тварин").
 * Hitch eye at (0, 0.42, 0), extends backward along -Z, rear drop-down loading ramp [X],
 * and live visible 3D cows / sheep / pigs inside when loaded!
 */
export function buildLivestockTrailer(paintHex = '#e4e7ec'): LivestockTrailerRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };

  const root = new THREE.Group();
  root.name = 'Trailer_Fliegl_Livestock';

  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.34,
      metalness: 0.32,
      clearcoat: 0.4,
    }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.54, metalness: 0.65 }));
  const aluminum = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.78 }));
  const woodFloor = track(new THREE.MeshStandardMaterial({ color: 0x7c5834, roughness: 0.9 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));
  const tailRed = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.4 }));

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
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Drawbar A-frame hitch & steel frame
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.10, 0.12, 1.55)), darkSteel, side * 0.24, 0.56, -0.72, 0, side * 0.26, 0);
    add(root, track(new THREE.BoxGeometry(0.12, 0.18, 4.35)), darkSteel, side * 0.82, 0.68, -3.55);
  }
  // Wooden anti-slip floor deck
  add(root, track(new THREE.BoxGeometry(2.14, 0.12, 4.35)), woodFloor, 0, 0.82, -3.55);

  // Livestock Box Walls: solid lower panel + open horizontal ventilation slats so animals inside are clearly visible!
  add(root, track(new THREE.BoxGeometry(2.18, 1.98, 0.10)), bodyMat, 0, 1.84, -1.42); // front bulkhead
  for (const side of [-1, 1]) {
    // Solid lower wall
    add(root, track(new THREE.BoxGeometry(0.09, 1.05, 4.32)), bodyMat, side * 1.08, 1.38, -3.55);
    // Vertical steel cage posts
    for (const pz of [-1.46, -2.50, -3.55, -4.60, -5.66]) {
      add(root, track(new THREE.BoxGeometry(0.09, 1.98, 0.09)), aluminum, side * 1.08, 1.84, pz);
    }
    // Upper horizontal ventilation bars (leaves clear sightlines to the cows/sheep/pigs inside!)
    for (const sy of [2.15, 2.48, 2.78]) {
      add(root, track(new THREE.BoxGeometry(0.06, 0.09, 4.28)), aluminum, side * 1.08, sy, -3.55);
    }
    // Rear taillights
    add(root, track(new THREE.BoxGeometry(0.24, 0.12, 0.06)), tailRed, side * 0.86, 0.76, -5.74);
  }
  // Curved protective roof
  add(root, track(new THREE.BoxGeometry(2.26, 0.12, 4.44)), aluminum, 0, 2.86, -3.55);

  // Rear Drop-Down Loading Ramp (hinged at bottom floor z = -5.70, folds down onto ground with [X]!)
  const rampPivot = new THREE.Group();
  rampPivot.position.set(0, 0.84, -5.70);
  root.add(rampPivot);
  add(rampPivot, track(new THREE.BoxGeometry(2.06, 1.82, 0.10)), bodyMat, 0, 0.91, 0);
  // Anti-slip wooden cleats on inside of ramp + side safety rails
  for (let c = 0; c < 6; c++) {
    add(rampPivot, track(new THREE.BoxGeometry(1.88, 0.05, 0.06)), woodFloor, 0, 0.22 + c * 0.28, 0.06);
  }

  // 2 Rear Axles (4 detailed treaded + bolted wheels)
  const wheels: THREE.Group[] = [];
  const wr = 0.42;
  for (const az of [-3.15, -4.15]) {
    add(root, track(new THREE.CylinderGeometry(0.06, 0.06, 2.12, 10)).rotateZ(Math.PI / 2), darkSteel, 0, wr, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wr,
        width: 0.28,
        side,
        style: 'truck',
        rimMat: aluminum,
        tireMat: rubber,
        lugMat,
        hubMat: darkSteel,
        boltMat: aluminum,
        lugCount: 18,
        boltCount: 8,
      });
      wg.position.set(side * 1.06, wr, az);
      root.add(wg);
      wheels.push(wg);
    }
  }

  // Visible 3D Livestock Silhouettes Inside Trailer (Cows / Sheep / Pigs)
  const cowWhite = track(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.85 }));
  const cowSpot = track(new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.88 }));
  const sheepWool = track(new THREE.MeshStandardMaterial({ color: 0xf1f0e8, roughness: 0.95 }));
  const pigPink = track(new THREE.MeshStandardMaterial({ color: 0xf0a6b2, roughness: 0.78 }));

  const cowsGroup = new THREE.Group();
  for (const cz of [-2.45, -4.35]) {
    add(cowsGroup, track(new THREE.BoxGeometry(0.74, 0.74, 1.48)), cowWhite, 0, 1.68, cz);
    add(cowsGroup, track(new THREE.BoxGeometry(0.77, 0.34, 0.44)), cowSpot, 0, 1.74, cz + 0.2);
    add(cowsGroup, track(new THREE.BoxGeometry(0.38, 0.38, 0.46)), cowWhite, 0, 1.98, cz + 0.82);
  }
  root.add(cowsGroup);

  const sheepGroup = new THREE.Group();
  for (const [sx, sz] of [
    [-0.45, -2.3],
    [0.45, -2.6],
    [-0.42, -3.7],
    [0.45, -4.1],
    [0, -4.8],
  ]) {
    add(sheepGroup, track(new THREE.IcosahedronGeometry(0.38, 1)), sheepWool, sx, 1.44, sz);
    add(sheepGroup, track(new THREE.BoxGeometry(0.22, 0.22, 0.28)), cowSpot, sx, 1.56, sz + 0.36);
  }
  root.add(sheepGroup);

  const pigsGroup = new THREE.Group();
  for (const [px, pz] of [
    [-0.44, -2.4],
    [0.44, -2.7],
    [-0.42, -3.8],
    [0.44, -4.2],
  ]) {
    add(pigsGroup, track(new THREE.BoxGeometry(0.46, 0.42, 0.86)), pigPink, px, 1.32, pz);
    add(pigsGroup, track(new THREE.BoxGeometry(0.32, 0.30, 0.30)), pigPink, px, 1.38, pz + 0.50);
  }
  root.add(pigsGroup);

  const setCargo = (cargo: CargoType) => {
    cowsGroup.visible = cargo === 'livestock_cows';
    sheepGroup.visible = cargo === 'livestock_sheep';
    pigsGroup.visible = cargo === 'livestock_pigs';
  };
  setCargo('none');

  const setDumpProgress = (p: number) => {
    const c = Math.max(0, Math.min(1, p));
    // Swing rear ramp smoothly down toward ground (-1.92 rad)
    rampPivot.rotation.x = -c * 1.92;
  };

  return {
    root,
    wheels,
    rampPivot,
    setCargo,
    setDumpProgress,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}


export interface CombineHeaderRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  reelGroup: THREE.Group;
  setDropProgress: (progress: number) => void;
  setSpin: (rad: number) => void;
  dispose: () => void;
}

export interface TankerTrailerRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  setCargo: (cargo: CargoType) => void;
  setDumpProgress: (progress: number) => void;
  dispose: () => void;
}

/**
 * 4. SEPARATE COMBINE HEADERS:
 * - header_grain_7m: 7.5m Grain Draper Header (Wheat/Barley/Rapeseed/Soybeans)
 * - header_corn_8row: 8-Row Corn & Sunflower Pointed Header
 * Rear feeder coupler sits at (0, 0, 0) so mounting on front of Combine aligns cleanly!
 */
export function buildCombineHeader(
  kind: 'header_grain_7m' | 'header_corn_8row',
  paintHex?: string,
): CombineHeaderRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };

  const root = new THREE.Group();
  root.name = kind === 'header_grain_7m' ? 'Header_Grain_7_5m' : 'Header_Corn_8Row';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const defaultHex = kind === 'header_grain_7m' ? '#2c7e30' : '#eab308';
  const mainMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex || defaultHex),
      roughness: 0.34,
      metalness: 0.24,
      clearcoat: 0.5,
    }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.7 }));
  const accentYellow = track(new THREE.MeshStandardMaterial({ color: 0xf4c41c, roughness: 0.38 }));
  const redAccent = track(new THREE.MeshStandardMaterial({ color: 0xd1261e, roughness: 0.38 }));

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
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const reelGroup = new THREE.Group();

  if (kind === 'header_grain_7m') {
    const headerW = 7.4;
    add(bodyGroup, track(new THREE.BoxGeometry(headerW, 0.14, 1.18)), darkSteel, 0, 0.32, 0.56);
    add(bodyGroup, track(new THREE.BoxGeometry(headerW, 0.78, 0.16)), mainMat, 0, 0.72, 0.04);
    add(bodyGroup, track(new THREE.BoxGeometry(1.42, 0.78, 0.24)), darkSteel, 0, 0.72, -0.06); // feeder mount
    add(
      bodyGroup,
      track(new THREE.CylinderGeometry(0.24, 0.24, headerW - 0.24, 14)).rotateZ(Math.PI / 2),
      accentYellow,
      0,
      0.66,
      0.42,
    );
    for (const side of [-1, 1]) {
      add(bodyGroup, track(new THREE.BoxGeometry(0.16, 0.80, 1.30)), mainMat, side * (headerW * 0.5), 0.72, 0.58);
      add(bodyGroup, track(new THREE.ConeGeometry(0.13, 0.96, 6)).rotateX(Math.PI / 2), redAccent, side * (headerW * 0.5), 0.46, 1.62);
      add(bodyGroup, track(new THREE.BoxGeometry(0.10, 0.10, 1.18)), darkSteel, side * (headerW * 0.48), 1.24, 0.62);
    }
    reelGroup.position.set(0, 1.22, 0.96);
    bodyGroup.add(reelGroup);
    add(reelGroup, track(new THREE.CylinderGeometry(0.085, 0.085, headerW - 0.24, 12)).rotateZ(Math.PI / 2), darkSteel);
    for (const rx of [-headerW * 0.44, -headerW * 0.18, headerW * 0.18, headerW * 0.44]) {
      const ring = track(new THREE.TorusGeometry(0.48, 0.03, 6, 12));
      ring.rotateY(Math.PI / 2);
      add(reelGroup, ring, redAccent, rx, 0, 0);
    }
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2;
      add(
        reelGroup,
        track(new THREE.CylinderGeometry(0.03, 0.03, headerW - 0.28, 6)).rotateZ(Math.PI / 2),
        darkSteel,
        0,
        Math.cos(a) * 0.48,
        Math.sin(a) * 0.48,
      );
    }
  } else {
    // 8-Row Corn & Sunflower Pointed Snout Header!
    const headerW = 6.4;
    add(bodyGroup, track(new THREE.BoxGeometry(headerW, 0.88, 0.22)), darkSteel, 0, 0.78, 0.05);
    add(bodyGroup, track(new THREE.BoxGeometry(headerW, 0.16, 0.96)), darkSteel, 0, 0.34, 0.48);
    // Intake cross-auger spinning inside trough
    reelGroup.position.set(0, 0.64, 0.42);
    bodyGroup.add(reelGroup);
    add(reelGroup, track(new THREE.CylinderGeometry(0.24, 0.24, headerW - 0.24, 14)).rotateZ(Math.PI / 2), darkSteel);
    // 9 sharp pointed yellow/painted row dividers forming 8 corn channels!
    const dividers = 9;
    for (let i = 0; i < dividers; i++) {
      const dx = -headerW * 0.48 + (i / (dividers - 1)) * (headerW * 0.96);
      add(bodyGroup, track(new THREE.BoxGeometry(0.28, 0.32, 1.35)), mainMat, dx, 0.46, 1.35, 0.08, 0, 0);
      add(bodyGroup, track(new THREE.ConeGeometry(0.18, 0.78, 4)).rotateX(Math.PI / 2), mainMat, dx, 0.36, 2.38);
      if (i < dividers - 1) {
        // Snapping stalk rolls in each row slot
        add(bodyGroup, track(new THREE.BoxGeometry(0.14, 0.12, 1.25)), darkSteel, dx + headerW / 16, 0.30, 1.25);
      }
    }
  }

  const setDropProgress = (p: number) => {
    const c = Math.max(0, Math.min(1, p));
    bodyGroup.position.y = 0.36 - c * 0.34;
  };
  const setSpin = (rad: number) => {
    reelGroup.rotation.x = rad;
  };

  return {
    root,
    wheels: [],
    reelGroup,
    setDropProgress,
    setSpin,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 5. FARM LIQUID TANKERS (3 DISTINCT 3D MODELS):
 * - tanker_water: Blue Water Tanker (МЖТ-10 Вода)
 * - tanker_manure: Joskin Green/Yellow Slurry & Manure Vacuum Tanker (Гноївка / Перегній)
 * - tanker_milk: Glossy WHITE Insulated Stainless Milk Tanker (Молоковоз білий)
 */
export function buildTankerTrailer(
  kind: 'tanker_water' | 'tanker_manure' | 'tanker_milk',
  paintHex?: string,
): TankerTrailerRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };

  const root = new THREE.Group();
  root.name = `Tanker_${kind}`;

  const defaultHex =
    kind === 'tanker_milk' ? '#f8fafc' : kind === 'tanker_water' ? '#1d75c2' : '#2d7a36';
  const tankHex =
    kind === 'tanker_milk'
      ? '#f8fafc' // Milk tanker ALWAYS stays crisp sanitary white!
      : kind === 'tanker_water' && (!paintHex || paintHex.toLowerCase() === '#254c78')
        ? '#1d75c2'
        : kind === 'tanker_manure' && (!paintHex || paintHex.toLowerCase() === '#3d523a')
          ? '#2d7a36'
          : paintHex || defaultHex;

  const tankMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tankHex),
      roughness: kind === 'tanker_milk' ? 0.16 : 0.32,
      metalness: kind === 'tanker_milk' ? 0.22 : 0.36,
      clearcoat: kind === 'tanker_milk' ? 0.9 : 0.55,
    }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.52, metalness: 0.65 }));
  const chrome = track(new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.16, metalness: 0.92 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: kind === 'tanker_milk' ? 0x2563eb : kind === 'tanker_water' ? 0x38bdf8 : 0xeab308,
      roughness: 0.36,
    }),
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
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // =========================================================================
  // AUTHENTIC 3-AXLE UKRAINIAN FARM CISTERN (Photo 1: MZhT-16 Style!)
  // 1 Front Steering Axle + 2 Rear Tandem Axles, Side Ladder to Top Hatch,
  // Flat Wheel-Deck Mudguards, Under-Chassis PTO Pump & Color by Purpose!
  // =========================================================================
  const tankR = 0.88;
  const tankLen = 4.95;
  const tankY = 2.02;
  const tankZ = -3.72;
  const frameMat = kind === 'tanker_milk' ? darkSteel : tankMat;

  // Front drawbar A-frame hitch, support parking foot & heavy steel undercarriage rails
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), frameMat, 0, 0.46, 0, Math.PI / 2, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.22, 0.14, 1.48)), frameMat, 0, 0.56, -0.72, -0.06, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.08, 0.42, 0.08)), frameMat, 0, 0.34, -0.34); // parking stand foot
  add(root, track(new THREE.BoxGeometry(0.24, 0.04, 0.24)), frameMat, 0, 0.14, -0.34);
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.12, 0.20, 5.15)), frameMat, side * 0.56, 1.12, tankZ);
    // Flat horizontal steel mudguard shelves above front axle & rear tandem bogie + backward-flaring rear wing!
    add(root, track(new THREE.BoxGeometry(0.46, 0.05, 1.48)), frameMat, side * 0.96, 1.24, -1.78);
    add(root, track(new THREE.BoxGeometry(0.46, 0.05, 2.38)), frameMat, side * 0.96, 1.24, -5.05);
    add(root, track(new THREE.BoxGeometry(0.46, 0.36, 0.05)), frameMat, side * 0.96, 1.09, -6.31, 0.42, 0, 0);
  }
  // Under-chassis PTO transfer pump & plumbing cylinder (visible between front & rear axles like Photo 1!)
  add(root, track(new THREE.CylinderGeometry(0.20, 0.20, 1.45, 12)).rotateX(Math.PI / 2), frameMat, 0, 0.88, -3.35);
  add(root, track(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 10)).rotateX(Math.PI / 2), darkSteel, 0, 0.96, -2.35);

  // Main Cylindrical Steel Tank Barrel + Domed Rounded Front & Rear Endcaps!
  add(root, track(new THREE.CylinderGeometry(tankR, tankR, tankLen, 26)).rotateX(Math.PI / 2), tankMat, 0, tankY, tankZ);
  const frontDome = add(root, track(new THREE.SphereGeometry(tankR, 22, 14)), tankMat, 0, tankY, tankZ + tankLen * 0.5);
  frontDome.scale.set(1, 1, 0.48);
  const rearDome = add(root, track(new THREE.SphereGeometry(tankR, 22, 14)), tankMat, 0, tankY, tankZ - tankLen * 0.5);
  rearDome.scale.set(1, 1, 0.48);

  // Subtle welded seam rings + top manhole inspection hatch!
  for (const bz of [-2.45, -3.72, -5.00]) {
    add(root, track(new THREE.TorusGeometry(tankR + 0.012, 0.018, 8, 26)), frameMat, 0, tankY, bz);
  }
  add(root, track(new THREE.CylinderGeometry(0.28, 0.30, 0.22, 16)), frameMat, 0, tankY + tankR + 0.06, -2.65);
  add(root, track(new THREE.BoxGeometry(0.48, 0.06, 0.48)), darkSteel, 0, tankY + tankR + 0.18, -2.65);

  // Iconic Vertical Side Access Ladder climbing right up the left side of the cistern to the top hatch (Photo 1!)
  const ladderX = tankR + 0.08;
  for (const lz of [-2.42, -2.84]) {
    add(root, track(new THREE.BoxGeometry(0.04, 1.98, 0.04)), frameMat, ladderX, 1.98, lz);
  }
  for (let r = 0; r < 6; r++) {
    add(root, track(new THREE.BoxGeometry(0.04, 0.035, 0.44)), frameMat, ladderX, 1.18 + r * 0.32, -2.63);
  }

  // Clean side accent stripe along tank barrel (no text signage on tankers!)
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.02, 0.14, tankLen * 0.92)), accentMat, side * (tankR + 0.01), tankY, tankZ);
  }

  // Rear discharge valve / cabinet / spreader (animated on [X])
  const valvePivot = new THREE.Group();
  valvePivot.position.set(0, 1.18, -6.48);
  root.add(valvePivot);
  if (kind === 'tanker_milk') {
    add(root, track(new THREE.BoxGeometry(1.06, 0.86, 0.44)), chrome, 0, 1.38, -6.34);
  } else if (kind === 'tanker_manure') {
    add(valvePivot, track(new THREE.ConeGeometry(0.24, 0.42, 12)).rotateX(-Math.PI / 2), accentMat, 0, 0.14, -0.22);
  } else {
    add(valvePivot, track(new THREE.CylinderGeometry(0.075, 0.075, 2.0, 12)).rotateZ(Math.PI / 2), chrome, 0, -0.10, -0.10);
  }

  // Level Indicator Bar on front endcap (lights up when full!)
  const levelIndicatorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.3,
    }),
  );
  add(root, track(new THREE.BoxGeometry(0.18, 0.66, 0.08)), levelIndicatorMat, 0, tankY, tankZ + tankLen * 0.5 + tankR * 0.49);

  // 3 HEAVY AXLES = 6 DETAILED LUGGED + BOLTED TIRES (1 Front Steering Axle + 2 Rear Tandem Bogie Axles!)
  const wheels: THREE.Group[] = [];
  const wr = 0.50;
  for (const az of [-1.78, -4.48, -5.62]) {
    add(root, track(new THREE.CylinderGeometry(0.08, 0.08, 2.12, 10)).rotateZ(Math.PI / 2), frameMat, 0, wr, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wr,
        width: 0.38,
        side,
        style: 'agri',
        rimMat: chrome,
        tireMat: rubber,
        lugMat,
        hubMat: darkSteel,
        boltMat: chrome,
        lugCount: 16,
        boltCount: 8,
      });
      wg.position.set(side * 1.04, wr, az);
      root.add(wg);
      wheels.push(wg);
    }
  }

  const setCargo = (cargo: CargoType) => {
    const full = cargo === 'milk' || cargo === 'water' || cargo === 'manure';
    if (cargo === 'milk') {
      levelIndicatorMat.color.setHex(0xffffff);
      levelIndicatorMat.emissive.setHex(0xffffff);
      levelIndicatorMat.emissiveIntensity = 0.85;
    } else if (cargo === 'water') {
      levelIndicatorMat.color.setHex(0x38bdf8);
      levelIndicatorMat.emissive.setHex(0x0ea5e9);
      levelIndicatorMat.emissiveIntensity = 0.85;
    } else if (cargo === 'manure') {
      levelIndicatorMat.color.setHex(0x854d0e);
      levelIndicatorMat.emissive.setHex(0x713f12);
      levelIndicatorMat.emissiveIntensity = 0.65;
    } else {
      levelIndicatorMat.color.setHex(0x334155);
      levelIndicatorMat.emissive.setHex(0x000000);
      levelIndicatorMat.emissiveIntensity = full ? 0.5 : 0;
    }
  };
  setCargo('none');

  const setDumpProgress = (p: number) => {
    valvePivot.rotation.x = Math.max(0, Math.min(1, p)) * 0.45;
  };

  return {
    root,
    wheels,
    setCargo,
    setDumpProgress,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}
