import * as THREE from 'three';
import type { CargoType, VehicleKind } from '../game/types';
import {
  addSideBadgePair,
  createDetailedWheel,
  makeCrispBadgeMaterial,
} from './wheelAndBadgeUtils';

export interface AdditionalVehicleRig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  /** Articulated left & right cab doors (e.g. Belarus MTZ-82.1) that swing open on boarding/exit! */
  leftDoorPivot?: THREE.Group;
  rightDoorPivot?: THREE.Group;
  /** Articulated center-pivot halves for T-150K, K-700, Forestry Harvester & Forwarder. */
  frontFramePivot?: THREE.Group;
  rearFramePivot?: THREE.Group;
  headerGroup?: THREE.Group;
  reelGroup?: THREE.Group;
  /** Animated side unloading auger pipe pivot for all combine harvesters. */
  augerPivot?: THREE.Group;
  /** Falling golden grain stream mesh pouring from combine auger spout during transfer. */
  grainStreamMesh?: THREE.Mesh;
  /** Rising golden grain mesh inside top combine hopper reflecting tank fill %. */
  hopperGrainMesh?: THREE.Mesh;
  setCargo?: (cargo: CargoType) => void;
  wheelRadius: number;
  paintMaterial: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  setLightingState: (headlightsOn: boolean, blinkOn: boolean) => void;
  dispose: () => void;
}

function makeBadgeTexture(text: string, bg: string, fg: string, border = '#555b66'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, c.width - 12, c.height - 12);
  let fontPx = 148;
  while (fontPx > 36) {
    ctx.font = `900 ${fontPx}px "Arial Black", "Segoe UI", Impact, sans-serif`;
    if (ctx.measureText(text).width <= c.width * 0.86) break;
    fontPx -= 4;
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makeWarningStripesTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#dc2626';
  for (let i = -128; i < 256; i += 36) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 18, 0);
    ctx.lineTo(i - 110, 128);
    ctx.lineTo(i - 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildAdditionalVehicle(
  kind: VehicleKind,
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const resources: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(value: T): T => {
    resources.push(value);
    return value;
  };

  const root = new THREE.Group();
  root.name = `Vehicle_${kind}`;
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  // Default authentic color overrides when standard palette is passed
  const effectiveHex =
    kind === 'johnDeere' && paintHex.toLowerCase() === '#3d523a'
      ? '#217629'
      : kind === 'fendt942' && paintHex.toLowerCase() === '#3d523a'
        ? '#4ea72e'
        : kind === 'case380' && paintHex.toLowerCase() === '#9e1f19'
          ? '#c41e1a'
          : kind === 'mtz82' && paintHex.toLowerCase() === '#254c78'
            ? '#0095da'
            : kind === 'uaz452' && paintHex.toLowerCase() === '#3d523a'
              ? '#455f47'
              : kind === 'forestry_harvester' && paintHex.toLowerCase() === '#3d523a'
                ? '#217629'
                : kind === 'forestry_forwarder' && paintHex.toLowerCase() === '#eceee9'
                  ? '#e2e8f0'
                  : kind === 'combine' && paintHex.toLowerCase() === '#3d523a'
                ? '#237c2c'
                : kind === 'combine_claas' && paintHex.toLowerCase() === '#3d523a'
                  ? '#72b82e'
                  : kind === 'combine_nh' && paintHex.toLowerCase() === '#d1932c'
                    ? '#f5b818'
                    : kind === 'man' && paintHex.toLowerCase() === '#3d523a'
                  ? '#1e6e58'
                  : kind === 't150k' && paintHex.toLowerCase() === '#254c78'
                    ? '#1c6ab5'
                    : kind === 'k700' && paintHex.toLowerCase() === '#d1932c'
                      ? '#e5a41e'
                      : kind === 'bogdan_a092' && paintHex.toLowerCase() === '#d1932c'
                        ? '#f4be16'
                        : kind === 'bogdan_a091' && paintHex.toLowerCase() === '#d1932c'
                          ? '#ffd014'
                          : kind === 'etalon_a079' && paintHex.toLowerCase() === '#d1932c'
                            ? '#f0bc1c'
                            : kind === 'laz_695' && paintHex.toLowerCase() === '#eceee9'
                              ? '#eef0f2'
                              : kind === 'paz_3205' && paintHex.toLowerCase() === '#eceee9'
                                ? '#f3f5f7'
                                : kind === 'kraz_255' && paintHex.toLowerCase() === '#3d523a'
                                  ? '#46583b'
                                  : kind === 'gaz_66' && paintHex.toLowerCase() === '#3d523a'
                                    ? '#4c5f41'
                                    : kind === 'gaz_66_kung' && paintHex.toLowerCase() === '#254c78'
                                      ? '#2c5c8a'
                                      : kind === 'gaz_66_open' && paintHex.toLowerCase() === '#254c78'
                                        ? '#2563a8'
                                        : kind === 'gaz_52' && paintHex.toLowerCase() === '#254c78'
                                          ? '#2d82c4'
                                          : kind === 'ural_tractor' && paintHex.toLowerCase() === '#3d523a'
                                      ? '#4a5d3f'
                                      : kind === 'zil131_tractor' && paintHex.toLowerCase() === '#3d523a'
                                        ? '#45593c'
                                        : kind === 'zil131_tanker' && paintHex.toLowerCase() === '#d1932c'
                                          ? '#ea580c'
                                          : kind === 'kamaz_tractor' && paintHex.toLowerCase() === '#d1932c'
                                            ? '#e07a18'
                                            : kind === 'zil130_tanker' && paintHex.toLowerCase() === '#254c78'
                                              ? '#2b7bb9'
                                              : kind === 'luaz_969' && paintHex.toLowerCase() === '#3d523a'
                                                ? '#556b45'
                                                : paintHex;

  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(effectiveHex),
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
    }),
  );
  const darkMetal = track(new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.62, metalness: 0.45 }));
  const matteBlack = track(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.82, metalness: 0.08 }));
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.92, metalness: 0.04 }));
  const lugMat = track(new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.95, metalness: 0.02 }));
  const chrome = track(new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.16, metalness: 0.92 }));
  const aluminum = track(new THREE.MeshStandardMaterial({ color: 0xc2c8cf, roughness: 0.3, metalness: 0.82 }));
  const creamWhite = track(new THREE.MeshStandardMaterial({ color: 0xeae7de, roughness: 0.38, metalness: 0.14 }));
  const whiteRim = creamWhite;
  const warningMat = track(
    new THREE.MeshStandardMaterial({ map: track(makeWarningStripesTexture()), roughness: 0.4 }),
  );
  const greyPanel = track(new THREE.MeshStandardMaterial({ color: 0x8b929a, roughness: 0.48, metalness: 0.35 }));
  const jdYellow = track(new THREE.MeshStandardMaterial({ color: 0xf4c41c, roughness: 0.35, metalness: 0.16 }));
  // Sleek dark-tinted exterior cab glass (automatically becomes crystal-clear transparent when seated inside 1st-person cab!)
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16222c,
      roughness: 0.06,
      metalness: 0.16,
      transparent: true,
      opacity: 0.54,
      clearcoat: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf4f8ff,
      emissiveIntensity: 0.42,
      roughness: 0.08,
    }),
  );
  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff2020,
      emissiveIntensity: 0.1,
      roughness: 0.24,
    }),
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff8c00,
      emissiveIntensity: 0.14,
      roughness: 0.22,
    }),
  );
  const seatMat = track(new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.85 }));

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
  const frontSteerPivots: THREE.Group[] = [];
  let leftDoorPivot: THREE.Group | undefined;
  let rightDoorPivot: THREE.Group | undefined;
  let frontFramePivot: THREE.Group | undefined;
  let rearFramePivot: THREE.Group | undefined;
  let headerGroupRef: THREE.Group | undefined;
  let augerPivotRef: THREE.Group | undefined;
  let grainStreamMeshRef: THREE.Mesh | undefined;
  let hopperGrainMeshRef: THREE.Mesh | undefined;

  /**
   * Builds a solid 3D curved wheel arch / mudguard hugging a wheel centered at (0, 0, 0).
   * Angles lie in the wheel side-profile plane (Z forward, Y up):
   *   a = 0    -> front horizontal (+Z, Y = 0)
   *   a = PI/2 -> dead TOP of tire (+Y, Z = 0)
   *   a = PI   -> rear horizontal (-Z, Y = 0)
   * Extruded cleanly along X spanning [-width/2, +width/2].
   */
  const createWheelArchGeo = (
    innerR: number,
    outerR: number,
    width: number,
    aStart: number,
    aEnd: number,
    segs = 20,
  ) => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, aStart, aEnd, false);
    shape.absarc(0, 0, innerR, aEnd, aStart, true);
    shape.closePath();
    const geo = track(
      new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: false,
        curveSegments: segs,
      }),
    );
    geo.translate(0, 0, -width * 0.5);
    geo.rotateY(-Math.PI / 2);
    return geo;
  };

  /**
   * Builds articulated left & right cab doors hinged at the front edge (`frontZ`)
   * with visible dark seam outlines, exterior door handles, and window frames.
   * Automatically wires `leftDoorPivot` & `rightDoorPivot` for the HUD [Doors] button.
   */
  const addArticulatedCabDoors = (
    parent: THREE.Object3D,
    opts: {
      halfW: number;
      frontZ: number;
      length: number;
      lowerY: number;
      lowerH: number;
      windowH?: number;
      paintMat: THREE.Material;
      handleMat?: THREE.Material;
      includeWindow?: boolean;
      onlyRightSide?: boolean;
    },
  ) => {
    const seamMat = matteBlack;
    const hMat = opts.handleMat ?? chrome;
    const len = opts.length;
    const winH = opts.windowH ?? 0;
    const buildDoor = (side: 1 | -1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * opts.halfW, opts.lowerY, opts.frontZ);
      const outX = side * 0.022;
      const seamOutX = side * 0.036;
      const seamT = 0.016;
      // Lower painted door skin + solid interior door card (looks finished from 1st-person view & when open!)
      add(pivot, track(new THREE.BoxGeometry(0.052, opts.lowerH, len)), opts.paintMat, outX, 0, -len * 0.5);
      add(pivot, track(new THREE.BoxGeometry(0.022, opts.lowerH - 0.08, len - 0.08)), darkMetal, -side * 0.012, 0, -len * 0.5);
      // Crisp dark door seam outline (top, bottom, front, rear edges)
      add(pivot, track(new THREE.BoxGeometry(0.012, seamT, len + 0.01)), seamMat, seamOutX, opts.lowerH * 0.5 - seamT * 0.5, -len * 0.5);
      add(pivot, track(new THREE.BoxGeometry(0.012, seamT, len + 0.01)), seamMat, seamOutX, -opts.lowerH * 0.5 + seamT * 0.5, -len * 0.5);
      add(pivot, track(new THREE.BoxGeometry(0.012, opts.lowerH, seamT)), seamMat, seamOutX, 0, -seamT * 0.5);
      add(pivot, track(new THREE.BoxGeometry(0.012, opts.lowerH, seamT)), seamMat, seamOutX, 0, -len + seamT * 0.5);
      // Door handle near rear-top of lower panel
      add(pivot, track(new THREE.BoxGeometry(0.034, 0.036, 0.14)), hMat, side * 0.048, opts.lowerH * 0.28, -len + 0.15);
      // Optional upper window frame + glass that swings with the door
      if (opts.includeWindow !== false && winH > 0.05) {
        const wy = opts.lowerH * 0.5 + winH * 0.5;
        add(pivot, track(new THREE.BoxGeometry(0.032, winH, 0.055)), opts.paintMat, outX, wy, -0.028);
        add(pivot, track(new THREE.BoxGeometry(0.032, winH, 0.055)), opts.paintMat, outX, wy, -len + 0.028);
        add(pivot, track(new THREE.BoxGeometry(0.032, 0.05, len)), opts.paintMat, outX, opts.lowerH * 0.5 + winH - 0.025, -len * 0.5);
        add(pivot, track(new THREE.BoxGeometry(0.02, winH - 0.08, Math.max(0.12, len - 0.11))), glassMat, outX, wy, -len * 0.5);
      }
      parent.add(pivot);
      return pivot;
    };
    if (!opts.onlyRightSide) {
      leftDoorPivot = buildDoor(1);
    }
    rightDoorPivot = buildDoor(-1);
  };

  /**
   * Builds a REAL hollow cab lower shell (floor pan + front firewall + rear bulkhead +
   * left/right door sills + interior dashboard shelf) leaving genuine OPEN left & right
   * doorways so opening cab doors reveal the real cabin interior and 1st-person view
   * never sees a solid box blocking the cockpit!
   */
  const addHollowCabShell = (
    parent: THREE.Object3D,
    opts: {
      w: number;
      h: number;
      len: number;
      y: number;
      z: number;
      paintMat: THREE.Material;
    },
  ) => {
    const { w, h, len, y, z, paintMat } = opts;
    const yBot = y - h * 0.5;
    // Solid dark floor pan
    add(parent, track(new THREE.BoxGeometry(w - 0.06, 0.09, len - 0.06)), darkMetal, 0, yBot + 0.045, z);
    // Front firewall (outer painted + inner dark trim)
    add(parent, track(new THREE.BoxGeometry(w, h, 0.14)), paintMat, 0, y, z + len * 0.5 - 0.07);
    // Rear bulkhead wall
    add(parent, track(new THREE.BoxGeometry(w, h, 0.14)), paintMat, 0, y, z - len * 0.5 + 0.07);
    // Left & right lower door sill rocker panels (leaving open doorways above!)
    for (const side of [-1, 1]) {
      add(parent, track(new THREE.BoxGeometry(0.09, 0.12, len)), paintMat, side * (w * 0.5 - 0.045), yBot + 0.06, z);
    }
  };

  /**
   * Adds authentic heavy-duty truck undercarriage suspension: axle differential
   * pumpkins, longitudinal leaf springs with shackles, front steering tie-rod,
   * central transfer case, and front/rear driveshafts.
   */
  const addOffroadAxleSuspension = (
    parent: THREE.Object3D,
    opts: {
      axleZs: number[];
      axleY: number;
      frameY: number;
      railX: number;
    },
  ) => {
    const { axleZs, axleY, frameY, railX } = opts;
    const midY = (axleY + frameY) * 0.5;
    const springH = Math.max(0.08, frameY - axleY);
    for (let i = 0; i < axleZs.length; i++) {
      const az = axleZs[i];
      // Differential pumpkin + U-bolts
      add(parent, track(new THREE.SphereGeometry(0.18, 12, 10)), darkMetal, 0.08, axleY, az);
      // Left & right longitudinal leaf-spring packs + vertical shock/shackle mounts
      for (const sx of [-railX, railX]) {
        add(parent, track(new THREE.BoxGeometry(0.09, 0.07, 0.96)), darkMetal, sx, axleY + 0.09, az);
        add(parent, track(new THREE.BoxGeometry(0.06, springH, 0.08)), matteBlack, sx, midY, az + 0.44);
        add(parent, track(new THREE.BoxGeometry(0.06, springH, 0.08)), matteBlack, sx, midY, az - 0.44);
        add(parent, track(new THREE.CylinderGeometry(0.032, 0.032, springH + 0.06, 8)), darkMetal, sx * 1.12, midY, az - 0.14);
      }
      // Front steering tie-rod bar
      if (i === 0) {
        add(parent, track(new THREE.CylinderGeometry(0.028, 0.028, railX * 3.1, 8)).rotateZ(Math.PI / 2), darkMetal, 0, axleY - 0.04, az - 0.14);
      }
    }
    // Central transfer case + driveshafts to front & rear axles
    if (axleZs.length >= 2) {
      const tCaseZ = (axleZs[0] + axleZs[1]) * 0.5;
      add(parent, track(new THREE.BoxGeometry(0.42, 0.28, 0.48)), darkMetal, 0.04, frameY - 0.14, tCaseZ);
      for (const az of axleZs) {
        const dz = az - tCaseZ;
        const dy = axleY - (frameY - 0.14);
        const len = Math.hypot(dz, dy);
        if (len > 0.25) {
          const pitch = Math.atan2(dy, dz);
          add(
            parent,
            track(new THREE.CylinderGeometry(0.042, 0.042, len, 8)).rotateX(Math.PI / 2),
            darkMetal,
            0.06,
            (axleY + (frameY - 0.14)) * 0.5,
            (az + tCaseZ) * 0.5,
            -pitch,
            0,
            0,
          );
        }
      }
    }
  };
  let reelGroup: THREE.Group | undefined;
  let setCargo: ((cargo: CargoType) => void) | undefined;

  const createAgriWheel = (
    radius: number,
    width: number,
    rimMat: THREE.Material,
    side: 1 | -1,
    lugCount = 16,
  ) => {
    const w = new THREE.Group();
    const rimR = radius * 0.52;
    const pts = [
      new THREE.Vector2(rimR - 0.015, -width * 0.44),
      new THREE.Vector2(rimR + 0.08, -width * 0.5),
      new THREE.Vector2(radius - 0.055, -width * 0.48),
      new THREE.Vector2(radius - 0.015, -width * 0.34),
      new THREE.Vector2(radius - 0.015, width * 0.34),
      new THREE.Vector2(radius - 0.055, width * 0.48),
      new THREE.Vector2(rimR + 0.08, width * 0.5),
      new THREE.Vector2(rimR - 0.015, width * 0.44),
    ];
    const tireGeo = track(new THREE.LatheGeometry(pts, 28));
    tireGeo.rotateZ(Math.PI / 2);
    add(w, tireGeo, tireMat);

    // Deep chevron agricultural tread lugs
    const lugGeo = track(new THREE.BoxGeometry(width * 0.44, 0.045, 0.065));
    for (let i = 0; i < lugCount; i++) {
      const a1 = (i / lugCount) * Math.PI * 2;
      const a2 = a1 + Math.PI / lugCount;
      const rL = radius - 0.01;
      add(w, lugGeo, lugMat, -width * 0.21, Math.cos(a1) * rL, Math.sin(a1) * rL, -a1, 0.44, 0);
      add(w, lugGeo, lugMat, width * 0.21, Math.cos(a2) * rL, Math.sin(a2) * rL, -a2, -0.44, 0);
    }

    // Dished wheel rim + planetary hub + ring of 3D hex lug bolts
    const rimGeo = track(new THREE.CylinderGeometry(rimR, rimR * 0.94, width * 0.68, 22)).rotateZ(Math.PI / 2);
    add(w, rimGeo, rimMat);
    const dishLip = track(new THREE.TorusGeometry(rimR * 0.96, 0.025, 8, 24));
    dishLip.rotateY(Math.PI / 2);
    add(w, dishLip, rimMat, side * (width * 0.34), 0, 0);
    const hubGeo = track(new THREE.CylinderGeometry(rimR * 0.34, rimR * 0.39, width * 0.78, 16)).rotateZ(Math.PI / 2);
    add(w, hubGeo, darkMetal, side * 0.03, 0, 0);
    const capGeo = track(new THREE.CylinderGeometry(rimR * 0.20, rimR * 0.24, width * 0.86, 12)).rotateZ(Math.PI / 2);
    add(w, capGeo, aluminum, side * 0.045, 0, 0);
    const boltGeo = track(
      new THREE.CylinderGeometry(rimR * 0.042, rimR * 0.048, width * 0.76, 6),
    ).rotateZ(Math.PI / 2);
    const boltOrbit = rimR * 0.56;
    for (let b = 0; b < 8; b++) {
      const ba = (b / 8) * Math.PI * 2;
      add(w, boltGeo, aluminum, side * 0.032, Math.cos(ba) * boltOrbit, Math.sin(ba) * boltOrbit);
    }
    return w;
  };

  const createTruckWheel = (radius: number, width: number, dual: boolean, side: 1 | -1) =>
    createDetailedWheel(track, {
      radius,
      width,
      side,
      dual,
      style: 'truck',
      rimMat: aluminum,
      tireMat,
      lugMat,
      hubMat: darkMetal,
      boltMat: chrome,
      lugCount: 20,
      boltCount: 10,
    });

  const createRoadWheel = (
    radius: number,
    width: number,
    rimMat: THREE.Material,
    side: 1 | -1,
    dual = false,
    boltCount = 5,
  ) =>
    createDetailedWheel(track, {
      radius,
      width,
      side,
      dual,
      style: 'road',
      rimMat,
      tireMat,
      lugMat,
      hubMat: darkMetal,
      boltMat: chrome,
      boltCount,
    });

  const addRearHitch = (parent: THREE.Object3D, zPos: number, yBase: number) => {
    add(parent, track(new THREE.BoxGeometry(0.66, 0.28, 0.24)), darkMetal, 0, yBase + 0.16, zPos + 0.22);
    for (const side of [-1, 1]) {
      add(parent, track(new THREE.BoxGeometry(0.08, 0.09, 0.68)), darkMetal, side * 0.36, yBase - 0.06, zPos - 0.12);
      add(parent, track(new THREE.BoxGeometry(0.06, 0.44, 0.06)), darkMetal, side * 0.34, yBase + 0.16, zPos - 0.06);
    }
    add(parent, track(new THREE.BoxGeometry(0.08, 0.08, 0.56)), darkMetal, 0, yBase + 0.34, zPos - 0.08);
    add(parent, track(new THREE.BoxGeometry(0.76, 0.08, 0.08)), darkMetal, 0, yBase - 0.06, zPos - 0.44);
  };

  /**
   * Adds a detailed driver cockpit interior (dashboard with glowing gauges, optional modern LCD monitor,
   * angled steering column + 4-spoke wheel + chrome center hub, twin control levers & 3 floor pedals).
   */
  const addCabInterior = (
    parent: THREE.Object3D,
    opts: {
      x: number;
      wheelY: number;
      wheelZ: number;
      wheelR?: number;
      tiltX?: number;
      dashW?: number;
      modernScreen?: boolean;
    },
  ) => {
    const { x, wheelY, wheelZ, wheelR = 0.20, tiltX = 0.58, dashW = 0.82, modernScreen = false } = opts;
    // Sculpted dashboard console + 3 illuminated instrument dials
    add(parent, track(new THREE.BoxGeometry(dashW, 0.24, 0.24)), matteBlack, x, wheelY - 0.22, wheelZ + 0.26);
    add(parent, track(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 14)).rotateX(Math.PI / 2), headLensMat, x - 0.16, wheelY - 0.12, wheelZ + 0.135);
    add(parent, track(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 14)).rotateX(Math.PI / 2), amberMat, x, wheelY - 0.12, wheelZ + 0.135);
    add(parent, track(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 14)).rotateX(Math.PI / 2), tailRedMat, x + 0.16, wheelY - 0.12, wheelZ + 0.135);
    if (modernScreen) {
      // Side armrest GPS/telemetry LCD display on modern tractors, trucks & combines
      const screenMat = track(
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.75, roughness: 0.18 }),
      );
      add(parent, track(new THREE.BoxGeometry(0.24, 0.16, 0.03)), matteBlack, x - 0.34, wheelY - 0.04, wheelZ + 0.10, 0, 0.35, 0);
      add(parent, track(new THREE.BoxGeometry(0.20, 0.12, 0.02)), screenMat, x - 0.33, wheelY - 0.04, wheelZ + 0.088, 0, 0.35, 0);
    }
    // Tilted steering column shaft + collar + 4-spoke steering wheel + chrome hub
    add(parent, track(new THREE.CylinderGeometry(0.028, 0.034, 0.44, 10)).rotateX(Math.PI / 2), darkMetal, x, wheelY - 0.14, wheelZ + 0.18, tiltX, 0, 0);
    const sw = new THREE.Group();
    sw.position.set(x, wheelY, wheelZ);
    sw.rotation.x = tiltX;
    parent.add(sw);
    add(sw, track(new THREE.TorusGeometry(wheelR, 0.022, 10, 26)), matteBlack);
    add(sw, track(new THREE.CylinderGeometry(0.048, 0.048, 0.045, 14)).rotateX(Math.PI / 2), chrome);
    for (let sp = 0; sp < 4; sp++) {
      const a = (sp * Math.PI) / 2;
      add(sw, track(new THREE.BoxGeometry(0.015, wheelR, 0.014)), matteBlack, Math.sin(a) * (wheelR * 0.5), Math.cos(a) * (wheelR * 0.5), 0, 0, 0, -a);
    }
    // Twin gearshift / hydraulic levers with colored knobs + 3 floor pedals
    for (const [lx, kMat] of [
      [-0.26, tailRedMat],
      [0.26, amberMat],
    ] as const) {
      add(parent, track(new THREE.CylinderGeometry(0.013, 0.013, 0.38, 8)), darkMetal, x + lx, wheelY - 0.40, wheelZ + 0.04, -0.18, 0, 0);
      add(parent, track(new THREE.SphereGeometry(0.028, 8, 8)), kMat, x + lx, wheelY - 0.21, wheelZ - 0.01);
    }
    for (const px of [-0.13, 0, 0.13]) {
      add(parent, track(new THREE.BoxGeometry(0.068, 0.02, 0.11)), matteBlack, x + px, wheelY - 0.62, wheelZ + 0.16, -0.5, 0, 0);
    }
  };

  let wheelRadius = 0.72;
  let spotOriginY = 1.1;
  let spotOriginZ = 2.4;
  let spotSpreadX = 0.72;

  if (kind === 't150k') {
    // =========================================================================
    // ХТЗ Т-150К (TRUE Articulated Center-Pivot 4x4 Tractor — «Переломка»!)
    // Front semi-frame (hood + cab + front fixed wheels) & Rear semi-frame
    // (rear fixed wheels + fuel tank + rear hitch) fold cleanly at the central hinge!
    // =========================================================================
    wheelRadius = 0.78;
    spotOriginY = 1.25;
    spotOriginZ = 2.45;
    spotSpreadX = 0.78;

    const hingeZ = -0.35;
    const frontAxleZ = 1.48;
    const rearAxleZ = -1.62;
    const trackHalf = 1.06;

    // Central articulation pivot groups (both centered at z = hingeZ)
    frontFramePivot = new THREE.Group();
    frontFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(frontFramePivot);
    const frontHalf = new THREE.Group();
    frontHalf.position.set(0, 0, -hingeZ);
    frontFramePivot.add(frontHalf);

    rearFramePivot = new THREE.Group();
    rearFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(rearFramePivot);
    const rearHalf = new THREE.Group();
    rearHalf.position.set(0, 0, -hingeZ);
    rearFramePivot.add(rearHalf);

    // Central vertical articulation hinge yoke + twin steering hydraulic cylinders at waist
    add(tiltGroup, track(new THREE.CylinderGeometry(0.18, 0.18, 0.72, 16)), darkMetal, 0, 0.98, hingeZ);
    add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.12, 0.46)), darkMetal, 0, 1.28, hingeZ);
    add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.12, 0.46)), darkMetal, 0, 0.68, hingeZ);
    for (const side of [-1, 1]) {
      add(frontHalf, track(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 10)).rotateX(Math.PI / 2), darkMetal, side * 0.48, 0.96, hingeZ + 0.12);
      add(rearHalf, track(new THREE.CylinderGeometry(0.032, 0.032, 0.62, 10)).rotateX(Math.PI / 2), chrome, side * 0.48, 0.96, hingeZ - 0.18);
    }

    // FRONT FIXED AXLE & WHEELS (NO wheel steering knuckles — turns by folding the frame!)
    add(frontHalf, track(new THREE.CylinderGeometry(0.14, 0.14, 2.0, 14)).rotateZ(Math.PI / 2), darkMetal, 0, wheelRadius, frontAxleZ);
    add(frontHalf, track(new THREE.SphereGeometry(0.24, 12, 10)), darkMetal, 0, wheelRadius, frontAxleZ);
    for (const side of [-1, 1] as const) {
      const w = createAgriWheel(wheelRadius, 0.52, creamWhite, side, 18);
      w.position.set(side * trackHalf, wheelRadius, frontAxleZ);
      frontHalf.add(w);
      wheels.push(w);
    }

    // REAR FIXED AXLE & WHEELS (mounted strictly to rear articulated semi-frame!)
    add(rearHalf, track(new THREE.CylinderGeometry(0.14, 0.14, 2.0, 14)).rotateZ(Math.PI / 2), darkMetal, 0, wheelRadius, rearAxleZ);
    add(rearHalf, track(new THREE.SphereGeometry(0.24, 12, 10)), darkMetal, 0, wheelRadius, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const w = createAgriWheel(wheelRadius, 0.52, creamWhite, side, 18);
      w.position.set(side * trackHalf, wheelRadius, rearAxleZ);
      rearHalf.add(w);
      wheels.push(w);
    }

    // Front & Rear Split Chassis Frame Beams meeting cleanly at hingeZ
    add(frontHalf, track(new THREE.BoxGeometry(0.92, 0.34, 2.85)), darkMetal, 0, 0.96, 1.15);
    add(rearHalf, track(new THREE.BoxGeometry(0.88, 0.32, 2.15)), darkMetal, 0, 0.96, -1.52);

    // Tall long T-150K hood + silver angled front mesh grille + louvered white/grey side engine doors
    add(frontHalf, track(new THREE.BoxGeometry(1.18, 1.06, 2.08)), paintMaterial, 0, 1.66, 1.56);
    add(frontHalf, track(new THREE.BoxGeometry(1.20, 1.08, 0.22)), greyPanel, 0, 1.66, 2.62, -0.09, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(1.06, 0.96, 0.05)), creamWhite, 0, 1.66, 2.73, -0.09, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(0.05, 0.96, 0.06)), darkMetal, 0, 1.66, 2.75, -0.09, 0, 0);
    for (const side of [-1, 1]) {
      add(frontHalf, track(new THREE.BoxGeometry(0.05, 0.62, 1.38)), creamWhite, side * 0.60, 1.66, 1.60);
      for (let slot = 0; slot < 4; slot++) {
        add(frontHalf, track(new THREE.BoxGeometry(0.06, 0.03, 0.95)), darkMetal, side * 0.615, 1.84 - slot * 0.12, 1.60);
      }
      // Front round headlamps + amber turn markers on front lower side brackets
      add(frontHalf, track(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16)).rotateX(Math.PI / 2), matteBlack, side * 0.72, 1.32, 2.24);
      add(frontHalf, track(new THREE.CircleGeometry(0.095, 16)), headLensMat, side * 0.72, 1.32, 2.315);
      add(frontHalf, track(new THREE.BoxGeometry(0.14, 0.08, 0.08)), amberMat, side * 0.72, 1.16, 2.24);
      // Front fenders attached to frontHalf (generous clearance above tire lugs)
      add(frontHalf, track(new THREE.BoxGeometry(0.62, 0.08, 1.44)), paintMaterial, side * 1.04, 1.74, frontAxleZ - 0.06);
      // Entry ladder steps on frontHalf under cab door
      add(frontHalf, track(new THREE.BoxGeometry(0.32, 0.04, 0.36)), darkMetal, side * 0.86, 0.88, 0.32);
      add(frontHalf, track(new THREE.BoxGeometry(0.32, 0.04, 0.36)), darkMetal, side * 0.86, 1.24, 0.32);
      // Rear fenders attached to rearHalf — elevated clear of lugs with rear wing slanting BACKWARD (-Z)!
      add(rearHalf, track(new THREE.BoxGeometry(0.62, 0.08, 1.54)), paintMaterial, side * 1.04, 1.74, rearAxleZ + 0.04);
      add(rearHalf, track(new THREE.BoxGeometry(0.62, 0.46, 0.06)), paintMaterial, side * 1.04, 1.54, -2.44, 0.46, 0, 0);
      add(rearHalf, track(new THREE.BoxGeometry(0.22, 0.09, 0.05)), tailRedMat, side * 1.04, 1.54, -2.48, 0.46, 0, 0);
    }

    // Iconic large horizontal black air filter barrel + tall vertical black exhaust stack (left side +X)
    add(frontHalf, track(new THREE.CylinderGeometry(0.19, 0.19, 0.72, 18)).rotateX(Math.PI / 2), matteBlack, 0.76, 1.92, 1.02);
    add(frontHalf, track(new THREE.CylinderGeometry(0.085, 0.095, 1.18, 14)), matteBlack, 0.76, 2.52, 1.08);
    add(frontHalf, track(new THREE.CylinderGeometry(0.14, 0.10, 0.12, 14)), matteBlack, 0.76, 3.12, 1.08);
    add(frontHalf, track(new THREE.CylinderGeometry(0.055, 0.055, 1.05, 12)), greyPanel, -0.68, 2.42, 1.48);

    // Glazed trapezoidal T-150K Cab mounted solidly on FRONT semi-frame (just ahead of articulation hinge!)
    const cabCenterZ = 0.22;
    add(frontHalf, track(new THREE.BoxGeometry(1.56, 0.56, 1.28)), paintMaterial, 0, 1.66, cabCenterZ);
    for (const sx of [-0.72, 0.72]) {
      add(frontHalf, track(new THREE.BoxGeometry(0.09, 0.96, 0.09)), paintMaterial, sx, 2.38, cabCenterZ + 0.56, -0.14, 0, 0);
      add(frontHalf, track(new THREE.BoxGeometry(0.09, 0.96, 0.09)), paintMaterial, sx, 2.38, cabCenterZ - 0.58);
    }
    add(frontHalf, track(new THREE.BoxGeometry(1.56, 0.12, 1.28)), paintMaterial, 0, 2.86, cabCenterZ - 0.02);
    for (const lx of [-0.22, 0, 0.22]) {
      add(frontHalf, track(new THREE.SphereGeometry(0.045, 10, 8)), amberMat, lx, 2.95, cabCenterZ + 0.48);
    }
    add(frontHalf, track(new THREE.BoxGeometry(1.36, 0.82, 0.04)), glassMat, 0, 2.38, cabCenterZ + 0.58, -0.14, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(1.36, 0.82, 0.04)), glassMat, 0, 2.38, cabCenterZ - 0.60);
    add(frontHalf, track(new THREE.BoxGeometry(0.04, 0.82, 1.06)), glassMat, 0.75, 2.38, cabCenterZ);
    add(frontHalf, track(new THREE.BoxGeometry(0.04, 0.82, 1.06)), glassMat, -0.75, 2.38, cabCenterZ);
    add(frontHalf, track(new THREE.BoxGeometry(0.52, 0.46, 0.44)), seatMat, 0.22, 2.02, cabCenterZ - 0.14);
    addCabInterior(frontHalf, { x: 0.22, wheelY: 2.26, wheelZ: cabCenterZ + 0.24, dashW: 0.96 });
    for (const side of [-1, 1]) {
      add(frontHalf, track(new THREE.BoxGeometry(0.24, 0.03, 0.03)), matteBlack, side * 0.88, 2.48, cabCenterZ + 0.44);
      add(frontHalf, track(new THREE.BoxGeometry(0.06, 0.26, 0.12)), matteBlack, side * 0.98, 2.42, cabCenterZ + 0.44);
    }

    // Rear Fuel Tank & 3-Point Hitch on REAR semi-frame!
    add(rearHalf, track(new THREE.BoxGeometry(1.16, 0.62, 0.75)), paintMaterial, 0, 1.46, -1.55);
    addRearHitch(rearHalf, -2.35, 0.92);
  } else if (kind === 'k700') {
    // =========================================================================
    // К-700 «КІРОВЕЦЬ» (Giant TRUE Articulated Center-Pivot Tractor — «Переломка»!)
    // =========================================================================
    wheelRadius = 0.84;
    spotOriginY = 1.38;
    spotOriginZ = 2.85;
    spotSpreadX = 0.82;

    const hingeZ = -0.45;
    const frontAxleZ = 1.56;
    const rearAxleZ = -1.72;
    const trackHalf = 1.14;

    frontFramePivot = new THREE.Group();
    frontFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(frontFramePivot);
    const frontHalf = new THREE.Group();
    frontHalf.position.set(0, 0, -hingeZ);
    frontFramePivot.add(frontHalf);

    rearFramePivot = new THREE.Group();
    rearFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(rearFramePivot);
    const rearHalf = new THREE.Group();
    rearHalf.position.set(0, 0, -hingeZ);
    rearFramePivot.add(rearHalf);

    // Central articulation pivot yoke & hydraulic cylinders
    add(tiltGroup, track(new THREE.CylinderGeometry(0.22, 0.22, 0.78, 16)), darkMetal, 0, 1.06, hingeZ);
    for (const side of [-1, 1]) {
      add(frontHalf, track(new THREE.CylinderGeometry(0.065, 0.065, 0.78, 10)).rotateX(Math.PI / 2), darkMetal, side * 0.54, 1.06, hingeZ + 0.14);
      add(rearHalf, track(new THREE.CylinderGeometry(0.036, 0.036, 0.66, 10)).rotateX(Math.PI / 2), chrome, side * 0.54, 1.06, hingeZ - 0.18);
    }

    // Front Fixed Axle & Giant Wheels (on frontHalf)
    add(frontHalf, track(new THREE.CylinderGeometry(0.16, 0.16, 2.16, 14)).rotateZ(Math.PI / 2), darkMetal, 0, wheelRadius, frontAxleZ);
    for (const side of [-1, 1] as const) {
      const w = createAgriWheel(wheelRadius, 0.58, paintMaterial, side, 18);
      w.position.set(side * trackHalf, wheelRadius, frontAxleZ);
      frontHalf.add(w);
      wheels.push(w);
    }
    // Rear Fixed Axle & Giant Wheels (on rearHalf)
    add(rearHalf, track(new THREE.CylinderGeometry(0.16, 0.16, 2.16, 14)).rotateZ(Math.PI / 2), darkMetal, 0, wheelRadius, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const w = createAgriWheel(wheelRadius, 0.58, paintMaterial, side, 18);
      w.position.set(side * trackHalf, wheelRadius, rearAxleZ);
      rearHalf.add(w);
      wheels.push(w);
    }

    // Split Articulated Heavy Frame + Front Bumper
    add(frontHalf, track(new THREE.BoxGeometry(1.06, 0.40, 3.15)), darkMetal, 0, 1.06, 1.25);
    add(rearHalf, track(new THREE.BoxGeometry(1.02, 0.38, 2.25)), darkMetal, 0, 1.06, -1.65);
    add(frontHalf, track(new THREE.BoxGeometry(1.56, 0.42, 0.34)), darkMetal, 0, 1.12, 2.90);

    // Massive K-700 Hood with side cooling vents & bold dark radiator grille
    add(frontHalf, track(new THREE.BoxGeometry(1.42, 1.12, 2.38)), paintMaterial, 0, 1.82, 1.66);
    add(frontHalf, track(new THREE.BoxGeometry(1.24, 0.94, 0.08)), matteBlack, 0, 1.82, 2.86);
    for (let g = 0; g < 6; g++) {
      add(frontHalf, track(new THREE.BoxGeometry(1.18, 0.04, 0.06)), greyPanel, 0, 2.18 - g * 0.14, 2.89);
    }
    for (const side of [-1, 1]) {
      add(frontHalf, track(new THREE.BoxGeometry(0.06, 0.62, 1.42)), matteBlack, side * 0.72, 1.84, 1.72);
      add(frontHalf, track(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 16)).rotateX(Math.PI / 2), matteBlack, side * 0.84, 1.50, 2.62);
      add(frontHalf, track(new THREE.CircleGeometry(0.10, 16)), headLensMat, side * 0.84, 1.50, 2.695);
      add(frontHalf, track(new THREE.CylinderGeometry(0.16, 0.16, 0.68, 14)), matteBlack, side * 0.82, 2.15, 0.92);
      add(frontHalf, track(new THREE.BoxGeometry(0.68, 0.09, 1.62)), paintMaterial, side * 1.12, 1.88, frontAxleZ);
      add(rearHalf, track(new THREE.BoxGeometry(0.68, 0.09, 1.62)), paintMaterial, side * 1.12, 1.88, rearAxleZ + 0.04);
      add(rearHalf, track(new THREE.BoxGeometry(0.68, 0.48, 0.07)), paintMaterial, side * 1.12, 1.67, -2.58, 0.46, 0, 0);
      add(rearHalf, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 1.12, 1.67, -2.625, 0.46, 0, 0);
    }
    add(frontHalf, track(new THREE.CylinderGeometry(0.08, 0.09, 1.25, 12)), matteBlack, 0.65, 2.86, 1.15);

    // Tall Spacious K-700 Cab mounted cleanly on FRONT semi-frame ahead of hingeZ!
    const kCabZ = 0.25;
    add(frontHalf, track(new THREE.BoxGeometry(1.76, 0.56, 1.44)), paintMaterial, 0, 1.82, kCabZ);
    for (const sx of [-0.82, 0.82]) {
      add(frontHalf, track(new THREE.BoxGeometry(0.10, 1.02, 0.10)), paintMaterial, sx, 2.56, kCabZ + 0.66, -0.10, 0, 0);
      add(frontHalf, track(new THREE.BoxGeometry(0.10, 1.02, 0.10)), paintMaterial, sx, 2.56, kCabZ - 0.66);
    }
    add(frontHalf, track(new THREE.BoxGeometry(1.86, 0.14, 1.52)), creamWhite, 0, 3.08, kCabZ);
    add(frontHalf, track(new THREE.BoxGeometry(1.56, 0.88, 0.04)), glassMat, 0, 2.58, kCabZ + 0.68, -0.10, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(1.56, 0.88, 0.04)), glassMat, 0, 2.58, kCabZ - 0.68);
    add(frontHalf, track(new THREE.BoxGeometry(0.04, 0.88, 1.24)), glassMat, 0.85, 2.58, kCabZ);
    add(frontHalf, track(new THREE.BoxGeometry(0.04, 0.88, 1.24)), glassMat, -0.85, 2.58, kCabZ);
    add(frontHalf, track(new THREE.BoxGeometry(0.56, 0.50, 0.46)), seatMat, 0, 2.18, kCabZ - 0.15);
    addCabInterior(frontHalf, { x: 0, wheelY: 2.42, wheelZ: kCabZ + 0.26, wheelR: 0.21, dashW: 1.08 });

    // Rear Fuel & Hydraulic Box + Heavy Hitch on REAR semi-frame!
    add(rearHalf, track(new THREE.BoxGeometry(1.24, 0.72, 1.15)), paintMaterial, 0, 1.62, -1.78);
    addRearHitch(rearHalf, -2.55, 0.98);
  } else if (kind === 'johnDeere') {
    // =========================================================================
    // JOHN DEERE 8R (Modern Heavy Tractor matching uploaded photo 6!)
    // =========================================================================
    wheelRadius = 0.78;
    spotOriginY = 1.56;
    spotOriginZ = 2.15;
    spotSpreadX = 0.45;

    const frontR = 0.58;
    const rearR = 0.82;
    const frontAxleZ = 1.48;
    const rearAxleZ = -1.18;

    // Front medium steering wheels + Rear giant drive wheels with signature YELLOW rims!
    add(tiltGroup, track(new THREE.CylinderGeometry(0.12, 0.12, 1.88, 12)).rotateZ(Math.PI / 2), darkMetal, 0, frontR, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.15, 0.15, 2.08, 12)).rotateZ(Math.PI / 2), darkMetal, 0, rearR, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 0.98, frontR, frontAxleZ);
      const fw = createAgriWheel(frontR, 0.42, jdYellow, side, 16);
      fPivot.add(fw);
      // Curved black front mudguard steering with the wheel — well clear of lugs & flaring backward!
      const jdFrontMud = createWheelArchGeo(frontR + 0.085, frontR + 0.125, 0.46, Math.PI * 0.28, Math.PI * 0.80, 20);
      add(fPivot, jdFrontMud, matteBlack, 0, 0, 0);
      add(fPivot, track(new THREE.BoxGeometry(0.06, 0.38, 0.07)), darkMetal, -side * 0.22, frontR * 0.65, -0.14, -0.32, 0, 0);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createAgriWheel(rearR, 0.56, jdYellow, side, 18);
      rw.position.set(side * 1.06, rearR, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Chassis core + sculpted front 3-point hitch & green front ballast weight
    add(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.46, 3.65)), darkMetal, 0, 0.96, 0.12);
    // Green front weight carrier & ballast block (signature 8R look!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.98, 0.56, 0.54)), paintMaterial, 0, 0.96, 2.28);
    add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.44, 0.48)), paintMaterial, 0.52, 0.86, 2.18);
    add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.44, 0.48)), paintMaterial, -0.52, 0.86, 2.18);

    // Sculpted sloped John Deere Green Hood + Yellow Racing Stripe + Pure Brand Nameplate (no model number)
    add(tiltGroup, track(new THREE.BoxGeometry(1.16, 0.78, 2.04)), paintMaterial, 0, 1.56, 1.06, 0.08, 0, 0);
    const jdHoodBadgeMat = makeCrispBadgeMaterial(track, 'JOHN DEERE', {
      bg: '#1b6423',
      fg: '#facc15',
      border: '#facc15',
      aspect: 7.4,
    });
    addSideBadgePair(tiltGroup, track, jdHoodBadgeMat, matteBlack, {
      xAbs: 0.582,
      y: 1.72,
      z: 0.96,
      length: 1.28,
      height: 0.17,
      pitchX: 0.08,
    });
    // Signature yellow stripe along both sides of hood
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.03, 0.07, 1.98)), jdYellow, side * 0.585, 1.58, 1.06, 0.08, 0, 0);
      // Black side intake vents near front
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.42, 0.68)), matteBlack, side * 0.585, 1.40, 1.58);
      // Wide sculpted curved rear fenders over giant rear tires + backward-flaring tail lip!
      const jdRearGreen = createWheelArchGeo(rearR + 0.095, rearR + 0.155, 0.44, Math.PI * 0.20, Math.PI * 0.80, 24);
      const jdRearBlack = createWheelArchGeo(rearR + 0.090, rearR + 0.160, 0.24, Math.PI * 0.18, Math.PI * 0.80, 24);
      add(tiltGroup, jdRearGreen, paintMaterial, side * 0.98, rearR, rearAxleZ);
      add(tiltGroup, jdRearBlack, matteBlack, side * 1.28, rearR, rearAxleZ);
      add(tiltGroup, track(new THREE.BoxGeometry(0.64, 0.28, 0.06)), matteBlack, side * 1.08, 1.26, -2.01, 0.52, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.22, 0.09, 0.05)), tailRedMat, side * 1.08, 1.28, -2.05, 0.52, 0, 0);
    }
    // Black angled front radiator grille + prominent bright WHITE LED rectangular headlights (matching photo 6!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.10, 0.76, 0.12)), matteBlack, 0, 1.44, 2.08, 0.14, 0, 0);
    // Front grille horizontal mesh ribs
    for (let r = 0; r < 5; r++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.94, 0.025, 0.03)), darkMetal, 0, 1.18 + r * 0.10, 2.13 + r * 0.014, 0.14, 0, 0);
    }
    // Twin bright white main rectangular LED headlights sitting cleanly IN FRONT of the upper grille brow!
    for (const side of [-1, 1]) {
      // Dark housing + chrome reflector bezel + bright white LED lens protruding clearly forward at z = 2.225
      add(tiltGroup, track(new THREE.BoxGeometry(0.38, 0.17, 0.07)), matteBlack, side * 0.32, 1.75, 2.18, 0.14, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.35, 0.14, 0.04)), chrome, side * 0.32, 1.75, 2.205, 0.14, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.31, 0.11, 0.03)), headLensMat, side * 0.32, 1.75, 2.225, 0.14, 0, 0);
      // Outer corner white LED work lamps wrapping the front hood corners (signature 8R look!)
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.13, 0.16)), matteBlack, side * 0.56, 1.74, 2.06, 0.08, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.10, 0.13)), headLensMat, side * 0.59, 1.74, 2.07, 0.08, 0, 0);
    }
    // Yellow front JD emblem badge cleanly proud of grille center
    add(tiltGroup, track(new THREE.BoxGeometry(0.20, 0.15, 0.04)), jdYellow, 0, 1.56, 2.18, 0.14, 0, 0);

    // Panoramic 4-Pillar Modern Glass Cab + Green Roof Canopy
    add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.36, 1.52)), darkMetal, 0, 1.46, -0.78);
    for (const sx of [-0.68, 0.68]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 1.18, 0.08)), matteBlack, sx, 2.22, -0.06, -0.10, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 1.18, 0.08)), matteBlack, sx, 2.22, -1.48);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.56, 0.16, 1.66)), paintMaterial, 0, 2.86, -0.78);
    // Roof LED worklight bars front & rear
    add(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.07, 0.06)), headLensMat, 0, 2.84, 0.06);
    add(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.07, 0.06)), headLensMat, 0, 2.84, -1.62);
    // Clear panoramic windows all around
    add(tiltGroup, track(new THREE.BoxGeometry(1.30, 1.04, 0.04)), glassMat, 0, 2.24, -0.04, -0.10, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.30, 1.04, 0.04)), glassMat, 0, 2.24, -1.50);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.04, 1.34)), glassMat, 0.70, 2.24, -0.77);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.04, 1.34)), glassMat, -0.70, 2.24, -0.77);
    // Interior seat, modern LCD telemetry console & steering cockpit
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.50, 0.46)), seatMat, 0, 1.88, -0.92);
    addCabInterior(tiltGroup, { x: 0, wheelY: 2.16, wheelZ: -0.44, wheelR: 0.19, dashW: 0.96, modernScreen: true });

    // Right A-pillar Exhaust Stack + Left Entry Ladder + Mirrors + Red/White Warning Signs
    add(tiltGroup, track(new THREE.CylinderGeometry(0.075, 0.085, 1.65, 12)), matteBlack, -0.76, 2.08, 0.12);
    for (let st = 0; st < 4; st++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.04, 0.24)), paintMaterial, 0.76, 0.62 + st * 0.24, -0.22);
    }
    const warnMat = track(new THREE.MeshStandardMaterial({ map: track(makeWarningStripesTexture()), roughness: 0.4 }));
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.34, 0.03, 0.03)), matteBlack, side * 0.88, 2.52, -0.10);
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.28, 0.14)), matteBlack, side * 1.04, 2.44, -0.10);
      // Striped warning marker plaques at rear cab corners
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.28, 0.04)), warnMat, side * 1.08, 2.24, -1.48);
    }
    addRearHitch(tiltGroup, -2.05, 0.92);
  } else if (kind === 'man') {
    // =========================================================================
    // MAN TGX (Highly Detailed 6x4 Euro Semi-Truck Tractor Unit: Engine under cab,
    // Fifth-Wheel Semi-Trailer Coupling, Suzie Air Hoses & Catwalk Deck!)
    // =========================================================================
    wheelRadius = 0.52;
    spotOriginY = 1.06;
    spotOriginZ = 2.75;
    spotSpreadX = 0.88;

    const engineBlockMat = track(new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.58, metalness: 0.65 }));
    const redHoseMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 }));
    const yellowHoseMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 }));
    const greasePlateMat = track(new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.35, metalness: 0.78 }));

    const axles = [1.85, -1.25, -2.42];
    for (let ai = 0; ai < axles.length; ai++) {
      const isFront = ai === 0;
      add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 1.92, 12)).rotateZ(Math.PI / 2), darkMetal, 0, wheelRadius, axles[ai]);
      if (!isFront) {
        // Rear tandem differential pumpkin housings
        add(tiltGroup, track(new THREE.SphereGeometry(0.20, 12, 10)), engineBlockMat, 0, wheelRadius, axles[ai]);
      }
      for (const side of [-1, 1] as const) {
        const pivot = new THREE.Group();
        pivot.position.set(side * (isFront ? 0.98 : 0.92), wheelRadius, axles[ai]);
        const w = createTruckWheel(wheelRadius, 0.30, !isFront, side);
        pivot.add(w);
        tiltGroup.add(pivot);
        wheels.push(w);
        if (isFront) frontSteerPivots.push(pivot);
      }
    }

    // 1. STEEL 6x4 CHASSIS LADDER FRAME, CROSSMEMBERS, DRIVESHAFT & DIESEL ENGINE UNDER CAB
    for (const sx of [-0.42, 0.42]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.26, 6.0)), darkMetal, sx, 0.78, -0.18);
    }
    for (const cz of [2.52, 1.65, 0.45, -0.48, -1.25, -1.84, -2.42, -3.12]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.88, 0.16, 0.10)), darkMetal, 0, 0.78, cz);
    }
    // Central Transmission & Driveshaft from engine under cab to both rear axles
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.40, 0.85)), engineBlockMat, 0, 0.72, 0.75);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.065, 0.065, 3.05, 10)).rotateX(Math.PI / 2), engineBlockMat, 0, 0.60, -0.92);

    // Detailed D26 Inline-6 Diesel Engine under the Cab (visible from underneath, sides & front grille!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.66, 1.18)), engineBlockMat, 0, 0.96, 1.72); // main cast-iron block
    add(tiltGroup, track(new THREE.BoxGeometry(0.56, 0.16, 1.08)), matteBlack, 0, 1.32, 1.72); // ribbed valve cover
    add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.20, 0.92)), darkMetal, 0, 0.56, 1.72); // oil sump pan
    add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 0.30, 12)).rotateX(Math.PI / 2), aluminum, -0.40, 1.06, 1.56); // turbocharger
    add(tiltGroup, track(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 10)).rotateX(Math.PI / 2), chrome, -0.40, 1.16, 1.98); // charge air pipe
    add(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10)), jdYellow, 0.14, 1.42, 2.02); // oil filler cap
    add(tiltGroup, track(new THREE.BoxGeometry(0.96, 0.64, 0.12)), darkMetal, 0, 0.94, 2.42); // front intercooler & radiator core

    // Right Main Fuel Tank (+X) in dark gunmetal with straps & filler cap + Left AdBlue/DPF/Battery + Air Tanks (-X)
    add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.50, 1.48)), darkMetal, 0.80, 0.76, -0.05);
    for (const sz of [-0.48, 0.38]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.57, 0.53, 0.05)), matteBlack, 0.80, 0.76, sz);
    }
    add(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12)), chrome, 0.80, 1.04, 0.48);
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.48, 0.76)), darkMetal, -0.80, 0.75, 0.25); // Euro-6 DPF muffler box
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.42, 0.52)), matteBlack, -0.80, 0.75, -0.48); // battery/AdBlue box
    // Twin pressurized air-brake reservoirs tucked cleanly inside chassis
    for (const ry of [0.64, 0.82]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 12)).rotateX(Math.PI / 2), darkMetal, -0.62, ry, -0.58);
    }

    // 2. DETAILED FIFTH-WHEEL SEMI-TRAILER COUPLING («СІДЛО» КРІПЛЕННЯ НАПІВПРИЧЕПА) AT REAR!
    const fwZ = -1.82;
    // Heavy bolted steel mounting baseplate & angled trailer lead-in ramps
    add(tiltGroup, track(new THREE.BoxGeometry(1.04, 0.07, 1.14)), darkMetal, 0, 0.94, fwZ);
    for (const side of [-1, 1]) {
      // Rocking trunnion support pedestals bolted to chassis rails
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.16, 0.34)), engineBlockMat, side * 0.38, 1.03, fwZ);
      // Rear guide lead-in ramps on tail of chassis for sliding semi-trailer kingpin up onto the saddle
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.12, 0.56)), darkMetal, side * 0.42, 0.90, -2.84, -0.22, 0, 0);
    }
    // Horseshoe Cast-Iron Fifth-Wheel Saddle Plate — ROUND nose faces cab (+Z), V-throat opens REARWARD (-Z)!
    const fwShape = new THREE.Shape();
    fwShape.absarc(0, 0, 0.54, -Math.PI * 0.28, Math.PI * 1.28, false); // rounded front (+Y -> +Z after rotateX(+PI/2))
    fwShape.lineTo(-0.34, -0.44);
    fwShape.lineTo(-0.10, -0.06); // left V-throat jaw tapering into central kingpin lock
    fwShape.absarc(0, 0, 0.09, Math.PI * 1.1, -Math.PI * 0.1, true); // kingpin socket
    fwShape.lineTo(0.34, -0.44); // right V-throat jaw
    fwShape.closePath();
    const fwGeo = track(
      new THREE.ExtrudeGeometry(fwShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.014,
        bevelSegments: 2,
      }),
    );
    fwGeo.rotateX(Math.PI / 2); // +Y -> +Z (rounded front toward cab), -Y -> -Z (V-throat open to the rear!)
    add(tiltGroup, fwGeo, greasePlateMat, 0, 1.16, fwZ);
    // Side steel locking release handle + T-grip sticking out on right side of fifth-wheel
    add(tiltGroup, track(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8)).rotateZ(Math.PI / 2), chrome, 0.56, 1.07, fwZ + 0.04);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.04, 0.14)), redHoseMat, 0.80, 1.07, fwZ + 0.04);

    // 3. BEHIND-CAB SERVICE GANTRY & COILED SUZIE AIR/ABS HOSES (clean dark steel frame — no bulky grey slabs!)
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 1.38, 0.07)), darkMetal, side * 0.46, 1.66, 0.48);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.06, 0.09, 0.09)), darkMetal, 0, 2.34, 0.48);
    // Work floodlight on gantry illuminating the fifth-wheel coupling at night!
    add(tiltGroup, track(new THREE.BoxGeometry(0.18, 0.10, 0.08)), headLensMat, 0, 2.42, 0.44);
    // 3 Coiled Pneumatic & Electrical Suzie Hoses (Red brake, Yellow service, Black ABS) looping cleanly behind cab!
    const hoseSpecs: [number, THREE.Material][] = [
      [-0.24, redHoseMat],
      [0.0, yellowHoseMat],
      [0.24, matteBlack],
    ];
    for (const [hx, hMat] of hoseSpecs) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24;
        const coilA = t * Math.PI * 10;
        const droop = Math.sin(t * Math.PI) * 0.55;
        pts.push(
          new THREE.Vector3(
            hx + Math.cos(coilA) * 0.045,
            2.30 - droop - t * 0.68,
            0.42 - t * 0.46 + Math.sin(coilA) * 0.045,
          ),
        );
      }
      add(tiltGroup, track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.015, 6, false)), hMat);
    }

    // 4. PROPER CURVED REAR TANDEM MUDGUARD ARCHES ("НОРМАЛЬНІ НАДКОЛЕСНИКИ"), MUDFLAPS & TAILLIGHTS
    const plateMat = track(
      new THREE.MeshStandardMaterial({
        map: track(makeBadgeTexture('KA 7780 TG', '#f4f6f9', '#111827', '#1f2937')),
        roughness: 0.4,
      }),
    );
    const manFenderMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1a1d22,
        roughness: 0.72,
        metalness: 0.14,
        side: THREE.DoubleSide,
      }),
    );
    // Curved wraparound solid arch geometry for each rear wheel axle (hugging TOP of tire at wheelRadius = 0.52!)
    const rearArchGeo = createWheelArchGeo(0.57, 0.62, 0.72, Math.PI * 0.08, Math.PI * 0.92, 22);

    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.14, 0.12)), darkMetal, 0, 0.72, -3.14); // rear crossbeam
    add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.11, 0.03)), plateMat, 0, 0.72, -3.21); // rear plate
    for (const side of [-1, 1]) {
      // Sculpted curved half-round mudguards wrapping tightly OVER THE TOP of BOTH rear axles (-1.25 and -2.42)!
      for (const rz of [-1.25, -2.42]) {
        add(tiltGroup, rearArchGeo, manFenderMat, side * 0.92, wheelRadius, rz);
        // Steel fender mounting bracket rod into chassis rail
        add(tiltGroup, track(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8)).rotateZ(Math.PI / 2), darkMetal, side * 0.72, 0.74, rz - 0.52);
      }
      // Clean bridge strip joining the two tandem arches + rear rubber mudflaps
      add(tiltGroup, track(new THREE.BoxGeometry(0.70, 0.05, 0.24)), manFenderMat, side * 0.92, wheelRadius + 0.58, -1.835);
      add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.44, 0.035)), matteBlack, side * 0.92, 0.36, -3.02);
      // Multi-chamber taillight housing (red brake + amber blinker + white reverse)
      add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.14, 0.08)), matteBlack, side * 0.80, 0.72, -3.17);
      add(tiltGroup, track(new THREE.BoxGeometry(0.16, 0.10, 0.03)), tailRedMat, side * 0.71, 0.72, -3.22);
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.10, 0.03)), amberMat, side * 0.86, 0.72, -3.22);
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.10, 0.03)), headLensMat, side * 0.96, 0.72, -3.22);
    }

    // 5. TALL HIGH-ROOF MAN TGX SLEEPER CAB (modern European shape matching photo 4!)
    // Lower bumper & integrated headlight apron (with open lower engine-cooling grille!)
    add(tiltGroup, track(new THREE.BoxGeometry(2.38, 0.68, 0.42)), paintMaterial, 0, 0.92, 2.58);
    add(tiltGroup, track(new THREE.BoxGeometry(1.18, 0.48, 0.08)), matteBlack, 0, 0.88, 2.80);
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.12, 0.03)), plateMat, 0, 0.68, 2.81);
    // Clean Front Wheel Arch Curved Mudguards & Outer Trim Rims ("надколісники над передніми колесами")!
    const frontArchLiner = createWheelArchGeo(0.56, 0.61, 0.36, Math.PI * 0.06, Math.PI * 0.94, 22);
    const frontArchRim = createWheelArchGeo(0.56, 0.65, 0.065, Math.PI * 0.04, Math.PI * 0.96, 22);

    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.20, 0.05)), headLensMat, side * 0.86, 1.04, 2.79);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), headLensMat, side * 0.84, 0.76, 2.79);
      // Curved wheelhouse mudguard + painted outer arch rim cleanly OVER each front tire at z = 1.85!
      add(tiltGroup, frontArchLiner, manFenderMat, side * 0.98, wheelRadius, 1.85);
      add(tiltGroup, frontArchRim, paintMaterial, side * 1.18, wheelRadius, 1.85);
      // Clean recessed entry steps strictly BEHIND front wheel arch (z = 1.02)
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.04, 0.36)), darkMetal, side * 1.10, 0.64, 1.02);
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.04, 0.36)), darkMetal, side * 1.10, 0.94, 1.02);
    }

    // Main Sleeper Cab Body + Iconic Black MAN Grille with Chrome Bar & "MAN" Badge!
    add(tiltGroup, track(new THREE.BoxGeometry(2.36, 1.06, 2.12)), paintMaterial, 0, 1.76, 1.66);
    add(tiltGroup, track(new THREE.BoxGeometry(2.32, 0.36, 2.02)), paintMaterial, 0, 3.24, 1.60);
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.42, 0.68)), paintMaterial, 0, 3.52, 0.92, 0.28, 0, 0);
    // Front tinted aerodynamic sun visor + 3 roof marker lights
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.14, 0.28)), matteBlack, 0, 3.22, 2.68, 0.26, 0, 0);
    for (const lx of [-0.72, 0, 0.72]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.06, 0.06)), amberMat, lx, 3.36, 2.64);
    }
    // Corner pillars + back sleeper wall + rear cab air intake snorkel
    add(tiltGroup, track(new THREE.BoxGeometry(2.34, 1.04, 0.82)), paintMaterial, 0, 2.74, 1.02);
    add(tiltGroup, track(new THREE.BoxGeometry(0.18, 1.48, 0.22)), matteBlack, -0.96, 2.24, 0.56);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.96, 0.16)), paintMaterial, side * 1.12, 2.74, 2.58, 0.12, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.96, 0.16)), paintMaterial, side * 1.12, 2.74, 1.48);
      // Chrome door handle
      add(tiltGroup, track(new THREE.BoxGeometry(0.03, 0.06, 0.18)), chrome, side * 1.19, 1.98, 1.64);
    }
    // Signature MAN Black Upper Grille + Chrome Top Trim + MAN Logo
    const manBadgeMat = track(
      new THREE.MeshStandardMaterial({
        map: track(makeBadgeTexture('MAN', '#15181d', '#f1f5f9', '#374151')),
        roughness: 0.32,
        metalness: 0.3,
      }),
    );
    add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.56, 0.08)), matteBlack, 0, 1.82, 2.74);
    add(tiltGroup, track(new THREE.BoxGeometry(1.52, 0.06, 0.09)), chrome, 0, 2.12, 2.75);
    add(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.24, 0.05)), manBadgeMat, 0, 1.82, 2.79);

    // Huge Curved Windshield, Side Door Windows, Wipers & Tall Vertical Aero Mirrors
    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.90, 0.04)), glassMat, 0, 2.72, 2.64, 0.12, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.84, 1.02)), glassMat, 1.16, 2.72, 2.02);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.84, 1.02)), glassMat, -1.16, 2.72, 2.02);
    for (const wx of [-0.46, 0.42]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.03, 0.03)), matteBlack, wx, 2.34, 2.72, 0, 0, 0.25);
    }
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.05, 0.06)), matteBlack, side * 1.28, 3.02, 2.46);
      add(tiltGroup, track(new THREE.BoxGeometry(0.26, 0.04, 0.05)), matteBlack, side * 1.26, 2.34, 2.46);
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.66, 0.22)), matteBlack, side * 1.38, 2.70, 2.46);
    }
    // Interior seats, modern truck dashboard, gauges, LCD & 4-spoke steering cockpit
    add(tiltGroup, track(new THREE.BoxGeometry(1.96, 0.34, 0.46)), matteBlack, 0, 2.16, 2.34);
    add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.62, 0.48)), seatMat, 0.56, 2.18, 1.72);
    add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.62, 0.48)), seatMat, -0.56, 2.18, 1.72);
    addCabInterior(tiltGroup, { x: 0.56, wheelY: 2.42, wheelZ: 2.12, wheelR: 0.23, tiltX: 0.62, dashW: 0.88, modernScreen: true });
  } else if (kind === 'mtz82') {
    // =========================================================================
    // MTZ-82.1 "БЕЛАРУС" 4x4 (Faithfully Rebuilt to Photo 2!)
    // Bright blue narrow boxy upper hood + yellow "82.1 БЕЛАРУС" decals,
    // recessed black front grille with twin square lower headlights, exposed
    // dark diesel engine block & white oil filter underneath hood sides, tall
    // black-framed panoramic cab with white roof, twin round roof work lights +
    // 3 amber marker lamps, black curved front fenders, blue angled rear fenders!
    // =========================================================================
    wheelRadius = 0.74;
    spotOriginY = 1.24;
    spotOriginZ = 2.02;
    spotSpreadX = 0.24;

    const frontR = 0.50;
    const rearR = 0.76;
    const frontAxleZ = 1.46;
    const rearAxleZ = -1.12;

    // 4WD Portal Front Axle (with grey portal reduction gearboxes!) + Massive Rear Wheels (White Rims!)
    add(tiltGroup, track(new THREE.CylinderGeometry(0.085, 0.085, 1.56, 12)).rotateZ(Math.PI / 2), darkMetal, 0, frontR + 0.08, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 1.94, 12)).rotateZ(Math.PI / 2), darkMetal, 0, rearR, rearAxleZ);
    for (const side of [-1, 1] as const) {
      // Grey portal-axle outer drop-gear housings (signature Belarus 82.1 front axle!)
      add(tiltGroup, track(new THREE.CylinderGeometry(0.12, 0.13, 0.30, 12)), aluminum, side * 0.76, frontR + 0.04, frontAxleZ);
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 0.90, frontR, frontAxleZ);
      const fw = createAgriWheel(frontR, 0.30, whiteRim, side, 14);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      // Curved black front wheel mudguards sitting cleanly OVER TOP & REAR of each front wheel (zero lug contact!)
      const fMud = createWheelArchGeo(frontR + 0.08, frontR + 0.115, 0.34, Math.PI * 0.30, Math.PI * 0.82, 20);
      add(fPivot, fMud, matteBlack, 0, 0, 0);
      add(fPivot, track(new THREE.BoxGeometry(0.05, 0.36, 0.06)), darkMetal, -side * 0.16, frontR * 0.66, -0.12, -0.35, 0, 0);

      const rw = createAgriWheel(rearR, 0.42, whiteRim, side, 16);
      rw.position.set(side * 0.98, rearR, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Black Half-Frame Rails + Exposed Black Diesel Engine Block + White Oil Filter (clearly visible under blue hood!)
    for (const sx of [-0.30, 0.30]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.14, 2.55)), matteBlack, sx, 0.88, 0.56);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.52, 1.28)), darkMetal, 0, 1.18, 0.72);
    // White spin-on oil filter & fuel pump detail on engine left side (visible in Photo 2!)
    add(tiltGroup, track(new THREE.CylinderGeometry(0.065, 0.065, 0.19, 12)), whiteRim, 0.30, 1.24, 0.86);
    add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.18, 0.24)), aluminum, 0.30, 1.22, 0.58);

    // Signature Belarus 82.1 Blue Upper Hood + Side Nose Shroud + Black Slatted Front Radiator Grille
    add(tiltGroup, track(new THREE.BoxGeometry(0.76, 0.46, 1.66)), paintMaterial, 0, 1.62, 1.06);
    add(tiltGroup, track(new THREE.BoxGeometry(0.78, 0.82, 0.56)), paintMaterial, 0, 1.42, 1.62); // front blue cowl
    // Recessed black slatted grille (Photo 2!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.62, 0.54, 0.08)), matteBlack, 0, 1.54, 1.91);
    for (let g = 0; g < 5; g++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.58, 0.025, 0.04)), darkMetal, 0, 1.34 + g * 0.10, 1.94);
    }
    // Twin SQUARE Front Headlights embedded in black lower bezel right below the grille (exact Photo 2!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.64, 0.22, 0.08)), matteBlack, 0, 1.14, 1.91);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.20, 0.16, 0.04)), headLensMat, side * 0.19, 1.14, 1.955);
    }

    // Crisp, auto-fitted pure brand "БЕЛАРУС" decals along both upper hood sides (no model number!)
    const belarusBadgeMat = makeCrispBadgeMaterial(track, 'БЕЛАРУС', {
      bg: '#0077b6',
      fg: '#fde047',
      border: '#fde047',
      aspect: 6.4,
    });
    addSideBadgePair(tiltGroup, track, belarusBadgeMat, darkMetal, {
      xAbs: 0.382,
      y: 1.64,
      z: 1.06,
      length: 1.06,
      height: 0.165,
    });
    for (const side of [-1, 1]) {
      // 3-piece Belarus MTZ-82.1 rear mudguards ending cleanly at z = -0.33 so the cab door starts right in front of it!
      add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.44, 0.07)), paintMaterial, side * 0.98, 1.48, -0.42, -0.44, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.08, 1.18)), paintMaterial, side * 0.98, 1.68, -1.10);
      add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.52, 0.07)), paintMaterial, side * 0.98, 1.45, -1.79, 0.46, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.18, 0.09, 0.045)), tailRedMat, side * 0.98, 1.45, -1.835, 0.46, 0, 0);
      // Black lower cab step ladder directly below the cab door (z = -0.06, 3 crisp rungs!)
      for (let st = 0; st < 3; st++) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.04, 0.22)), matteBlack, side * 0.64, 0.64 + st * 0.24, -0.06);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.64, 0.04)), matteBlack, side * 0.78, 0.92, 0.04);
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.64, 0.04)), matteBlack, side * 0.78, 0.92, -0.16);
    }

    // Tall Right-Side Grey Muffler & Curved Exhaust Stack + Black Air Pre-Cleaner Cap!
    add(tiltGroup, track(new THREE.CylinderGeometry(0.085, 0.085, 0.52, 12)), aluminum, -0.36, 2.08, 1.32);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.045, 0.05, 0.84, 10)), darkMetal, -0.36, 2.66, 1.32);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.10, 0.11, 0.18, 12)), matteBlack, 0.0, 1.94, 0.48);

    // Tall Upright BLACK-FRAMED Panoramic Belarus 82.1 Safety Cab + White Roof Cap + Articulated Cab Doors!
    // Cab floor pan + lower rear bulkhead behind z = -0.38 (leaves full doorway z = +0.22..-0.38 unobstructed!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.38, 0.14, 1.62)), matteBlack, 0, 1.20, -0.57);
    add(tiltGroup, track(new THREE.BoxGeometry(1.38, 0.40, 0.98)), matteBlack, 0, 1.42, -0.89);
    add(tiltGroup, track(new THREE.BoxGeometry(1.32, 0.36, 0.12)), matteBlack, 0, 1.40, 0.22);
    for (const sx of [-0.65, 0.65]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.075, 1.56, 0.075)), matteBlack, sx, 2.04, 0.22, 0.04, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.075, 1.56, 0.075)), matteBlack, sx, 2.04, -0.38); // door hinge B-post right at fender edge!
      add(tiltGroup, track(new THREE.BoxGeometry(0.075, 1.56, 0.075)), matteBlack, sx, 2.04, -1.34);
    }
    // Upper black header + flat white roof cap
    add(tiltGroup, track(new THREE.BoxGeometry(1.44, 0.12, 1.64)), matteBlack, 0, 2.82, -0.56);
    add(tiltGroup, track(new THREE.BoxGeometry(1.46, 0.10, 1.66)), whiteRim, 0, 2.91, -0.56);
    // Twin ROUND front roof work spotlights + 3 amber clearance lights above windshield
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.095, 0.10, 0.09, 14)).rotateX(Math.PI / 2), matteBlack, side * 0.44, 2.94, 0.26);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14)).rotateX(Math.PI / 2), headLensMat, side * 0.44, 2.94, 0.315);
      // Rear round work spotlight + big mirrors on thin curved steel arms
      add(tiltGroup, track(new THREE.CylinderGeometry(0.085, 0.09, 0.08, 12)).rotateX(Math.PI / 2), matteBlack, side * 0.46, 2.74, -1.44);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12)).rotateX(Math.PI / 2), headLensMat, side * 0.46, 2.74, -1.49);
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.03, 0.03)), matteBlack, side * 0.80, 2.66, 0.28);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.30, 0.14)), matteBlack, side * 0.96, 2.58, 0.28);
      // Amber front cab turn indicators on A-pillars
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.14, 0.08)), amberMat, side * 0.70, 1.66, 0.22);
    }
    for (const ax of [-0.18, 0, 0.18]) {
      add(tiltGroup, track(new THREE.SphereGeometry(0.035, 8, 8)), amberMat, ax, 2.93, 0.27);
    }
    // Crystal-clear panoramic front, rear & fixed rear-quarter glazing (above the blue rear fender!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.24, 1.18, 0.04)), glassMat, 0, 2.16, 0.24, 0.04, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.24, 1.14, 0.04)), glassMat, 0, 2.16, -1.36);
    for (const side of [-1, 1] as const) {
      // Fixed rear side quarter window behind door B-post (z = -0.40 .. -1.32)
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.14, 0.90)), glassMat, side * 0.67, 2.16, -0.86);

      // Articulated Belarus MTZ-82.1 Cab Door — starts IMMEDIATELY where the fender ends (z = -0.38 -> +0.22)!
      const doorPivot = new THREE.Group();
      doorPivot.position.set(side * 0.67, 0, -0.38);
      tiltGroup.add(doorPivot);
      // Black steel perimeter door frame (rear hinge stile, front latch stile, top rail, waist bar, bottom sill)
      add(doorPivot, track(new THREE.BoxGeometry(0.048, 1.50, 0.055)), matteBlack, 0, 2.02, 0.03);
      add(doorPivot, track(new THREE.BoxGeometry(0.048, 1.50, 0.055)), matteBlack, 0, 2.02, 0.57);
      add(doorPivot, track(new THREE.BoxGeometry(0.048, 0.055, 0.60)), matteBlack, 0, 2.75, 0.30);
      add(doorPivot, track(new THREE.BoxGeometry(0.054, 0.075, 0.60)), paintMaterial, 0, 1.62, 0.30);
      add(doorPivot, track(new THREE.BoxGeometry(0.048, 0.055, 0.60)), matteBlack, 0, 1.29, 0.30);
      // Upper full-height door glass + lower visibility kick-glass
      add(doorPivot, track(new THREE.BoxGeometry(0.025, 1.07, 0.50)), glassMat, 0, 2.20, 0.30);
      add(doorPivot, track(new THREE.BoxGeometry(0.025, 0.27, 0.50)), glassMat, 0, 1.45, 0.30);
      // Exterior chrome door handle + black lock plate + twin rear steel hinges
      add(doorPivot, track(new THREE.BoxGeometry(0.036, 0.045, 0.14)), chrome, side * 0.042, 1.63, 0.48);
      add(doorPivot, track(new THREE.BoxGeometry(0.022, 0.068, 0.06)), matteBlack, side * 0.028, 1.63, 0.48);
      add(doorPivot, track(new THREE.CylinderGeometry(0.020, 0.020, 0.09, 8)), darkMetal, side * 0.030, 1.78, 0.0);
      add(doorPivot, track(new THREE.CylinderGeometry(0.020, 0.020, 0.09, 8)), darkMetal, side * 0.030, 2.52, 0.0);
      if (side > 0) leftDoorPivot = doorPivot;
      else rightDoorPivot = doorPivot;
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.48, 0.44)), seatMat, 0, 1.72, -0.84);
    addCabInterior(tiltGroup, { x: 0, wheelY: 2.04, wheelZ: -0.22, wheelR: 0.20, tiltX: 0.62, dashW: 0.86 });
    // Rear 3-point hitch
    addRearHitch(tiltGroup, -1.82, 0.72);
  } else if (kind === 'yumz6') {
    // =========================================================================
    // ЮМЗ-6АКЛ (Faithfully Built to User's 2 Reference Photos!)
    // Iconic bright green rounded hood + twin black horizontal front grilles,
    // side-mounted round headlights, exposed dark engine block, tall vertical
    // exhaust stack + green air filter, bright YELLOW trapezoidal panoramic cab
    // with green door frames, green rear fenders, green rims on massive rear &
    // smaller front wheels, rear 3-point hitch!
    // =========================================================================
    wheelRadius = 0.78;
    spotOriginY = 1.54;
    spotOriginZ = 1.88;
    spotSpreadX = 0.56;

    const frontR = 0.45;
    const rearR = 0.80;
    const frontAxleZ = 1.48;
    const rearAxleZ = -0.98;

    const yumzGreen = track(
      new THREE.MeshStandardMaterial({ color: 0x10944a, roughness: 0.36, metalness: 0.16 }),
    );
    const yumzYellowCab = track(
      new THREE.MeshStandardMaterial({ color: 0xf2cd24, roughness: 0.38, metalness: 0.12 }),
    );
    const yumzRimMat = track(
      new THREE.MeshStandardMaterial({ color: 0x139e50, roughness: 0.40, metalness: 0.22 }),
    );
    const castIronBlockMat = track(
      new THREE.MeshStandardMaterial({ color: 0x2b3034, roughness: 0.72, metalness: 0.52 }),
    );
    const rustExhaustMat = track(
      new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.74, metalness: 0.44 }),
    );

    // Procedural crisp grey perforated radiator grille texture (fine dark holes on painted grey steel mesh!)
    const grilleCanvas = document.createElement('canvas');
    grilleCanvas.width = 256;
    grilleCanvas.height = 384;
    const gCtx = grilleCanvas.getContext('2d')!;
    gCtx.fillStyle = '#9aa3a8';
    gCtx.fillRect(0, 0, 256, 384);
    gCtx.fillStyle = '#1d2226';
    for (let gy = 12; gy < 376; gy += 14) {
      const offset = ((gy / 14) % 2) * 6;
      for (let gx = 10 + offset; gx < 248; gx += 12) {
        gCtx.beginPath();
        gCtx.arc(gx, gy, 3.6, 0, Math.PI * 2);
        gCtx.fill();
      }
    }
    const grilleTex = track(new THREE.CanvasTexture(grilleCanvas));
    grilleTex.colorSpace = THREE.SRGBColorSpace;
    grilleTex.anisotropy = 8;
    const perforatedGrilleMat = track(
      new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.54, metalness: 0.48 }),
    );

    // 1. SOLID FRONT AXLE BEAM, CENTRAL CRADLE PEDESTAL, KINGPINS & FULL STEERING LINKAGE (ZERO FLOATING!)
    const axleY = frontR + 0.06;
    // Main green tubular oscillating front axle beam
    add(tiltGroup, track(new THREE.CylinderGeometry(0.068, 0.068, 1.50, 14)).rotateZ(Math.PI / 2), yumzGreen, 0, axleY, frontAxleZ);
    // Heavy central cast-iron front axle cradle & pivot pin rigidly connecting front frame down to front axle!
    add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.44, 0.28)), yumzGreen, 0, 0.73, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.058, 0.058, 0.36, 12)).rotateX(Math.PI / 2), darkMetal, 0, axleY, frontAxleZ);
    // Twin diagonal radius brace arms connecting front axle beam back to lower engine frame
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.055, 0.055, 0.56)), yumzGreen, side * 0.28, 0.64, frontAxleZ - 0.22, -0.32, side * -0.18, 0);
      // Vertical green kingpin steering knuckle sleeves & lower stub axles into front wheel hubs
      add(tiltGroup, track(new THREE.CylinderGeometry(0.052, 0.056, 0.32, 12)), yumzGreen, side * 0.74, frontR + 0.09, frontAxleZ);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.038, 0.038, 0.22, 10)).rotateZ(Math.PI / 2), darkMetal, side * 0.80, frontR, frontAxleZ);
      // Steering knuckle arms pointing rearward to the tie-rod
      add(tiltGroup, track(new THREE.BoxGeometry(0.045, 0.045, 0.20)), darkMetal, side * 0.73, frontR + 0.16, frontAxleZ - 0.09);
    }
    // Horizontal steel tie-rod + hydraulic power-steering cylinder + longitudinal steering drag-link (+X side)!
    add(tiltGroup, track(new THREE.CylinderGeometry(0.022, 0.022, 1.46, 10)).rotateZ(Math.PI / 2), darkMetal, 0, frontR + 0.16, frontAxleZ - 0.18);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.038, 0.038, 0.56, 10)).rotateZ(Math.PI / 2), darkMetal, -0.16, axleY - 0.04, frontAxleZ - 0.12);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.020, 0.020, 0.48, 8)).rotateZ(Math.PI / 2), chrome, 0.28, axleY - 0.04, frontAxleZ - 0.12);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.020, 0.020, 1.32, 8)).rotateX(Math.PI / 2), darkMetal, 0.44, 0.82, 0.84, 0.26, 0.18, 0);

    // Rear heavy differential axle
    add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 1.88, 12)).rotateZ(Math.PI / 2), darkMetal, 0, rearR, rearAxleZ);

    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 0.86, frontR, frontAxleZ);
      const fw = createAgriWheel(frontR, 0.26, yumzRimMat, side, 12);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createAgriWheel(rearR, 0.44, yumzRimMat, side, 16);
      rw.position.set(side * 0.94, rearR, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);

      // Curved green rear mudguards clear above giant rear tires + backward-flaring tail lip!
      const rearFender = createWheelArchGeo(rearR + 0.095, rearR + 0.15, 0.48, Math.PI * 0.18, Math.PI * 0.80, 22);
      add(tiltGroup, rearFender, yumzGreen, side * 0.94, rearR, rearAxleZ);
      add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.26, 0.05)), yumzGreen, side * 0.94, 1.23, -1.79, 0.52, 0, 0);
    }

    // 2. HALF-FRAME RAILS, AUTHENTIC EXPOSED D-65 4-CYLINDER DIESEL ENGINE (LEFT & RIGHT DETAILS — EXACT PHOTO 1!)
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.075, 0.15, 1.72)), yumzGreen, side * 0.26, 0.90, 0.90);
    }
    // Central clutch housing / gearbox spine linking engine back to rear axle
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.44, 1.52)), castIronBlockMat, 0, 0.96, -0.34);
    // Cast-iron D-65 engine block + ribbed sump pan + 4-cylinder head + cast-aluminum valve cover
    add(tiltGroup, track(new THREE.BoxGeometry(0.44, 0.40, 1.18)), castIronBlockMat, 0, 1.12, 0.98);
    add(tiltGroup, track(new THREE.BoxGeometry(0.36, 0.16, 1.04)), darkMetal, 0, 0.86, 0.98); // ribbed sump pan
    add(tiltGroup, track(new THREE.BoxGeometry(0.40, 0.12, 1.12)), aluminum, 0, 1.38, 0.98); // aluminum valve cover
    // Left side (+X, exact Photo 1!): Inline 4-cyl injection pump (ТНВД) + 4 chrome injector pipes, centrifuge oil filter, starter, green battery/tool box & curved twin-rung steps!
    add(tiltGroup, track(new THREE.BoxGeometry(0.13, 0.18, 0.38)), aluminum, 0.29, 1.12, 0.94); // ТНВД
    for (let ip = 0; ip < 4; ip++) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.010, 0.010, 0.26, 6)), chrome, 0.28, 1.28, 0.80 + ip * 0.09, 0, 0, 0.18);
    }
    add(tiltGroup, track(new THREE.CylinderGeometry(0.068, 0.068, 0.20, 12)), aluminum, 0.29, 1.14, 1.34); // centrifuge oil filter
    add(tiltGroup, track(new THREE.CylinderGeometry(0.062, 0.062, 0.26, 12)).rotateX(Math.PI / 2), darkMetal, 0.30, 0.98, 0.56); // starter motor
    add(tiltGroup, track(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 10)).rotateX(Math.PI / 2), darkMetal, 0.30, 1.06, 0.58); // starter solenoid
    add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.22, 0.42)), yumzGreen, 0.42, 0.88, 0.36); // green left-side battery/tool box (Photo 1!)
    // Curved twin-rung boarding ladder on left side (+X, exact Photo 1!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.26, 0.04, 0.16)), darkMetal, 0.62, 0.92, -0.02);
    add(tiltGroup, track(new THREE.BoxGeometry(0.26, 0.04, 0.16)), darkMetal, 0.66, 0.64, -0.08);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8)), yumzGreen, 0.54, 0.78, -0.04, 0.18, 0, -0.18);

    // Right side (-X): 4-port rust-brown exhaust manifold, belt-driven alternator + fan pulley + V-belt, hydraulic pump (НШ-32)
    add(tiltGroup, track(new THREE.CylinderGeometry(0.048, 0.048, 0.96, 10)).rotateX(Math.PI / 2), rustExhaustMat, -0.28, 1.32, 0.98);
    for (let ep = 0; ep < 4; ep++) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 8)).rotateZ(Math.PI / 2), rustExhaustMat, -0.24, 1.32, 0.62 + ep * 0.24);
    }
    add(tiltGroup, track(new THREE.CylinderGeometry(0.062, 0.062, 0.16, 12)).rotateX(Math.PI / 2), aluminum, -0.30, 1.18, 1.38); // alternator
    add(tiltGroup, track(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 14)).rotateX(Math.PI / 2), matteBlack, -0.26, 1.02, 1.48); // lower pulley
    add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.14, 0.18)), aluminum, -0.29, 1.04, 0.86); // НШ-32 hydraulic pump
    add(tiltGroup, track(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6)).rotateX(Math.PI / 2), matteBlack, -0.32, 1.06, 0.52); // hydraulic hose

    // 3. SCULPTED ROUNDED GREEN BONNET + GREY PERFORATED RADIATOR GRILLE WITH VERTICAL GREEN RIB (EXACT PHOTO 1 & 2!)
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(-0.37, 0);
    hoodShape.lineTo(-0.37, 0.16);
    hoodShape.quadraticCurveTo(-0.37, 0.30, -0.22, 0.32);
    hoodShape.quadraticCurveTo(0, 0.35, 0.22, 0.32);
    hoodShape.quadraticCurveTo(0.37, 0.30, 0.37, 0.16);
    hoodShape.lineTo(0.37, 0);
    hoodShape.closePath();
    const hoodGeo = track(
      new THREE.ExtrudeGeometry(hoodShape, { depth: 1.66, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 3, curveSegments: 20 }),
    );
    hoodGeo.translate(0, 0, -0.83);
    add(tiltGroup, hoodGeo, yumzGreen, 0, 1.44, 0.96);

    // Front radiator shroud frame (green outer surround + bottom green apron + recessed perforated grey mesh grille + green center rib!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.74, 0.66, 0.14)), yumzGreen, 0, 1.18, 1.72);
    add(tiltGroup, track(new THREE.BoxGeometry(0.76, 0.12, 0.18)), yumzGreen, 0, 0.88, 1.72); // lower green radiator valance
    add(tiltGroup, track(new THREE.BoxGeometry(0.66, 0.56, 0.03)), perforatedGrilleMat, 0, 1.20, 1.795); // grey perforated mesh!
    add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.60, 0.05)), yumzGreen, 0, 1.20, 1.805); // iconic vertical green center rib!

    // 4. FRONT ROUND CHROME-BEZEL HEADLIGHTS + RECTANGULAR 2-SECTION WHITE/AMBER LAMPS DIRECTLY UNDERNEATH (EXACT PHOTO 1!)
    for (const side of [-1, 1]) {
      // Side mounting bracket stalk
      add(tiltGroup, track(new THREE.BoxGeometry(0.18, 0.045, 0.045)), darkMetal, side * 0.42, 1.48, 1.72);
      // Big ROUND front headlight with chrome rim & white glass lens
      add(tiltGroup, track(new THREE.CylinderGeometry(0.112, 0.095, 0.15, 18)).rotateX(Math.PI / 2), darkMetal, side * 0.48, 1.48, 1.75);
      const bezelGeo = track(new THREE.TorusGeometry(0.106, 0.014, 8, 22));
      add(tiltGroup, bezelGeo, chrome, side * 0.48, 1.48, 1.825);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.098, 0.098, 0.025, 18)).rotateX(Math.PI / 2), headLensMat, side * 0.48, 1.48, 1.82);
      // Rectangular 2-section lamp block directly UNDER each round headlight: mini WHITE light on top/inner + AMBER turn signal on bottom/outer!
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.18, 0.06)), matteBlack, side * 0.46, 1.26, 1.76);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.068, 0.022)), headLensMat, side * 0.46, 1.305, 1.795); // top: mini white parking light
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.068, 0.022)), amberMat, side * 0.46, 1.215, 1.795); // bottom: amber turn signal
    }

    // Iconic tall RUST-BROWN muffler + vertical exhaust stack + green cylindrical air pre-cleaner on hood (exact Photo 1!)
    add(tiltGroup, track(new THREE.CylinderGeometry(0.075, 0.088, 0.50, 14)), rustExhaustMat, 0.14, 2.04, 1.12);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.042, 0.046, 0.74, 10)), rustExhaustMat, 0.14, 2.52, 1.12);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.082, 0.082, 0.24, 14)), yumzGreen, -0.18, 1.88, 1.30);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.098, 0.098, 0.04, 14)), yumzGreen, -0.18, 2.00, 1.30); // mushroom cap

    // 5. ICONIC YELLOW TRAPEZOIDAL PANORAMIC CAB WITH OVAL LOWER FRONT WINDOWS & ARTICULATED DOORS!
    add(tiltGroup, track(new THREE.BoxGeometry(1.30, 0.34, 1.38)), yumzYellowCab, 0, 1.48, -0.58);
    add(tiltGroup, track(new THREE.BoxGeometry(1.34, 0.12, 1.44)), yumzYellowCab, 0, 2.74, -0.60);
    // Yellow corner pillars + iconic oval lower front visibility windows (exact Photo 1!)
    for (const sx of [-0.62, 0.62]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.22, 0.09)), yumzYellowCab, sx, 2.12, 0.04, -0.10, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.22, 0.09)), yumzYellowCab, sx, 2.12, -1.24);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.22, 0.09)), yumzYellowCab, sx, 2.12, -0.66); // B-post
      // Tall oval lower front corner window (for watching front wheels, exact Photo 1!)
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.30, 0.04)), matteBlack, sx * 0.86, 1.50, 0.11);
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.25, 0.045)), glassMat, sx * 0.86, 1.50, 0.115);
    }
    // Panoramic front/rear glazing + front windshield wiper
    add(tiltGroup, track(new THREE.BoxGeometry(1.18, 1.12, 0.04)), glassMat, 0, 2.14, 0.05, -0.10, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(0.025, 0.56, 0.025)), matteBlack, 0.18, 2.34, 0.09, -0.10, 0, 0.36); // wiper
    add(tiltGroup, track(new THREE.BoxGeometry(1.18, 1.08, 0.04)), glassMat, 0, 2.14, -1.25);

    for (const side of [-1, 1] as const) {
      // Fixed rear-quarter side window behind the door
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.04, 0.52)), glassMat, side * 0.64, 2.14, -0.95);
      // Articulated yellow cab door hinged at the B-post — swings outward on boarding or [Dveře]!
      const doorPivot = new THREE.Group();
      doorPivot.position.set(side * 0.65, 0, -0.66);
      tiltGroup.add(doorPivot);
      // Real YuMZ door shape: solid lower panel with tapered (trapezoid) glass window, rubber seal frame, slim rear hinge stile
      add(doorPivot, track(new THREE.BoxGeometry(0.05, 1.22, 0.05)), yumzYellowCab, 0, 2.12, 0.04);
      add(doorPivot, track(new THREE.BoxGeometry(0.05, 1.10, 0.05)), yumzYellowCab, 0, 2.06, 0.60, -0.06, 0, 0);
      add(doorPivot, track(new THREE.BoxGeometry(0.05, 0.06, 0.60)), yumzYellowCab, 0, 2.71, 0.32);
      add(doorPivot, track(new THREE.BoxGeometry(0.05, 0.30, 0.64)), yumzYellowCab, 0, 1.66, 0.33);
      add(doorPivot, track(new THREE.BoxGeometry(0.056, 0.06, 0.64)), yumzGreen, 0, 1.50, 0.33);
      add(doorPivot, track(new THREE.BoxGeometry(0.03, 0.04, 0.52)), matteBlack, 0, 1.83, 0.33);
      add(doorPivot, track(new THREE.BoxGeometry(0.03, 0.04, 0.52)), matteBlack, 0, 2.66, 0.32);
      add(doorPivot, track(new THREE.BoxGeometry(0.025, 0.80, 0.52)), glassMat, 0, 2.25, 0.32);
      add(doorPivot, track(new THREE.BoxGeometry(0.03, 0.04, 0.12)), chrome, side * 0.04, 1.74, 0.54);
      add(doorPivot, track(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8)), darkMetal, side * 0.026, 1.72, 0.0);
      add(doorPivot, track(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8)), darkMetal, side * 0.026, 2.54, 0.0);
      if (side > 0) leftDoorPivot = doorPivot;
      else rightDoorPivot = doorPivot;
    }

    // Cab roof-top lights: FRONT white lamps + amber turn signals, REAR red stop lights + amber turn signals
    for (const sx of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.22, 0.10, 0.06)), matteBlack, sx * 0.50, 2.86, -1.30);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.07, 0.02)), tailRedMat, sx * 0.58, 2.86, -1.335);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.07, 0.02)), amberMat, sx * 0.43, 2.86, -1.335);
      // Two round rear work lamps on the REAR FENDS shining back onto the implement
      add(tiltGroup, track(new THREE.CylinderGeometry(0.02, 0.02, 0.10, 8)), darkMetal, sx * 0.94, 1.74, -1.30);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.085, 0.075, 0.11, 18)).rotateX(Math.PI / 2), matteBlack, sx * 0.94, 1.82, -1.32, 0.30, 0, 0);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 18)).rotateX(Math.PI / 2), headLensMat, sx * 0.94, 1.805, -1.38, 0.30, 0, 0);
    }

    // Detailed dashboard + steering system: column, 4-spoke wheel, hub, gauges, levers & pedals
    add(tiltGroup, track(new THREE.BoxGeometry(0.76, 0.22, 0.20)), matteBlack, 0, 1.80, 0.00);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14)).rotateX(Math.PI / 2), headLensMat, -0.18, 1.90, -0.105);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14)).rotateX(Math.PI / 2), amberMat, 0.0, 1.90, -0.105);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14)).rotateX(Math.PI / 2), tailRedMat, 0.18, 1.90, -0.105);
    const wheelCenterY = 2.04;
    const wheelCenterZ = -0.30;
    const steeringTilt = 0.69;
    add(tiltGroup, track(new THREE.CylinderGeometry(0.028, 0.034, 0.46, 10)).rotateX(Math.PI / 2), darkMetal, 0, wheelCenterY - 0.15, wheelCenterZ + 0.19, steeringTilt, 0, 0);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 14)).rotateX(Math.PI / 2), darkMetal, 0, wheelCenterY - 0.31, wheelCenterZ + 0.30, steeringTilt, 0, 0);
    const steeringWheel = new THREE.Group();
    steeringWheel.position.set(0, wheelCenterY, wheelCenterZ);
    steeringWheel.rotation.x = steeringTilt;
    tiltGroup.add(steeringWheel);
    add(steeringWheel, track(new THREE.TorusGeometry(0.19, 0.022, 10, 28)), matteBlack, 0, 0, 0);
    add(steeringWheel, track(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 14)).rotateX(Math.PI / 2), chrome, 0, 0, 0);
    for (let sp = 0; sp < 4; sp++) {
      add(steeringWheel, track(new THREE.BoxGeometry(0.014, 0.19, 0.014)), matteBlack, Math.sin((sp * Math.PI) / 2) * 0.095, Math.cos((sp * Math.PI) / 2) * 0.095, 0, 0, 0, -(sp * Math.PI) / 2);
    }
    for (const lx of [-0.26, 0.26]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8)), darkMetal, lx, 1.62, -0.22, -0.20, 0, 0);
      add(tiltGroup, track(new THREE.SphereGeometry(0.03, 8, 8)), tailRedMat, lx, 1.84, -0.28);
    }
    for (const px of [-0.12, 0.0, 0.12]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.02, 0.12)), matteBlack, px, 1.38, -0.12, -0.5, 0, 0);
    }
    // Interior seat
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.46, 0.44)), seatMat, 0, 1.72, -0.86);
    // Rear 3-point hitch
    addRearHitch(tiltGroup, -1.66, 0.72);
  } else if (kind === 'fendt942' || kind === 'case380') {
    // =========================================================================
    // FENDT 942 VARIO (Faithfully Rebuilt to Photo 3: Sculpted Green Hood, Dark
    // Anthracite Faceted Nose Grille + Silver FENDT Badge, Yellow Front Linkage Jaw,
    // Bright FENDT RED Rims, Twin Orange Roof Beacons!) & CASE IH MAGNUM 380!
    // =========================================================================
    const isFendt = kind === 'fendt942';
    wheelRadius = 0.84;
    spotOriginY = 1.66;
    spotOriginZ = 2.46;
    spotSpreadX = 0.50;

    const frontR = 0.68;
    const rearR = 0.88;
    const frontAxleZ = 1.54;
    const rearAxleZ = -1.24;

    const rimMat = isFendt
      ? track(new THREE.MeshStandardMaterial({ color: 0xe11d25, roughness: 0.30, metalness: 0.24 }))
      : track(new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.32, metalness: 0.45 }));
    const accentTrimMat = isFendt
      ? track(new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.46, metalness: 0.54 }))
      : matteBlack;

    // Heavy Axles & Giant Chunky Lugged Wheels (Fendt RED Rims!)
    add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 2.12, 12)).rotateZ(Math.PI / 2), accentTrimMat, 0, frontR, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.14, 0.14, 2.38, 14)).rotateZ(Math.PI / 2), accentTrimMat, 0, rearR, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 1.08, frontR, frontAxleZ);
      const fw = createAgriWheel(frontR, 0.46, rimMat, side, 16);
      fPivot.add(fw);
      // Curved black front mudguard sitting cleanly OVER TOP & REAR of front tire (zero lug contact!)
      const fFender = createWheelArchGeo(frontR + 0.09, frontR + 0.135, 0.50, Math.PI * 0.28, Math.PI * 0.80, 22);
      add(fPivot, fFender, matteBlack, 0, 0, 0);
      add(fPivot, track(new THREE.BoxGeometry(0.06, 0.44, 0.08)), darkMetal, -side * 0.24, frontR * 0.66, -0.16, -0.32, 0, 0);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createAgriWheel(rearR, 0.60, rimMat, side, 18);
      rw.position.set(side * 1.16, rearR, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Main Heavy Frame + Sculpted Front 3-Point Linkage + Bright Yellow Front Tow Jaw (exact Photo 3!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.56, 3.45)), accentTrimMat, 0, 1.02, 0.18);
    if (isFendt) {
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.14, 0.88)), accentTrimMat, side * 0.36, 0.72, 2.26);
        add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.48, 0.14)), accentTrimMat, side * 0.36, 0.96, 2.18);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(0.76, 0.24, 0.34)), accentTrimMat, 0, 0.92, 2.26);
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.28, 0.18)), jdYellow, 0, 0.86, 2.46); // iconic yellow front jaw!
    } else {
      add(tiltGroup, track(new THREE.BoxGeometry(0.94, 0.52, 0.56)), accentTrimMat, 0, 0.92, 2.52);
    }

    // Sculpted Sloped Hood + Dark Anthracite Faceted Nose Cone (Photo 3!) + Bright White LED Eyebrow Headlights!
    add(tiltGroup, track(new THREE.BoxGeometry(1.02, 0.88, 2.18)), paintMaterial, 0, 1.64, 0.96, 0.08, 0, 0);
    // Dark grey top hood vent panel + sculpted faceted dark-grey Fendt nose grille!
    add(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.16, 1.15)), accentTrimMat, 0, 2.04, 1.54, 0.16, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(0.94, 0.84, 0.38)), accentTrimMat, 0, 1.52, 2.16, 0.16, 0, 0);

    const fendtFrontLogo = track(
      new THREE.MeshStandardMaterial({
        map: track(makeBadgeTexture(isFendt ? 'FENDT' : 'CASE IH', '#2c3138', '#f1f5f9', '#4b5563')),
        roughness: 0.32,
      }),
    );
    add(tiltGroup, track(new THREE.BoxGeometry(0.56, 0.18, 0.04)), fendtFrontLogo, 0, 1.68, 2.38, 0.16, 0, 0);

    // Signature Slanted White LED Eyebrow Headlights + Lower Round Fog LEDs (exact Photo 3!)
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.34, 0.09, 0.05)), headLensMat, side * 0.28, 1.88, 2.34, 0.14, 0, side * -0.14);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12)).rotateX(Math.PI / 2), headLensMat, side * 0.30, 1.46, 2.38);
      // Dark side cooling grille mesh + red side air tank/extinguisher accent!
      add(tiltGroup, track(new THREE.BoxGeometry(0.05, 0.44, 0.96)), accentTrimMat, side * 0.52, 1.44, 1.42);
      if (isFendt) {
        add(tiltGroup, track(new THREE.CylinderGeometry(0.07, 0.07, 0.38, 10)).rotateZ(Math.PI / 2), tailRedMat, side * 0.64, 1.42, 0.24);
      }
      // Sculpted Curved Body-Color + Black Rear Wheel Arches clear over rear tires + backward-flaring tail lip!
      const rArchBody = createWheelArchGeo(rearR + 0.10, rearR + 0.165, 0.44, Math.PI * 0.18, Math.PI * 0.80, 24);
      const rArchBlack = createWheelArchGeo(rearR + 0.095, rearR + 0.17, 0.24, Math.PI * 0.16, Math.PI * 0.80, 24);
      add(tiltGroup, rArchBody, paintMaterial, side * 1.04, rearR, rearAxleZ);
      add(tiltGroup, rArchBlack, matteBlack, side * 1.38, rearR, rearAxleZ);
      add(tiltGroup, track(new THREE.BoxGeometry(0.64, 0.30, 0.06)), matteBlack, side * 1.18, 1.35, -2.13, 0.52, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 1.18, 1.37, -2.17, 0.52, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.24, 0.04)), warningMat, side * 1.18, 2.02, -1.86);
      // Side steps
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.06, 0.44)), accentTrimMat, side * 0.72, 0.76, -0.18);
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.06, 0.44)), accentTrimMat, side * 0.72, 1.08, -0.18);
    }

    const brandBadgeMat = makeCrispBadgeMaterial(
      track,
      isFendt ? 'FENDT' : 'CASE IH',
      {
        bg: isFendt ? '#1f2937' : '#7f1d1d',
        fg: '#f8fafc',
        border: isFendt ? '#e11d25' : '#e2e8f0',
        aspect: 6.2,
      },
    );
    addSideBadgePair(tiltGroup, track, brandBadgeMat, matteBlack, {
      xAbs: 0.515,
      y: 1.88,
      z: 1.02,
      length: 1.06,
      height: 0.17,
      pitchX: 0.08,
    });
    // Tall Black Perforated Right-Side Exhaust Stack (Photo 3!)
    add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.095, 1.72, 14)), matteBlack, -0.72, 2.22, 0.22);

    // VisioPlus Panoramic Cab with Green Pillars (Fendt) + Twin Roof Worklights + Twin Orange Beacons!
    const pillarMat = isFendt ? paintMaterial : matteBlack;
    add(tiltGroup, track(new THREE.BoxGeometry(1.52, 0.44, 1.62)), accentTrimMat, 0, 1.56, -0.84);
    for (const sx of [-0.72, 0.72]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.28, 0.09)), pillarMat, sx, 2.38, -0.08, 0.12, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.28, 0.09)), pillarMat, sx, 2.38, -1.58);
    }
    add(
      tiltGroup,
      track(new THREE.BoxGeometry(1.66, 0.18, 1.78)),
      isFendt ? whiteRim : paintMaterial,
      0,
      3.08,
      -0.84,
    );
    // Twin Orange Rotating Roof Beacons + Twin Front Roof Work-Light Pods + Big Side Mirrors (Photo 3!)
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8)), matteBlack, side * 0.66, 3.24, -0.34);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.07, 0.08, 0.15, 12)), amberMat, side * 0.66, 3.38, -0.34);
      // Twin front LED work-light pods flanking the cab brow + waist work-lights!
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.11, 0.08)), matteBlack, side * 0.56, 3.04, 0.08);
      add(tiltGroup, track(new THREE.BoxGeometry(0.20, 0.08, 0.04)), headLensMat, side * 0.56, 3.04, 0.13);
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.14, 0.08)), headLensMat, side * 0.80, 2.28, -0.02);
      // Rear roof LED worklights + telescopic mirrors
      add(tiltGroup, track(new THREE.BoxGeometry(0.20, 0.08, 0.06)), headLensMat, side * 0.52, 3.08, -1.75);
      add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.04, 0.04)), matteBlack, side * 0.96, 2.86, -0.08);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.42, 0.18)), matteBlack, side * 1.18, 2.66, -0.08);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 1.18, 0.04)), glassMat, 0, 2.38, -0.05, 0.12, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 1.14, 0.04)), glassMat, 0, 2.38, -1.60);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.18, 1.38)), glassMat, 0.74, 2.38, -0.84);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.18, 1.38)), glassMat, -0.74, 2.38, -0.84);
    add(tiltGroup, track(new THREE.BoxGeometry(0.56, 0.56, 0.50)), seatMat, 0, 1.98, -0.96);
    addCabInterior(tiltGroup, { x: 0, wheelY: 2.28, wheelZ: -0.44, wheelR: 0.21, dashW: 1.02, modernScreen: true });
    addRearHitch(tiltGroup, -1.94, 0.84);
  } else if (kind === 'forestry_harvester') {
    // =========================================================================
    // FORESTRY HARVESTER JOHN DEERE 1270G (Photo 7: 6-Wheel Articulated Tree
    // Felling Harvester with Green Rear Engine Hood, Rotating Panoramic Glass
    // Cab, Long Dark Hydraulic Crane Boom & Yellow Felling/Delimbing Head!)
    // =========================================================================
    wheelRadius = 0.68;
    spotOriginY = 2.45;
    spotOriginZ = 2.10;
    spotSpreadX = 0.55;

    const hingeZ = -0.35;
    frontFramePivot = new THREE.Group();
    frontFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(frontFramePivot);
    const frontHalf = new THREE.Group();
    frontHalf.position.set(0, 0, -hingeZ);
    frontFramePivot.add(frontHalf);

    rearFramePivot = new THREE.Group();
    rearFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(rearFramePivot);
    const rearHalf = new THREE.Group();
    rearHalf.position.set(0, 0, -hingeZ);
    rearFramePivot.add(rearHalf);

    add(tiltGroup, track(new THREE.CylinderGeometry(0.20, 0.20, 0.76, 14)), darkMetal, 0, 0.96, hingeZ);

    // Front 4-wheel tandem bogie (yellow JD rims!) + Rear 2 big drive wheels
    const bogieR = 0.62;
    const rearR = 0.78;
    for (const bz of [1.62, 0.42]) {
      add(frontHalf, track(new THREE.CylinderGeometry(0.11, 0.11, 2.24, 12)).rotateZ(Math.PI / 2), darkMetal, 0, bogieR, bz);
      for (const side of [-1, 1] as const) {
        const bw = createAgriWheel(bogieR, 0.46, jdYellow, side, 14);
        bw.position.set(side * 1.14, bogieR, bz);
        frontHalf.add(bw);
        wheels.push(bw);
      }
    }
    add(rearHalf, track(new THREE.CylinderGeometry(0.14, 0.14, 2.28, 12)).rotateZ(Math.PI / 2), darkMetal, 0, rearR, -1.96);
    for (const side of [-1, 1] as const) {
      const rw = createAgriWheel(rearR, 0.56, jdYellow, side, 16);
      rw.position.set(side * 1.14, rearR, -1.96);
      rearHalf.add(rw);
      wheels.push(rw);
    }

    // Front Chassis + Swivel Turret + Panoramic Rounded Forestry Glass Cab!
    add(frontHalf, track(new THREE.BoxGeometry(1.38, 0.52, 2.65)), darkMetal, 0, 1.06, 1.02);
    add(frontHalf, track(new THREE.CylinderGeometry(0.68, 0.74, 0.42, 16)), darkMetal, 0, 1.52, 0.68);
    add(frontHalf, track(new THREE.BoxGeometry(1.42, 0.46, 1.56)), paintMaterial, 0, 1.92, 0.68);
    for (const sx of [-0.66, 0.66]) {
      add(frontHalf, track(new THREE.BoxGeometry(0.08, 1.24, 0.08)), paintMaterial, sx, 2.74, 1.38, -0.14, 0, 0);
      add(frontHalf, track(new THREE.BoxGeometry(0.08, 1.24, 0.08)), paintMaterial, sx, 2.74, -0.02);
    }
    add(frontHalf, track(new THREE.BoxGeometry(1.48, 0.16, 1.62)), paintMaterial, 0, 3.38, 0.68);
    add(frontHalf, track(new THREE.BoxGeometry(1.26, 1.14, 0.05)), glassMat, 0, 2.74, 1.42, -0.14, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(0.05, 1.14, 1.28)), glassMat, 0.68, 2.74, 0.68);
    add(frontHalf, track(new THREE.BoxGeometry(0.05, 1.14, 1.28)), glassMat, -0.68, 2.74, 0.68);
    add(frontHalf, track(new THREE.BoxGeometry(1.04, 0.10, 0.08)), headLensMat, 0, 3.36, 1.52);
    add(frontHalf, track(new THREE.BoxGeometry(0.54, 0.52, 0.48)), seatMat, 0, 2.34, 0.54);

    // Long Articulated Dark-Steel Forestry Harvester Crane Boom + Yellow Cutting/Felling Head!
    add(frontHalf, track(new THREE.BoxGeometry(0.32, 0.44, 2.85)), darkMetal, 0, 2.68, 2.45, -0.48, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(0.24, 0.32, 2.55)), darkMetal, 0, 2.58, 4.35, 0.52, 0, 0);
    // Hydraulic cylinder piston along crane boom
    add(frontHalf, track(new THREE.CylinderGeometry(0.08, 0.08, 1.55, 10)).rotateX(Math.PI / 2), chrome, 0, 2.18, 2.15, -0.42, 0, 0);
    // Yellow Harvester Felling & Delimbing Head with Twin Gripping Rollers + Chainsaw Bar!
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 1.42, 5.42);
    frontHalf.add(headGrp);
    add(headGrp, track(new THREE.BoxGeometry(0.86, 1.04, 0.72)), jdYellow, 0, 0, 0);
    for (const side of [-1, 1]) {
      add(headGrp, track(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 12)), darkMetal, side * 0.46, 0.12, 0.24);
      add(headGrp, track(new THREE.BoxGeometry(0.14, 0.24, 0.56)), jdYellow, side * 0.44, -0.28, 0.34);
    }
    add(headGrp, track(new THREE.BoxGeometry(0.84, 0.06, 0.22)), chrome, 0, -0.52, 0.36); // chainsaw bar

    // Rear Sloped Green John Deere 1270G Engine Hood + Exhaust + Warning Lights!
    add(rearHalf, track(new THREE.BoxGeometry(1.76, 1.18, 2.45)), paintMaterial, 0, 1.56, -1.96, -0.06, 0, 0);
    add(rearHalf, track(new THREE.BoxGeometry(1.78, 0.14, 2.38)), jdYellow, 0, 1.62, -1.96, -0.06, 0, 0);
    add(rearHalf, track(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 10)), matteBlack, -0.68, 2.28, -1.45);
    for (const side of [-1, 1]) {
      add(rearHalf, track(new THREE.BoxGeometry(0.24, 0.10, 0.06)), tailRedMat, side * 0.68, 1.38, -3.20);
    }
  } else if (kind === 'forestry_forwarder') {
    // =========================================================================
    // FORESTRY FORWARDER VIMEK 606 TT (Photo 6: Silver/White Compact Cab,
    // Articulated 6-Wheel Chassis with Tandem Rear Bogie, 4 Pairs of Curved
    // Black Log Stakes, Roof-Mounted Blue Hydraulic Crane with RED Grapple Claw!)
    // =========================================================================
    wheelRadius = 0.58;
    spotOriginY = 1.48;
    spotOriginZ = 2.46;
    spotSpreadX = 0.52;

    const hingeZ = 0.18;
    frontFramePivot = new THREE.Group();
    frontFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(frontFramePivot);
    const frontHalf = new THREE.Group();
    frontHalf.position.set(0, 0, -hingeZ);
    frontFramePivot.add(frontHalf);

    rearFramePivot = new THREE.Group();
    rearFramePivot.position.set(0, 0, hingeZ);
    tiltGroup.add(rearFramePivot);
    const rearHalf = new THREE.Group();
    rearHalf.position.set(0, 0, -hingeZ);
    rearFramePivot.add(rearHalf);

    const craneBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.42, metalness: 0.48 }));
    const grappleRedMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.35 }));
    const logBarkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.92 }));
    const logCutMat = track(new THREE.MeshStandardMaterial({ color: 0xd8b482, roughness: 0.85 }));

    // Front Big Wheels + Rear 4-Wheel Tandem Bogie (Silver Rims — Photo 6!)
    const frontR = 0.62;
    const bogieR = 0.46;
    add(frontHalf, track(new THREE.CylinderGeometry(0.10, 0.10, 1.88, 12)).rotateZ(Math.PI / 2), darkMetal, 0, frontR, 1.32);
    for (const side of [-1, 1] as const) {
      const fw = createAgriWheel(frontR, 0.38, aluminum, side, 14);
      fw.position.set(side * 0.94, frontR, 1.32);
      frontHalf.add(fw);
      wheels.push(fw);
    }
    for (const bz of [-1.82, -2.92]) {
      add(rearHalf, track(new THREE.CylinderGeometry(0.08, 0.08, 1.84, 10)).rotateZ(Math.PI / 2), darkMetal, 0, bogieR, bz);
      for (const side of [-1, 1] as const) {
        const bw = createAgriWheel(bogieR, 0.34, aluminum, side, 12);
        bw.position.set(side * 0.92, bogieR, bz);
        rearHalf.add(bw);
        wheels.push(bw);
      }
    }

    // Front Compact Silver/White Vimek 606 Cab + Sloped Nose + Brush Bar!
    add(frontHalf, track(new THREE.BoxGeometry(1.18, 0.46, 2.25)), darkMetal, 0, 0.92, 1.38);
    add(frontHalf, track(new THREE.BoxGeometry(1.06, 0.72, 1.05)), paintMaterial, 0, 1.48, 2.02, 0.08, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(0.86, 0.56, 0.06)), matteBlack, 0, 1.44, 2.55);
    for (const side of [-1, 1]) {
      add(frontHalf, track(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12)).rotateX(Math.PI / 2), headLensMat, side * 0.56, 1.56, 2.38);
    }
    // Tall Glass Forestry Cab + Roof Light Bar + Vertical Exhaust
    add(frontHalf, track(new THREE.BoxGeometry(1.32, 0.42, 1.38)), paintMaterial, 0, 1.38, 0.98);
    for (const sx of [-0.62, 0.62]) {
      add(frontHalf, track(new THREE.BoxGeometry(0.07, 1.24, 0.07)), paintMaterial, sx, 2.18, 1.62, -0.08, 0, 0);
      add(frontHalf, track(new THREE.BoxGeometry(0.07, 1.24, 0.07)), paintMaterial, sx, 2.18, 0.34);
    }
    add(frontHalf, track(new THREE.BoxGeometry(1.38, 0.16, 1.44)), paintMaterial, 0, 2.84, 0.98);
    add(frontHalf, track(new THREE.BoxGeometry(1.18, 1.12, 0.04)), glassMat, 0, 2.18, 1.64, -0.08, 0, 0);
    add(frontHalf, track(new THREE.BoxGeometry(1.18, 1.10, 0.04)), glassMat, 0, 2.18, 0.32);
    add(frontHalf, track(new THREE.BoxGeometry(0.04, 1.12, 1.18)), glassMat, 0.64, 2.18, 0.98);
    add(frontHalf, track(new THREE.BoxGeometry(0.04, 1.12, 1.18)), glassMat, -0.64, 2.18, 0.98);
    add(frontHalf, track(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 10)), matteBlack, -0.58, 2.18, 1.72);
    add(frontHalf, track(new THREE.BoxGeometry(0.50, 0.48, 0.44)), seatMat, 0, 1.78, 0.88);

    // Rear Log Bunk Chassis + Headboard Grill + 4 Pairs of Curved Black Steel Log Stakes (Photo 6!)
    add(rearHalf, track(new THREE.BoxGeometry(0.76, 0.28, 3.85)), darkMetal, 0, 0.92, -1.88);
    // Protective headboard mesh gate + red fire extinguisher
    add(rearHalf, track(new THREE.BoxGeometry(1.66, 1.24, 0.08)), darkMetal, 0, 1.64, -0.22);
    add(rearHalf, track(new THREE.CylinderGeometry(0.09, 0.09, 0.44, 10)), grappleRedMat, 0.64, 1.48, -0.14);
    for (const sz of [-0.95, -1.78, -2.62, -3.45]) {
      add(rearHalf, track(new THREE.BoxGeometry(1.74, 0.14, 0.14)), darkMetal, 0, 1.04, sz);
      for (const side of [-1, 1]) {
        add(rearHalf, track(new THREE.BoxGeometry(0.08, 1.26, 0.08)), darkMetal, side * 0.86, 1.66, sz);
      }
    }

    // Hydraulic Log Loader Crane mounted behind cab + RED Grapple Claw (Photo 6!)
    add(rearHalf, track(new THREE.CylinderGeometry(0.18, 0.22, 0.92, 12)), craneBlueMat, 0, 1.54, -0.12);
    add(rearHalf, track(new THREE.BoxGeometry(0.20, 0.24, 2.55)), craneBlueMat, 0, 2.66, -1.06, -0.44, 0, 0);
    add(rearHalf, track(new THREE.BoxGeometry(0.16, 0.20, 2.25)), craneBlueMat, 0, 2.62, -2.84, 0.56, 0, 0);
    // Red hydraulic timber grapple claw hanging behind rear bunk
    const claw = new THREE.Group();
    claw.position.set(0, 1.72, -3.72);
    rearHalf.add(claw);
    add(claw, track(new THREE.BoxGeometry(0.24, 0.24, 0.24)), darkMetal, 0, 0.22, 0);
    for (const side of [-1, 1]) {
      add(claw, track(new THREE.TorusGeometry(0.32, 0.055, 8, 14, Math.PI * 0.85)), grappleRedMat, side * 0.08, -0.12, 0, 0, side > 0 ? 0 : Math.PI, -0.6);
    }

    // Dynamic Visible Stacked Pine Logs inside the Forwarder Bunk when loaded with `timber`!
    const logsGroup = new THREE.Group();
    logsGroup.visible = false;
    rearHalf.add(logsGroup);
    const logGeo = track(new THREE.CylinderGeometry(0.16, 0.18, 3.65, 10)).rotateX(Math.PI / 2);
    const logCapGeo = track(new THREE.CylinderGeometry(0.15, 0.15, 3.68, 10)).rotateX(Math.PI / 2);
    for (let row = 0; row < 3; row++) {
      const cols = row === 2 ? 3 : 4;
      for (let c = 0; c < cols; c++) {
        const lx = (c - (cols - 1) * 0.5) * 0.36;
        const ly = 1.24 + row * 0.30;
        add(logsGroup, logGeo, logBarkMat, lx, ly, -2.18);
        add(logsGroup, logCapGeo, logCutMat, lx, ly, -2.18);
      }
    }
    setCargo = (cargo: CargoType) => {
      logsGroup.visible = cargo === 'timber';
    };
  } else if (kind === 'uaz452') {
    // =========================================================================
    // UAZ-452 "BUKHANKA" 4x4 ICONIC OFF-ROAD FARM VAN (Compact Niva-Sized 4x4 Wheels!)
    // =========================================================================
    wheelRadius = 0.345;
    spotOriginY = 1.00;
    spotOriginZ = 2.18;
    spotSpreadX = 0.62;

    const r = 0.345; // Exact NIVA_SPECS.wheelRadius
    const wTire = 0.215; // Exact NIVA_SPECS.tireWidth
    const rimR = 0.205; // Exact NIVA_SPECS.rimRadius
    const frontAxleZ = 1.24;
    const rearAxleZ = -1.10;
    const trackX = 0.82;

    const steelRimMat = track(
      new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.34, metalness: 0.62 }),
    );
    const createNivaCompactWheel = (side: 1 | -1) => {
      const wg = new THREE.Group();
      const halfW = wTire * 0.5;
      const tirePts = [
        new THREE.Vector2(rimR - 0.008, -halfW * 0.78),
        new THREE.Vector2(rimR + 0.035, -halfW * 0.96),
        new THREE.Vector2(r - 0.036, -halfW),
        new THREE.Vector2(r - 0.006, -halfW * 0.80),
        new THREE.Vector2(r - 0.001, 0),
        new THREE.Vector2(r - 0.006, halfW * 0.80),
        new THREE.Vector2(r - 0.036, halfW),
        new THREE.Vector2(rimR + 0.035, halfW * 0.96),
        new THREE.Vector2(rimR - 0.008, halfW * 0.78),
      ];
      const tGeo = track(new THREE.LatheGeometry(tirePts, 36));
      tGeo.rotateZ(-Math.PI / 2);
      add(wg, tGeo, tireMat);

      // VLi-5 perimeter shoulder off-road lugs (matching Niva!)
      const sLugGeo = track(new THREE.BoxGeometry(wTire * 0.38, 0.016, 0.030));
      for (let i = 0; i < 18; i++) {
        const a1 = (i / 18) * Math.PI * 2;
        const a2 = a1 + Math.PI / 18;
        const rL = r - 0.005;
        add(wg, sLugGeo, lugMat, -halfW * 0.44, Math.cos(a1) * rL, Math.sin(a1) * rL, -a1, 0.32, 0);
        add(wg, sLugGeo, lugMat, halfW * 0.44, Math.cos(a2) * rL, Math.sin(a2) * rL, -a2, -0.32, 0);
      }

      // Stamped silver steel rim barrel + curled lip flange
      const rimPts = [
        new THREE.Vector2(rimR - 0.018, -halfW * 0.72),
        new THREE.Vector2(rimR + 0.008, -halfW * 0.78),
        new THREE.Vector2(rimR + 0.008, halfW * 0.78),
        new THREE.Vector2(rimR - 0.012, halfW * 0.74),
        new THREE.Vector2(rimR - 0.032, halfW * 0.44),
      ];
      const rGeo = track(new THREE.LatheGeometry(rimPts, 32));
      if (side < 0) rGeo.scale(1, -1, 1);
      rGeo.rotateZ(-Math.PI / 2);
      add(wg, rGeo, steelRimMat);

      const lipGeo = track(new THREE.TorusGeometry(rimR + 0.001, 0.007, 8, 32));
      lipGeo.rotateY(Math.PI / 2);
      add(wg, lipGeo, steelRimMat, side * (halfW * 0.74), 0, 0);

      // Stamped steel center wheel disc with 8 REAL circular ventilation cutouts (exact Niva rim!)
      const discShape = new THREE.Shape();
      discShape.absarc(0, 0, rimR - 0.028, 0, Math.PI * 2, false);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const h = new THREE.Path();
        h.absarc(Math.cos(a) * 0.132, Math.sin(a) * 0.132, 0.021, 0, Math.PI * 2, true);
        discShape.holes.push(h);
      }
      const dGeo = track(
        new THREE.ExtrudeGeometry(discShape, {
          depth: 0.012,
          bevelEnabled: true,
          bevelThickness: 0.003,
          bevelSize: 0.002,
          bevelSegments: 1,
          curveSegments: 20,
        }),
      );
      dGeo.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
      add(wg, dGeo, steelRimMat, side * (halfW * 0.34), 0, 0);

      // Inner brake drum behind ventilation holes + 5 chrome lug nuts + domed chrome hubcap
      add(wg, track(new THREE.CylinderGeometry(0.145, 0.145, 0.044, 20)).rotateZ(Math.PI / 2), darkMetal, side * (halfW * 0.12), 0, 0);
      const nutGeo = track(new THREE.CylinderGeometry(0.0085, 0.0095, 0.018, 6)).rotateZ(Math.PI / 2);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(wg, nutGeo, chrome, side * (halfW * 0.48), Math.sin(a) * 0.068, Math.cos(a) * 0.068);
      }
      const capGeo = track(new THREE.SphereGeometry(0.052, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48));
      capGeo.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
      const capMesh = add(wg, capGeo, chrome, side * (halfW * 0.45), 0, 0);
      capMesh.scale.set(0.65, 1, 1);
      return wg;
    };

    // Solid 4x4 Axles + Compact Niva-Sized Off-Road Wheels
    add(tiltGroup, track(new THREE.CylinderGeometry(0.055, 0.055, 1.58, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.055, 0.055, 1.58, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * trackX, r, frontAxleZ);
      const fw = createNivaCompactWheel(side);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createNivaCompactWheel(side);
      rw.position.set(side * trackX, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Steel Frame Rails + Heavy Front/Rear Steel Bumpers + Dark Inner Wheelhouse Core (strictly inside track!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.16, 0.18, 4.10)), darkMetal, 0, 0.43, 0.04);
    add(tiltGroup, track(new THREE.BoxGeometry(1.24, 0.44, 3.96)), darkMetal, 0, 0.72, 0.04);
    add(tiltGroup, track(new THREE.BoxGeometry(1.94, 0.18, 0.22)), matteBlack, 0, 0.51, 2.18);
    add(tiltGroup, track(new THREE.BoxGeometry(1.94, 0.18, 0.22)), matteBlack, 0, 0.51, -2.08);

    // Classic Rounded "Loaf" Body Lower Hull WITH REAL 3D Semicircular Wheel-Arch Cutouts (ZERO tire clipping!)
    const cutR = r + 0.065; // 0.41m cutout radius (6.5cm radial clearance around Niva-sized tires!)
    const yBot = 0.48;
    const yTop = 1.36;
    const aCut = Math.asin((yBot - r) / cutR);
    const dzCut = Math.sqrt(cutR * cutR - (yBot - r) * (yBot - r));
    const uazHullShape = new THREE.Shape();
    uazHullShape.moveTo(-2.03, yBot);
    uazHullShape.lineTo(rearAxleZ - dzCut, yBot);
    uazHullShape.absarc(rearAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    uazHullShape.lineTo(frontAxleZ - dzCut, yBot);
    uazHullShape.absarc(frontAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    uazHullShape.lineTo(2.11, yBot);
    uazHullShape.lineTo(2.11, yTop);
    uazHullShape.lineTo(-2.03, yTop);
    uazHullShape.closePath();
    const uazHullGeo = track(
      new THREE.ExtrudeGeometry(uazHullShape, {
        depth: 1.88,
        bevelEnabled: false,
        curveSegments: 22,
      }),
    );
    uazHullGeo.translate(0, 0, -0.94);
    uazHullGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, uazHullGeo, paintMaterial, 0, 0, 0);

    // Front rounded nose panel + chrome grille slots + iconic round headlamps!
    add(tiltGroup, track(new THREE.BoxGeometry(1.78, 0.72, 0.12)), paintMaterial, 0, 0.96, 2.12);
    add(tiltGroup, track(new THREE.BoxGeometry(0.76, 0.34, 0.06)), matteBlack, 0, 0.88, 2.19);
    for (let s = -2; s <= 2; s++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.028, 0.03)), chrome, 0, 0.88 + s * 0.065, 2.22);
    }
    // Black rubber wheel-arch flares aligned flush to the exact body cutout edge (zero z-fighting or clipping!)
    const uazArchGeo = createWheelArchGeo(cutR - 0.004, cutR + 0.044, 0.10, aCut, Math.PI - aCut, 22);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16)).rotateX(Math.PI / 2), chrome, side * 0.62, 1.00, 2.16);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.62, 1.00, 2.21);
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.06, 0.04)), amberMat, side * 0.64, 0.78, 2.20);
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.22, 0.05)), tailRedMat, side * 0.74, 0.90, -2.06);
      add(tiltGroup, uazArchGeo, matteBlack, side * 0.955, r, frontAxleZ);
      add(tiltGroup, uazArchGeo, matteBlack, side * 0.955, r, rearAxleZ);
    }
    // Upper Cabin Pillars, Split Windshield, Side Cargo Windows & Rounded Roof
    for (const pz of [2.04, 0.92, -0.35, -1.98]) {
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.64, 0.12)), paintMaterial, side * 0.88, 1.66, pz);
      }
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.64, 0.08)), paintMaterial, 0, 1.66, 2.06); // split windshield divider!
    add(tiltGroup, track(new THREE.BoxGeometry(1.86, 0.20, 4.10)), paintMaterial, 0, 2.06, 0.04);
    add(tiltGroup, track(new THREE.BoxGeometry(1.66, 0.10, 3.86)), paintMaterial, 0, 2.18, 0.04);
    // Glass all around
    add(tiltGroup, track(new THREE.BoxGeometry(1.68, 0.56, 0.04)), glassMat, 0, 1.66, 2.07);
    add(tiltGroup, track(new THREE.BoxGeometry(1.64, 0.54, 0.04)), glassMat, 0, 1.66, -2.02);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.54, 3.82)), glassMat, side * 0.92, 1.66, 0.04);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.03, 0.03)), matteBlack, side * 1.04, 1.72, 1.84);
      add(tiltGroup, track(new THREE.BoxGeometry(0.05, 0.22, 0.12)), matteBlack, side * 1.15, 1.68, 1.84);
    }
    // Steel Expedition Roof Rack + Matching Compact Niva-Sized Spare Wheel!
    add(tiltGroup, track(new THREE.BoxGeometry(1.52, 0.05, 2.65)), matteBlack, 0, 2.28, -0.22);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.05, 0.14, 2.65)), matteBlack, side * 0.76, 2.34, -0.22);
    }
    const spare = createNivaCompactWheel(1);
    spare.rotation.z = Math.PI / 2;
    spare.position.set(0, 2.41, -0.68);
    tiltGroup.add(spare);
    // Interior seats, classic Bukhanka dashboard, gauges, steering column & levers
    add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.52, 0.44)), seatMat, 0.46, 1.32, 1.16);
    add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.52, 0.44)), seatMat, -0.46, 1.32, 1.16);
    addCabInterior(tiltGroup, { x: 0.46, wheelY: 1.56, wheelZ: 1.66, wheelR: 0.20, tiltX: 0.62, dashW: 0.78 });
  } else if (kind === 'bogdan_a092') {
    // =========================================================================
    // АВТОБУС БОГДАН А092 (Iconic Yellow Ukrainian City Marshrutka — Cherkasy / Isuzu!)
    // Exact real proportions: 7.50m x 2.38m x 2.78m, wheelbase 3.82m, sculpted yellow
    // front plastic mask with 4 round optical headlamps, route placard "№ 42 · МІСТО — ФЕРМА",
    // panoramic tinted side windows, twin right-side passenger doors & full seated interior!
    // =========================================================================
    wheelRadius = 0.42;
    spotOriginY = 0.96;
    spotOriginZ = 3.74;
    spotSpreadX = 0.84;

    const r = 0.42;
    const frontAxleZ = 1.92;
    const rearAxleZ = -1.90;

    // Front steerable single wheels + Rear dual bus wheels
    add(tiltGroup, track(new THREE.CylinderGeometry(0.08, 0.08, 2.02, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 1.98, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 1.02, r, frontAxleZ);
      const fw = createRoadWheel(r, 0.24, aluminum, side, false, 6);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createRoadWheel(r, 0.24, aluminum, side, true, 6);
      rw.position.set(side * 0.96, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Chassis frame + dark inner wheelhouse core
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 0.22, 7.10)), darkMetal, 0, 0.48, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.46, 6.80)), darkMetal, 0, 0.78, 0);

    // Lower yellow bus body hull WITH REAL semicircular wheel-arch cutouts!
    const cutR = r + 0.075;
    const yBot = 0.44;
    const yBelt = 1.38;
    const aCut = Math.asin((yBot - r) / cutR);
    const dzCut = Math.sqrt(cutR * cutR - (yBot - r) * (yBot - r));
    const busHullShape = new THREE.Shape();
    busHullShape.moveTo(-3.72, yBot);
    busHullShape.lineTo(rearAxleZ - dzCut, yBot);
    busHullShape.absarc(rearAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    busHullShape.lineTo(frontAxleZ - dzCut, yBot);
    busHullShape.absarc(frontAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    busHullShape.lineTo(3.72, yBot);
    busHullShape.lineTo(3.72, yBelt);
    busHullShape.lineTo(-3.72, yBelt);
    busHullShape.closePath();
    const busHullGeo = track(
      new THREE.ExtrudeGeometry(busHullShape, { depth: 2.36, bevelEnabled: false, curveSegments: 20 }),
    );
    busHullGeo.translate(0, 0, -1.18);
    busHullGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, busHullGeo, paintMaterial, 0, 0, 0);

    // Black front & rear wraparound bumpers + black wheel-arch trim flares
    add(tiltGroup, track(new THREE.BoxGeometry(2.40, 0.24, 0.20)), matteBlack, 0, 0.56, 3.74);
    add(tiltGroup, track(new THREE.BoxGeometry(2.40, 0.24, 0.20)), matteBlack, 0, 0.56, -3.74);
    const busArchGeo = createWheelArchGeo(cutR - 0.005, cutR + 0.045, 0.08, aCut, Math.PI - aCut, 20);
    for (const side of [-1, 1]) {
      add(tiltGroup, busArchGeo, matteBlack, side * 1.19, r, frontAxleZ);
      add(tiltGroup, busArchGeo, matteBlack, side * 1.19, r, rearAxleZ);
    }

    // Iconic Bogdan A092 Front Plastic Mask: 4 round optical headlamps + amber turn signals + fog lights + "БОГДАН" badge!
    add(tiltGroup, track(new THREE.BoxGeometry(1.18, 0.24, 0.05)), matteBlack, 0, 0.96, 3.74);
    const bogdanLogoMat = makeCrispBadgeMaterial(track, 'БОГДАН', {
      bg: '#181c22',
      fg: '#facc15',
      border: '#cbd5e1',
      aspect: 5.4,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.13, 0.04)), bogdanLogoMat, 0, 1.24, 3.75);
    for (const side of [-1, 1]) {
      // Twin round optical headlamps on each side (signature Bogdan A092 look!)
      add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.24, 0.05)), matteBlack, side * 0.86, 0.96, 3.74);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.082, 0.082, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.78, 0.96, 3.765);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.072, 0.072, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.96, 0.96, 3.765);
      // Outer amber turn signal + lower bumper fog lamp
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.16, 0.04)), amberMat, side * 1.09, 0.96, 3.75);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12)).rotateX(Math.PI / 2), headLensMat, side * 0.88, 0.58, 3.84);
      // Rectangular multi-section rear taillights (brake + turn + reverse)
      add(tiltGroup, track(new THREE.BoxGeometry(0.36, 0.16, 0.05)), matteBlack, side * 0.86, 0.96, -3.74);
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.11, 0.025)), tailRedMat, side * 0.94, 0.96, -3.77);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.11, 0.025)), amberMat, side * 0.79, 0.96, -3.77);
    }

    // Upper Bus Greenhouse, Panoramic Tinted Windows, Twin Right-Side Passenger Doors, Roof Hatches & Route Board!
    add(tiltGroup, track(new THREE.BoxGeometry(2.36, 0.22, 7.36)), paintMaterial, 0, 2.66, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.08, 7.04)), paintMaterial, 0, 2.80, 0);
    for (const hz of [1.4, -1.6]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.76, 0.08, 0.68)), creamWhite, 0, 2.86, hz); // roof emergency hatches
    }
    // Roof corner marker lights
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.06, 0.06)), headLensMat, side * 0.98, 2.74, 3.68);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.06, 0.06)), tailRedMat, side * 0.98, 2.74, -3.68);
      // Tall bus exterior mirrors on curved arms
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.035, 0.035)), matteBlack, side * 1.28, 2.38, 3.48);
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.36, 0.16)), matteBlack, side * 1.40, 2.22, 3.48);
    }
    // Window pillars around perimeter (flush with front & rear glass — zero gaps!)
    for (const pz of [3.65, 2.42, 1.05, -0.35, -1.75, -2.85, -3.65]) {
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.10, 1.24, 0.12)), matteBlack, side * 1.14, 1.98, pz);
      }
    }
    // Flush panoramic front windshield, rear window & side windows with black rubber gaskets
    add(tiltGroup, track(new THREE.BoxGeometry(2.34, 0.06, 0.08)), matteBlack, 0, 1.40, 3.68);
    add(tiltGroup, track(new THREE.BoxGeometry(2.34, 0.06, 0.08)), matteBlack, 0, 2.56, 3.64);
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 1.20, 0.04)), glassMat, 0, 1.98, 3.66, -0.035, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(2.22, 1.14, 0.04)), glassMat, 0, 1.98, -3.68);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.20, 7.26)), glassMat, side * 1.165, 1.98, 0);
    }
    // Articulated front right-side (-X) passenger door + rear passenger door with black trim
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.18,
      frontZ: 3.40,
      length: 0.88,
      lowerY: 0.96,
      lowerH: 0.96,
      windowH: 1.06,
      paintMat: paintMaterial,
      onlyRightSide: true,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(0.06, 2.04, 0.86)), matteBlack, -1.18, 1.52, -3.12);
    add(tiltGroup, track(new THREE.BoxGeometry(0.07, 1.62, 0.68)), glassMat, -1.19, 1.64, -3.12);
    // Glowing Ukrainian Marshrutka Route Board behind top windshield: "№ 42 · МІСТО — ФЕРМА"!
    const routeBoardMat = makeCrispBadgeMaterial(track, '№ 42 · МІСТО — ФЕРМА', {
      bg: '#facc15',
      fg: '#111827',
      border: '#111827',
      aspect: 6.2,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(1.16, 0.19, 0.03)), routeBoardMat, 0, 2.46, 3.62);

    // Bus Interior: Driver Cockpit + 6 Rows of Blue/Grey Passenger Seats + Yellow Grab Handrails!
    const busSeatMat = track(new THREE.MeshStandardMaterial({ color: 0x2a4a7a, roughness: 0.85 }));
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.56, 0.46)), seatMat, 0.66, 1.48, 2.66);
    addCabInterior(tiltGroup, { x: 0.66, wheelY: 1.72, wheelZ: 3.16, wheelR: 0.24, tiltX: 0.72, dashW: 0.96 });
    for (let row = 0; row < 6; row++) {
      const rz = 1.65 - row * 0.86;
      add(tiltGroup, track(new THREE.BoxGeometry(0.82, 0.64, 0.42)), busSeatMat, 0.68, 1.24, rz);
      if (row < 5) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.64, 0.42)), busSeatMat, -0.80, 1.24, rz);
      }
    }
    // Overhead yellow passenger grab rails
    for (const hx of [-0.42, 0.42]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.018, 0.018, 5.2, 8)).rotateX(Math.PI / 2), jdYellow, hx, 2.38, -0.4);
    }
  } else if (kind === 'zaz_tavria') {
    // =========================================================================
    // ЗАЗ-1102 «ТАВРІЯ» (Clean Factory-Accurate Ukrainian 3-Door Hatchback!)
    // Exact proportions: 3.71m x 1.55m x 1.41m, smooth road car tires (like Niva),
    // flush sloped windshield & rear hatchback with trapezoidal side windows!
    // =========================================================================
    wheelRadius = 0.295;
    spotOriginY = 0.62;
    spotOriginZ = 1.84;
    spotSpreadX = 0.54;

    const r = 0.295;
    const frontAxleZ = 1.14;
    const rearAxleZ = -1.16;
    const trackX = 0.72;

    add(tiltGroup, track(new THREE.CylinderGeometry(0.04, 0.04, 1.36, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.04, 0.04, 1.36, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * trackX, r, frontAxleZ);
      const fw = createRoadWheel(r, 0.175, aluminum, side, false, 4);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createRoadWheel(r, 0.175, aluminum, side, false, 4);
      rw.position.set(side * trackX, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Dark inner underbody floor pan
    add(tiltGroup, track(new THREE.BoxGeometry(1.12, 0.24, 3.40)), darkMetal, 0, 0.38, 0);

    // Sculpted lower 3-door hatchback body WITH REAL semicircular wheel-arch cutouts!
    const cutR = r + 0.055;
    const yBot = 0.23;
    const aCut = Math.asin((yBot - r) / cutR);
    const dzCut = Math.sqrt(cutR * cutR - (yBot - r) * (yBot - r));
    const tavShape = new THREE.Shape();
    tavShape.moveTo(-1.82, yBot);
    tavShape.lineTo(rearAxleZ - dzCut, yBot);
    tavShape.absarc(rearAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    tavShape.lineTo(frontAxleZ - dzCut, yBot);
    tavShape.absarc(frontAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    tavShape.lineTo(1.82, yBot);
    tavShape.lineTo(1.84, 0.72); // crisp low wedge nose
    tavShape.lineTo(0.76, 0.86); // clean body-colored hood up to windshield cowl
    tavShape.lineTo(-1.76, 0.86); // straight beltline to hatchback tail
    tavShape.closePath();
    const tavGeo = track(
      new THREE.ExtrudeGeometry(tavShape, { depth: 1.54, bevelEnabled: false, curveSegments: 20 }),
    );
    tavGeo.translate(0, 0, -0.77);
    tavGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, tavGeo, paintMaterial, 0, 0, 0);

    // Matte-black front & rear bumpers + black slatted grille + rectangular block headlamps!
    add(tiltGroup, track(new THREE.BoxGeometry(1.58, 0.15, 0.16)), matteBlack, 0, 0.36, 1.84);
    add(tiltGroup, track(new THREE.BoxGeometry(1.58, 0.15, 0.16)), matteBlack, 0, 0.36, -1.84);
    add(tiltGroup, track(new THREE.BoxGeometry(0.72, 0.17, 0.05)), matteBlack, 0, 0.60, 1.84);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.15, 0.05)), headLensMat, side * 0.50, 0.61, 1.84);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.15, 0.06)), amberMat, side * 0.69, 0.61, 1.82);
      add(tiltGroup, track(new THREE.BoxGeometry(0.18, 0.24, 0.05)), tailRedMat, side * 0.62, 0.68, -1.82);
      add(tiltGroup, track(new THREE.BoxGeometry(0.18, 0.08, 0.055)), amberMat, side * 0.62, 0.55, -1.825);
      add(tiltGroup, track(new THREE.BoxGeometry(0.03, 0.045, 1.58)), matteBlack, side * 0.775, 0.54, -0.02);
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.085, 0.075)), matteBlack, side * 0.82, 0.94, 0.54);
    }

    // Mathematically FLUSH Hatchback Greenhouse (exact A-pillar & C-pillar alignment, zero sticking out!)
    // Roof panel spans z ∈ [-1.08, +0.26], y = 1.38
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 0.07, 1.36)), paintMaterial, 0, 1.38, -0.41);
    // Exact A-pillar & windshield: (z = +0.76, y = 0.86) -> (z = +0.26, y = 1.38)
    const aLen = Math.hypot(0.50, 0.52);
    const aAngle = Math.atan2(0.50, 0.52);
    // Exact C-pillar & rear hatch: (z = -1.74, y = 0.86) -> (z = -1.08, y = 1.38)
    const cLen = Math.hypot(0.66, 0.52);
    const cAngle = Math.atan2(0.66, 0.52);

    // Trapezoidal side glass shape matching exact A & C slopes so side glass never protrudes!
    const sideGlassShape = new THREE.Shape();
    sideGlassShape.moveTo(-1.62, 0.87);
    sideGlassShape.lineTo(0.66, 0.87);
    sideGlassShape.lineTo(0.24, 1.35);
    sideGlassShape.lineTo(-1.06, 1.35);
    sideGlassShape.closePath();
    const sideGlassGeo = track(
      new THREE.ExtrudeGeometry(sideGlassShape, { depth: 0.03, bevelEnabled: false }),
    );
    sideGlassGeo.translate(0, 0, -0.015);
    sideGlassGeo.rotateY(-Math.PI / 2);

    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, aLen, 0.065)), paintMaterial, side * 0.67, 1.12, 0.51, -aAngle, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.50, 0.075)), paintMaterial, side * 0.67, 1.12, -0.28);
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, cLen, 0.11)), paintMaterial, side * 0.67, 1.12, -1.41, cAngle, 0, 0);
      add(tiltGroup, sideGlassGeo, glassMat, side * 0.68, 0, 0);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.28, aLen - 0.04, 0.03)), glassMat, 0, 1.12, 0.51, -aAngle, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.24, cLen - 0.04, 0.03)), glassMat, 0, 1.12, -1.41, cAngle, 0, 0);
    // Articulated front doors with visible dark seam outlines & matte-black door handles!
    addArticulatedCabDoors(tiltGroup, {
      halfW: 0.765,
      frontZ: 0.68,
      length: 0.98,
      lowerY: 0.56,
      lowerH: 0.56,
      paintMat: paintMaterial,
      handleMat: matteBlack,
      includeWindow: false,
    });
    // Clean interior seats & cockpit
    add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.44, 0.40)), seatMat, 0.34, 0.70, -0.18);
    add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.44, 0.40)), seatMat, -0.34, 0.70, -0.18);
    addCabInterior(tiltGroup, { x: 0.34, wheelY: 0.90, wheelZ: 0.28, wheelR: 0.16, tiltX: 0.52, dashW: 0.72 });
  } else if (kind === 'luaz_969') {
    // =========================================================================
    // ЛуАЗ-969М «ВОЛИНЯНКА» (Iconic Ukrainian Compact 4x4 Off-Roader — Lutsk!)
    // Exact real dimensions: 3.39m x 1.56m x 1.77m, boxy steel body, sloped hood,
    // round headlights, canvas soft-top canopy & compact knobby 4x4 tires!
    // =========================================================================
    wheelRadius = 0.33;
    spotOriginY = 0.78;
    spotOriginZ = 1.66;
    spotSpreadX = 0.54;

    const r = 0.33;
    const frontAxleZ = 1.04;
    const rearAxleZ = -1.01;
    const trackX = 0.73;

    add(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 1.40, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 1.40, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * trackX, r, frontAxleZ);
      const fw = createRoadWheel(r, 0.19, creamWhite, side, false, 5);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createRoadWheel(r, 0.19, creamWhite, side, false, 5);
      rw.position.set(side * trackX, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Inner chassis core + lower boxy steel body with wheel-arch cutouts
    add(tiltGroup, track(new THREE.BoxGeometry(1.06, 0.32, 3.22)), darkMetal, 0, 0.50, 0);
    const cutR = r + 0.06;
    const yBot = 0.36;
    const aCut = Math.asin((yBot - r) / cutR);
    const dzCut = Math.sqrt(cutR * cutR - (yBot - r) * (yBot - r));
    const luazShape = new THREE.Shape();
    luazShape.moveTo(-1.66, yBot);
    luazShape.lineTo(rearAxleZ - dzCut, yBot);
    luazShape.absarc(rearAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    luazShape.lineTo(frontAxleZ - dzCut, yBot);
    luazShape.absarc(frontAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    luazShape.lineTo(1.66, yBot);
    luazShape.lineTo(1.66, 0.94);
    luazShape.lineTo(0.54, 1.04);
    luazShape.lineTo(-1.66, 1.04);
    luazShape.closePath();
    const luazGeo = track(
      new THREE.ExtrudeGeometry(luazShape, { depth: 1.54, bevelEnabled: false, curveSegments: 16 }),
    );
    luazGeo.translate(0, 0, -0.77);
    luazGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, luazGeo, paintMaterial, 0, 0, 0);

    // Front steel bumper, slotted air intake grille, round headlights & amber blinkers
    add(tiltGroup, track(new THREE.BoxGeometry(1.58, 0.14, 0.14)), matteBlack, 0, 0.48, 1.70);
    add(tiltGroup, track(new THREE.BoxGeometry(1.58, 0.14, 0.14)), matteBlack, 0, 0.48, -1.70);
    add(tiltGroup, track(new THREE.BoxGeometry(0.72, 0.24, 0.05)), matteBlack, 0, 0.78, 1.67);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 16)).rotateX(Math.PI / 2), chrome, side * 0.56, 0.78, 1.66);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.082, 0.082, 0.03, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.56, 0.78, 1.695);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.06, 0.04)), amberMat, side * 0.56, 0.62, 1.68);
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.18, 0.04)), tailRedMat, side * 0.62, 0.78, -1.68);
    }

    // Folding flat windshield frame + iconic Olive/Khaki Canvas Soft-Top Canopy + Rear Spare Wheel!
    const canvasMat = track(new THREE.MeshStandardMaterial({ color: 0x6f6c56, roughness: 0.92 }));
    add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.08, 0.08)), paintMaterial, 0, 1.68, 0.42);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.66, 0.07)), paintMaterial, side * 0.71, 1.36, 0.48, -0.18, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.68, 1.98)), canvasMat, side * 0.72, 1.38, -0.58);
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.36, 0.66)), glassMat, side * 0.73, 1.40, -0.10);
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.36, 0.66)), glassMat, side * 0.73, 1.40, -1.04);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.10, 2.08)), canvasMat, 0, 1.72, -0.60);
    add(tiltGroup, track(new THREE.BoxGeometry(1.44, 0.68, 0.06)), canvasMat, 0, 1.38, -1.62);
    add(tiltGroup, track(new THREE.BoxGeometry(0.86, 0.38, 0.07)), glassMat, 0, 1.42, -1.63);
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 0.56, 0.04)), glassMat, 0, 1.36, 0.48, -0.18, 0, 0);
    // Articulated front doors with dark seam outlines & steel handles!
    addArticulatedCabDoors(tiltGroup, {
      halfW: 0.765,
      frontZ: 0.44,
      length: 0.86,
      lowerY: 0.72,
      lowerH: 0.60,
      paintMat: paintMaterial,
      handleMat: matteBlack,
      includeWindow: false,
    });
    // Rear-mounted spare tire on tailgate
    const luazSpare = createDetailedWheel(track, {
      radius: r * 0.94,
      width: 0.18,
      side: 1,
      style: 'agri',
      rimMat: creamWhite,
      tireMat,
      lugMat,
      hubMat: darkMetal,
      boltMat: chrome,
      lugCount: 14,
      boltCount: 5,
    });
    luazSpare.rotation.y = Math.PI / 2;
    luazSpare.position.set(0, 0.82, -1.78);
    tiltGroup.add(luazSpare);

    add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.46, 0.40)), seatMat, 0.34, 0.88, -0.18);
    add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.46, 0.40)), seatMat, -0.34, 0.88, -0.18);
    addCabInterior(tiltGroup, { x: 0.34, wheelY: 1.12, wheelZ: 0.24, wheelR: 0.17, tiltX: 0.55, dashW: 0.72 });
  } else if (kind === 'kraz_255') {
    // =========================================================================
    // КрАЗ-255Б «ЛАПТЬОЖНИК» (Legendary Kremenchuk 6x6 Heavy Off-Road Truck!)
    // Exact real specs: 8.45m x 2.68m x 2.94m, 6 giant wide low-pressure flotation
    // tires ("лапті"), long angular hood, iconic "скворечники" headlight boxes ON
    // the flat front fenders, angular steel cab with 3 roof markers & heavy cargo bed!
    // =========================================================================
    wheelRadius = 0.62;
    spotOriginY = 1.44;
    spotOriginZ = 3.78;
    spotSpreadX = 0.98;

    const r = 0.62;
    const axles = [2.62, -1.26, -2.68];
    for (let ai = 0; ai < axles.length; ai++) {
      const isFront = ai === 0;
      add(tiltGroup, track(new THREE.CylinderGeometry(0.12, 0.12, 2.26, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, axles[ai]);
      add(tiltGroup, track(new THREE.SphereGeometry(0.22, 12, 10)), darkMetal, 0, r, axles[ai]);
      for (const side of [-1, 1] as const) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.12, r, axles[ai]);
        // Giant wide off-road flotation tires ("лапті"!)
        const w = createAgriWheel(r, 0.44, paintMaterial, side, 16);
        pivot.add(w);
        tiltGroup.add(pivot);
        wheels.push(w);
        if (isFront) frontSteerPivots.push(pivot);
      }
    }

    // Heavy Ladder Chassis Frame + Undercarriage Leaf Springs/Transfer Case + Front Steel Bumper with Plate & Tow Hooks!
    for (const sx of [-0.46, 0.46]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.30, 8.10)), darkMetal, sx, 0.96, -0.05);
    }
    addOffroadAxleSuspension(tiltGroup, { axleZs: axles, axleY: r, frameY: 0.96, railX: 0.46 });
    add(tiltGroup, track(new THREE.BoxGeometry(2.60, 0.30, 0.28)), matteBlack, 0, 1.04, 4.02);
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.14, 0.03)), creamWhite, 0, 1.04, 4.17); // front license plate
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.10, 0.14)), darkMetal, side * 0.68, 1.04, 4.18); // tow hooks
      add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.44, 1.12)), paintMaterial, side * 0.88, 0.92, 0.48); // twin 165L fuel tanks
    }

    // Massive Long Angular KrAZ-255B Hood + Tall Black Vertical Slatted Radiator Grille + Sweeping Arched Front Fenders!
    add(tiltGroup, track(new THREE.BoxGeometry(1.18, 0.98, 2.24)), paintMaterial, 0, 1.73, 2.74);
    add(tiltGroup, track(new THREE.BoxGeometry(1.22, 0.08, 2.26)), paintMaterial, 0, 2.22, 2.74); // raised hood crown
    // Tall black vertical slatted grille (matching real KrAZ-255B photo!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.10, 0.92, 0.10)), matteBlack, 0, 1.72, 3.87);
    for (let g = -5; g <= 5; g++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.03, 0.88, 0.05)), darkMetal, g * 0.095, 1.72, 3.92);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.12, 0.04, 0.05)), darkMetal, 0, 1.72, 3.93); // horizontal grille crossbar
    const krazArchGeo = createWheelArchGeo(r + 0.10, r + 0.18, 0.72, Math.PI * 0.06, Math.PI * 0.82, 18);
    for (const side of [-1, 1]) {
      // Side hood cooling louvers (fine vertical slots along upper hood flank)
      for (let slot = 0; slot < 8; slot++) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.34, 0.04)), darkMetal, side * 0.60, 1.80, 1.98 + slot * 0.18);
      }
      // Twin air horn trumpets mounted on left hood flank
      if (side === 1) {
        add(tiltGroup, track(new THREE.CylinderGeometry(0.045, 0.02, 0.34, 10)).rotateX(Math.PI / 2), matteBlack, 0.66, 1.92, 1.88);
        add(tiltGroup, track(new THREE.CylinderGeometry(0.04, 0.018, 0.28, 10)).rotateX(Math.PI / 2), matteBlack, 0.66, 1.82, 1.92);
      }
      // Sweeping arched front fenders over giant flotation tires + flat front apron
      add(tiltGroup, krazArchGeo, paintMaterial, side * 0.96, r, axles[0]);
      add(tiltGroup, track(new THREE.BoxGeometry(0.74, 0.16, 0.68)), paintMaterial, side * 0.96, 1.38, 3.42);
      // Iconic sloped fender headlight housings ("скворечники") + round chrome-bezel headlights + small side markers
      add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.28, 0.44)), paintMaterial, side * 0.94, 1.58, 3.44);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 16)).rotateX(Math.PI / 2), chrome, side * 0.94, 1.58, 3.66);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.098, 0.098, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.94, 1.58, 3.69);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12)).rotateX(Math.PI / 2), amberMat, side * 1.12, 1.58, 3.66);
    }

    // Iconic Angular Steel/Wood KrAZ-255B Hollow Cab + Real Opening Doors + Split Windshield + 3 Roof Marker Lights!
    addHollowCabShell(tiltGroup, { w: 2.14, h: 0.84, len: 1.62, y: 1.64, z: 0.92, paintMat: paintMaterial });
    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.14, 1.66)), paintMaterial, 0, 2.86, 0.92);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.82, 0.10)), paintMaterial, side * 1.02, 2.42, 1.68, -0.10, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.82, 0.10)), paintMaterial, side * 1.02, 2.42, 0.16);
      // Mirrors + heavy boarding steps
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.03, 0.03)), matteBlack, side * 1.20, 2.52, 1.56);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.30, 0.14)), matteBlack, side * 1.32, 2.42, 1.56);
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.05, 0.42)), darkMetal, side * 1.14, 0.94, 1.12);
    }
    // Articulated opening cab doors with dark seams, window frames & chrome handles!
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.07,
      frontZ: 1.62,
      length: 1.36,
      lowerY: 1.64,
      lowerH: 0.80,
      windowH: 0.72,
      paintMat: paintMaterial,
    });
    // Heavy black battery/tool cabinet behind cab on left side (from real photo!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.86, 0.62)), matteBlack, 0.92, 1.56, -0.34);
    add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.82, 0.08)), paintMaterial, 0, 2.42, 1.70, -0.10, 0, 0); // split windshield post
    add(tiltGroup, track(new THREE.BoxGeometry(1.94, 0.74, 0.04)), glassMat, 0, 2.42, 1.71, -0.10, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.56, 0.04)), glassMat, 0, 2.42, 0.12);
    for (const ax of [-0.22, 0, 0.22]) {
      add(tiltGroup, track(new THREE.SphereGeometry(0.045, 8, 8)), amberMat, ax, 2.95, 1.66);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.54, 0.46)), seatMat, 0.52, 1.98, 0.72);
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.54, 0.46)), seatMat, -0.52, 1.98, 0.72);
    addCabInterior(tiltGroup, { x: 0.52, wheelY: 2.22, wheelZ: 1.26, wheelR: 0.23, tiltX: 0.62, dashW: 0.96 });

    // Heavy Rear Cargo Flatbed + Ribbed Wooden Side Boards + Solid Rear Taillight Bumper Beam!
    const bedWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4932, roughness: 0.78 }));
    add(tiltGroup, track(new THREE.BoxGeometry(2.58, 0.14, 4.32)), darkMetal, 0, 1.44, -2.14);
    add(tiltGroup, track(new THREE.BoxGeometry(2.54, 0.86, 0.08)), bedWoodMat, 0, 1.92, -0.02);
    add(tiltGroup, track(new THREE.BoxGeometry(2.54, 0.86, 0.08)), bedWoodMat, 0, 1.92, -4.26);
    add(tiltGroup, track(new THREE.BoxGeometry(2.44, 0.14, 0.12)), darkMetal, 0, 1.22, -4.22); // solid rear bumper bar!
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.86, 4.24)), bedWoodMat, side * 1.25, 1.92, -2.14);
      for (const rz of [-0.45, -1.55, -2.65, -3.75]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.88, 0.07)), darkMetal, side * 1.26, 1.92, rz);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(0.26, 0.10, 0.05)), tailRedMat, side * 0.96, 1.22, -4.29);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.10, 0.05)), amberMat, side * 1.15, 1.22, -4.29);
    }
  } else if (kind === 'bogdan_a091') {
    // =========================================================================
    // АВТОБУС БОГДАН А091 (Exact Match to User's Uploaded Photo!)
    // Classic yellow Bogdan-Isuzu bus: smooth all-yellow rounded front face,
    // 4 small round headlamps + orange outer turn signals + lower fog lights,
    // single middle-front passenger door behind front wheel, angled downward
    // front side window, tall panoramic windshield with curved mirrors & smooth bus tires!
    // =========================================================================
    wheelRadius = 0.41;
    spotOriginY = 0.72;
    spotOriginZ = 3.55;
    spotSpreadX = 0.82;

    const r = 0.41;
    const frontAxleZ = 1.95;
    const rearAxleZ = -1.75;
    add(tiltGroup, track(new THREE.CylinderGeometry(0.08, 0.08, 1.98, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 1.98, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 1.00, r, frontAxleZ);
      const fw = createRoadWheel(r, 0.23, darkMetal, side, false, 6);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createRoadWheel(r, 0.23, darkMetal, side, true, 6);
      rw.position.set(side * 0.94, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Chassis core + yellow lower body hull with clean semicircular wheel cutouts
    add(tiltGroup, track(new THREE.BoxGeometry(1.38, 0.44, 6.70)), darkMetal, 0, 0.68, 0);
    const cutR = r + 0.07;
    const yBot = 0.42;
    const yBelt = 1.42;
    const aCut = Math.asin((yBot - r) / cutR);
    const dzCut = Math.sqrt(cutR * cutR - (yBot - r) * (yBot - r));
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-3.55, yBot);
    hullShape.lineTo(rearAxleZ - dzCut, yBot);
    hullShape.absarc(rearAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    hullShape.lineTo(frontAxleZ - dzCut, yBot);
    hullShape.absarc(frontAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    hullShape.lineTo(3.52, yBot);
    hullShape.lineTo(3.62, 0.85);
    hullShape.lineTo(3.55, yBelt);
    hullShape.lineTo(-3.55, yBelt);
    hullShape.closePath();
    const hullGeo = track(new THREE.ExtrudeGeometry(hullShape, { depth: 2.30, bevelEnabled: false, curveSegments: 20 }));
    hullGeo.translate(0, 0, -1.15);
    hullGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, hullGeo, paintMaterial, 0, 0, 0);

    // Black rubber wheel-arch trim flares
    const archGeo = createWheelArchGeo(cutR - 0.005, cutR + 0.05, 0.09, aCut, Math.PI - aCut, 20);
    for (const side of [-1, 1]) {
      add(tiltGroup, archGeo, matteBlack, side * 1.16, r, frontAxleZ);
      add(tiltGroup, archGeo, matteBlack, side * 1.16, r, rearAxleZ);
    }

    // Exact Bogdan A091 Front Face (from photo!): all-yellow smooth front + central air slot + 4 round lamps + orange turn signals + fog lamps!
    add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.11, 0.05)), matteBlack, 0, 0.72, 3.60);
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.03, 0.04)), matteBlack, 0, 0.96, 3.60);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.64, 0.72, 3.61);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.81, 0.72, 3.61);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 14)).rotateX(Math.PI / 2), amberMat, side * 0.98, 0.72, 3.60);
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.08, 0.04)), headLensMat, side * 0.76, 0.54, 3.59);
      // Side orange repeater near front wheel
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.07, 0.11)), amberMat, side * 1.16, 1.06, 1.24);
      // Rear vertical-ish taillights
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.14, 0.05)), matteBlack, side * 0.82, 0.84, -3.56);
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.10, 0.03)), tailRedMat, side * 0.90, 0.84, -3.59);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.10, 0.03)), amberMat, side * 0.75, 0.84, -3.59);
    }

    // Rounded Yellow Roof + Flush Panoramic Windshield + Wipers + Curved Wing Mirrors (zero gaps!)
    add(tiltGroup, track(new THREE.BoxGeometry(2.30, 0.22, 7.06)), paintMaterial, 0, 2.66, -0.02);
    add(tiltGroup, track(new THREE.BoxGeometry(2.04, 0.10, 6.72)), paintMaterial, 0, 2.80, -0.02);
    add(tiltGroup, track(new THREE.BoxGeometry(2.30, 0.06, 0.08)), matteBlack, 0, 1.43, 3.53);
    add(tiltGroup, track(new THREE.BoxGeometry(2.30, 0.06, 0.08)), matteBlack, 0, 2.55, 3.47);
    add(tiltGroup, track(new THREE.BoxGeometry(2.24, 1.18, 0.04)), glassMat, 0, 2.00, 3.50, -0.055, 0, 0);
    // Twin curved wiper blades at base of windshield
    for (const wx of [-0.36, 0.36]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.03, 0.03)), matteBlack, wx, 1.54, 3.56, 0, 0, 0.14);
    }
    // Tall curved black mirrors on upper arms
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.035, 0.035)), matteBlack, side * 1.28, 2.52, 3.32);
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.40, 0.15)), matteBlack, side * 1.42, 2.34, 3.36);
    }
    // Perimeter pillars & flush panoramic side glass + SINGLE articulated right-side passenger door (z = 0.65)!
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 1.20, 0.12)), matteBlack, side * 1.11, 2.00, 3.49, -0.055, 0, 0);
    }
    for (const pz of [2.25, 1.15, 0.15, -1.15, -2.35, -3.50]) {
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.20, 0.11)), matteBlack, side * 1.11, 2.00, pz);
      }
    }
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.18, 6.96)), glassMat, side * 1.145, 2.00, -0.02);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(2.18, 1.12, 0.04)), glassMat, 0, 2.00, -3.53);
    // Single iconic articulated yellow-framed door behind front wheel (-X side)
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.15,
      frontZ: 1.09,
      length: 0.88,
      lowerY: 0.94,
      lowerH: 0.94,
      windowH: 1.08,
      paintMat: paintMaterial,
      onlyRightSide: true,
    });

    // Clean Driver Cockpit & Passenger Seats well behind driver (z <= 1.45 so 1st-person view is 100% clear!)
    const a091SeatMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.86 }));
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.52, 0.44)), seatMat, 0.64, 1.46, 2.52);
    addCabInterior(tiltGroup, { x: 0.64, wheelY: 1.72, wheelZ: 3.04, wheelR: 0.24, tiltX: 0.72, dashW: 0.96 });
    for (let row = 0; row < 5; row++) {
      const rz = 1.42 - row * 0.92;
      add(tiltGroup, track(new THREE.BoxGeometry(0.80, 0.60, 0.40)), a091SeatMat, 0.64, 1.24, rz);
      if (row >= 1) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.60, 0.40)), a091SeatMat, -0.78, 1.24, rz);
      }
    }
  } else if (kind === 'etalon_a079' || kind === 'laz_695' || kind === 'paz_3205') {
    // =========================================================================
    // UKRAINIAN ICONIC BUSES: ЕТАЛОН БАЗ-А079, ЛАЗ-695Н «ЛЬВІВСЬКИЙ», ПАЗ-3205 «ПАЗІК»
    // Smooth road bus tires (no spiky tractor lugs!), authentic liveries & clean cab views!
    // =========================================================================
    const isLaz = kind === 'laz_695';
    const isPaz = kind === 'paz_3205';
    const halfLen = isLaz ? 4.35 : isPaz ? 3.45 : 3.55;
    const frontAxleZ = isLaz ? 2.25 : isPaz ? 1.85 : 1.92;
    const rearAxleZ = isLaz ? -2.05 : isPaz ? -1.70 : -1.78;
    const r = isLaz ? 0.46 : 0.41;
    wheelRadius = r;
    spotOriginY = 0.88;
    spotOriginZ = halfLen + 0.05;
    spotSpreadX = 0.82;

    add(tiltGroup, track(new THREE.CylinderGeometry(0.08, 0.08, 2.02, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 2.02, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 1.02, r, frontAxleZ);
      const fw = createRoadWheel(r, 0.24, aluminum, side, false, 6);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createRoadWheel(r, 0.24, aluminum, side, true, 6);
      rw.position.set(side * 0.96, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    add(tiltGroup, track(new THREE.BoxGeometry(1.42, 0.46, halfLen * 1.88)), darkMetal, 0, 0.72, 0);
    const cutR = r + 0.07;
    const yBot = 0.44;
    const yBelt = 1.40;
    const aCut = Math.asin((yBot - r) / cutR);
    const dzCut = Math.sqrt(cutR * cutR - (yBot - r) * (yBot - r));
    const bShape = new THREE.Shape();
    bShape.moveTo(-halfLen, yBot);
    bShape.lineTo(rearAxleZ - dzCut, yBot);
    bShape.absarc(rearAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    bShape.lineTo(frontAxleZ - dzCut, yBot);
    bShape.absarc(frontAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    bShape.lineTo(halfLen, yBot);
    bShape.lineTo(halfLen, yBelt);
    bShape.lineTo(-halfLen, yBelt);
    bShape.closePath();
    const bGeo = track(new THREE.ExtrudeGeometry(bShape, { depth: 2.34, bevelEnabled: false, curveSegments: 18 }));
    bGeo.translate(0, 0, -1.17);
    bGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, bGeo, paintMaterial, 0, 0, 0);

    // Classic two-tone livery stripe: LAZ-695 crimson red band, PAZ-3205 sky-blue band, Etalon black trim
    const stripeMat = track(
      new THREE.MeshStandardMaterial({
        color: isLaz ? 0xb91c1c : isPaz ? 0x1d4ed8 : 0x1f2937,
        roughness: 0.42,
      }),
    );
    add(tiltGroup, track(new THREE.BoxGeometry(2.38, isLaz ? 0.56 : 0.28, halfLen * 2 + 0.02)), stripeMat, 0, isLaz ? 0.96 : 1.08, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(2.38, 0.22, 0.18)), matteBlack, 0, 0.54, halfLen + 0.05);
    add(tiltGroup, track(new THREE.BoxGeometry(2.38, 0.22, 0.18)), matteBlack, 0, 0.54, -halfLen - 0.05);

    // Front headlights & grille
    add(tiltGroup, track(new THREE.BoxGeometry(1.12, 0.26, 0.05)), matteBlack, 0, 0.92, halfLen + 0.02);
    for (const side of [-1, 1]) {
      if (isLaz || isPaz) {
        add(tiltGroup, track(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 16)).rotateX(Math.PI / 2), chrome, side * 0.84, 0.92, halfLen + 0.02);
        add(tiltGroup, track(new THREE.CylinderGeometry(0.082, 0.082, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.84, 0.92, halfLen + 0.04);
      } else {
        add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.16, 0.05)), headLensMat, side * 0.84, 0.92, halfLen + 0.03);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.12, 0.05)), amberMat, side * 1.06, 0.92, halfLen + 0.03);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.12, 0.05)), tailRedMat, side * 0.86, 0.92, -halfLen - 0.03);
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.035, 0.035)), matteBlack, side * 1.28, 2.38, halfLen - 0.22);
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.36, 0.15)), matteBlack, side * 1.40, 2.22, halfLen - 0.22);
    }

    // Upper greenhouse & rounded roof (+ LAZ-695 signature roof-side curved skylight windows!)
    add(tiltGroup, track(new THREE.BoxGeometry(2.34, 0.24, halfLen * 1.98)), paintMaterial, 0, 2.66, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(2.04, 0.16, halfLen * 1.88)), paintMaterial, 0, 2.84, 0);
    if (isLaz) {
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.20, halfLen * 1.66)), glassMat, side * 1.06, 2.74, 0, 0, 0, side * 0.35);
      }
    }
    const badgeLabel = isLaz ? 'ЛАЗ-695Н' : isPaz ? 'ПАЗ-3205' : 'ЕТАЛОН А079';
    const busBadgeMat = makeCrispBadgeMaterial(track, badgeLabel, {
      bg: '#181c22',
      fg: '#facc15',
      border: '#cbd5e1',
      aspect: 5.5,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.16, 0.04)), busBadgeMat, 0, 2.52, halfLen + 0.01);

    // Flush front windshield, rear window & side glass with black corner pillars (zero gaps!)
    add(tiltGroup, track(new THREE.BoxGeometry(2.34, 0.06, 0.08)), matteBlack, 0, 1.42, halfLen - 0.01);
    add(tiltGroup, track(new THREE.BoxGeometry(2.34, 0.06, 0.08)), matteBlack, 0, 2.55, halfLen - 0.05);
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 1.18, 0.04)), glassMat, 0, 1.98, halfLen - 0.03, -0.035, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(2.22, 1.12, 0.04)), glassMat, 0, 1.98, -halfLen + 0.02);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 1.22, 0.12)), matteBlack, side * 1.13, 1.98, halfLen - 0.05, -0.035, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 1.22, 0.12)), matteBlack, side * 1.13, 1.98, -halfLen + 0.05);
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.18, halfLen * 1.96)), glassMat, side * 1.16, 1.98, 0);
      for (let p = -2; p <= 2; p++) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.08, 1.18, 0.10)), matteBlack, side * 1.13, 1.98, p * (halfLen * 0.34));
      }
    }
    // Articulated front right-side passenger door (+ rear door on LAZ/Etalon)
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.17,
      frontZ: halfLen - 0.43,
      length: 0.84,
      lowerY: 0.94,
      lowerH: 0.94,
      windowH: 1.06,
      paintMat: paintMaterial,
      onlyRightSide: true,
    });
    if (!isPaz) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 2.02, 0.84)), matteBlack, -1.17, 1.50, -halfLen + 0.85);
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 1.56, 0.66)), glassMat, -1.18, 1.64, -halfLen + 0.85);
    }

    // Driver seat & interior (seats start well behind driver for crystal-clear 1st-person view!)
    const drvZ = halfLen - 1.05;
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.52, 0.44)), seatMat, 0.64, 1.48, drvZ);
    addCabInterior(tiltGroup, { x: 0.64, wheelY: 1.72, wheelZ: drvZ + 0.48, wheelR: 0.24, tiltX: 0.72, dashW: 0.94 });
    const passMat = track(new THREE.MeshStandardMaterial({ color: 0x6b3a2e, roughness: 0.86 }));
    for (let row = 0; row < 5; row++) {
      const rz = drvZ - 1.15 - row * 0.92;
      if (rz < -halfLen + 0.7) break;
      add(tiltGroup, track(new THREE.BoxGeometry(0.80, 0.60, 0.40)), passMat, 0.64, 1.24, rz);
      add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.60, 0.40)), passMat, -0.78, 1.24, rz);
    }
  } else if (kind === 'vaz_2103') {
    // =========================================================================
    // ВАЗ-2103 «ТРІЙКА» УНІВЕРСАЛ (Classic Station Wagon from Ukrainian GTA Catalog!)
    // Twin 4 round chrome-rimmed headlights, chrome grille & bumpers, smooth car road wheels!
    // =========================================================================
    wheelRadius = 0.305;
    spotOriginY = 0.66;
    spotOriginZ = 2.04;
    spotSpreadX = 0.56;

    const r = 0.305;
    const frontAxleZ = 1.24;
    const rearAxleZ = -1.18;
    const trackX = 0.74;
    add(tiltGroup, track(new THREE.CylinderGeometry(0.04, 0.04, 1.40, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.04, 0.04, 1.40, 10)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * trackX, r, frontAxleZ);
      const fw = createRoadWheel(r, 0.18, chrome, side, false, 4);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createRoadWheel(r, 0.18, chrome, side, false, 4);
      rw.position.set(side * trackX, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    add(tiltGroup, track(new THREE.BoxGeometry(1.16, 0.26, 3.85)), darkMetal, 0, 0.40, 0);
    const cutR = r + 0.055;
    const yBot = 0.25;
    const aCut = Math.asin((yBot - r) / cutR);
    const dzCut = Math.sqrt(cutR * cutR - (yBot - r) * (yBot - r));
    const vazShape = new THREE.Shape();
    vazShape.moveTo(-2.02, yBot);
    vazShape.lineTo(rearAxleZ - dzCut, yBot);
    vazShape.absarc(rearAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    vazShape.lineTo(frontAxleZ - dzCut, yBot);
    vazShape.absarc(frontAxleZ, r, cutR, Math.PI - aCut, aCut, true);
    vazShape.lineTo(2.02, yBot);
    vazShape.lineTo(2.04, 0.84);
    vazShape.lineTo(-2.00, 0.88);
    vazShape.closePath();
    const vazGeo = track(new THREE.ExtrudeGeometry(vazShape, { depth: 1.60, bevelEnabled: false, curveSegments: 20 }));
    vazGeo.translate(0, 0, -0.80);
    vazGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, vazGeo, paintMaterial, 0, 0, 0);

    // Chrome bumpers + chrome full-width grille + signature 4 ROUND TWIN HEADLIGHTS!
    add(tiltGroup, track(new THREE.BoxGeometry(1.64, 0.11, 0.14)), chrome, 0, 0.42, 2.06);
    add(tiltGroup, track(new THREE.BoxGeometry(1.64, 0.11, 0.14)), chrome, 0, 0.42, -2.06);
    add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.24, 0.05)), chrome, 0, 0.68, 2.04);
    add(tiltGroup, track(new THREE.BoxGeometry(0.68, 0.18, 0.06)), matteBlack, 0, 0.68, 2.05);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.076, 0.076, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.46, 0.68, 2.075);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.076, 0.076, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.63, 0.68, 2.075);
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.05, 0.05)), amberMat, side * 0.56, 0.53, 2.06);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.14, 0.05)), tailRedMat, side * 0.62, 0.66, -2.02);
      add(tiltGroup, track(new THREE.BoxGeometry(0.03, 0.035, 3.88)), chrome, side * 0.805, 0.64, 0); // classic 2103 chrome side molding!
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.08, 0.07)), chrome, side * 0.85, 0.98, 0.62);
    }

    // Flush Estate Wagon Greenhouse (long roof z ∈ [-1.74, +0.34])
    add(tiltGroup, track(new THREE.BoxGeometry(1.40, 0.07, 2.08)), paintMaterial, 0, 1.42, -0.70);
    const aLen = Math.hypot(0.46, 0.54);
    const aAng = Math.atan2(0.46, 0.54);
    const dLen = Math.hypot(0.24, 0.54);
    const dAng = Math.atan2(0.24, 0.54);
    const wagonSideGlass = new THREE.Shape();
    wagonSideGlass.moveTo(-1.90, 0.88);
    wagonSideGlass.lineTo(0.72, 0.88);
    wagonSideGlass.lineTo(0.32, 1.39);
    wagonSideGlass.lineTo(-1.72, 1.39);
    wagonSideGlass.closePath();
    const wagonSideGeo = track(new THREE.ExtrudeGeometry(wagonSideGlass, { depth: 0.03, bevelEnabled: false }));
    wagonSideGeo.translate(0, 0, -0.015);
    wagonSideGeo.rotateY(-Math.PI / 2);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, aLen, 0.06)), paintMaterial, side * 0.70, 1.15, 0.57, -aAng, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.52, 0.07)), paintMaterial, side * 0.70, 1.15, -0.22);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.52, 0.07)), paintMaterial, side * 0.70, 1.15, -1.06);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, dLen, 0.08)), paintMaterial, side * 0.70, 1.15, -1.86, dAng, 0, 0);
      add(tiltGroup, wagonSideGeo, glassMat, side * 0.71, 0, 0);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.32, aLen - 0.04, 0.03)), glassMat, 0, 1.15, 0.57, -aAng, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.30, dLen - 0.04, 0.03)), glassMat, 0, 1.15, -1.86, dAng, 0, 0);
    // Articulated front doors with dark seams & chrome handles + clean 4-sided rear door seam outlines!
    addArticulatedCabDoors(tiltGroup, {
      halfW: 0.795,
      frontZ: 0.72,
      length: 0.92,
      lowerY: 0.58,
      lowerH: 0.52,
      paintMat: paintMaterial,
      handleMat: chrome,
      includeWindow: false,
    });
    for (const side of [-1, 1]) {
      const rx = side * 0.808;
      // Clean rear door outline (vertical rear edge, top edge, bottom edge — aligned with front door!)
      add(tiltGroup, track(new THREE.BoxGeometry(0.012, 0.52, 0.016)), matteBlack, rx, 0.58, -1.04);
      add(tiltGroup, track(new THREE.BoxGeometry(0.012, 0.016, 0.84)), matteBlack, rx, 0.832, -0.62);
      add(tiltGroup, track(new THREE.BoxGeometry(0.012, 0.016, 0.84)), matteBlack, rx, 0.328, -0.62);
      add(tiltGroup, track(new THREE.BoxGeometry(0.03, 0.032, 0.13)), chrome, side * 0.822, 0.74, -0.90);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.44, 0.44, 0.42)), seatMat, 0.35, 0.72, -0.14);
    add(tiltGroup, track(new THREE.BoxGeometry(0.44, 0.44, 0.42)), seatMat, -0.35, 0.72, -0.14);
    addCabInterior(tiltGroup, { x: 0.35, wheelY: 0.92, wheelZ: 0.32, wheelR: 0.17, tiltX: 0.52, dashW: 0.74 });
  } else if (kind === 'gaz_66' || kind === 'gaz_66_kung' || kind === 'gaz_66_open') {
    // =========================================================================
    // ГАЗ-66 «ШИШИГА» — 3 Authentic Variations: Tent (Зелена), КУНГ Будка (Синя/Зелена),
    // and Open Flatbed (Бортова Синя без тенту)!
    // Exact specs: 5.80m x 2.34m x 2.44m, wheelbase 3.30m, portal 4x4 axles,
    // vertical slotted front grille, recessed round headlights + upper amber blinkers!
    // =========================================================================
    const isKung = kind === 'gaz_66_kung';
    const isOpen = kind === 'gaz_66_open';
    wheelRadius = 0.54;
    spotOriginY = 1.24;
    spotOriginZ = 2.75;
    spotSpreadX = 0.86;

    const r = 0.54;
    const frontAxleZ = 1.62;
    const rearAxleZ = -1.68;
    add(tiltGroup, track(new THREE.CylinderGeometry(0.10, 0.10, 1.98, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.10, 0.10, 1.98, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 0.98, r, frontAxleZ);
      const fw = createAgriWheel(r, 0.34, paintMaterial, side, 16);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createAgriWheel(r, 0.34, paintMaterial, side, 16);
      rw.position.set(side * 0.98, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Portal-axle ladder frame + full 4x4 leaf-spring suspension, diffs & driveshafts + steel front bumper + fuel tank
    for (const sx of [-0.42, 0.42]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.24, 5.75)), darkMetal, sx, 0.88, -0.15);
    }
    addOffroadAxleSuspension(tiltGroup, { axleZs: [frontAxleZ, rearAxleZ], axleY: r, frameY: 0.88, railX: 0.42 });
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.24, 0.24)), matteBlack, 0, 0.92, 2.78);
    add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.36, 0.88)), darkMetal, -0.82, 0.86, 0.28);

    // Classic Cab-Over GAZ-66 Hollow Cabin + 7-Slot Vertical Radiator Grille + Recessed Headlights + Real Opening Doors!
    addHollowCabShell(tiltGroup, { w: 2.14, h: 0.92, len: 1.88, y: 1.46, z: 1.76, paintMat: paintMaterial });
    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.14, 1.88)), paintMaterial, 0, 2.52, 1.76);
    add(tiltGroup, track(new THREE.BoxGeometry(1.10, 0.48, 0.06)), matteBlack, 0, 1.32, 2.71);
    for (let g = -3; g <= 3; g++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.44, 0.04)), paintMaterial, g * 0.14, 1.32, 2.74);
    }
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 16)).rotateX(Math.PI / 2), chrome, side * 0.78, 1.24, 2.70);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.78, 1.24, 2.73);
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.07, 0.05)), amberMat, side * 0.78, 1.44, 2.72);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.66, 0.09)), paintMaterial, side * 1.02, 2.18, 2.66, -0.10, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.66, 0.09)), paintMaterial, side * 1.02, 2.18, 0.86);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.03, 0.03)), matteBlack, side * 1.18, 2.26, 2.48);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.26, 0.12)), matteBlack, side * 1.30, 2.18, 2.48);
    }
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.07,
      frontZ: 2.54,
      length: 1.54,
      lowerY: 1.46,
      lowerH: 0.88,
      windowH: 0.60,
      paintMat: paintMaterial,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.66, 0.07)), paintMaterial, 0, 2.18, 2.68, -0.10, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.94, 0.60, 0.04)), glassMat, 0, 2.18, 2.69, -0.10, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.42, 0.44, 0.04)), glassMat, 0, 2.18, 0.83);
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.50, 0.44)), seatMat, 0.54, 1.68, 1.62);
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.50, 0.44)), seatMat, -0.54, 1.68, 1.62);
    addCabInterior(tiltGroup, { x: 0.54, wheelY: 1.94, wheelZ: 2.16, wheelR: 0.22, tiltX: 0.64, dashW: 0.94 });

    // Behind-cab upright spare wheel mounted on dedicated steel bracket (clean clearance before cargo bed!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.72, 0.18)), darkMetal, 0.32, 1.24, 0.62);
    const g66Spare = createAgriWheel(r * 0.82, 0.26, paintMaterial, 1, 14);
    g66Spare.rotation.y = Math.PI / 2;
    g66Spare.position.set(0.32, 1.58, 0.62);
    tiltGroup.add(g66Spare);

    if (isKung) {
      // Iconic K-66 КУНГ ("Будка") — Insulated Rounded-Roof Steel Box Van (clears spare wheel cleanly!)
      add(tiltGroup, track(new THREE.BoxGeometry(2.30, 1.56, 3.50)), paintMaterial, 0, 1.92, -1.42);
      add(tiltGroup, track(new THREE.BoxGeometry(2.06, 0.22, 3.46)), paintMaterial, 0, 2.78, -1.42);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.22, 0.24, 0.24, 12)), darkMetal, 0, 2.98, -0.75); // roof vent
      // Side windows on both walls of the KUNG box
      for (const side of [-1, 1]) {
        for (const wz of [-0.35, -1.42, -2.50]) {
          add(tiltGroup, track(new THREE.BoxGeometry(0.05, 0.46, 0.64)), matteBlack, side * 1.15, 2.14, wz);
          add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.36, 0.54)), glassMat, side * 1.16, 2.14, wz);
        }
        add(tiltGroup, track(new THREE.BoxGeometry(0.22, 0.10, 0.05)), tailRedMat, side * 0.86, 1.06, -3.19);
      }
      // Rear double doors + boarding step ladder
      add(tiltGroup, track(new THREE.BoxGeometry(1.12, 1.38, 0.06)), matteBlack, 0, 1.88, -3.18);
      add(tiltGroup, track(new THREE.BoxGeometry(0.36, 0.36, 0.07)), glassMat, 0.26, 2.16, -3.19);
      add(tiltGroup, track(new THREE.BoxGeometry(0.36, 0.36, 0.07)), glassMat, -0.26, 2.16, -3.19);
    } else if (isOpen) {
      // Open Dropside Cargo Bed ("Бортова без тенту") shifted back so front wall (z = 0.34) has ZERO clipping with spare tire (z = 0.62)!
      const woodBedMat = track(new THREE.MeshStandardMaterial({ color: 0x7c5a38, roughness: 0.88 }));
      add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.12, 3.36)), woodBedMat, 0, 1.20, -1.34);
      add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.66, 0.08)), paintMaterial, 0, 1.56, 0.34);
      add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.66, 0.08)), paintMaterial, 0, 1.56, -3.02);
      add(tiltGroup, track(new THREE.BoxGeometry(2.04, 0.12, 0.10)), darkMetal, 0, 1.06, -3.00);
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.66, 3.36)), paintMaterial, side * 1.09, 1.56, -1.34);
        add(tiltGroup, track(new THREE.BoxGeometry(0.22, 0.10, 0.05)), tailRedMat, side * 0.84, 1.06, -3.07);
      }
    } else {
      // Classic GAZ-66 with Dropside Bed & Olive Canvas Tent Canopy (clean clearance behind spare wheel!)
      const tentMat = track(new THREE.MeshStandardMaterial({ color: 0x5c6348, roughness: 0.92 }));
      add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.68, 3.34)), paintMaterial, 0, 1.48, -1.33);
      add(tiltGroup, track(new THREE.BoxGeometry(2.20, 1.16, 3.28)), tentMat, 0, 2.38, -1.33);
      add(tiltGroup, track(new THREE.BoxGeometry(2.04, 0.12, 0.10)), darkMetal, 0, 1.06, -2.96);
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.22, 0.10, 0.05)), tailRedMat, side * 0.84, 1.06, -3.03);
      }
    }
  } else if (kind === 'gaz_52') {
    // =========================================================================
    // ГАЗ-52 (БІЛО-СИНІЙ) — Authentic Rebuild Matching Real Photo!
    // Wide rounded WHITE front fascia with 11-slot dark vertical grille, round
    // chrome headlamps on lower outer corners, round amber turn signals directly
    // ABOVE headlamps, grey steel bumper with plate, rounded SKY-BLUE hood, tall
    // bulging curved SKY-BLUE fenders with side markers, SKY-BLUE cab & roof,
    // V-brace tall side mirrors, articulated opening doors & ribbed blue wooden bed!
    // =========================================================================
    wheelRadius = 0.45;
    spotOriginY = 1.06;
    spotOriginZ = 2.80;
    spotSpreadX = 0.84;

    const r = 0.45;
    const frontAxleZ = 1.72;
    const rearAxleZ = -1.58;
    const greySteelMat = track(new THREE.MeshStandardMaterial({ color: 0x7c8085, roughness: 0.58, metalness: 0.35 }));
    add(tiltGroup, track(new THREE.CylinderGeometry(0.085, 0.085, 1.88, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 1.88, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 0.90, r, frontAxleZ);
      const fw = createTruckWheel(r, 0.24, false, side);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createTruckWheel(r, 0.24, true, side);
      rw.position.set(side * 0.86, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Chassis frame + undercarriage leaf springs/diffs/driveshaft + grey steel front bumper with plate & tow hooks!
    for (const sx of [-0.38, 0.38]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.22, 5.45)), darkMetal, sx, 0.72, -0.05);
    }
    addOffroadAxleSuspension(tiltGroup, { axleZs: [frontAxleZ, rearAxleZ], axleY: r, frameY: 0.72, railX: 0.38 });
    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.22, 0.22)), greySteelMat, 0, 0.76, 2.86);
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.13, 0.03)), creamWhite, 0, 0.76, 2.98); // front license plate
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.08, 0.10)), darkMetal, side * 0.56, 0.89, 2.86); // bumper tow brackets
    }

    // Wide Rounded WHITE Front Fascia Mask (exact iconic GAZ-52/53 face!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.94, 0.74, 0.26)), creamWhite, 0, 1.24, 2.66);
    add(tiltGroup, track(new THREE.BoxGeometry(1.86, 0.10, 0.22)), creamWhite, 0, 1.64, 2.64); // rounded top lip
    // 11-slot dark vertical radiator grille centered in the white fascia!
    add(tiltGroup, track(new THREE.BoxGeometry(1.06, 0.50, 0.06)), matteBlack, 0, 1.24, 2.78);
    for (let g = -5; g <= 5; g++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.032, 0.50, 0.05)), creamWhite, g * 0.095, 1.24, 2.81);
    }
    // Rounded Sky-Blue Hood (tapered crown) + Tall Bulging Curved Sky-Blue Front Fenders!
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 0.54, 1.44)), paintMaterial, 0, 1.42, 1.92);
    add(tiltGroup, track(new THREE.BoxGeometry(1.22, 0.14, 1.42)), paintMaterial, 0, 1.72, 1.90); // rounded hood dome
    const g52FenderGeo = createWheelArchGeo(r + 0.09, r + 0.22, 0.56, Math.PI * 0.08, Math.PI * 0.88, 20);
    for (const side of [-1, 1]) {
      // Tall curved sky-blue front fender + running board step behind wheel
      add(tiltGroup, g52FenderGeo, paintMaterial, side * 0.84, r + 0.06, frontAxleZ);
      add(tiltGroup, track(new THREE.BoxGeometry(0.56, 0.52, 0.68)), paintMaterial, side * 0.84, 1.26, 2.26);
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.05, 0.82)), darkMetal, side * 0.94, 0.68, 0.72); // boarding step
      // Small amber side marker lamp on outer front fender cheek
      add(tiltGroup, track(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10)).rotateZ(Math.PI / 2), amberMat, side * 1.13, 1.26, 2.38);
      // Large round chrome-bezel headlights on lower outer corners of the white nose
      add(tiltGroup, track(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 18)).rotateX(Math.PI / 2), chrome, side * 0.78, 1.09, 2.78);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.096, 0.096, 0.04, 18)).rotateX(Math.PI / 2), headLensMat, side * 0.78, 1.09, 2.81);
      // Round amber/clear turn signal directly ABOVE each headlight (signature GAZ-52!)
      add(tiltGroup, track(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 14)).rotateX(Math.PI / 2), chrome, side * 0.78, 1.38, 2.78);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 14)).rotateX(Math.PI / 2), amberMat, side * 0.78, 1.38, 2.805);
    }

    // Authentic Sky-Blue GAZ-52 HOLLOW Cab WITH SKY-BLUE ROOF + Real Opening Doors + Exterior V-Brace Mirrors + Boarding Steps!
    addHollowCabShell(tiltGroup, { w: 1.94, h: 0.78, len: 1.40, y: 1.34, z: 0.56, paintMat: paintMaterial });
    add(tiltGroup, track(new THREE.BoxGeometry(1.94, 0.14, 1.44)), paintMaterial, 0, 2.28, 0.56); // sky-blue roof!
    add(tiltGroup, track(new THREE.BoxGeometry(1.80, 0.08, 1.32)), paintMaterial, 0, 2.36, 0.56); // rounded roof crown
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.62, 0.08)), paintMaterial, side * 0.93, 1.96, 1.22, -0.10, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.62, 0.08)), paintMaterial, side * 0.93, 1.96, -0.10);
      // Sturdy 2-tier steel boarding steps ("ступеньки") under both cab doors
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.05, 0.92)), darkMetal, side * 1.00, 0.86, 0.62);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.04, 0.64)), greySteelMat, side * 1.04, 0.58, 0.62);
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.30, 0.04)), darkMetal, side * 0.96, 0.72, 0.90);
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.30, 0.04)), darkMetal, side * 0.96, 0.72, 0.34);
      // Exterior-only V-brace side mirror arms mounted cleanly OUTSIDE A-pillar (never intrudes into 1st-person view!)
      add(tiltGroup, track(new THREE.BoxGeometry(0.26, 0.025, 0.025)), paintMaterial, side * 1.12, 2.16, 1.14);
      add(tiltGroup, track(new THREE.BoxGeometry(0.26, 0.025, 0.025)), paintMaterial, side * 1.12, 1.84, 1.14);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.32, 0.15)), matteBlack, side * 1.26, 2.02, 1.14);
    }
    addArticulatedCabDoors(tiltGroup, {
      halfW: 0.97,
      frontZ: 1.16,
      length: 1.18,
      lowerY: 1.34,
      lowerH: 0.74,
      windowH: 0.56,
      paintMat: paintMaterial,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(1.76, 0.56, 0.04)), glassMat, 0, 1.96, 1.24, -0.10, 0, 0);
    // Windshield wiper blades
    for (const wx of [-0.36, 0.36]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.025, 0.025)), matteBlack, wx, 1.74, 1.29, 0, 0, 0.18);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.30, 0.40, 0.04)), glassMat, 0, 1.96, -0.14);
    // Lowered realistic bench seats & dashboard inside hollow cab (clean 1st-person view, zero head clipping!)
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.42, 0.40)), seatMat, 0.44, 1.34, 0.44);
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.42, 0.40)), seatMat, -0.44, 1.34, 0.44);
    addCabInterior(tiltGroup, { x: 0.44, wheelY: 1.58, wheelZ: 0.92, wheelR: 0.20, tiltX: 0.58, dashW: 0.86 });

    // Classic Blue Ribbed Wooden Dropside Cargo Bed with Vertical Steel Stanchions!
    const g52WoodMat = track(new THREE.MeshStandardMaterial({ color: 0x7a5c3c, roughness: 0.86 }));
    add(tiltGroup, track(new THREE.BoxGeometry(2.16, 0.12, 3.22)), g52WoodMat, 0, 1.08, -1.80);
    add(tiltGroup, track(new THREE.BoxGeometry(2.16, 0.68, 0.08)), paintMaterial, 0, 1.44, -0.22);
    add(tiltGroup, track(new THREE.BoxGeometry(2.16, 0.68, 0.08)), paintMaterial, 0, 1.44, -3.38);
    add(tiltGroup, track(new THREE.BoxGeometry(2.04, 0.12, 0.10)), darkMetal, 0, 0.86, -3.36); // solid rear bumper beam!
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.68, 3.16)), paintMaterial, side * 1.04, 1.44, -1.80);
      // Horizontal wood plank seam lines + vertical steel reinforcement ribs
      for (const py of [1.26, 1.44, 1.62]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.018, 3.16)), darkMetal, side * 1.045, py, -1.80);
      }
      for (const rz of [-0.45, -1.35, -2.25, -3.15]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.70, 0.055)), darkMetal, side * 1.05, 1.44, rz);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(0.22, 0.10, 0.05)), tailRedMat, side * 0.78, 0.86, -3.42);
    }
  } else if (kind === 'ural_tractor') {
    // =========================================================================
    // УРАЛ-44202 СІДЕЛЬНИЙ ТЯГАЧ (6×6) — Photo-Accurate Off-Road Semi-Tractor!
    // Exact specs: 7.45m x 2.50m x 2.85m, high-clearance 6x6 chassis, sculpted
    // rounded tapered Ural hood, vertical slatted radiator grille, signature large
    // round headlights integrated IN the heavy steel front bumper, curved front
    // fenders, sleeper cab, spare tire rack behind cab & fifth-wheel coupling!
    // =========================================================================
    wheelRadius = 0.57;
    spotOriginY = 0.96;
    spotOriginZ = 3.68;
    spotSpreadX = 0.86;

    const r = 0.57;
    const axles = [2.35, -1.08, -2.42];
    for (let ai = 0; ai < axles.length; ai++) {
      const isFront = ai === 0;
      add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 2.12, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, axles[ai]);
      add(tiltGroup, track(new THREE.SphereGeometry(0.20, 12, 10)), darkMetal, 0, r, axles[ai]);
      for (const side of [-1, 1] as const) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.05, r, axles[ai]);
        const w = createAgriWheel(r, 0.38, paintMaterial, side, 16);
        pivot.add(w);
        tiltGroup.add(pivot);
        wheels.push(w);
        if (isFront) frontSteerPivots.push(pivot);
      }
    }

    // Heavy Riveted 6x6 Ladder Frame + Undercarriage Leaf Springs/Driveshafts + Twin Side Fuel Tanks (300L + 210L)
    for (const sx of [-0.44, 0.44]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.13, 0.28, 7.10)), darkMetal, sx, 0.92, 0.05);
    }
    addOffroadAxleSuspension(tiltGroup, { axleZs: axles, axleY: r, frameY: 0.92, railX: 0.44 });
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.44, 1.10)), darkMetal, side * 0.86, 0.88, -0.08);
    }

    // Signature Heavy Steel Ural Front Bumper WITH INTEGRATED ROUND HEADLIGHTS, Aux Fog Lamps & Sealed Front Apron!
    add(tiltGroup, track(new THREE.BoxGeometry(2.44, 0.34, 0.28)), matteBlack, 0, 0.96, 3.62);
    add(tiltGroup, track(new THREE.BoxGeometry(1.18, 0.30, 0.42)), darkMetal, 0, 1.08, 3.36); // seals gap between bumper & hood!
    for (const side of [-1, 1]) {
      // Iconic round Ural main headlights recessed in steel bumper + auxiliary fog lamps
      add(tiltGroup, track(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 16)).rotateX(Math.PI / 2), chrome, side * 0.92, 0.96, 3.74);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.098, 0.098, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.92, 0.96, 3.765);
      // Auxiliary inner bumper fog lamps
      add(tiltGroup, track(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 14)).rotateX(Math.PI / 2), chrome, side * 0.62, 0.95, 3.74);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.058, 0.058, 0.04, 14)).rotateX(Math.PI / 2), headLensMat, side * 0.62, 0.95, 3.765);
      // Protective headlight grill bars
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.022, 0.03)), matteBlack, side * 0.92, 1.00, 3.785);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.022, 0.03)), matteBlack, side * 0.92, 0.92, 3.785);
      // Fender-top turn-signal & marker pods + solid inner fender filler bridging fender cleanly to hood!
      add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.09, 0.16)), amberMat, side * 0.96, 1.56, 3.16);
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.44, 1.98)), paintMaterial, side * 0.64, 1.36, 2.42);
    }

    // Iconic Sculpted Ural-4320/44202 Long Rounded Tapered Hood + Vertical Slatted Grille + Curved Sweeping Fenders!
    const uralHoodShape = new THREE.Shape();
    uralHoodShape.moveTo(1.38, 1.18);
    uralHoodShape.lineTo(3.48, 1.18);
    uralHoodShape.lineTo(3.52, 1.88);
    uralHoodShape.quadraticCurveTo(3.50, 2.04, 3.30, 2.06);
    uralHoodShape.lineTo(1.38, 2.16);
    uralHoodShape.closePath();
    const uralHoodGeo = track(new THREE.ExtrudeGeometry(uralHoodShape, { depth: 1.16, bevelEnabled: false, curveSegments: 14 }));
    uralHoodGeo.translate(0, 0, -0.58);
    uralHoodGeo.rotateY(-Math.PI / 2);
    add(tiltGroup, uralHoodGeo, paintMaterial, 0, 0, 0);

    // Classic Ural Vertical Slatted Radiator Grille + "УРАЛ" Chrome Badge
    add(tiltGroup, track(new THREE.BoxGeometry(0.98, 0.72, 0.07)), matteBlack, 0, 1.62, 3.53);
    for (let g = -4; g <= 4; g++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.032, 0.68, 0.04)), paintMaterial, g * 0.105, 1.62, 3.565);
    }
    const uralBadgeMat = makeCrispBadgeMaterial(track, 'УРАЛ', { bg: '#181c22', fg: '#e2e8f0', border: '#94a3b8', aspect: 4.4 });
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.11, 0.04)), uralBadgeMat, 0, 1.98, 3.54);

    // Curved Sweeping Ural Front Fenders + Side Hood Cooling Louvers + Air Cleaner Barrel
    const uralFenderGeo = createWheelArchGeo(r + 0.10, r + 0.16, 0.56, Math.PI * 0.12, Math.PI * 0.88, 22);
    for (const side of [-1, 1]) {
      add(tiltGroup, uralFenderGeo, paintMaterial, side * 0.94, r, axles[0]);
      add(tiltGroup, track(new THREE.BoxGeometry(0.56, 0.07, 0.52)), paintMaterial, side * 0.94, 1.48, 3.16);
      for (let slot = 0; slot < 6; slot++) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.34, 0.05)), darkMetal, side * 0.59, 1.68, 1.80 + slot * 0.22);
      }
    }
    add(tiltGroup, track(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12)), matteBlack, -0.74, 1.72, 1.82); // external air filter drum

    // Authentic Ural-44202 Hollow Sleeper Cab ("Спальник") + Real Opening Doors + Sloped Windshield + 3 Roof Markers!
    addHollowCabShell(tiltGroup, { w: 2.12, h: 0.86, len: 1.92, y: 1.66, z: 0.48, paintMat: paintMaterial });
    add(tiltGroup, track(new THREE.BoxGeometry(2.12, 0.14, 1.96)), paintMaterial, 0, 2.76, 0.48);
    add(tiltGroup, track(new THREE.BoxGeometry(2.16, 0.08, 0.24)), matteBlack, 0, 2.76, 1.54, 0.18, 0, 0); // sun visor
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.76, 0.09)), paintMaterial, side * 1.01, 2.36, 1.38, -0.14, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.76, 0.09)), paintMaterial, side * 1.01, 2.36, -0.44);
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.03, 0.03)), matteBlack, side * 1.18, 2.46, 1.26);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.32, 0.14)), matteBlack, side * 1.30, 2.34, 1.26);
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.05, 0.44)), darkMetal, side * 1.12, 0.88, 0.88);
    }
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.06,
      frontZ: 1.32,
      length: 1.44,
      lowerY: 1.66,
      lowerH: 0.82,
      windowH: 0.66,
      paintMat: paintMaterial,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.76, 0.07)), paintMaterial, 0, 2.36, 1.40, -0.14, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.92, 0.68, 0.04)), glassMat, 0, 2.36, 1.41, -0.14, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 0.48, 0.04)), glassMat, 0, 2.36, -0.49);
    for (const ax of [-0.22, 0, 0.22]) {
      add(tiltGroup, track(new THREE.SphereGeometry(0.04, 8, 8)), amberMat, ax, 2.86, 1.42);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.50, 0.44)), seatMat, 0.52, 1.92, 0.58);
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.50, 0.44)), seatMat, -0.52, 1.92, 0.58);
    addCabInterior(tiltGroup, { x: 0.52, wheelY: 2.16, wheelZ: 1.08, wheelR: 0.22, tiltX: 0.60, dashW: 0.94 });

    // Behind-Cab Upright Spare Wheel Rack + Vertical Exhaust + Coiled Air Hoses + Heavy Fifth-Wheel Coupling ("Сідло")!
    const uralSpare = createAgriWheel(r * 0.92, 0.34, paintMaterial, 1, 14);
    uralSpare.rotation.y = Math.PI / 2;
    uralSpare.position.set(0.42, 1.72, -0.74);
    tiltGroup.add(uralSpare);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.06, 0.065, 1.85, 10)), matteBlack, -0.78, 2.02, -0.62);
    const hoseRed = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 }));
    add(tiltGroup, track(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8)), hoseRed, -0.25, 1.48, -0.62, 0.35, 0, 0);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8)), jdYellow, -0.12, 1.48, -0.62, 0.35, 0, 0);
    // Cast-iron Fifth-Wheel Coupling Plate ("Сідло") centered over rear 6x6 tandem bogie (cleanly below trailer floor!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.16, 0.10, 1.38)), darkMetal, 0, 1.06, -1.90);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.50, 0.54, 0.10, 18)), matteBlack, 0, 1.14, -1.90);
    add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.52)), darkMetal, 0, 1.14, -2.16);
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.14, 0.12)), darkMetal, 0, 0.96, -3.42);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.05, 2.75)), darkMetal, side * 1.04, 1.18, -1.75);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 0.82, 0.96, -3.49);
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.10, 0.05)), amberMat, side * 1.02, 0.96, -3.49);
    }
  } else if (kind === 'zil131_tractor' || kind === 'zil131_tanker') {
    // =========================================================================
    // ЗІЛ-131В СІДЕЛЬНИЙ ТЯГАЧ (6×6) & ЗІЛ-131 АТЗ-4 БЕНЗОВОЗ (6×6)
    // Iconic 6x6 military/utility ZIL-131 hood, slatted grille, fender headlamps
    // with brush guards, signature swiveling searchlight ("фара-шукач") & either
    // fifth-wheel semi-coupling + twin spares OR bright orange fuel cistern!
    // =========================================================================
    const isTanker = kind === 'zil131_tanker';
    wheelRadius = 0.54;
    spotOriginY = 1.24;
    spotOriginZ = 3.22;
    spotSpreadX = 0.88;

    const r = 0.54;
    const axles = [2.15, -1.08, -2.35];
    for (let ai = 0; ai < axles.length; ai++) {
      const isFront = ai === 0;
      add(tiltGroup, track(new THREE.CylinderGeometry(0.10, 0.10, 2.06, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, axles[ai]);
      for (const side of [-1, 1] as const) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.02, r, axles[ai]);
        const w = createAgriWheel(r, 0.34, paintMaterial, side, 16);
        pivot.add(w);
        tiltGroup.add(pivot);
        wheels.push(w);
        if (isFront) frontSteerPivots.push(pivot);
      }
    }

    // Heavy 6x6 Frame + Leaf-Spring Suspension + Steel Bumper + Photo-Accurate Rounded ZIL-131 Hood, Slatted Grille & Arched Fenders!
    for (const sx of [-0.42, 0.42]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.26, 6.75)), darkMetal, sx, 0.88, 0.05);
    }
    addOffroadAxleSuspension(tiltGroup, { axleZs: axles, axleY: r, frameY: 0.88, railX: 0.42 });
    add(tiltGroup, track(new THREE.BoxGeometry(2.40, 0.26, 0.26)), matteBlack, 0, 0.94, 3.44);
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.13, 0.03)), creamWhite, 0, 0.94, 3.58);
    const cabMat = isTanker ? track(new THREE.MeshStandardMaterial({ color: 0x3f5e42, roughness: 0.40 })) : paintMaterial;
    // Sculpted Rounded ZIL-131 Domed Alligator Hood (matching real photo!)
    add(tiltGroup, track(new THREE.BoxGeometry(1.26, 0.68, 1.82)), cabMat, 0, 1.50, 2.28);
    add(tiltGroup, track(new THREE.BoxGeometry(1.12, 0.16, 1.78)), cabMat, 0, 1.90, 2.26); // rounded ZIL hood crown
    // Wide Rounded ZIL-131 Vertical-Slat Front Grille Mask
    add(tiltGroup, track(new THREE.BoxGeometry(1.32, 0.72, 0.16)), cabMat, 0, 1.48, 3.16);
    add(tiltGroup, track(new THREE.BoxGeometry(1.12, 0.46, 0.06)), matteBlack, 0, 1.52, 3.24);
    for (let g = -5; g <= 5; g++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.032, 0.46, 0.045)), cabMat, g * 0.10, 1.52, 3.27);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.14, 0.07, 0.05)), matteBlack, 0, 1.18, 3.25); // lower horizontal air slot
    // Sweeping Curved Arched ZIL-131 Front Fenders + Round Headlights inside Steel Brush-Guard Cages!
    const z131FenderGeo = createWheelArchGeo(r + 0.10, r + 0.20, 0.56, Math.PI * 0.06, Math.PI * 0.86, 20);
    for (const side of [-1, 1]) {
      add(tiltGroup, z131FenderGeo, cabMat, side * 0.88, r + 0.04, axles[0]);
      add(tiltGroup, track(new THREE.BoxGeometry(0.56, 0.46, 0.64)), cabMat, side * 0.88, 1.24, 2.86);
      // Heavy steel brush-guard cage + chrome-bezel round headlight + amber blinker on top
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.30, 0.22)), cabMat, side * 0.88, 1.28, 3.14);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 16)).rotateX(Math.PI / 2), chrome, side * 0.88, 1.26, 3.25);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.88, 1.26, 3.28);
      for (const barY of [1.20, 1.26, 1.32]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.018, 0.025)), matteBlack, side * 0.88, barY, 3.31);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(0.10, 0.07, 0.12)), amberMat, side * 0.88, 1.46, 3.14);
      // Boarding steps under cab doors
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.05, 0.72)), darkMetal, side * 1.04, 0.84, 0.68);
    }
    // Hollow Rounded ZIL-131 Cab + Real Opening Doors + Signature Swiveling Searchlight ("Фара-шукач")!
    addHollowCabShell(tiltGroup, { w: 2.04, h: 0.78, len: 1.54, y: 1.54, z: 0.64, paintMat: cabMat });
    add(tiltGroup, track(new THREE.BoxGeometry(2.04, 0.14, 1.58)), cabMat, 0, 2.54, 0.64);
    add(tiltGroup, track(new THREE.BoxGeometry(1.88, 0.08, 1.44)), cabMat, 0, 2.63, 0.64); // rounded ZIL roof crown!
    add(tiltGroup, track(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 14)).rotateX(Math.PI / 2), matteBlack, 1.06, 2.02, 1.40);
    add(tiltGroup, track(new THREE.CircleGeometry(0.075, 14)), headLensMat, 1.06, 2.02, 1.45);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.66, 0.09)), cabMat, side * 0.97, 2.18, 1.36, -0.10, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.66, 0.09)), cabMat, side * 0.97, 2.18, -0.08);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.028, 0.028)), matteBlack, side * 1.14, 2.30, 1.24);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.028, 0.028)), matteBlack, side * 1.14, 2.02, 1.24);
      add(tiltGroup, track(new THREE.BoxGeometry(0.06, 0.30, 0.13)), matteBlack, side * 1.26, 2.16, 1.24);
    }
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.02,
      frontZ: 1.30,
      length: 1.28,
      lowerY: 1.54,
      lowerH: 0.74,
      windowH: 0.58,
      paintMat: cabMat,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(1.86, 0.60, 0.04)), glassMat, 0, 2.18, 1.38, -0.10, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.36, 0.44, 0.04)), glassMat, 0, 2.18, -0.12);
    for (const ax of [-0.20, 0, 0.20]) {
      add(tiltGroup, track(new THREE.SphereGeometry(0.04, 8, 8)), amberMat, ax, 2.70, 1.34);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.44, 0.42)), seatMat, 0.48, 1.54, 0.52);
    add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.44, 0.42)), seatMat, -0.48, 1.54, 0.52);
    addCabInterior(tiltGroup, { x: 0.48, wheelY: 1.80, wheelZ: 1.00, wheelR: 0.21, tiltX: 0.60, dashW: 0.90 });

    if (isTanker) {
      // Bright Orange Cylindrical Fuel Cistern ("БЕНЗОВОЗ · ВОГНЕНЕБЕЗПЕЧНО") + Manhole Domes + Pump Box!
      const cisternGeo = track(new THREE.CylinderGeometry(0.92, 0.92, 3.45, 22)).rotateX(Math.PI / 2);
      cisternGeo.scale(1.16, 0.88, 1.0);
      add(tiltGroup, cisternGeo, paintMaterial, 0, 1.92, -1.96);
      const fireBadgeMat = makeCrispBadgeMaterial(track, 'ВОГНЕНЕБЕЗПЕЧНО', {
        bg: '#ea580c',
        fg: '#ffffff',
        border: '#111827',
        aspect: 6.2,
      });
      addSideBadgePair(tiltGroup, track, fireBadgeMat, darkMetal, {
        xAbs: 1.08,
        y: 1.94,
        z: -1.96,
        length: 2.35,
        height: 0.36,
      });
      for (const mz of [-1.05, -2.55]) {
        add(tiltGroup, track(new THREE.CylinderGeometry(0.28, 0.30, 0.22, 14)), darkMetal, 0, 2.76, mz);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(1.48, 0.72, 0.54)), darkMetal, 0, 1.34, -3.52); // rear pump cabinet
      add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.14, 0.12)), darkMetal, 0, 0.92, -3.66);
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.CylinderGeometry(0.08, 0.08, 3.15, 10)).rotateX(Math.PI / 2), matteBlack, side * 1.06, 1.18, -1.92);
        add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 0.82, 0.92, -3.73);
      }
    } else {
      // ZIL-131V Semi-Tractor: Twin Upright Spare Wheels behind cab + Cast-Iron Fifth-Wheel Coupling + Solid Rear Bumper!
      for (const sx of [-0.50, 0.50]) {
        const sp = createAgriWheel(r * 0.88, 0.30, cabMat, 1, 14);
        sp.rotation.y = Math.PI / 2;
        sp.position.set(sx, 1.56, -0.45);
        tiltGroup.add(sp);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(1.12, 0.14, 1.35)), darkMetal, 0, 1.08, -1.72);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.50, 0.54, 0.12, 18)), matteBlack, 0, 1.20, -1.72);
      add(tiltGroup, track(new THREE.BoxGeometry(2.10, 0.14, 0.12)), darkMetal, 0, 0.92, -3.26);
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 0.80, 0.92, -3.33);
      }
    }
  } else if (kind === 'kamaz_tractor') {
    // =========================================================================
    // КамАЗ-5410 СІДЕЛЬНИЙ ТЯГАЧ (6×4) — Classic Cab-Over Semi-Tractor!
    // Exact specs: 6.18m x 2.50m x 2.83m, dual rear tandem bogie, classic square
    // cab-over KAMAZ cabin, black grille with КАМАЗ badge, bumper headlights,
    // spare wheel rack behind cab & cast-iron fifth-wheel coupling ("Сідло")!
    // =========================================================================
    wheelRadius = 0.50;
    spotOriginY = 0.86;
    spotOriginZ = 2.88;
    spotSpreadX = 0.86;

    const r = 0.50;
    const axles = [1.82, -1.16, -2.38];
    for (let ai = 0; ai < axles.length; ai++) {
      const isFront = ai === 0;
      add(tiltGroup, track(new THREE.CylinderGeometry(0.09, 0.09, 1.94, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, axles[ai]);
      for (const side of [-1, 1] as const) {
        const pivot = new THREE.Group();
        pivot.position.set(side * (isFront ? 0.98 : 0.92), r, axles[ai]);
        const w = createTruckWheel(r, 0.28, !isFront, side);
        pivot.add(w);
        tiltGroup.add(pivot);
        wheels.push(w);
        if (isFront) frontSteerPivots.push(pivot);
      }
    }

    // Short 6x4 Semi-Tractor Frame + Heavy Black Steel Front Bumper with Fog Lamps & Turn Signals!
    for (const sx of [-0.42, 0.42]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.26, 5.95)), darkMetal, sx, 0.78, -0.05);
    }
    addOffroadAxleSuspension(tiltGroup, { axleZs: axles, axleY: r, frameY: 0.78, railX: 0.42 });
    add(tiltGroup, track(new THREE.BoxGeometry(2.44, 0.28, 0.26)), matteBlack, 0, 0.84, 2.90);
    add(tiltGroup, track(new THREE.BoxGeometry(0.48, 0.13, 0.03)), creamWhite, 0, 0.84, 3.04); // license plate
    const kamazArchGeo = createWheelArchGeo(r + 0.06, r + 0.14, 0.28, Math.PI * 0.05, Math.PI * 0.95, 22);
    for (const side of [-1, 1]) {
      // Prominent sculpted black front wheel-arch fenders hugging outside the front tires (matching real KAMAZ-5410!)
      add(tiltGroup, kamazArchGeo, matteBlack, side * 1.17, r + 0.02, axles[0]);
      add(tiltGroup, track(new THREE.BoxGeometry(0.16, 0.09, 0.04)), headLensMat, side * 0.74, 0.84, 3.03); // bumper fog lamps
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.09, 0.05)), amberMat, side * 1.06, 0.84, 3.03); // bumper turn signals
      add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.42, 0.95)), darkMetal, side * 0.82, 0.76, 0.15);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.04, 0.44)), darkMetal, side * 1.12, 0.68, 2.38); // boarding step
    }

    // Photo-Accurate KAMAZ-5410 HOLLOW Sleeper Cabin: Iconic WHITE Grille Mask with Embedded Round Headlights + "КАМАЗ"!
    addHollowCabShell(tiltGroup, { w: 2.36, h: 1.04, len: 2.08, y: 1.54, z: 1.78, paintMat: paintMaterial });
    add(tiltGroup, track(new THREE.BoxGeometry(2.36, 0.16, 2.10)), paintMaterial, 0, 2.82, 1.78);
    add(tiltGroup, track(new THREE.BoxGeometry(2.22, 0.07, 1.98)), paintMaterial, 0, 2.91, 1.78); // subtle roof crown
    // Signature WHITE Lower Front Grille Mask (exact match to real KAMAZ-5410 photo!)
    add(tiltGroup, track(new THREE.BoxGeometry(2.20, 0.56, 0.08)), creamWhite, 0, 1.34, 2.83);
    add(tiltGroup, track(new THREE.BoxGeometry(1.38, 0.36, 0.05)), matteBlack, 0, 1.28, 2.86);
    for (let sl = 0; sl < 4; sl++) {
      add(tiltGroup, track(new THREE.BoxGeometry(1.34, 0.028, 0.04)), creamWhite, 0, 1.15 + sl * 0.085, 2.885);
    }
    const kamazBadgeMat = makeCrispBadgeMaterial(track, 'К А М А З', { bg: '#f1f5f9', fg: '#111827', border: '#94a3b8', aspect: 7.5 });
    add(tiltGroup, track(new THREE.BoxGeometry(1.12, 0.12, 0.04)), kamazBadgeMat, 0, 1.54, 2.88);
    // Small upper ventilation louvers above white mask + large round chrome headlights INSIDE the white grille corners!
    add(tiltGroup, track(new THREE.BoxGeometry(0.58, 0.09, 0.04)), matteBlack, 0.38, 1.82, 2.83);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 18)).rotateX(Math.PI / 2), chrome, side * 0.90, 1.30, 2.86);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.098, 0.098, 0.04, 18)).rotateX(Math.PI / 2), headLensMat, side * 0.90, 1.30, 2.89);
      // Flush vertical A-pillar & rear pillar sealing cleanly to roof and door window frame (zero glass gap!)
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.76, 0.11)), paintMaterial, side * 1.13, 2.40, 2.77);
      add(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.76, 0.11)), paintMaterial, side * 1.13, 2.40, 0.78);
      // Rear sleeper corrugated wall panel behind cab door
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.72, 0.62)), paintMaterial, side * 1.14, 1.92, 1.08);
      for (let rib = 0; rib < 5; rib++) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.03, 0.03, 0.50)), darkMetal, side * 1.19, 1.56 + rib * 0.22, 1.08);
      }
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.028, 0.028)), matteBlack, side * 1.28, 2.52, 2.66);
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.028, 0.028)), matteBlack, side * 1.28, 2.22, 2.66);
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.34, 0.14)), matteBlack, side * 1.40, 2.38, 2.66);
    }
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.18,
      frontZ: 2.72,
      length: 1.34,
      lowerY: 1.54,
      lowerH: 0.98,
      windowH: 0.72,
      paintMat: paintMaterial,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.74, 0.07)), paintMaterial, 0, 2.40, 2.79);
    add(tiltGroup, track(new THREE.BoxGeometry(2.18, 0.70, 0.04)), glassMat, 0, 2.40, 2.80);
    add(tiltGroup, track(new THREE.BoxGeometry(1.56, 0.46, 0.04)), glassMat, 0, 2.40, 0.73);
    for (const ax of [-0.22, 0, 0.22]) {
      add(tiltGroup, track(new THREE.SphereGeometry(0.04, 8, 8)), amberMat, ax, 2.95, 2.74);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.46, 0.44)), seatMat, 0.56, 1.66, 1.88);
    add(tiltGroup, track(new THREE.BoxGeometry(0.50, 0.46, 0.44)), seatMat, -0.56, 1.66, 1.88);
    addCabInterior(tiltGroup, { x: 0.56, wheelY: 1.94, wheelZ: 2.38, wheelR: 0.23, tiltX: 0.68, dashW: 1.02 });

    // Behind-Cab Spare Tire Rack + Fifth-Wheel Coupling Plate ("Сідло") over Rear Tandem Bogie!
    const kSpare = createTruckWheel(r * 0.90, 0.26, false, 1);
    kSpare.rotation.y = Math.PI / 2;
    kSpare.position.set(0.45, 1.56, 0.42);
    tiltGroup.add(kSpare);
    add(tiltGroup, track(new THREE.BoxGeometry(1.14, 0.14, 1.38)), darkMetal, 0, 1.02, -1.78);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.52, 0.56, 0.12, 18)), matteBlack, 0, 1.14, -1.78);
    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.14, 0.12)), darkMetal, 0, 0.86, -2.96);
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.58, 0.07, 2.55)), matteBlack, side * 0.94, 1.16, -1.78);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 0.84, 0.86, -3.03);
    }
  } else if (kind === 'maz_500' || kind === 'maz_503' || kind === 'maz_504') {
    // =========================================================================
    // СІМЕЙСТВО МАЗ-500 («ЛОБАСТИЙ»):
    // - МАЗ-500А Бортовий (7.14м, деревʼяна бортова платформа)
    // - МАЗ-503А Самоскид (5.85м, металевий ковшовий самоскидний кузов)
    // - МАЗ-504В Сідельний тягач (5.63м, сідло під напівпричепи [G], запаска)
    // Iconic rounded cab-over MAZ-500 face, wide vertical-slat grille, round
    // headlamps beside grille, split windshield, 3 roof markers & dual rear wheels!
    // =========================================================================
    const isTipper = kind === 'maz_503';
    const isTractor = kind === 'maz_504';
    wheelRadius = 0.51;
    spotOriginY = 1.24;
    spotOriginZ = isTractor || isTipper ? 2.66 : 3.24;
    spotSpreadX = 0.90;

    const r = 0.51;
    const frontAxleZ = isTractor || isTipper ? 1.62 : 2.15;
    const rearAxleZ = isTractor || isTipper ? -1.78 : -1.80;
    const cabZ = frontAxleZ + 0.04;
    const frontFaceZ = cabZ + 0.98;

    add(tiltGroup, track(new THREE.CylinderGeometry(0.095, 0.095, 2.02, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.10, 0.10, 2.02, 12)).rotateZ(Math.PI / 2), darkMetal, 0, r, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fPivot = new THREE.Group();
      fPivot.position.set(side * 1.00, r, frontAxleZ);
      const fw = createRoadWheel(r, 0.27, creamWhite, side, false, 6);
      fPivot.add(fw);
      tiltGroup.add(fPivot);
      wheels.push(fw);
      frontSteerPivots.push(fPivot);

      const rw = createRoadWheel(r, 0.27, creamWhite, side, true, 6);
      rw.position.set(side * 0.94, r, rearAxleZ);
      tiltGroup.add(rw);
      wheels.push(rw);
    }

    // Steel Ladder Frame + White Heavy Bumper + Side Fuel Tank
    const frameLen = isTractor ? 5.35 : isTipper ? 5.65 : 6.95;
    const frameMidZ = isTractor || isTipper ? -0.05 : -0.18;
    for (const sx of [-0.43, 0.43]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.26, frameLen)), darkMetal, sx, 0.80, frameMidZ);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(2.44, 0.28, 0.24)), creamWhite, 0, 0.84, frontFaceZ + 0.08);
    add(tiltGroup, track(new THREE.BoxGeometry(0.46, 0.44, 1.04)), darkMetal, -0.84, 0.78, cabZ - 1.52);

    // Iconic Rounded "Лобаста" MAZ-500 Hollow Cab-Over Cabin + Wide Vertical-Slat Grille + Round Headlights!
    addHollowCabShell(tiltGroup, { w: 2.38, h: 1.02, len: 1.96, y: 1.54, z: cabZ, paintMat: paintMaterial });
    add(tiltGroup, track(new THREE.BoxGeometry(2.34, 0.18, 1.96)), paintMaterial, 0, 2.74, cabZ);
    add(tiltGroup, track(new THREE.BoxGeometry(2.12, 0.08, 1.80)), paintMaterial, 0, 2.86, cabZ); // iconic rounded forehead crown
    // Wide classic MAZ-500 vertical-slat radiator grille with chrome border & "МАЗ" badge!
    add(tiltGroup, track(new THREE.BoxGeometry(1.52, 0.56, 0.06)), matteBlack, 0, 1.46, frontFaceZ + 0.01);
    for (let g = -6; g <= 6; g++) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.032, 0.52, 0.04)), creamWhite, g * 0.115, 1.46, frontFaceZ + 0.04);
    }
    const mazBadgeMat = makeCrispBadgeMaterial(track, 'МАЗ', { bg: '#181c22', fg: '#f8fafc', border: '#e2e8f0', aspect: 3.8 });
    add(tiltGroup, track(new THREE.BoxGeometry(0.42, 0.12, 0.04)), mazBadgeMat, 0, 1.88, frontFaceZ + 0.02);

    // Classic Round Headlights on Front Cab Panel beside the Grille + Upper Amber Blinkers + Mirrors
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16)).rotateX(Math.PI / 2), chrome, side * 0.96, 1.32, frontFaceZ + 0.01);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 16)).rotateX(Math.PI / 2), headLensMat, side * 0.96, 1.32, frontFaceZ + 0.035);
      add(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.08, 0.05)), amberMat, side * 0.96, 1.54, frontFaceZ + 0.02);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.68, 0.09)), paintMaterial, side * 1.14, 2.34, frontFaceZ - 0.06, -0.08, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 0.68, 0.09)), paintMaterial, side * 1.14, 2.34, cabZ - 0.94);
      add(tiltGroup, track(new THREE.BoxGeometry(0.28, 0.03, 0.03)), matteBlack, side * 1.30, 2.46, frontFaceZ - 0.16);
      add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.34, 0.14)), matteBlack, side * 1.42, 2.34, frontFaceZ - 0.16);
    }
    addArticulatedCabDoors(tiltGroup, {
      halfW: 1.19,
      frontZ: frontFaceZ - 0.12,
      length: 1.50,
      lowerY: 1.54,
      lowerH: 0.96,
      windowH: 0.60,
      paintMat: paintMaterial,
    });
    add(tiltGroup, track(new THREE.BoxGeometry(0.07, 0.68, 0.07)), paintMaterial, 0, 2.34, frontFaceZ - 0.04, -0.08, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(2.16, 0.60, 0.04)), glassMat, 0, 2.34, frontFaceZ - 0.03, -0.08, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(1.54, 0.44, 0.04)), glassMat, 0, 2.34, cabZ - 0.98);
    for (const ax of [-0.22, 0, 0.22]) {
      add(tiltGroup, track(new THREE.SphereGeometry(0.04, 8, 8)), amberMat, ax, 2.94, frontFaceZ - 0.12);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.50, 0.44)), seatMat, 0.58, 1.90, cabZ + 0.08);
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.50, 0.44)), seatMat, -0.58, 1.90, cabZ + 0.08);
    addCabInterior(tiltGroup, { x: 0.58, wheelY: 2.14, wheelZ: cabZ + 0.56, wheelR: 0.23, tiltX: 0.68, dashW: 1.02 });

    if (isTractor) {
      // МАЗ-504В Сідельний тягач: Behind-cab spare wheel + Fifth-Wheel Coupling + Solid Rear Taillight Crossbar!
      const mSpare = createRoadWheel(r * 0.90, 0.25, creamWhite, 1, false, 6);
      mSpare.rotation.y = Math.PI / 2;
      mSpare.position.set(0.46, 1.56, cabZ - 1.24);
      tiltGroup.add(mSpare);
      add(tiltGroup, track(new THREE.BoxGeometry(1.16, 0.14, 1.38)), darkMetal, 0, 1.04, rearAxleZ);
      add(tiltGroup, track(new THREE.CylinderGeometry(0.52, 0.56, 0.12, 18)), matteBlack, 0, 1.16, rearAxleZ);
      add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.14, 0.12)), darkMetal, 0, 0.88, -2.68);
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.56, 0.07, 1.48)), matteBlack, side * 0.94, 1.18, rearAxleZ);
        add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 0.84, 0.88, -2.75);
      }
    } else if (isTipper) {
      // МАЗ-503А Самоскид: Heavy Ribbed Quarry Dump Body with HIGH Over-Cab Protector Canopy + Solid Rear Bumper!
      const tipperMat = track(new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.68, metalness: 0.32 }));
      add(tiltGroup, track(new THREE.BoxGeometry(2.44, 0.14, 3.16)), darkMetal, 0, 1.22, -1.22);
      // Tall reinforced front bulkhead rising cleanly ABOVE cab roof (y = 2.94) + over-cab rock guard canopy!
      add(tiltGroup, track(new THREE.BoxGeometry(2.42, 1.72, 0.12)), tipperMat, 0, 2.12, 0.34);
      add(tiltGroup, track(new THREE.BoxGeometry(2.42, 0.10, 1.22)), tipperMat, 0, 2.96, 0.92, 0.06, 0, 0); // high over-cab canopy!
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.24, 1.18)), tipperMat, side * 1.17, 2.86, 0.90); // canopy side gussets
      }
      add(tiltGroup, track(new THREE.BoxGeometry(2.42, 0.96, 0.10)), tipperMat, 0, 1.74, -2.76, -0.22, 0, 0); // sloped quarry scoop tail
      add(tiltGroup, track(new THREE.BoxGeometry(2.22, 0.16, 0.12)), darkMetal, 0, 0.88, -2.80); // solid rear steel bumper bar!
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.10, 1.02, 3.12)), tipperMat, side * 1.18, 1.76, -1.22);
        for (let rib = 0; rib < 4; rib++) {
          add(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.98, 0.08)), darkMetal, side * 1.20, 1.76, 0.05 - rib * 0.84);
        }
        add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 0.84, 0.88, -2.87);
      }
    } else {
      // МАЗ-500А Бортовий: Long Wooden/Grey Dropside Cargo Platform + Solid Rear Bumper Beam!
      const bedMat = track(new THREE.MeshStandardMaterial({ color: 0x6b5b4b, roughness: 0.86 }));
      add(tiltGroup, track(new THREE.BoxGeometry(2.44, 0.14, 4.48)), darkMetal, 0, 1.20, -1.32);
      add(tiltGroup, track(new THREE.BoxGeometry(2.42, 0.78, 0.08)), bedMat, 0, 1.62, 0.90);
      add(tiltGroup, track(new THREE.BoxGeometry(2.42, 0.78, 0.08)), bedMat, 0, 1.62, -3.54);
      add(tiltGroup, track(new THREE.BoxGeometry(2.22, 0.16, 0.12)), darkMetal, 0, 0.88, -3.54);
      for (const side of [-1, 1]) {
        add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.78, 4.44)), bedMat, side * 1.18, 1.62, -1.32);
        add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.05)), tailRedMat, side * 0.84, 0.88, -3.61);
      }
    }
  } else {
    // =========================================================================
    // COMBINE HARVESTERS: JOHN DEERE S780, CLAAS LEXION 8900, NEW HOLLAND CR10.90
    // =========================================================================
    const isClaas = kind === 'combine_claas';
    const isNH = kind === 'combine_nh';
    const hasBuiltInHeader = kind === 'combine';
    wheelRadius = isClaas ? 0.78 : 0.76;
    spotOriginY = 3.25;
    spotOriginZ = 1.95;
    spotSpreadX = 0.72;

    const frontR = isClaas ? 0.80 : 0.78;
    const rearR = 0.52;
    const frontAxleZ = 1.05;
    const rearAxleZ = -1.78;

    const combineRimMat = isClaas
      ? track(new THREE.MeshStandardMaterial({ color: 0xd1261e, roughness: 0.34, metalness: 0.24 }))
      : isNH
        ? track(new THREE.MeshStandardMaterial({ color: 0xf4c41c, roughness: 0.34, metalness: 0.22 }))
        : jdYellow;
    const combineAccentMat = isClaas
      ? track(new THREE.MeshStandardMaterial({ color: 0xd1261e, roughness: 0.38 }))
      : isNH
        ? track(new THREE.MeshStandardMaterial({ color: 0x163268, roughness: 0.42 }))
        : jdYellow;
    const combineUpperHullMat = isClaas ? creamWhite : paintMaterial;

    // Large Front Drive Wheels + Smaller Rear Steering Wheels
    add(tiltGroup, track(new THREE.CylinderGeometry(0.14, 0.14, 2.45, 12)).rotateZ(Math.PI / 2), darkMetal, 0, frontR, frontAxleZ);
    add(tiltGroup, track(new THREE.CylinderGeometry(0.12, 0.12, 2.15, 12)).rotateZ(Math.PI / 2), darkMetal, 0, rearR, rearAxleZ);
    for (const side of [-1, 1] as const) {
      const fw = createAgriWheel(frontR, 0.58, combineRimMat, side, 18);
      fw.position.set(side * 1.24, frontR, frontAxleZ);
      tiltGroup.add(fw);
      wheels.push(fw);

      const rPivot = new THREE.Group();
      rPivot.position.set(side * 1.08, rearR, rearAxleZ);
      const rw = createAgriWheel(rearR, 0.36, combineRimMat, side, 14);
      rPivot.add(rw);
      tiltGroup.add(rPivot);
      wheels.push(rw);
      frontSteerPivots.push(rPivot);
    }

    // Main Combine Thresher Hull (Claas: lime green base + crisp white upper shell; NH: golden yellow + navy blue!)
    add(tiltGroup, track(new THREE.BoxGeometry(2.26, 0.92, 3.85)), paintMaterial, 0, 1.62, -0.58);
    add(tiltGroup, track(new THREE.BoxGeometry(2.28, 0.92, 3.85)), combineUpperHullMat, 0, 2.48, -0.58);
    // Sloped grain hopper walls + dynamic rising golden grain inside (tracks combineTankFill 0..100%!)
    add(tiltGroup, track(new THREE.BoxGeometry(2.14, 0.58, 2.24)), combineUpperHullMat, 0, 3.16, -0.35);
    const grainFillMat = track(new THREE.MeshStandardMaterial({ color: 0xe6bc47, roughness: 0.92 }));
    hopperGrainMeshRef = add(tiltGroup, track(new THREE.BoxGeometry(1.92, 0.24, 1.98)), grainFillMat, 0, 3.30, -0.35);
    hopperGrainMeshRef.visible = false;

    const combineBadgeMat = makeCrispBadgeMaterial(
      track,
      isClaas ? 'CLAAS' : isNH ? 'NEW HOLLAND' : 'JOHN DEERE',
      {
        bg: isClaas ? '#f8fafc' : isNH ? '#163268' : '#14532d',
        fg: isClaas ? '#b91c1c' : '#fde047',
        border: isClaas ? '#cf261e' : '#facc15',
        aspect: 5.5,
      },
    );
    addSideBadgePair(tiltGroup, track, combineBadgeMat, darkMetal, {
      xAbs: 1.145,
      y: 2.52,
      z: -0.32,
      length: 1.86,
      height: 0.34,
    });

    // Side accent stripe & rear engine cooling grilles
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.04, 0.18, 3.65)), combineAccentMat, side * 1.15, 2.08, -0.58);
      add(tiltGroup, track(new THREE.BoxGeometry(0.05, 0.78, 1.15)), matteBlack, side * 1.15, 2.12, -1.68);
      add(tiltGroup, track(new THREE.BoxGeometry(0.24, 0.10, 0.06)), tailRedMat, side * 0.92, 1.48, -2.52);
    }
    // Rear straw chopper discharge hood
    add(tiltGroup, track(new THREE.BoxGeometry(1.78, 0.86, 0.75)), darkMetal, 0, 1.42, -2.65, 0.25, 0, 0);

    // Animated Swinging Unloading Auger Pipe ("Шнек пересипу зерна") on left shoulder (+X)!
    // Folded (rotation.y = 0): tucked along left hull. Open (rotation.y = -PI*0.52): swings 90° outward over adjacent trailer!
    add(tiltGroup, track(new THREE.CylinderGeometry(0.22, 0.24, 0.34, 14)), darkMetal, 1.18, 2.94, 0.72);
    augerPivotRef = new THREE.Group();
    augerPivotRef.position.set(1.18, 2.94, 0.72);
    tiltGroup.add(augerPivotRef);
    const augerPipeMat = isClaas ? combineAccentMat : paintMaterial;
    add(augerPivotRef, track(new THREE.CylinderGeometry(0.16, 0.17, 4.25, 14)).rotateX(Math.PI / 2), augerPipeMat, 0, 0, -2.10);
    // Downward discharge spout nozzle at auger tip
    add(augerPivotRef, track(new THREE.CylinderGeometry(0.16, 0.19, 0.44, 14)), darkMetal, 0, -0.22, -4.16, 0.12, 0, 0);
    // Visible falling golden grain stream pouring down from spout into trailer/truck during transfer!
    const streamMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf4cc54,
        emissive: 0x7c580a,
        emissiveIntensity: 0.35,
        roughness: 0.75,
        transparent: true,
        opacity: 0.92,
      }),
    );
    grainStreamMeshRef = add(
      augerPivotRef,
      track(new THREE.CylinderGeometry(0.11, 0.22, 2.45, 12)),
      streamMat,
      0,
      -1.58,
      -4.18,
    );
    grainStreamMeshRef.visible = false;

    // Forward-Sloping Panoramic Glass Operator Cab + Roof Work Lights + Side Boarding Ladder
    add(tiltGroup, track(new THREE.BoxGeometry(1.76, 0.42, 1.56)), darkMetal, 0, 1.92, 1.24);
    for (const sx of [-0.82, 0.82]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.24, 0.09)), matteBlack, sx, 2.68, 1.96, 0.14, 0, 0);
      add(tiltGroup, track(new THREE.BoxGeometry(0.09, 1.24, 0.09)), matteBlack, sx, 2.68, 0.56);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.88, 0.18, 1.66)), isNH ? combineAccentMat : matteBlack, 0, 3.34, 1.24);
    // 4 Roof Front LED Work Lights + Side Mirrors
    for (const lx of [-0.62, -0.22, 0.22, 0.62]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.22, 0.10, 0.08)), headLensMat, lx, 3.34, 2.08);
    }
    add(tiltGroup, track(new THREE.BoxGeometry(1.58, 1.12, 0.04)), glassMat, 0, 2.68, 1.98, 0.14, 0, 0);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.12, 1.32)), glassMat, 0.85, 2.68, 1.26);
    add(tiltGroup, track(new THREE.BoxGeometry(0.04, 1.12, 1.32)), glassMat, -0.85, 2.68, 1.26);
    add(tiltGroup, track(new THREE.BoxGeometry(0.52, 0.52, 0.46)), seatMat, 0, 2.38, 1.08);
    addCabInterior(tiltGroup, { x: 0, wheelY: 2.64, wheelZ: 1.56, wheelR: 0.20, dashW: 1.06, modernScreen: true });
    for (const side of [-1, 1]) {
      add(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.04, 0.04)), matteBlack, side * 1.02, 3.04, 1.88);
      add(tiltGroup, track(new THREE.BoxGeometry(0.08, 0.34, 0.16)), matteBlack, side * 1.18, 2.94, 1.88);
    }
    // Feeder House connecting cab base forward to front header mount!
    add(tiltGroup, track(new THREE.BoxGeometry(1.24, 0.68, 1.48)), darkMetal, 0, 1.16, 1.95, 0.32, 0, 0);

    // Built-in 6.2m header ONLY on starter John Deere S780; Claas & New Holland attach separate Grain/Corn headers via [G]!
    if (hasBuiltInHeader) {
      const headerW = 6.2;
      const headerZ = 2.86;
      const headerGroup = new THREE.Group();
      headerGroup.position.set(0, 0.48, headerZ);
      tiltGroup.add(headerGroup);
      headerGroupRef = headerGroup;
      add(headerGroup, track(new THREE.BoxGeometry(headerW, 0.12, 1.12)), darkMetal, 0, 0, 0);
      add(headerGroup, track(new THREE.BoxGeometry(headerW, 0.72, 0.14)), paintMaterial, 0, 0.36, -0.52);
      add(headerGroup, track(new THREE.CylinderGeometry(0.22, 0.22, headerW - 0.24, 14)).rotateZ(Math.PI / 2), jdYellow, 0, 0.32, -0.18);
      for (const side of [-1, 1]) {
        add(headerGroup, track(new THREE.BoxGeometry(0.14, 0.76, 1.24)), paintMaterial, side * (headerW * 0.5), 0.38, 0.02);
        add(headerGroup, track(new THREE.ConeGeometry(0.12, 0.88, 6)).rotateX(Math.PI / 2), paintMaterial, side * (headerW * 0.5), 0.18, 0.96);
        add(headerGroup, track(new THREE.BoxGeometry(0.10, 0.10, 1.05)), matteBlack, side * (headerW * 0.47), 0.88, 0.06);
      }
      reelGroup = new THREE.Group();
      reelGroup.position.set(0, 0.86, 0.36);
      headerGroup.add(reelGroup);
      add(reelGroup, track(new THREE.CylinderGeometry(0.08, 0.08, headerW - 0.24, 12)).rotateZ(Math.PI / 2), matteBlack);
      for (const rx of [-headerW * 0.44, -headerW * 0.15, headerW * 0.15, headerW * 0.44]) {
        const wheelRing = track(new THREE.TorusGeometry(0.46, 0.028, 6, 12));
        wheelRing.rotateY(Math.PI / 2);
        add(reelGroup, wheelRing, matteBlack, rx, 0, 0);
      }
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2;
        add(
          reelGroup,
          track(new THREE.CylinderGeometry(0.028, 0.028, headerW - 0.28, 6)).rotateZ(Math.PI / 2),
          matteBlack,
          0,
          Math.cos(a) * 0.46,
          Math.sin(a) * 0.46,
        );
      }
    } else {
      // Exposed front header quick-coupler plate on Claas & New Holland feeder house!
      add(tiltGroup, track(new THREE.BoxGeometry(1.36, 0.76, 0.14)), combineAccentMat, 0, 0.92, 2.58);
    }
  }

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff5dc, 0, 42, Math.PI / 4.8, 0.45);
      spot.position.set(side * spotSpreadX, spotOriginY, spotOriginZ);
      const target = new THREE.Object3D();
      target.position.set(side * spotSpreadX * 0.8, 0.1, spotOriginZ + 14);
      tiltGroup.add(spot, target);
      spot.target = target;
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    return headlightSpots;
  };
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headLensMat.emissiveIntensity = headlightsOn ? 4.0 : 0.42;
    tailRedMat.emissiveIntensity = headlightsOn ? 2.6 : 0.1;
    amberMat.emissiveIntensity = blinkOn ? 3.4 : headlightsOn ? 0.55 : 0.14;
    if (headlightSpots) {
      const intensity = headlightsOn ? 52 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    frontFramePivot,
    rearFramePivot,
    headerGroup: headerGroupRef,
    reelGroup,
    augerPivot: augerPivotRef,
    grainStreamMesh: grainStreamMeshRef,
    hopperGrainMesh: hopperGrainMeshRef,
    setCargo,
    wheelRadius,
    paintMaterial,
    glassMat,
    headlightSpots,
    ensureHeadlightSpots,
    setLightingState,
    dispose: () => resources.forEach((r) => r.dispose()),
  };
}
