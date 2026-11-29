import * as THREE from 'three';
import type { CargoType } from '../game/types';
import { createDetailedWheel } from './wheelAndBadgeUtils';

export interface SpecialtyImplementRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  setDropProgress?: (p: number) => void;
  setDumpProgress?: (p: number) => void;
  setCargo?: (cargo: CargoType, fillPct?: number) => void;
  setScoopProgress?: (p: number) => void;
  setHitched?: (hitched: boolean) => void;
  dispose: () => void;
}

// Specialty implements use shared makeCrispBadgeMaterial & createDetailedWheel from wheelAndBadgeUtils.

function makeBuilder(disposable: { dispose: () => void }[]) {
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };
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
  return { track, add };
}

/**
 * 1. HEAVY FOLDING WIDE CULTIVATOR 8m ("КШУ-8", Photo 4!)
 * Red multi-bar tubular steel frame, hydraulic folding left/right wings (fold upright
 * in transport and unfold flat 8m wide when lowered with [V]!), curved S-tines & rear
 * slatted crumbler packer rollers!
 */
export function buildWideCultivator8m(paintHex = '#c41e1a'): SpecialtyImplementRig {
  const disposable: { dispose: () => void }[] = [];
  const { track, add } = makeBuilder(disposable);
  const root = new THREE.Group();
  root.name = 'Implement_WideCultivator_8m';

  const redMat = track(
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paintHex), roughness: 0.38, metalness: 0.25, clearcoat: 0.35 }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.54, metalness: 0.68 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const silver = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.34, metalness: 0.78 }));

  // Drawbar hitch eye at (0, 0.42, 0) + central transport frame
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.18, 0.14, 2.2)), redMat, 0, 0.56, -1.05, -0.06, 0, 0);
  // Central 2.6m frame section + 2 transport wheels
  for (const bz of [-2.2, -3.1, -4.0]) {
    add(root, track(new THREE.BoxGeometry(2.6, 0.12, 0.12)), redMat, 0, 0.78, bz);
  }
  for (const bx of [-1.25, 0, 1.25]) {
    add(root, track(new THREE.BoxGeometry(0.12, 0.12, 2.0)), redMat, bx, 0.78, -3.1);
  }
  const wheels: THREE.Group[] = [];
  const wr = 0.44;
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));
  // Solid transport axle shaft + vertical suspension legs joining wheels to the red frame (zero floating wheels!)
  add(root, track(new THREE.CylinderGeometry(0.055, 0.055, 2.46, 12)).rotateZ(Math.PI / 2), darkSteel, 0, wr, -2.55);
  for (const side of [-1, 1] as const) {
    add(root, track(new THREE.BoxGeometry(0.09, 0.38, 0.12)), redMat, side * 0.90, 0.61, -2.55);
    add(root, track(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 10)).rotateZ(Math.PI / 2), darkSteel, side * 0.90, wr, -2.55);
    const wg = createDetailedWheel(track, {
      radius: wr,
      width: 0.28,
      side,
      style: 'implement',
      rimMat: silver,
      tireMat: rubber,
      lugMat,
      hubMat: darkSteel,
      boltMat: silver,
      lugCount: 14,
      boltCount: 6,
    });
    wg.position.set(side * 1.15, wr, -2.55);
    root.add(wg);
    wheels.push(wg);
  }

  // Helper to populate curved S-tine sweeps + rear slatted crumbler roller on a section
  const tineGeo = track(new THREE.BoxGeometry(0.04, 0.48, 0.08));
  const sweepGeo = track(new THREE.ConeGeometry(0.12, 0.18, 4)).rotateX(Math.PI / 2);
  const populateSection = (parent: THREE.Object3D, xStart: number, xEnd: number) => {
    const span = Math.abs(xEnd - xStart);
    const dir = xEnd >= xStart ? 1 : -1;
    const count = Math.max(3, Math.floor(span / 0.48));
    for (let i = 0; i < count; i++) {
      const tx = xStart + dir * ((i + 0.5) / count) * span;
      for (const tz of [-2.35, -3.15, -3.95]) {
        add(parent, tineGeo, darkSteel, tx, 0.48, tz, 0.24, 0, 0);
        add(parent, sweepGeo, silver, tx, 0.24, tz + 0.08);
      }
    }
    // Rear slatted crumbler packer roller!
    const midX = (xStart + xEnd) * 0.5;
    add(parent, track(new THREE.CylinderGeometry(0.18, 0.18, span - 0.1, 10)).rotateZ(Math.PI / 2), darkSteel, midX, 0.36, -4.65);
    for (const sx of [xStart + dir * 0.15, xEnd - dir * 0.15]) {
      add(parent, track(new THREE.BoxGeometry(0.08, 0.08, 0.72)), redMat, sx, 0.60, -4.32, 0.35, 0, 0);
    }
  };
  populateSection(root, -1.25, 1.25);

  // Left & Right Hydraulic Folding Wings (2.75m each -> total 8.0m working width!)
  const leftWing = new THREE.Group();
  leftWing.position.set(1.30, 0.78, 0);
  root.add(leftWing);
  const rightWing = new THREE.Group();
  rightWing.position.set(-1.30, 0.78, 0);
  root.add(rightWing);

  for (const [wing, dir] of [
    [leftWing, 1],
    [rightWing, -1],
  ] as const) {
    for (const bz of [-2.2, -3.1, -4.0]) {
      add(wing, track(new THREE.BoxGeometry(2.75, 0.11, 0.11)), redMat, dir * 1.38, 0, bz);
    }
    for (const wx of [0.9, 1.8, 2.7]) {
      add(wing, track(new THREE.BoxGeometry(0.10, 0.11, 1.95)), redMat, dir * wx, 0, -3.1);
    }
    // Detailed treaded + bolted depth wheel on each wing + solid mounting yoke & stub axle!
    add(wing, track(new THREE.BoxGeometry(0.08, 0.46, 0.10)), redMat, dir * 1.98, -0.22, -2.25);
    add(wing, track(new THREE.CylinderGeometry(0.042, 0.042, 0.30, 10)).rotateZ(Math.PI / 2), darkSteel, dir * 2.08, -0.44, -2.25);
    const gWheel = createDetailedWheel(track, {
      radius: 0.32,
      width: 0.22,
      side: dir as 1 | -1,
      style: 'implement',
      rimMat: silver,
      tireMat: rubber,
      lugMat,
      hubMat: darkSteel,
      boltMat: silver,
      lugCount: 12,
      boltCount: 6,
    });
    gWheel.position.set(dir * 2.15, -0.44, -2.25);
    wing.add(gWheel);
    wheels.push(gWheel);
    // Offset child coordinates relative to wing y = 0.78
    const wingSub = new THREE.Group();
    wingSub.position.set(0, -0.78, 0);
    wing.add(wingSub);
    populateSection(wingSub, 0, dir * 2.75);
  }

  // Exact 90° hydraulic wing fold: p = 0 -> 90° upright vertical transport; p = 1 -> 0° flat 8m working!
  const setDropProgress = (p: number) => {
    const t = Math.max(0, Math.min(1, p));
    const foldAngle = (1 - t) * (Math.PI * 0.5);
    leftWing.rotation.z = foldAngle;
    rightWing.rotation.z = -foldAngle;
  };
  setDropProgress(0);

  return {
    root,
    wheels,
    setDropProgress,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 2. AMAZONE CIRRUS 6003 PNEUMATIC SEEDER 6m (Photo 5!)
 * Iconic lime-green & bright-orange dual hopper, top catwalk railing, twin silver
 * pneumatic distributor mushrooms + grey curved seed hoses, 6 chunky packer wheels,
 * and wide 6m trailing disc coulter bar!
 */
export function buildAmazoneSeeder6m(paintHex = '#3c9c26'): SpecialtyImplementRig {
  const disposable: { dispose: () => void }[] = [];
  const { track, add } = makeBuilder(disposable);
  const root = new THREE.Group();
  root.name = 'Implement_Amazone_Cirrus_6m';

  const greenMat = track(
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paintHex), roughness: 0.34, metalness: 0.22, clearcoat: 0.45 }),
  );
  const orangeMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xea580c, roughness: 0.34, metalness: 0.2, clearcoat: 0.45 }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.55, metalness: 0.65 }));
  const hoseGrey = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.68 }));
  const silver = track(new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.28, metalness: 0.82 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));

  // Heavy Drawbar + Main Frame
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.24, 0.16, 2.2)), greenMat, 0, 0.58, -1.05, -0.05, 0, 0);
  add(root, track(new THREE.BoxGeometry(2.4, 0.22, 4.4)), greenMat, 0, 0.96, -3.55);

  // Large Main Green & Orange Sloped Seed Hopper (clean body without text labels!)
  add(root, track(new THREE.BoxGeometry(2.15, 0.92, 2.65)), greenMat, 0, 1.56, -2.85);
  add(root, track(new THREE.BoxGeometry(2.22, 0.58, 2.72)), orangeMat, 0, 2.28, -2.85);
  add(root, track(new THREE.BoxGeometry(2.26, 0.12, 2.76)), orangeMat, 0, 2.62, -2.85); // top lid
  // Rear secondary green seed box + ladder & safety railing
  add(root, track(new THREE.BoxGeometry(1.55, 0.88, 1.05)), greenMat, 0, 1.98, -5.05);
  add(root, track(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14)), darkSteel, 0, 2.46, -5.05);

  // Twin Silver Pneumatic Distribution Mushrooms + Arching Grey Seed Hoses (exact Photo 5!)
  for (const [mx, mz] of [
    [-0.45, -4.35],
    [0.45, -4.35],
  ]) {
    add(root, track(new THREE.CylinderGeometry(0.12, 0.12, 1.15, 12)), silver, mx, 1.92, mz);
    add(root, track(new THREE.CylinderGeometry(0.28, 0.22, 0.18, 16)), silver, mx, 2.54, mz);
    for (let h = -2; h <= 2; h++) {
      const hosePts = [
        new THREE.Vector3(mx, 2.52, mz),
        new THREE.Vector3(mx + h * 0.55, 2.15, mz - 0.55),
        new THREE.Vector3(mx + h * 1.05, 0.72, -5.35),
      ];
      add(root, track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hosePts), 12, 0.024, 6, false)), hoseGrey);
    }
  }

  // Row of 6 Detailed Treaded + Bolted Central Packer Wheels mounted on a full-width steel axle & carrier beam!
  const wheels: THREE.Group[] = [];
  const wr = 0.45;
  const axleZ = -3.75;
  // Wide green carrier crossbeam welded to main chassis + continuous steel axle shaft + 5 vertical bearing hangers
  add(root, track(new THREE.BoxGeometry(4.60, 0.16, 0.22)), greenMat, 0, 0.96, axleZ);
  add(root, track(new THREE.CylinderGeometry(0.068, 0.068, 4.56, 14)).rotateZ(Math.PI / 2), darkSteel, 0, wr, axleZ);
  for (const hx of [-1.725, -0.87, 0, 0.87, 1.725]) {
    add(root, track(new THREE.BoxGeometry(0.10, 0.54, 0.14)), darkSteel, hx, 0.70, axleZ);
    add(root, track(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 12)).rotateZ(Math.PI / 2), darkSteel, hx, wr, axleZ);
  }
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.10, 0.12, 1.05)), greenMat, side * 1.48, 0.96, axleZ + 0.42, 0, side * -0.45, 0);
  }
  for (const wx of [-2.15, -1.30, -0.44, 0.44, 1.30, 2.15]) {
    const wg = createDetailedWheel(track, {
      radius: wr,
      width: 0.34,
      side: wx >= 0 ? 1 : -1,
      style: 'agri',
      rimMat: silver,
      tireMat: rubber,
      lugMat,
      hubMat: darkSteel,
      boltMat: silver,
      lugCount: 14,
      boltCount: 6,
    });
    wg.position.set(wx, wr, axleZ);
    root.add(wg);
    wheels.push(wg);
  }

  // Wide 6.0m Disc Coulter Seeding Bar + Orange Side Marker Discs (drops down on [V]!)
  const coulterGroup = new THREE.Group();
  root.add(coulterGroup);
  add(coulterGroup, track(new THREE.BoxGeometry(6.0, 0.16, 0.26)), greenMat, 0, 0.76, -5.35);
  const discGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 14)).rotateZ(Math.PI / 2);
  for (let x = -2.85; x <= 2.86; x += 0.38) {
    add(coulterGroup, discGeo, darkSteel, x, 0.32, -5.35);
    add(coulterGroup, track(new THREE.BoxGeometry(0.04, 0.44, 0.06)), greenMat, x, 0.54, -5.35);
  }
  // Signature Amazone Orange Side Bout-Marker Discs!
  for (const side of [-1, 1]) {
    add(coulterGroup, track(new THREE.BoxGeometry(0.65, 0.06, 0.06)), greenMat, side * 3.25, 0.76, -5.35);
    add(coulterGroup, track(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12)).rotateZ(Math.PI / 2), orangeMat, side * 3.55, 0.68, -5.35);
  }

  const setDropProgress = (p: number) => {
    const t = Math.max(0, Math.min(1, p));
    coulterGroup.position.y = (1 - t) * 0.26;
  };
  setDropProgress(0);

  return {
    root,
    wheels,
    setDropProgress,
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 3. TIMBER LOGGING SEMI-TRAILER FOR MAN TGX ("Напівпричіп-лісовоз")
 * Tri-axle semi-trailer with kingpin at (0, 1.05, 0), front headboard, 6 pairs of heavy
 * black steel timber stakes (коники), landing legs & visible stacked pine logs cargo!
 */
export function buildTimberSemiTrailer(paintHex = '#b91c1c'): SpecialtyImplementRig {
  const disposable: { dispose: () => void }[] = [];
  const { track, add } = makeBuilder(disposable);
  const root = new THREE.Group();
  root.name = 'SemiTrailer_Timber_MAN';

  const frameMat = track(
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paintHex), roughness: 0.38, metalness: 0.32, clearcoat: 0.35 }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.55, metalness: 0.72 }));
  const aluminum = track(new THREE.MeshStandardMaterial({ color: 0xd1d8e0, roughness: 0.32, metalness: 0.75 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.92 }));
  const tailRed = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.5 }));
  const logBark = track(new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.92 }));
  const logCut = track(new THREE.MeshStandardMaterial({ color: 0xd9b382, roughness: 0.85 }));

  // Kingpin + Heavy Twin I-Beam Chassis extending to z = -9.6m!
  add(root, track(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 12)), darkSteel, 0, 1.04, 0);
  for (const sx of [-0.52, 0.52]) {
    add(root, track(new THREE.BoxGeometry(0.14, 0.36, 10.6)), frameMat, sx, 1.24, -4.4);
  }
  // Front tall steel protective headboard bulkhead!
  add(root, track(new THREE.BoxGeometry(2.44, 2.25, 0.14)), frameMat, 0, 2.48, 0.84);
  add(root, track(new THREE.BoxGeometry(2.44, 0.14, 10.6)), darkSteel, 0, 1.42, -4.4);

  // 6 Pairs of Heavy Curved Steel Timber Stakes (Коники) along the 10.6m bed!
  for (const sz of [-0.4, -2.0, -3.6, -5.2, -6.8, -8.4]) {
    add(root, track(new THREE.BoxGeometry(2.52, 0.18, 0.16)), darkSteel, 0, 1.50, sz);
    for (const side of [-1, 1]) {
      add(root, track(new THREE.BoxGeometry(0.10, 2.15, 0.10)), darkSteel, side * 1.22, 2.58, sz);
    }
  }

  // Retractable front landing legs (when unhitched)
  const landingLegs = new THREE.Group();
  root.add(landingLegs);
  for (const side of [-1, 1]) {
    add(landingLegs, track(new THREE.BoxGeometry(0.12, 1.15, 0.12)), darkSteel, side * 0.72, 0.58, -1.65);
    add(landingLegs, track(new THREE.BoxGeometry(0.28, 0.06, 0.32)), darkSteel, side * 0.72, 0.03, -1.65);
  }

  // Tri-axle rear bogie (6 detailed treaded + bolted heavy wheels!)
  const wheels: THREE.Group[] = [];
  const wr = 0.50;
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.95 }));
  for (const az of [-6.2, -7.4, -8.6]) {
    add(root, track(new THREE.CylinderGeometry(0.08, 0.08, 2.22, 10)).rotateZ(Math.PI / 2), darkSteel, 0, wr, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wr,
        width: 0.36,
        side,
        style: 'truck',
        rimMat: aluminum,
        tireMat: rubber,
        lugMat,
        hubMat: darkSteel,
        boltMat: aluminum,
        lugCount: 20,
        boltCount: 10,
      });
      wg.position.set(side * 1.08, wr, az);
      root.add(wg);
      wheels.push(wg);
    }
  }
  // Rear bumper & taillights
  add(root, track(new THREE.BoxGeometry(2.42, 0.16, 0.12)), darkSteel, 0, 0.86, -9.68);
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.36, 0.12, 0.06)), tailRed, side * 0.92, 0.86, -9.75);
  }

  // Stacked Pine Timber Logs Cargo (2 massive bundles, visible when loaded with `timber`!)
  const logsGroup = new THREE.Group();
  logsGroup.visible = false;
  root.add(logsGroup);
  const logGeo = track(new THREE.CylinderGeometry(0.19, 0.21, 9.2, 10)).rotateX(Math.PI / 2);
  const logCapGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 9.24, 10)).rotateX(Math.PI / 2);
  for (let row = 0; row < 4; row++) {
    const cols = row === 3 ? 4 : 5;
    for (let c = 0; c < cols; c++) {
      const lx = (c - (cols - 1) * 0.5) * 0.42;
      const ly = 1.72 + row * 0.36;
      add(logsGroup, logGeo, logBark, lx, ly, -4.4);
      add(logsGroup, logCapGeo, logCut, lx, ly, -4.4);
    }
  }

  return {
    root,
    wheels,
    setCargo: (cargo: CargoType) => {
      logsGroup.visible = cargo === 'timber';
    },
    setHitched: (hitched: boolean) => {
      landingLegs.position.y = hitched ? 0.48 : 0;
    },
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 4. HEAVY LOW-LOADER EQUIPMENT CARRIER SEMI-TRAILER ("Напівпричіп-трал для техніки")
 * Gooseneck front deck, low heavy timber/steel flatbed, yellow side hazard rails,
 * tri-axle rear wheels, and animated fold-down rear loading ramps ([X])!
 */
export function buildLowloaderSemiTrailer(paintHex = '#d97706'): SpecialtyImplementRig {
  const disposable: { dispose: () => void }[] = [];
  const { track, add } = makeBuilder(disposable);
  const root = new THREE.Group();
  root.name = 'SemiTrailer_Lowloader_MAN';

  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paintHex), roughness: 0.38, metalness: 0.32, clearcoat: 0.35 }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.55, metalness: 0.72 }));
  const woodDeck = track(new THREE.MeshStandardMaterial({ color: 0x6b5038, roughness: 0.92 }));
  const yellowRail = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
  const aluminum = track(new THREE.MeshStandardMaterial({ color: 0xd1d8e0, roughness: 0.32, metalness: 0.75 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.92 }));
  const tailRed = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.5 }));

  // Kingpin + Upper Gooseneck Deck (z = +0.9 .. -1.6)
  add(root, track(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 12)), darkSteel, 0, 1.04, 0);
  add(root, track(new THREE.BoxGeometry(2.58, 0.24, 2.55)), bodyMat, 0, 1.32, -0.35);
  add(root, track(new THREE.BoxGeometry(2.54, 0.42, 0.14)), bodyMat, 0, 1.62, 0.88); // front lip
  // Angled gooseneck step-down beams
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.24, 0.28, 0.92)), bodyMat, side * 0.92, 1.04, -1.85, 0.58, 0, 0);
  }
  // Wide Low-Bed Heavy Equipment Deck (z = -2.1 .. -9.8, wide 2.75m for tractors & combines!)
  add(root, track(new THREE.BoxGeometry(2.78, 0.24, 7.85)), bodyMat, 0, 0.82, -6.0);
  add(root, track(new THREE.BoxGeometry(2.42, 0.05, 7.55)), woodDeck, 0, 0.95, -6.0);
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.08, 0.10, 7.85)), yellowRail, side * 1.40, 0.94, -6.0);
  }

  // Landing legs
  const landingLegs = new THREE.Group();
  root.add(landingLegs);
  for (const side of [-1, 1]) {
    add(landingLegs, track(new THREE.BoxGeometry(0.12, 1.15, 0.12)), darkSteel, side * 0.78, 0.58, -1.25);
    add(landingLegs, track(new THREE.BoxGeometry(0.28, 0.06, 0.32)), darkSteel, side * 0.78, 0.03, -1.25);
  }

  // Heavy Tri-Axle Detailed Treaded + Bolted Wheels (6 wheels)
  const wheels: THREE.Group[] = [];
  const wr = 0.44;
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.95 }));
  for (const az of [-7.1, -8.1, -9.1]) {
    add(root, track(new THREE.CylinderGeometry(0.075, 0.075, 2.38, 10)).rotateZ(Math.PI / 2), darkSteel, 0, wr, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wr,
        width: 0.34,
        side,
        style: 'truck',
        rimMat: aluminum,
        tireMat: rubber,
        lugMat,
        hubMat: darkSteel,
        boltMat: aluminum,
        lugCount: 18,
        boltCount: 10,
      });
      wg.position.set(side * 1.18, wr, az);
      root.add(wg);
      wheels.push(wg);
    }
  }
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.32, 0.11, 0.06)), tailRed, side * 1.10, 0.76, -9.96);
  }

  // Twin Folding Heavy Steel Rear Loading Ramps (hinged at z = -9.92, fold down onto road with [X]!)
  const rampPivot = new THREE.Group();
  rampPivot.position.set(0, 0.84, -9.92);
  root.add(rampPivot);
  for (const side of [-1, 1]) {
    add(rampPivot, track(new THREE.BoxGeometry(0.84, 1.85, 0.12)), bodyMat, side * 0.78, 0.92, 0);
    for (let c = 0; c < 6; c++) {
      add(rampPivot, track(new THREE.BoxGeometry(0.76, 0.05, 0.05)), yellowRail, side * 0.78, 0.24 + c * 0.28, -0.07);
    }
  }

  return {
    root,
    wheels,
    setDumpProgress: (p: number) => {
      // Fold ramps from upright (0) down to road loading angle (-2.05 rad)
      rampPivot.rotation.x = -Math.max(0, Math.min(1, p)) * 2.02;
    },
    setHitched: (hitched: boolean) => {
      landingLegs.position.y = hitched ? 0.48 : 0;
    },
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 5. ARCUSIN AUTOSTACK SQUARE BALE COLLECTOR ("Тюкопідбирач прямокутних тюків", Photos 8 & 9!)
 * Iconic red tandem-axle frame, right-side silver pickup chain ramp, tall silver "AUTO STACK"
 * side rails, tilting rear unloading bed ([X]), and a giant stacked wall of golden square bales!
 */
export function buildSquareBaleCollector(paintHex = '#c81e1e'): SpecialtyImplementRig {
  const disposable: { dispose: () => void }[] = [];
  const { track, add } = makeBuilder(disposable);
  const root = new THREE.Group();
  root.name = 'Implement_Arcusin_SquareBaleCollector';

  const redMat = track(
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paintHex), roughness: 0.36, metalness: 0.24, clearcoat: 0.4 }),
  );
  const silverMat = track(new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.34, metalness: 0.72 }));
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.55, metalness: 0.68 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));
  const strawMat = track(new THREE.MeshStandardMaterial({ color: 0xdcb44c, roughness: 0.95 }));

  // Hitch eye & long red drawbar + tandem axle chassis
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), redMat, 0, 0.42, 0, Math.PI / 2, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.28, 0.18, 2.55)), redMat, 0, 0.56, -1.25);
  add(root, track(new THREE.BoxGeometry(1.62, 0.22, 0.24)), redMat, 0, 0.68, -2.25);
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.14, 0.22, 4.95)), redMat, side * 0.74, 0.72, -4.65);
  }
  // Sturdy red outrigger mount + hydraulic pivot firmly connecting 90° side pickup chute to chassis
  add(root, track(new THREE.BoxGeometry(0.56, 0.18, 0.22)), redMat, -0.96, 0.72, -2.05);
  add(root, track(new THREE.BoxGeometry(0.56, 0.16, 0.18)), redMat, -0.96, 0.72, -2.65);

  const wheels: THREE.Group[] = [];
  const sqGeo = track(new THREE.BoxGeometry(1.06, 0.68, 1.44));

  // Exact 90° Orthogonal Right-Side Bale Pickup Chute + Animated Scoop Bale!
  const pickupArm = new THREE.Group();
  pickupArm.position.set(-1.18, 0.72, -2.35);
  root.add(pickupArm);
  add(pickupArm, track(new THREE.CylinderGeometry(0.08, 0.08, 0.76, 12)).rotateX(Math.PI / 2), darkSteel, 0, 0, 0);
  add(pickupArm, track(new THREE.BoxGeometry(0.96, 0.14, 0.16)), redMat, -0.48, 0, 0.42);
  add(pickupArm, track(new THREE.BoxGeometry(0.96, 0.14, 0.16)), redMat, -0.48, 0, -0.42);
  add(pickupArm, track(new THREE.BoxGeometry(0.88, 0.10, 1.72)), silverMat, -0.52, -0.14, 0);
  for (const sx of [-0.78, -0.52, -0.26]) {
    add(pickupArm, track(new THREE.BoxGeometry(0.05, 0.06, 1.66)), darkSteel, sx, -0.06, 0);
  }
  // Live 3D bale riding up the side chute during automatic pickup!
  const scoopBale = add(pickupArm, sqGeo, strawMat, -0.52, 0.30, 0.25);
  scoopBale.visible = false;

  const chuteWheel = createDetailedWheel(track, {
    radius: 0.26,
    width: 0.18,
    side: -1,
    style: 'implement',
    rimMat: silverMat,
    tireMat: rubber,
    lugMat,
    hubMat: darkSteel,
    boltMat: silverMat,
    lugCount: 12,
    boltCount: 6,
  });
  chuteWheel.position.set(-0.96, -0.42, 0.55);
  pickupArm.add(chuteWheel);
  wheels.push(chuteWheel);

  // Tilting Unloading Bed Pivot at rear axle (clean brushed silver side rails, no text decals!)
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 0.96, -6.85);
  root.add(bedPivot);
  add(bedPivot, track(new THREE.BoxGeometry(2.38, 0.18, 4.75)), redMat, 0, 0, 2.25);
  for (const side of [-1, 1]) {
    add(bedPivot, track(new THREE.BoxGeometry(0.08, 1.95, 0.08)), redMat, side * 1.18, 1.02, 4.42);
    add(bedPivot, track(new THREE.BoxGeometry(0.08, 1.95, 0.08)), silverMat, side * 1.18, 1.02, 2.35);
    add(bedPivot, track(new THREE.BoxGeometry(0.06, 0.44, 2.15)), silverMat, side * 1.20, 1.54, 3.38);
    add(bedPivot, track(new THREE.BoxGeometry(0.06, 0.34, 2.15)), silverMat, side * 1.20, 0.78, 3.38);
  }

  // 12 Individual Rectangular Bales (3 rows × 2 cols × 2 layers — appear ONE BY ONE as picked up!)
  const baleStack = new THREE.Group();
  baleStack.visible = false;
  bedPivot.add(baleStack);
  const sqBaleMeshes: THREE.Mesh[] = [];
  for (let row = 0; row < 3; row++) {
    for (let layer = 0; layer < 2; layer++) {
      for (let col = 0; col < 2; col++) {
        const bm = add(baleStack, sqGeo, strawMat, (col - 0.5) * 1.10, 0.46 + layer * 0.72, 0.78 + row * 1.48);
        sqBaleMeshes.push(bm);
      }
    }
  }

  // Tandem Detailed Treaded + Bolted Wheels (4 wide tires)
  const wr = 0.46;
  for (const az of [-5.25, -6.30]) {
    add(root, track(new THREE.CylinderGeometry(0.075, 0.075, 2.24, 10)).rotateZ(Math.PI / 2), darkSteel, 0, wr, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wr,
        width: 0.34,
        side,
        style: 'implement',
        rimMat: silverMat,
        tireMat: rubber,
        lugMat,
        hubMat: darkSteel,
        boltMat: silverMat,
        lugCount: 16,
        boltCount: 8,
      });
      wg.position.set(side * 1.12, wr, az);
      root.add(wg);
      wheels.push(wg);
    }
  }

  let baseDropT = 0;
  let scoopT = 0;
  const syncArmPose = () => {
    if (scoopT > 0.001) {
      scoopBale.visible = scoopT < 0.86;
      scoopBale.position.set(-0.52, 0.30, 0.55 - scoopT * 0.95);
      // Lift chute 90° upright in second half of scoop to tip bale onto bed!
      const lift = scoopT < 0.45 ? 0 : Math.sin(((scoopT - 0.45) / 0.55) * Math.PI);
      pickupArm.rotation.z = -lift * (Math.PI * 0.5);
    } else {
      scoopBale.visible = false;
      pickupArm.rotation.z = -(1 - baseDropT) * (Math.PI * 0.5);
    }
  };

  const setDropProgress = (p: number) => {
    baseDropT = Math.max(0, Math.min(1, p));
    syncArmPose();
  };
  const setScoopProgress = (p: number) => {
    scoopT = Math.max(0, Math.min(1, p));
    syncArmPose();
  };
  setDropProgress(0);

  return {
    root,
    wheels,
    setDropProgress,
    setScoopProgress,
    setDumpProgress: (p: number) => {
      bedPivot.rotation.x = -Math.max(0, Math.min(1, p)) * 0.84;
    },
    setCargo: (cargo: CargoType, fillPct = 100) => {
      const hasCargo = cargo === 'straw_bales' || cargo === 'hay';
      baleStack.visible = hasCargo;
      if (hasCargo) {
        const count = Math.max(1, Math.min(sqBaleMeshes.length, Math.round((fillPct / 100) * sqBaleMeshes.length)));
        sqBaleMeshes.forEach((m, idx) => {
          m.visible = idx < count;
        });
      }
    },
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}

/**
 * 6. ANDERSON RBM ROUND BALE COLLECTOR ("Тюкопідбирач круглих тюків")
 * Tandem-axle round bale autoloader trailer with exact 90° side hydraulic grabber fork arm,
 * animated bale scoop lift, 8 individual round bales, and [X] tilting unloading bed!
 */
export function buildRoundBaleCollector(paintHex = '#d97706'): SpecialtyImplementRig {
  const disposable: { dispose: () => void }[] = [];
  const { track, add } = makeBuilder(disposable);
  const root = new THREE.Group();
  root.name = 'Implement_Anderson_RoundBaleCollector';

  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paintHex), roughness: 0.38, metalness: 0.25, clearcoat: 0.35 }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.54, metalness: 0.68 }));
  const silverMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.34, metalness: 0.78 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.92 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.95 }));
  const silageWhite = track(new THREE.MeshPhysicalMaterial({ color: 0xe6f6ea, roughness: 0.28, clearcoat: 0.7 }));
  const hayGold = track(new THREE.MeshStandardMaterial({ color: 0xdcb44c, roughness: 0.94 }));

  // Hitch eye & heavy steel drawbar
  add(root, track(new THREE.TorusGeometry(0.055, 0.016, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
  add(root, track(new THREE.BoxGeometry(0.24, 0.16, 2.35)), bodyMat, 0, 0.56, -1.15);
  add(root, track(new THREE.BoxGeometry(1.68, 0.20, 0.24)), darkSteel, 0, 0.70, -2.35);
  for (const side of [-1, 1]) {
    add(root, track(new THREE.BoxGeometry(0.14, 0.20, 5.45)), darkSteel, side * 0.76, 0.72, -4.85);
  }
  // Heavy side outrigger bracket + longitudinal hinge barrel firmly attaching 90° grabber arm to chassis
  add(root, track(new THREE.BoxGeometry(0.54, 0.22, 0.38)), darkSteel, -0.98, 0.78, -2.35);
  add(root, track(new THREE.CylinderGeometry(0.09, 0.09, 0.44, 12)).rotateX(Math.PI / 2), silverMat, -1.18, 0.78, -2.35);

  const roundGeo = track(new THREE.CylinderGeometry(0.56, 0.56, 1.12, 16)).rotateZ(Math.PI / 2);

  // Exact 90° Orthogonal Side Hydraulic Round-Bale Grabber Arm + Animated Scoop Bale!
  const grabArm = new THREE.Group();
  grabArm.position.set(-1.18, 0.78, -2.35);
  root.add(grabArm);
  add(grabArm, track(new THREE.BoxGeometry(0.96, 0.16, 0.18)), bodyMat, -0.48, 0, 0);
  add(grabArm, track(new THREE.CylinderGeometry(0.045, 0.045, 0.56, 10)).rotateZ(Math.PI / 2), darkSteel, -0.34, 0.13, 0);
  add(grabArm, track(new THREE.BoxGeometry(0.16, 0.34, 0.18)), darkSteel, -0.94, -0.14, 0);
  add(grabArm, track(new THREE.BoxGeometry(0.14, 0.14, 1.36)), bodyMat, -0.94, -0.28, 0);
  for (const fz of [-0.56, 0.56]) {
    add(grabArm, track(new THREE.BoxGeometry(0.78, 0.08, 0.10)), silverMat, -1.32, -0.28, fz);
    add(grabArm, track(new THREE.BoxGeometry(0.08, 0.24, 0.10)), silverMat, -1.68, -0.18, fz);
  }
  // Live 3D round bale cradled inside the 90° arm during automatic pickup lift!
  const scoopBale = add(grabArm, roundGeo, silageWhite, -1.30, 0.32, 0);
  scoopBale.visible = false;

  // Tilting Twin-Row Round Bale Cradle Bed (clean painted side rails, no text decals!)
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 0.94, -7.25);
  root.add(bedPivot);
  add(bedPivot, track(new THREE.BoxGeometry(2.44, 0.16, 5.25)), bodyMat, 0, 0, 2.55);
  for (const side of [-1, 1]) {
    add(bedPivot, track(new THREE.BoxGeometry(0.08, 0.58, 5.25)), bodyMat, side * 1.22, 0.34, 2.55);
  }
  add(bedPivot, track(new THREE.BoxGeometry(2.44, 1.18, 0.10)), darkSteel, 0, 0.64, 5.15);

  // 8 Individual Round Bales in 2 tidy rows (appear ONE BY ONE as picked up!)
  const balesGroup = new THREE.Group();
  balesGroup.visible = false;
  bedPivot.add(balesGroup);
  const baleMeshes: THREE.Mesh[] = [];
  for (let row = 0; row < 4; row++) {
    for (const side of [-1, 1]) {
      const m = add(balesGroup, roundGeo, silageWhite, side * 0.58, 0.64, 0.72 + row * 1.24);
      baleMeshes.push(m);
    }
  }

  // Tandem Detailed Treaded + Bolted Wheels (4 wheels)
  const wheels: THREE.Group[] = [];
  const wr = 0.45;
  for (const az of [-5.45, -6.50]) {
    add(root, track(new THREE.CylinderGeometry(0.075, 0.075, 2.28, 10)).rotateZ(Math.PI / 2), darkSteel, 0, wr, az);
    for (const side of [-1, 1] as const) {
      const wg = createDetailedWheel(track, {
        radius: wr,
        width: 0.34,
        side,
        style: 'implement',
        rimMat: silverMat,
        tireMat: rubber,
        lugMat,
        hubMat: darkSteel,
        boltMat: silverMat,
        lugCount: 16,
        boltCount: 8,
      });
      wg.position.set(side * 1.14, wr, az);
      root.add(wg);
      wheels.push(wg);
    }
  }

  let baseDropT = 0;
  let scoopT = 0;
  const syncGrabPose = () => {
    if (scoopT > 0.001) {
      scoopBale.visible = scoopT < 0.85;
      // Smoothly swing arm from 90° horizontal (0 rad) up 90° vertical (-PI/2) to tip bale onto bed, then back!
      const lift = Math.sin(scoopT * Math.PI);
      grabArm.rotation.z = -lift * (Math.PI * 0.5);
    } else {
      scoopBale.visible = false;
      grabArm.rotation.z = -(1 - baseDropT) * (Math.PI * 0.5);
    }
  };

  const setDropProgress = (p: number) => {
    baseDropT = Math.max(0, Math.min(1, p));
    syncGrabPose();
  };
  const setScoopProgress = (p: number) => {
    scoopT = Math.max(0, Math.min(1, p));
    syncGrabPose();
  };
  setDropProgress(0);

  return {
    root,
    wheels,
    setDropProgress,
    setScoopProgress,
    setDumpProgress: (p: number) => {
      bedPivot.rotation.x = -Math.max(0, Math.min(1, p)) * 0.76;
    },
    setCargo: (cargo: CargoType, fillPct = 100) => {
      const visible = cargo === 'silage' || cargo === 'hay';
      balesGroup.visible = visible;
      if (visible) {
        const mat = cargo === 'silage' ? silageWhite : hayGold;
        scoopBale.material = mat;
        const count = Math.max(1, Math.min(baleMeshes.length, Math.round((fillPct / 100) * baleMeshes.length)));
        baleMeshes.forEach((m, idx) => {
          m.material = mat;
          m.visible = idx < count;
        });
      }
    },
    dispose: () => disposable.forEach((d) => d.dispose()),
  };
}
