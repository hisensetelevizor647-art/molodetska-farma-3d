import * as THREE from 'three';
import type { CargoType, VehicleKind } from '../game/types';
import {
  addSideBadgePair,
  createDetailedWheel,
  makeCrispBadgeMaterial,
} from './wheelAndBadgeUtils';
import { buildManTgxFromGlb } from './loadManTgxGlb';
import { buildUral44202FromGlb } from './loadUral44202Glb';
import { buildVaz2101FromGlb } from './loadVaz2101Glb';
import { buildJohnDeereFromGlb } from './loadJohnDeereGlb';
import { buildLadaPackFromGlb } from './loadLadaPackGlb';
import { buildUaz452FromGlb } from './loadUaz452Glb';
import { buildUaz469FromGlb } from './loadUaz469Glb';
import { buildKamazTractorFromGlb } from '../kamaz/loadKamazGlb';
import { buildZil131FromGlb } from './loadZil131Glb';
import { buildJohnDeereCombineFromGlb } from './loadJohnDeereCombineGlb';
import { buildGaz66FromGlb } from './loadGaz66Glb';
import { buildMtz1221FromGlb } from './loadMtz1221Glb';
import { buildT150KFromGlb } from './loadT150KGlb';
import { buildJohnDeere1270GFromGlb } from './loadJohnDeere1270GGlb';
import { buildForestHarvesterFromGlb } from './loadForestHarvesterGlb';
import { buildBogdanBusFromGlb } from './loadBogdanBusGlb';
import { buildGaz52FromGlb } from './loadGaz52Glb';
import { buildMaz500FromGlb } from './loadMaz500Glb';
import { buildK700FromGlb } from './loadK700Glb';
import { buildPaz3205FromGlb } from './loadPaz3205Glb';
import { buildLaz699FromGlb } from './loadLaz699Glb';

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
  craneRig?: {
    turretPivot: THREE.Group;
    boomPivot: THREE.Group;
    stickPivot: THREE.Group;
    headPivot: THREE.Group;
    setHeadAction?: (active: boolean, elapsedSec: number) => void;
  };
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
  if (kind === 't150k') {
    const t150Hex = paintHex.toLowerCase() === '#254c78' ? '#1c6ab5' : paintHex;
    return buildT150KFromGlb(t150Hex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'forestry_harvester') {
    const low = paintHex.toLowerCase();
    const jdHex = low === '#26402f' || low === '#3d523a' ? '#1fa338' : paintHex;
    return buildForestHarvesterFromGlb(jdHex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'forestry_forwarder') {
    const low = paintHex.toLowerCase();
    const jdHex = low === '#26402f' || low === '#eceee9' ? '#1fa338' : paintHex;
    return buildJohnDeere1270GFromGlb(jdHex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'bogdan_a092') {
    const bogHex = paintHex.toLowerCase() === '#d1932c' ? '#f4be16' : paintHex;
    return buildBogdanBusFromGlb(bogHex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'gaz_52') {
    const gaz52Hex = paintHex.toLowerCase() === '#254c78' ? '#2d82c4' : paintHex;
    return buildGaz52FromGlb(gaz52Hex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'maz_500' || kind === 'maz_503' || kind === 'maz_504') {
    const variant = kind === 'maz_503' ? 'tipper' : kind === 'maz_504' ? 'tractor' : 'flatbed';
    const defHex = kind === 'maz_503' ? '#c8b482' : kind === 'maz_504' ? '#4e6346' : '#3674a8';
    const mazHex =
      paintHex.toLowerCase() === '#254c78' || paintHex.toLowerCase() === '#d1932c' || paintHex.toLowerCase() === '#3d523a'
        ? defHex
        : paintHex;
    return buildMaz500FromGlb(variant, mazHex, opts?.includeHeadlightSpots ?? true);
  }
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
    kind === 'johnDeere' && (paintHex.toLowerCase() === '#3d523a' || paintHex.toLowerCase() === '#26402f')
      ? '#1fa338'
      : kind === 'fendt942' && paintHex.toLowerCase() === '#3d523a'
        ? '#4ea72e'
        : kind === 'case380' && paintHex.toLowerCase() === '#9e1f19'
          ? '#c41e1a'
          : kind === 'mtz82' && (paintHex.toLowerCase() === '#254c78' || paintHex.toLowerCase() === '#1d4273')
            ? '#38a8f0'
            : kind === 'uaz452' && paintHex.toLowerCase() === '#3d523a'
              ? '#455f47'
              : kind === 'combine' && paintHex.toLowerCase() === '#3d523a'
                ? '#1d8a32'
                : kind === 'combine_claas' && paintHex.toLowerCase() === '#3d523a'
                  ? '#72b82e'
                  : kind === 'combine_nh' && paintHex.toLowerCase() === '#d1932c'
                    ? '#f5b818'
                    : kind === 'man' && paintHex.toLowerCase() === '#3d523a'
                  ? '#1e6e58'
                    : kind === 'k700' && paintHex.toLowerCase() === '#d1932c'
                      ? '#e5a41e'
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

  if (kind === 'man') {
    return buildManTgxFromGlb(effectiveHex, opts);
  }
  if (kind === 'ural_tractor') {
    return buildUral44202FromGlb(effectiveHex, opts, 'tractor');
  }
  if (kind === 'ural_tipper') {
    return buildUral44202FromGlb(effectiveHex, opts, 'tipper');
  }
  if (kind === 'vaz_2101') {
    return buildVaz2101FromGlb(effectiveHex, opts);
  }
  if (kind === 'johnDeere') {
    return buildJohnDeereFromGlb(effectiveHex, opts, 'jd');
  }
  if (kind === 'fendt942') {
    return buildJohnDeereFromGlb(effectiveHex, opts, 'fendt');
  }
  if (kind === 'case380') {
    return buildJohnDeereFromGlb(effectiveHex, opts, 'case');
  }
  if ((kind as string) === 'k700') {
    return buildK700FromGlb(effectiveHex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'paz_3205') {
    return buildPaz3205FromGlb(effectiveHex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'laz_695') {
    return buildLaz699FromGlb(effectiveHex, opts?.includeHeadlightSpots ?? true);
  }
  if (kind === 'uaz452') {
    return buildUaz452FromGlb(effectiveHex, opts);
  }
  if (kind === 'luaz_969') {
    return buildUaz469FromGlb(effectiveHex, opts);
  }
  if (kind === 'kamaz_tractor') {
    return buildKamazTractorFromGlb(effectiveHex, opts);
  }
  if (kind === 'zil131_tractor') {
    return buildZil131FromGlb('tractor', effectiveHex, opts);
  }
  if (kind === 'zil131_tanker') {
    return buildZil131FromGlb('tanker', effectiveHex, opts);
  }
  if (kind === 'combine') {
    return buildJohnDeereCombineFromGlb(effectiveHex, opts, 'jd');
  }
  if (kind === 'combine_claas') {
    return buildJohnDeereCombineFromGlb(effectiveHex, opts, 'claas');
  }
  if (kind === 'combine_nh') {
    return buildJohnDeereCombineFromGlb(effectiveHex, opts, 'newholland');
  }
  if (kind === 'gaz_66') {
    return buildGaz66FromGlb('tent', effectiveHex, opts);
  }
  if (kind === 'gaz_66_kung') {
    return buildGaz66FromGlb('kung', effectiveHex, opts);
  }
  if (kind === 'gaz_66_open') {
    return buildGaz66FromGlb('open', effectiveHex, opts);
  }
  if (kind === 'mtz82') {
    return buildMtz1221FromGlb(effectiveHex, opts);
  }
  if (
    kind === 'vaz_2103' ||
    kind === 'vaz_2104' ||
    kind === 'vaz_2105' ||
    kind === 'vaz_2106' ||
    kind === 'vaz_2107' ||
    kind === 'vis_2345'
  ) {
    return buildLadaPackFromGlb(kind, effectiveHex, opts);
  }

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

  if ((kind as string) === 'k700') {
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
  } else if ((kind as string) === 'fendt942' || (kind as string) === 'case380') {
    // =========================================================================
    // FENDT 942 VARIO (Faithfully Rebuilt to Photo 3: Sculpted Green Hood, Dark
    // Anthracite Faceted Nose Grille + Silver FENDT Badge, Yellow Front Linkage Jaw,
    // Bright FENDT RED Rims, Twin Orange Roof Beacons!) & CASE IH MAGNUM 380!
    // =========================================================================
    const isFendt = (kind as string) === 'fendt942';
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
    } else if ((kind as string) === 'combine_claas' || (kind as string) === 'combine_nh') {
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
  } else if ((kind as string) === 'combine_claas' || (kind as string) === 'combine_nh') {
    // =========================================================================
    // COMBINE HARVESTERS: JOHN DEERE S780, CLAAS LEXION 8900, NEW HOLLAND CR10.90
    // =========================================================================
    const isClaas = (kind as string) === 'combine_claas';
    const isNH = (kind as string) === 'combine_nh';
    const hasBuiltInHeader = false;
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
    } else if ((kind as string) === 'combine_claas' || (kind as string) === 'combine_nh') {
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
