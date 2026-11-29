import * as THREE from 'three';

export type TrackFn = <T extends { dispose: () => void }>(res: T) => T;

export interface DetailedWheelOptions {
  radius: number;
  width: number;
  side: 1 | -1;
  rimMat: THREE.Material;
  tireMat: THREE.Material;
  lugMat?: THREE.Material;
  hubMat: THREE.Material;
  boltMat?: THREE.Material;
  style?: 'truck' | 'agri' | 'implement' | 'road';
  dual?: boolean;
  lugCount?: number;
  boltCount?: number;
}

/**
 * Builds a high-detail 3D wheel assembly featuring:
 * - Sculpted beveled sidewall rubber carcass (LatheGeometry — never a flat cylinder!)
 * - 3D circumferential tread blocks / chevron / highway traction lugs ("протектори")
 * - Stepped outer rim lip + recessed stamped wheel disc with ventilation cutouts
 * - Central planetary/axle hub cap + circular ring of 3D hex lug bolts ("диск із болтами")
 * - Full support for single and dual-rear ("спарка") truck axles
 */
export function createDetailedWheel(track: TrackFn, opts: DetailedWheelOptions): THREE.Group {
  const {
    radius,
    width,
    side,
    rimMat,
    tireMat,
    lugMat = tireMat,
    hubMat,
    boltMat = hubMat,
    style = 'implement',
    dual = false,
  } = opts;

  const group = new THREE.Group();
  const isRoad = style === 'road';
  const rimRatio = style === 'agri' ? 0.52 : style === 'truck' ? 0.55 : isRoad ? 0.58 : 0.53;
  const rimR = radius * rimRatio;
  const lugCount = opts.lugCount ?? (style === 'truck' ? 20 : style === 'agri' ? 16 : 14);
  const boltCount = opts.boltCount ?? (style === 'truck' ? 10 : isRoad ? 5 : 8);

  const hw = width * 0.48;
  const tirePts: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.88, -hw * 0.86),
    new THREE.Vector2(rimR + (radius - rimR) * 0.24, -hw),
    new THREE.Vector2(radius - (radius - rimR) * 0.18, -hw * 0.96),
    new THREE.Vector2(radius - 0.010, -hw * 0.72),
    new THREE.Vector2(radius - 0.002, 0),
    new THREE.Vector2(radius - 0.010, hw * 0.72),
    new THREE.Vector2(radius - (radius - rimR) * 0.18, hw * 0.96),
    new THREE.Vector2(rimR + (radius - rimR) * 0.24, hw),
    new THREE.Vector2(rimR * 0.88, hw * 0.86),
  ];
  const tireGeo = track(new THREE.LatheGeometry(tirePts, isRoad ? 32 : 28));
  tireGeo.rotateZ(Math.PI / 2);

  // Tread block geometry ("протектори") — low-profile highway blocks on 'road', deep chevron lugs on 'truck'/'agri'
  const roadLugCount = 22;
  const effectiveLugCount = isRoad ? roadLugCount : lugCount;
  const lugH = isRoad ? Math.max(0.008, radius * 0.018) : Math.max(0.014, radius * 0.042);
  const lugZ = Math.max(0.020, (Math.PI * 2 * radius) / (effectiveLugCount * (isRoad ? 2.1 : 2.35)));
  const lugW = isRoad ? width * 0.30 : style === 'truck' ? width * 0.34 : width * 0.44;
  const lugGeo = track(new THREE.BoxGeometry(lugW, lugH, lugZ));
  const centerRibGeo =
    style === 'truck'
      ? track(new THREE.TorusGeometry(radius - 0.002, Math.max(0.009, width * 0.055), 6, 32))
      : isRoad
        ? track(new THREE.TorusGeometry(radius - 0.003, Math.max(0.006, width * 0.036), 6, 32))
        : null;
  if (centerRibGeo) centerRibGeo.rotateY(Math.PI / 2);

  // Outer stepped rim barrel (open-ended cylinder sealing watertightly to tire bead while revealing recessed vented disc & lug bolts!)
  const rimBarrelGeo = track(
    new THREE.CylinderGeometry(rimR * 1.02, rimR * 1.02, width * 0.80, 24, 1, true),
  );
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const beadLipGeo = track(
    new THREE.TorusGeometry(rimR * 0.98, Math.max(0.010, radius * 0.026), 8, 26),
  );
  beadLipGeo.rotateY(Math.PI / 2);

  // Stamped steel wheel disc with 6 oval ventilation hand-holes for realistic depth contrast
  const discR = rimR * 0.93;
  const discShape = new THREE.Shape();
  discShape.absarc(0, 0, discR, 0, Math.PI * 2, false);
  const holeCount = style === 'truck' ? 8 : 6;
  const holeOrbitR = discR * 0.67;
  const holeRx = discR * (style === 'truck' ? 0.13 : 0.16);
  const holeRy = discR * 0.095;
  for (let h = 0; h < holeCount; h++) {
    const a0 = (h / holeCount) * Math.PI * 2;
    const path = new THREE.Path();
    const segs = 10;
    for (let s = 0; s <= segs; s++) {
      const th = (s / segs) * Math.PI * 2;
      const lx = Math.cos(th) * holeRy;
      const ly = Math.sin(th) * holeRx;
      const px = Math.cos(a0) * (holeOrbitR + lx) - Math.sin(a0) * ly;
      const py = Math.sin(a0) * (holeOrbitR + lx) + Math.cos(a0) * ly;
      if (s === 0) path.moveTo(px, py);
      else path.lineTo(px, py);
    }
    discShape.holes.push(path);
  }
  const discDepth = Math.max(0.014, width * 0.06);
  const discGeo = track(
    new THREE.ExtrudeGeometry(discShape, {
      depth: discDepth,
      bevelEnabled: false,
      curveSegments: 22,
    }),
  );
  discGeo.rotateY(Math.PI / 2);

  // Dark inner brake drum behind ventilation holes so holes show realistic dark shadow depth
  const drumGeo = track(new THREE.CylinderGeometry(discR * 0.88, discR * 0.88, width * 0.42, 20));
  drumGeo.rotateZ(Math.PI / 2);

  // Central hub housing, protruding axle cap, and hexagonal lug bolts ("диск із болтами")
  const hubR = rimR * 0.34;
  const hubGeo = track(new THREE.CylinderGeometry(hubR * 0.92, hubR * 1.06, width * 0.36, 16));
  hubGeo.rotateZ(Math.PI / 2);
  const hubCapGeo = track(new THREE.CylinderGeometry(hubR * 0.56, hubR * 0.68, width * 0.16, 14));
  hubCapGeo.rotateZ(Math.PI / 2);

  const boltR = Math.max(0.008, rimR * 0.044);
  const boltLen = Math.max(0.022, width * 0.085);
  const boltGeo = track(new THREE.CylinderGeometry(boltR, boltR * 1.12, boltLen, 6));
  boltGeo.rotateZ(Math.PI / 2);
  const boltOrbitR = rimR * 0.46;

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    castShadow = true,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const buildSingleWheel = (xOff: number, dishSign: 1 | -1) => {
    addPart(tireGeo, tireMat, xOff, 0, 0);
    if (centerRibGeo) {
      addPart(centerRibGeo, lugMat, xOff, 0, 0, 0, 0, 0, false);
    }

    // 3D circumferential tread lugs around both shoulders (no per-lug shadow casting for crisp FPS!)
    const rLug = radius - lugH * 0.28;
    const latOff = isRoad ? width * 0.25 : style === 'truck' ? width * 0.24 : width * 0.21;
    const chevronAngle = isRoad ? 0.12 : style === 'truck' ? 0.16 : style === 'agri' ? 0.44 : 0.30;
    for (let i = 0; i < effectiveLugCount; i++) {
      const a1 = (i / effectiveLugCount) * Math.PI * 2;
      const a2 = a1 + Math.PI / effectiveLugCount;
      addPart(
        lugGeo,
        lugMat,
        xOff - latOff,
        Math.cos(a1) * rLug,
        Math.sin(a1) * rLug,
        -a1,
        chevronAngle,
        0,
        false,
      );
      addPart(
        lugGeo,
        lugMat,
        xOff + latOff,
        Math.cos(a2) * rLug,
        Math.sin(a2) * rLug,
        -a2,
        -chevronAngle,
        0,
        false,
      );
    }

    // Rim barrel, outer bead lip, recessed inner brake drum, and ventilated stamped wheel disc
    addPart(rimBarrelGeo, rimMat, xOff, 0, 0);
    addPart(beadLipGeo, rimMat, xOff + dishSign * (hw * 0.74), 0, 0, 0, 0, 0, false);
    addPart(drumGeo, hubMat, xOff - dishSign * (hw * 0.06), 0, 0, 0, 0, 0, false);
    const discX =
      dishSign > 0 ? xOff + hw * 0.28 - discDepth * 0.5 : xOff - hw * 0.28 - discDepth * 0.5;
    addPart(discGeo, rimMat, discX, 0, 0, 0, 0, 0, false);

    // Protruding central hub + cap + circular ring of 3D hex lug bolts ("диск із болтами")
    const faceX = xOff + dishSign * (hw * 0.30);
    addPart(hubGeo, hubMat, faceX + dishSign * (width * 0.08), 0, 0, 0, 0, 0, false);
    addPart(hubCapGeo, boltMat, faceX + dishSign * (width * 0.24), 0, 0, 0, 0, 0, false);

    const boltX = faceX + dishSign * (boltLen * 0.52);
    for (let b = 0; b < boltCount; b++) {
      const ba = (b / boltCount) * Math.PI * 2;
      addPart(boltGeo, boltMat, boltX, Math.cos(ba) * boltOrbitR, Math.sin(ba) * boltOrbitR, 0, 0, 0, false);
    }
  };

  if (dual) {
    const dualSpread = width * 0.58;
    // Outer tire dishes slightly inward/flush; inner tire mirrors cleanly like real heavy duals
    buildSingleWheel(side * dualSpread, side);
    buildSingleWheel(-side * dualSpread, (-side) as 1 | -1);
  } else {
    buildSingleWheel(0, side);
  }

  return group;
}

export interface CrispBadgeOptions {
  bg: string;
  fg: string;
  border?: string;
  accentStripe?: string;
  /** Physical width / height ratio of target badge plaque so glyphs NEVER stretch or squish! */
  aspect?: number;
}

/**
 * Generates a high-resolution, aspect-matched, auto-scaled badge material that NEVER
 * clips characters on either end, NEVER stretches letters, and NEVER Z-fights!
 */
export function makeCrispBadgeMaterial(
  track: TrackFn,
  text: string,
  opts: CrispBadgeOptions,
): THREE.MeshStandardMaterial {
  const aspect = Math.max(1.8, Math.min(8.5, opts.aspect ?? 4.5));
  const cw = 1024;
  const ch = Math.max(128, Math.round(cw / aspect));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = opts.bg;
  ctx.fillRect(0, 0, cw, ch);

  if (opts.accentStripe) {
    const stripeH = Math.max(8, Math.round(ch * 0.11));
    ctx.fillStyle = opts.accentStripe;
    ctx.fillRect(0, 0, cw, stripeH);
    ctx.fillRect(0, ch - stripeH, cw, stripeH);
  }

  if (opts.border) {
    const bw = Math.max(5, Math.round(ch * 0.045));
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = bw;
    ctx.strokeRect(bw * 0.5, bw * 0.5, cw - bw, ch - bw);
  }

  // Dynamically fit font size so every single character fits with generous side & vertical margins!
  const maxTextW = cw * 0.86;
  let fontPx = Math.round(ch * 0.62);
  const fontStack = '"Arial Black", "Segoe UI", Impact, sans-serif';
  while (fontPx > 22) {
    ctx.font = `900 ${fontPx}px ${fontStack}`;
    if (ctx.measureText(text).width <= maxTextW) break;
    fontPx -= 3;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.lineWidth = Math.max(3, Math.round(fontPx * 0.08));
  ctx.strokeText(text, cw * 0.5, ch * 0.52);
  ctx.fillStyle = opts.fg;
  ctx.fillText(text, cw * 0.5, ch * 0.52);

  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  return track(
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.34,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
}

/**
 * Mounts left (+X) and right (-X) outward-facing side nameplates proud of the body panel
 * so text always reads cleanly left-to-right on BOTH sides without Z-fighting or clipping.
 */
export function addSideBadgePair(
  parent: THREE.Object3D,
  track: TrackFn,
  badgeMat: THREE.Material,
  backingMat: THREE.Material,
  spec: {
    xAbs: number;
    y: number;
    z: number;
    length: number;
    height: number;
    pitchX?: number;
  },
) {
  const { xAbs, y, z, length, height, pitchX = 0 } = spec;
  const plateGeo = track(new THREE.BoxGeometry(0.010, height + 0.018, length + 0.018));
  const faceGeo = track(new THREE.PlaneGeometry(length, height));

  for (const side of [-1, 1] as const) {
    const plate = new THREE.Mesh(plateGeo, backingMat);
    plate.position.set(side * (xAbs + 0.006), y, z);
    plate.rotation.set(pitchX, 0, 0);
    parent.add(plate);

    const face = new THREE.Mesh(faceGeo, badgeMat);
    face.position.set(side * (xAbs + 0.013), y, z);
    face.rotation.set(pitchX, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 'XYZ');
    parent.add(face);
  }
}
