import * as THREE from 'three';
import { NIVA_SPECS } from './config';
import type { NivaMaterials } from './materials';

export interface NivaBodyParts {
  bodyShellGroup: THREE.Group;
  hoodPivot: THREE.Group;
  tailgatePivot: THREE.Group;
  doorLeftPivot: THREE.Group;
  doorRightPivot: THREE.Group;
  frontBumperGroup: THREE.Group;
  rearBumperGroup: THREE.Group;
  grilleGroup: THREE.Group;
  interiorGroup: THREE.Group;
  engineGroup: THREE.Group;
}

/**
 * Builds a watertight 3D trapezoidal quad (thickness extruded along its normal)
 * from 4 ordered 3D corner vertices [bottomLeft, bottomRight, topRight, topLeft].
 * Guarantees flush, gap-free windshield and rear hatch glass/seals between tapered pillars.
 */
function createQuadPanel(
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  thickness: number,
  mat: THREE.Material,
): THREE.Mesh {
  const v0 = new THREE.Vector3(...p0);
  const v1 = new THREE.Vector3(...p1);
  const v2 = new THREE.Vector3(...p2);
  const v3 = new THREE.Vector3(...p3);

  const e1 = new THREE.Vector3().subVectors(v1, v0);
  const e2 = new THREE.Vector3().subVectors(v3, v0);
  const normal = new THREE.Vector3().crossVectors(e1, e2).normalize();
  const halfT = normal.multiplyScalar(thickness / 2);

  const f0 = v0.clone().add(halfT);
  const f1 = v1.clone().add(halfT);
  const f2 = v2.clone().add(halfT);
  const f3 = v3.clone().add(halfT);

  const b0 = v0.clone().sub(halfT);
  const b1 = v1.clone().sub(halfT);
  const b2 = v2.clone().sub(halfT);
  const b3 = v3.clone().sub(halfT);

  const pts = [
    // Front face
    f0, f1, f2, f0, f2, f3,
    // Back face
    b1, b0, b3, b1, b3, b2,
    // Bottom edge
    b0, b1, f1, b0, f1, f0,
    // Right edge
    b1, b2, f2, b1, f2, f1,
    // Top edge
    b2, b3, f3, b2, f3, f2,
    // Left edge
    b3, b0, f0, b3, f0, f3,
  ];

  const pos = new Float32Array(pts.length * 3);
  for (let i = 0; i < pts.length; i++) {
    pos[i * 3] = pts[i].x;
    pos[i * 3 + 1] = pts[i].y;
    pos[i * 3 + 2] = pts[i].z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a swept rubber/chrome perimeter seal ring around a 3D quad opening
 */
function createQuadSealFrame(
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  tubeRadius: number,
  mat: THREE.Material,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(...p0),
      new THREE.Vector3(...p1),
      new THREE.Vector3(...p2),
      new THREE.Vector3(...p3),
    ],
    true,
    'catmullrom',
    0.08,
  );
  const geo = new THREE.TubeGeometry(curve, 36, tubeRadius, 8, true);
  return new THREE.Mesh(geo, mat);
}

/**
 * Helper to create a smooth painted wheel-arch flare lip
 */
function createWheelArchFlare(
  radius: number,
  mats: NivaMaterials,
  isLeft: boolean,
): THREE.Mesh {
  const shape = new THREE.Shape();
  const outerR = radius + 0.045;
  const innerR = radius - 0.005;
  const startA = -0.14;
  const endA = Math.PI + 0.14;

  shape.absarc(0, 0, outerR, startA, endA, false);
  shape.absarc(0, 0, innerR, endA, startA, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.rotateY(isLeft ? Math.PI / 2 : -Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mats.bodyPaint);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a rounded-rectangle perimeter frame (for side windows)
 */
function createWindowFrame(
  width: number,
  height: number,
  thickness: number,
  depth: number,
  mat: THREE.Material,
): THREE.Mesh {
  const hw = width / 2;
  const hh = height / 2;
  const r = 0.032;

  const outer = new THREE.Shape();
  outer.moveTo(-hw + r, -hh);
  outer.lineTo(hw - r, -hh);
  outer.quadraticCurveTo(hw, -hh, hw, -hh + r);
  outer.lineTo(hw, hh - r);
  outer.quadraticCurveTo(hw, hh, hw - r, hh);
  outer.lineTo(-hw + r, hh);
  outer.quadraticCurveTo(-hw, hh, -hw, hh - r);
  outer.lineTo(-hw, -hh + r);
  outer.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const ihw = hw - thickness;
  const ihh = hh - thickness;
  const hole = new THREE.Path();
  hole.moveTo(-ihw, -ihh);
  hole.lineTo(-ihw, ihh);
  hole.lineTo(ihw, ihh);
  hole.lineTo(ihw, -ihh);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: false,
    curveSegments: 8,
  });
  geo.center();
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a heavy-duty rounded wrap-around matte-black off-road bumper
 * matching the user's request ("заокруглений великий чорний бампер")
 */
export function buildRoundedBlackBumper(
  isFront: boolean,
  mats: NivaMaterials,
): THREE.Group {
  const bGroup = new THREE.Group();
  const zSign = isFront ? 1 : -1;

  // Plan-view curved U-profile extruded vertically and generously beveled
  const shape = new THREE.Shape();
  const outerW = 0.855;
  const innerW = 0.775;
  const frontZ = isFront ? 1.98 : -1.94;
  const wingBackZ = isFront ? 1.56 : -1.56;
  const innerFrontZ = isFront ? 1.83 : -1.80;

  if (isFront) {
    shape.moveTo(-outerW, wingBackZ);
    shape.lineTo(-outerW, frontZ - 0.14);
    shape.quadraticCurveTo(-outerW, frontZ, -outerW + 0.18, frontZ);
    shape.lineTo(outerW - 0.18, frontZ);
    shape.quadraticCurveTo(outerW, frontZ, outerW, frontZ - 0.14);
    shape.lineTo(outerW, wingBackZ);
    shape.lineTo(innerW, wingBackZ);
    shape.lineTo(innerW, innerFrontZ);
    shape.lineTo(-innerW, innerFrontZ);
    shape.lineTo(-innerW, wingBackZ);
    shape.closePath();
  } else {
    shape.moveTo(-outerW, wingBackZ);
    shape.lineTo(-outerW, frontZ + 0.14);
    shape.quadraticCurveTo(-outerW, frontZ, -outerW + 0.18, frontZ);
    shape.lineTo(outerW - 0.18, frontZ);
    shape.quadraticCurveTo(outerW, frontZ, outerW, frontZ + 0.14);
    shape.lineTo(outerW, wingBackZ);
    shape.lineTo(innerW, wingBackZ);
    shape.lineTo(innerW, innerFrontZ);
    shape.lineTo(-innerW, innerFrontZ);
    shape.lineTo(-innerW, wingBackZ);
    shape.closePath();
  }

  // ExtrudeGeometry extrudes in +Z; rotateX(-PI/2) puts Shape X->X, Shape Y->-Z, Extrude Z->+Y!
  // Let's use Shape(x, -z) so after rotateX(-PI/2): x'=x, y'=extrudeZ, z'=z!
  const orientedShape = new THREE.Shape();
  const pts = shape.getPoints(32);
  orientedShape.moveTo(pts[0].x, -pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    orientedShape.lineTo(pts[i].x, -pts[i].y);
  }
  orientedShape.closePath();

  const bumperGeo = new THREE.ExtrudeGeometry(orientedShape, {
    depth: 0.115,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.026,
    bevelSegments: 4,
    curveSegments: 24,
  });
  bumperGeo.rotateX(-Math.PI / 2);

  const mainBumper = new THREE.Mesh(bumperGeo, mats.bumperMatteBlack);
  mainBumper.position.set(0, 0.355, 0);
  mainBumper.castShadow = true;
  mainBumper.receiveShadow = true;
  bGroup.add(mainBumper);

  // Sculpted lower chin / skid-apron under bumper
  const apronGeo = new THREE.BoxGeometry(1.36, 0.055, 0.11);
  const apron = new THREE.Mesh(apronGeo, mats.matteBlackPlastic);
  apron.position.set(0, 0.33, zSign * (isFront ? 1.89 : 1.85));
  apron.castShadow = true;
  bGroup.add(apron);

  // Horizontal bumper impact ridge + chrome/silver recovery tow shackles
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.024, 0.024),
    mats.rubberTrim,
  );
  strip.position.set(0, 0.405, frontZ + zSign * 0.018);
  bGroup.add(strip);

  for (const side of [-1, 1]) {
    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.068, 0.025),
      mats.chassisSteel,
    );
    recess.position.set(side * 0.50, 0.395, frontZ + zSign * 0.012);
    bGroup.add(recess);

    if (isFront) {
      // Subtle integrated round fog lamps inside the rounded black front bumper!
      const fogBezel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.038, 0.028, 16),
        mats.matteBlackPlastic,
      );
      fogBezel.rotation.x = Math.PI / 2;
      fogBezel.position.set(side * 0.50, 0.395, frontZ + 0.016);
      bGroup.add(fogBezel);

      const fogLens = new THREE.Mesh(
        new THREE.CircleGeometry(0.028, 16),
        mats.positionLampWhite,
      );
      fogLens.position.set(side * 0.50, 0.395, frontZ + 0.031);
      bGroup.add(fogLens);
    }
  }

  // License plate mounted cleanly on bumper face
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.112, 0.016),
    isFront ? mats.frontPlateMat : mats.rearPlateMat,
  );
  plate.position.set(0, 0.395, frontZ + zSign * 0.032);
  if (!isFront) {
    plate.rotation.y = Math.PI;
  }
  plate.castShadow = true;
  bGroup.add(plate);

  // Reference Photo 2: Large Black Tubular Bullbar ("кенгурятник") + LED Light Bar + Guard Teeth
  if (isFront) {
    const bullbarZ = frontZ + 0.055;
    // Main curved black A-bar hoop rising cleanly over the center grille
    const hoopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.37, 0.42, bullbarZ - 0.03),
      new THREE.Vector3(-0.35, 0.67, bullbarZ),
      new THREE.Vector3(-0.27, 0.77, bullbarZ - 0.02),
      new THREE.Vector3(0.0, 0.785, bullbarZ - 0.025),
      new THREE.Vector3(0.27, 0.77, bullbarZ - 0.02),
      new THREE.Vector3(0.35, 0.67, bullbarZ),
      new THREE.Vector3(0.37, 0.42, bullbarZ - 0.03),
    ]);
    const mainHoop = new THREE.Mesh(
      new THREE.TubeGeometry(hoopCurve, 32, 0.024, 12, false),
      mats.bumperMatteBlack,
    );
    mainHoop.castShadow = true;
    bGroup.add(mainHoop);

    // Middle horizontal black tubular crossbar
    const midBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.59, bullbarZ - 0.005),
      new THREE.Vector3(0, 0.595, bullbarZ + 0.005),
      new THREE.Vector3(0.34, 0.59, bullbarZ - 0.005),
    ]);
    const midBar = new THREE.Mesh(
      new THREE.TubeGeometry(midBarCurve, 16, 0.021, 10, false),
      mats.bumperMatteBlack,
    );
    midBar.castShadow = true;
    bGroup.add(midBar);

    // Lower front bumper protector bar + 5 vertical guard teeth (exact Photo 2 detail!)
    const lowBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.39, 0.315, bullbarZ + 0.01),
      new THREE.Vector3(0, 0.315, bullbarZ + 0.022),
      new THREE.Vector3(0.39, 0.315, bullbarZ + 0.01),
    ]);
    const lowBar = new THREE.Mesh(
      new THREE.TubeGeometry(lowBarCurve, 16, 0.019, 10, false),
      mats.bumperMatteBlack,
    );
    lowBar.castShadow = true;
    bGroup.add(lowBar);

    for (const tx of [-0.21, -0.105, 0, 0.105, 0.21]) {
      const tooth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.095, 10),
        mats.bumperMatteBlack,
      );
      tooth.position.set(tx, 0.355, bullbarZ + 0.014);
      tooth.castShadow = true;
      bGroup.add(tooth);
    }

    // Center rectangular LED light bar mounted inside top bullbar hoop
    const ledHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.056, 0.052),
      mats.matteBlackPlastic,
    );
    ledHousing.position.set(0, 0.725, bullbarZ - 0.018);
    ledHousing.castShadow = true;
    bGroup.add(ledHousing);

    const ledFace = new THREE.Mesh(
      new THREE.BoxGeometry(0.255, 0.036, 0.012),
      mats.nivaLedBar,
    );
    ledFace.position.set(0, 0.725, bullbarZ + 0.01);
    bGroup.add(ledFace);

    // Two slim rectangular under-bumper LED fog/DRL strips at outer corners
    for (const side of [-1, 1]) {
      const podHousing = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.034, 0.044),
        mats.matteBlackPlastic,
      );
      podHousing.position.set(side * 0.56, 0.30, frontZ - 0.01);
      bGroup.add(podHousing);

      const podLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.02, 0.012),
        mats.nivaLedBar,
      );
      podLed.position.set(side * 0.56, 0.30, frontZ + 0.012);
      bGroup.add(podLed);
    }
  }

  return bGroup;
}

/**
 * Builds the complete, watertight VAZ-2121 Lada Niva 3-door body shell:
 * - Authentic sloped Niva hood & front fenders with red-framed recessed grille
 * - Flush trapezoidal windshield, side windows, and rear hatch glass (zero gaps)
 * - GTA-style recessed door jambs, rubber door seals, headliner & carpeted cargo bay
 * - Detailed 1.7L inline-4 engine bay (headers, intake, belts, fan, radiator, battery, brake booster)
 * - Rounded large black front & rear off-road bumpers
 */
export function buildNivaBody(mats: NivaMaterials): NivaBodyParts {
  const { frontAxleZ, rearAxleZ, wheelRadius } = NIVA_SPECS;
  const halfW = 0.815;
  const beltW = 0.795; // greenhouse base half-width
  const roofW = 0.680; // roof half-width (tumblehome)
  const beltY = 0.96;
  const roofY = 1.60;
  const tumbleAngle = Math.atan2(beltW - roofW, roofY - beltY); // ~0.178 rad inward
  const archR = wheelRadius + 0.105;
  const archCenterY = wheelRadius + 0.025;

  // =========================================================================
  // 1. MAIN BODY SHELL (Sculpted Sides, Continuous Greenhouse, Sealed Tubs)
  // =========================================================================
  const bodyShellGroup = new THREE.Group();

  const makeQuarterSide = (isLeft: boolean) => {
    const sideSign = isLeft ? 1 : -1;
    const panelGroup = new THREE.Group();

    // Front fender profile (sloped forward toward nose, with front wheel arch cutout)
    // Note: nose drops from Y=0.975 at cowl (Z=0.62) down to Y=0.905 at front (Z=1.82)
    const fShape = new THREE.Shape();
    fShape.moveTo(0.62, 0.30);
    fShape.lineTo(frontAxleZ - archR, 0.30);
    fShape.absarc(frontAxleZ, archCenterY, archR, Math.PI + 0.12, -0.12, true);
    fShape.lineTo(1.78, 0.36);
    fShape.lineTo(1.83, 0.54);
    fShape.lineTo(1.82, 0.905);
    fShape.lineTo(1.66, 0.925);
    fShape.lineTo(0.62, 0.975);
    fShape.closePath();

    const fGeo = new THREE.ExtrudeGeometry(fShape, {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 3,
      curveSegments: 24,
    });
    fGeo.rotateY(-Math.PI / 2);
    const frontFender = new THREE.Mesh(fGeo, mats.bodyPaint);
    frontFender.position.set(isLeft ? halfW : -halfW + 0.068, 0, 0);
    frontFender.castShadow = true;
    frontFender.receiveShadow = true;
    panelGroup.add(frontFender);

    // Front wheel arch flare lip
    const fFlare = createWheelArchFlare(archR, mats, isLeft);
    fFlare.position.set(
      isLeft ? halfW - 0.004 : -halfW + 0.004,
      archCenterY,
      frontAxleZ,
    );
    panelGroup.add(fFlare);

    // Lower rocker sill + GTA inner door sill jamb (Z = -0.45 to +0.62)
    const sillOuter = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.13, 1.12),
      mats.bodyPaint,
    );
    sillOuter.position.set(sideSign * (halfW - 0.035), 0.335, 0.085);
    sillOuter.castShadow = true;
    sillOuter.receiveShadow = true;
    panelGroup.add(sillOuter);

    const sillRubberStep = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.018, 1.06),
      mats.matteBlackPlastic,
    );
    sillRubberStep.position.set(sideSign * (halfW - 0.04), 0.405, 0.085);
    panelGroup.add(sillRubberStep);

    // Inner A-pillar & B-pillar door jambs + black rubber door seal loop
    const jambA = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.62, 0.06),
      mats.bodyPaintMatteInner,
    );
    jambA.position.set(sideSign * (halfW - 0.04), 0.67, 0.635);
    panelGroup.add(jambA);

    const jambB = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.62, 0.08),
      mats.bodyPaintMatteInner,
    );
    jambB.position.set(sideSign * (halfW - 0.04), 0.67, -0.46);
    panelGroup.add(jambB);

    // Rear quarter panel (Z = -1.76 to -0.45, with rear wheel arch cutout)
    const rShape = new THREE.Shape();
    rShape.moveTo(-1.74, 0.40);
    rShape.lineTo(rearAxleZ - archR, 0.30);
    rShape.absarc(rearAxleZ, archCenterY, archR, Math.PI + 0.12, -0.12, true);
    rShape.lineTo(-0.45, 0.30);
    rShape.lineTo(-0.45, 0.975);
    rShape.lineTo(-1.75, 0.965);
    rShape.lineTo(-1.77, 0.85);
    rShape.lineTo(-1.77, 0.48);
    rShape.closePath();

    const rGeo = new THREE.ExtrudeGeometry(rShape, {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 3,
      curveSegments: 24,
    });
    rGeo.rotateY(-Math.PI / 2);
    const rearQuarter = new THREE.Mesh(rGeo, mats.bodyPaint);
    rearQuarter.position.set(isLeft ? halfW : -halfW + 0.068, 0, 0);
    rearQuarter.castShadow = true;
    rearQuarter.receiveShadow = true;
    panelGroup.add(rearQuarter);

    // Rear wheel arch flare lip
    const rFlare = createWheelArchFlare(archR, mats, isLeft);
    rFlare.position.set(
      isLeft ? halfW - 0.004 : -halfW + 0.004,
      archCenterY,
      rearAxleZ,
    );
    panelGroup.add(rFlare);

    // Crisp horizontal beltline body crease on front fender & rear quarter
    const fCrease = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.02, 1.16),
      mats.bodyPaint,
    );
    fCrease.position.set(sideSign * (halfW + 0.006), 0.885, 1.21);
    fCrease.rotation.x = 0.032;
    panelGroup.add(fCrease);

    const rCrease = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.02, 1.26),
      mats.bodyPaint,
    );
    rCrease.position.set(sideSign * (halfW + 0.006), 0.895, -1.10);
    panelGroup.add(rCrease);

    // Sealed wheel-well arch liners + inner vertical bulkhead wall at X = ±0.575 (4cm inside inner tire sidewall!)
    const tubGeo = new THREE.CylinderGeometry(
      archR - 0.006,
      archR - 0.006,
      0.24,
      22,
      1,
      true,
      0,
      Math.PI,
    );
    tubGeo.rotateZ(Math.PI / 2);
    const fTub = new THREE.Mesh(tubGeo, mats.matteBlackPlastic);
    fTub.position.set(sideSign * 0.695, archCenterY, frontAxleZ);
    panelGroup.add(fTub);

    const rTub = new THREE.Mesh(tubGeo, mats.matteBlackPlastic);
    rTub.position.set(sideSign * 0.695, archCenterY, rearAxleZ);
    panelGroup.add(rTub);

    const wellWallGeo = new THREE.CircleGeometry(archR - 0.006, 22, 0, Math.PI);
    wellWallGeo.rotateY(isLeft ? Math.PI / 2 : -Math.PI / 2);
    const fWellWall = new THREE.Mesh(wellWallGeo, mats.matteBlackPlastic);
    fWellWall.position.set(sideSign * 0.575, archCenterY, frontAxleZ);
    panelGroup.add(fWellWall);

    const rWellWall = new THREE.Mesh(wellWallGeo, mats.matteBlackPlastic);
    rWellWall.position.set(sideSign * 0.575, archCenterY, rearAxleZ);
    panelGroup.add(rWellWall);

    // Side amber front fender repeater & red rear marker
    const sideAmberBezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.038, 0.092),
      mats.matteBlackPlastic,
    );
    sideAmberBezel.position.set(sideSign * (halfW + 0.008), 0.84, 1.50);
    panelGroup.add(sideAmberBezel);

    const sideAmber = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.028, 0.082),
      mats.turnSignalAmber,
    );
    sideAmber.position.set(sideSign * (halfW + 0.011), 0.84, 1.50);
    panelGroup.add(sideAmber);

    const sideRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.026, 0.072),
      mats.taillightRed,
    );
    sideRed.position.set(sideSign * (halfW + 0.016), 0.845, -1.60);
    panelGroup.add(sideRed);

    // =======================================================================
    // UPPER GREENHOUSE PILLARS & REAR QUARTER WINDOW (Exact Tumblehome!)
    // =======================================================================
    const upperSide = new THREE.Group();
    upperSide.position.set(sideSign * beltW, beltY, 0);
    upperSide.rotation.z = sideSign * tumbleAngle;

    const ghHeight = Math.hypot(beltW - roofW, roofY - beltY); // ~0.65m along sloped pillar plane

    // Continuous sloped A-pillar (bottom Z=0.64 -> top Z=0.28)
    const aLen = Math.hypot(0.36, ghHeight) + 0.04;
    const aSlope = -Math.atan2(0.36, ghHeight); // ~-0.506 rad
    const aPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, aLen, 0.068),
      mats.bodyPaint,
    );
    aPillar.position.set(sideSign * -0.026, ghHeight * 0.5, 0.46);
    aPillar.rotation.x = aSlope;
    aPillar.castShadow = true;
    upperSide.add(aPillar);

    // Continuous B-pillar (vertical at Z = -0.455)
    const bPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, ghHeight + 0.02, 0.078),
      mats.bodyPaint,
    );
    bPillar.position.set(sideSign * -0.026, ghHeight * 0.5, -0.455);
    bPillar.castShadow = true;
    upperSide.add(bPillar);

    // Continuous sloped C-pillar (bottom Z=-1.75..-1.40 -> top Z=-1.28..-1.14)
    const cShape = new THREE.Shape();
    cShape.moveTo(-1.75, -0.01);
    cShape.lineTo(-1.40, -0.01);
    cShape.lineTo(-1.14, ghHeight + 0.015);
    cShape.lineTo(-1.29, ghHeight + 0.015);
    cShape.closePath();
    const cGeo = new THREE.ExtrudeGeometry(cShape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    cGeo.rotateY(-Math.PI / 2);
    const cPillar = new THREE.Mesh(cGeo, mats.bodyPaint);
    cPillar.position.set(isLeft ? 0.002 : 0.054, 0, 0);
    cPillar.castShadow = true;
    upperSide.add(cPillar);

    // 3 iconic black C-pillar ventilation louvers parallel to rear slope
    for (let v = 0; v < 3; v++) {
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.095, 0.018),
        mats.matteBlackPlastic,
      );
      slot.position.set(
        sideSign * 0.006,
        0.24 + v * 0.10,
        -1.45 + v * 0.068,
      );
      slot.rotation.x = 0.58;
      upperSide.add(slot);
    }

    // Upper roof side header rail connecting A-pillar -> B-pillar -> C-pillar
    const headerRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.056, 1.62),
      mats.bodyPaint,
    );
    headerRail.position.set(sideSign * -0.026, ghHeight - 0.015, -0.49);
    headerRail.castShadow = true;
    upperSide.add(headerRail);

    // Chrome drip rail along the roof edge
    const dripRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.014, 1.66),
      mats.chrome,
    );
    dripRail.position.set(sideSign * 0.008, ghHeight - 0.008, -0.49);
    upperSide.add(dripRail);

    // Trapezoidal Rear Quarter Window Glass + Rubber/Chrome Seal (zero gaps!)
    const qGlassShape = new THREE.Shape();
    qGlassShape.moveTo(-1.42, 0.015);
    qGlassShape.lineTo(-0.47, 0.015);
    qGlassShape.lineTo(-0.47, ghHeight - 0.025);
    qGlassShape.lineTo(-1.16, ghHeight - 0.025);
    qGlassShape.closePath();

    const qGlassGeo = new THREE.ExtrudeGeometry(qGlassShape, {
      depth: 0.01,
      bevelEnabled: false,
    });
    qGlassGeo.rotateY(-Math.PI / 2);
    const qGlass = new THREE.Mesh(qGlassGeo, mats.glass);
    qGlass.position.set(sideSign * -0.018, 0, 0);
    qGlass.renderOrder = 5;
    upperSide.add(qGlass);

    // Flush black rubber seal + chrome insert around trapezoidal rear quarter window
    const qSeal = createQuadSealFrame(
      [sideSign * -0.018, 0.018, -1.41],
      [sideSign * -0.018, 0.018, -0.47],
      [sideSign * -0.018, ghHeight - 0.028, -0.47],
      [sideSign * -0.018, ghHeight - 0.028, -1.16],
      0.017,
      mats.rubberTrim,
    );
    upperSide.add(qSeal);

    const qChrome = createQuadSealFrame(
      [sideSign * -0.012, 0.022, -1.39],
      [sideSign * -0.012, 0.022, -0.48],
      [sideSign * -0.012, ghHeight - 0.032, -0.48],
      [sideSign * -0.012, ghHeight - 0.032, -1.155],
      0.007,
      mats.chrome,
    );
    upperSide.add(qChrome);

    panelGroup.add(upperSide);
    return panelGroup;
  };

  bodyShellGroup.add(makeQuarterSide(true));
  bodyShellGroup.add(makeQuarterSide(false));

  // Fuel filler door on right rear quarter (-X)
  const fuelBorder = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.145, 0.165),
    mats.chassisSteel,
  );
  fuelBorder.position.set(-halfW - 0.002, 0.72, -0.72);
  bodyShellGroup.add(fuelBorder);

  const fuelDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.136, 0.156),
    mats.bodyPaint,
  );
  fuelDoor.position.set(-halfW - 0.006, 0.72, -0.72);
  bodyShellGroup.add(fuelDoor);

  // =========================================================================
  // 2. ROOF PANEL, HEADLINER, COWL & WATER-TIGHT TRAPEZOIDAL WINDSHIELD
  // =========================================================================
  // Gently crowned roof spanning X: -roofW..+roofW, Z: -1.30..+0.29
  const roofCurveShape = new THREE.Shape();
  roofCurveShape.moveTo(-1.31, 0.0);
  roofCurveShape.lineTo(0.30, 0.0);
  roofCurveShape.quadraticCurveTo(0.24, 0.048, -0.45, 0.052);
  roofCurveShape.quadraticCurveTo(-1.18, 0.048, -1.31, 0.0);
  roofCurveShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofCurveShape, {
    depth: roofW * 2 - 0.02,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  roofGeo.rotateY(-Math.PI / 2);
  const roofPanel = new THREE.Mesh(roofGeo, mats.bodyPaint);
  roofPanel.position.set(roofW - 0.01, roofY - 0.02, 0);
  roofPanel.castShadow = true;
  roofPanel.receiveShadow = true;
  bodyShellGroup.add(roofPanel);

  // Interior roof headliner (recessed cleanly inside roof shell behind windshield header)
  const headliner = new THREE.Mesh(
    new THREE.BoxGeometry(roofW * 1.88, 0.022, 1.44),
    mats.interiorHeadliner,
  );
  headliner.position.set(0, roofY - 0.036, -0.52);
  bodyShellGroup.add(headliner);

  // Cowl panel bridging hood rear edge and windshield bottom seamlessly
  const cowlPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.58, 0.075, 0.16),
    mats.bodyPaint,
  );
  cowlPanel.position.set(0, 0.96, 0.67);
  cowlPanel.castShadow = true;
  bodyShellGroup.add(cowlPanel);

  // Watertight Trapezoidal Windshield Glass + Rubber Gasket + Chrome Surround (nested cleanly inside A-pillars)
  const wsBL: [number, number, number] = [-beltW + 0.042, 0.975, 0.625];
  const wsBR: [number, number, number] = [beltW - 0.042, 0.975, 0.625];
  const wsTR: [number, number, number] = [roofW - 0.032, roofY - 0.018, 0.288];
  const wsTL: [number, number, number] = [-roofW + 0.032, roofY - 0.018, 0.288];

  const wsGlass = createQuadPanel(wsBL, wsBR, wsTR, wsTL, 0.012, mats.glass);
  wsGlass.renderOrder = 5;
  bodyShellGroup.add(wsGlass);

  const wsRubberSeal = createQuadSealFrame(wsBL, wsBR, wsTR, wsTL, 0.014, mats.rubberTrim);
  bodyShellGroup.add(wsRubberSeal);

  const wsChromeSeal = createQuadSealFrame(
    [-beltW + 0.052, 0.985, 0.622],
    [beltW - 0.052, 0.985, 0.622],
    [roofW - 0.042, roofY - 0.024, 0.292],
    [-roofW + 0.042, roofY - 0.024, 0.292],
    0.006,
    mats.chrome,
  );
  bodyShellGroup.add(wsChromeSeal);

  // Twin windshield wipers resting on windshield base
  for (const wx of [-0.30, 0.22]) {
    const wiperPivot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.022, 8),
      mats.matteBlackPlastic,
    );
    wiperPivot.position.set(wx, 0.995, 0.645);
    bodyShellGroup.add(wiperPivot);

    const wiperArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.014, 0.014),
      mats.matteBlackPlastic,
    );
    wiperArm.position.set(wx + 0.16, 1.03, 0.61);
    wiperArm.rotation.z = 0.14;
    wiperArm.rotation.y = -0.1;
    bodyShellGroup.add(wiperArm);
  }

  // =========================================================================
  // 3. FRONT FENDERS TOP, RED-FRAMED NOSE CORNERS, EYEBROW LAMPS & REAR VALENCE
  // =========================================================================
  for (const side of [-1, 1]) {
    // Sloped front fender upper shoulder bridging side fender to hood cutout
    const fenderTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.055, 1.18),
      mats.bodyPaint,
    );
    fenderTop.position.set(side * 0.72, 0.938, 1.22);
    fenderTop.rotation.x = 0.052;
    fenderTop.castShadow = true;
    fenderTop.receiveShadow = true;
    bodyShellGroup.add(fenderTop);

    // Red body-painted front corner pillars flanking the black grille (essential Niva detail!)
    const frontCorner = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.36, 0.095),
      mats.bodyPaint,
    );
    frontCorner.position.set(side * 0.755, 0.715, 1.795);
    frontCorner.castShadow = true;
    frontCorner.receiveShadow = true;
    bodyShellGroup.add(frontCorner);

    // Signature fender-top eyebrow turn-signal / position lamp housing (mounted clearly on front brow above headlights)
    const eyebrowBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.185, 0.026, 0.092),
      mats.matteBlackPlastic,
    );
    eyebrowBase.position.set(side * 0.555, 0.946, 1.765);
    eyebrowBase.rotation.x = 0.048;
    eyebrowBase.castShadow = true;
    bodyShellGroup.add(eyebrowBase);

    const amberLens = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.020, 0.026),
      mats.turnSignalAmber,
    );
    amberLens.position.set(side * 0.60, 0.945, 1.805);
    bodyShellGroup.add(amberLens);

    const whiteLens = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.020, 0.026),
      mats.positionLampWhite,
    );
    whiteLens.position.set(side * 0.51, 0.945, 1.805);
    bodyShellGroup.add(whiteLens);
  }

  // Front upper nose header panel bridging above the black grille behind the eyebrow lamps
  const frontUpperHeader = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.052, 0.115),
    mats.bodyPaint,
  );
  frontUpperHeader.position.set(0, 0.908, 1.765);
  frontUpperHeader.rotation.x = 0.052;
  frontUpperHeader.castShadow = true;
  frontUpperHeader.receiveShadow = true;
  bodyShellGroup.add(frontUpperHeader);

  // Front lower body-colored valence apron below grille
  const frontValence = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.135, 0.09),
    mats.bodyPaint,
  );
  frontValence.position.set(0, 0.495, 1.79);
  frontValence.castShadow = true;
  bodyShellGroup.add(frontValence);

  // Rear lower valence & flush tailgate frame corners (frames the rear hatch with zero gaps)
  const rearLowerPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.58, 0.18, 0.065),
    mats.bodyPaint,
  );
  rearLowerPanel.position.set(0, 0.48, -1.745);
  rearLowerPanel.castShadow = true;
  bodyShellGroup.add(rearLowerPanel);

  // Flush outer rear corner panels + GTA-style rubber tailgate opening gasket
  for (const side of [-1, 1]) {
    const rearCorner = new THREE.Mesh(
      new THREE.BoxGeometry(0.165, 0.42, 0.062),
      mats.bodyPaint,
    );
    rearCorner.position.set(side * 0.725, 0.755, -1.742);
    rearCorner.castShadow = true;
    bodyShellGroup.add(rearCorner);
  }

  const rearOpeningSeal = createQuadSealFrame(
    [-0.64, 0.56, -1.725],
    [0.64, 0.56, -1.725],
    [0.63, roofY - 0.03, -1.295],
    [-0.63, roofY - 0.03, -1.295],
    0.018,
    mats.rubberTrim,
  );
  bodyShellGroup.add(rearOpeningSeal);

  // Rear horizontal multi-chamber taillights (nested cleanly into the rear valence/corners)
  for (const side of [-1, 1]) {
    const tlHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.095, 0.042),
      mats.matteBlackPlastic,
    );
    tlHousing.position.set(side * 0.54, 0.59, -1.795);
    bodyShellGroup.add(tlHousing);

    const tlFrame = createWindowFrame(0.35, 0.088, 0.009, 0.015, mats.chrome);
    tlFrame.position.set(side * 0.54, 0.59, -1.812);
    bodyShellGroup.add(tlFrame);

    const tlAmber = new THREE.Mesh(
      new THREE.BoxGeometry(0.105, 0.068, 0.018),
      mats.taillightAmber,
    );
    tlAmber.position.set(side * 0.645, 0.59, -1.815);
    bodyShellGroup.add(tlAmber);

    const tlRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.135, 0.068, 0.018),
      mats.taillightRed,
    );
    tlRed.position.set(side * 0.52, 0.59, -1.815);
    bodyShellGroup.add(tlRed);

    const tlRev = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.068, 0.018),
      mats.taillightReverse,
    );
    tlRev.position.set(side * 0.405, 0.59, -1.815);
    bodyShellGroup.add(tlRev);
  }

  // =========================================================================
  // 4. FRONT GRILLE, ROUND HEADLIGHTS & LADA SHIELD EMBLEM (Raked slightly back)
  // =========================================================================
  const grilleGroup = new THREE.Group();
  const grilleInner = new THREE.Group();
  grilleInner.position.set(0, 0.725, 1.80);
  grilleInner.rotation.x = -0.06; // subtle authentic Niva nose rake
  grilleGroup.add(grilleInner);

  const grilleBacking = new THREE.Mesh(
    new THREE.BoxGeometry(1.40, 0.32, 0.055),
    mats.matteBlackPlastic,
  );
  grilleBacking.castShadow = true;
  grilleInner.add(grilleBacking);

  // 8 horizontal slats across center radiator opening
  for (let s = 0; s < 8; s++) {
    const slat = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.013, 0.028),
      mats.matteBlackPlastic,
    );
    slat.position.set(0, -0.115 + s * 0.033, 0.028);
    grilleInner.add(slat);
  }

  // Centered classic crimson/silver LADA shield emblem
  const emblemBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.086, 0.108, 0.02),
    mats.chrome,
  );
  emblemBase.position.set(0, 0.005, 0.036);
  grilleInner.add(emblemBase);

  const emblemFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.078, 0.10),
    mats.emblemMat,
  );
  emblemFace.position.set(0, 0.005, 0.048);
  grilleInner.add(emblemFace);

  // Twin circular recessed headlights
  for (const side of [-1, 1]) {
    const hx = side * 0.535;
    const hy = 0.005;

    const bucket = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.26, 0.045),
      mats.matteBlackPlastic,
    );
    bucket.position.set(hx, hy, 0.014);
    grilleInner.add(bucket);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.108, 0.014, 12, 32),
      mats.chrome,
    );
    ring.position.set(hx, hy, 0.042);
    grilleInner.add(ring);

    const reflector = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.046, 0.052, 24, 1, true),
      mats.headlightReflector,
    );
    reflector.rotation.x = Math.PI / 2;
    reflector.position.set(hx, hy, 0.02);
    grilleInner.add(reflector);

    const reflectorBack = new THREE.Mesh(
      new THREE.CircleGeometry(0.05, 20),
      mats.headlightReflector,
    );
    reflectorBack.position.set(hx, hy, -0.004);
    grilleInner.add(reflectorBack);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 14, 12),
      mats.headlightBulb,
    );
    bulb.position.set(hx, hy, 0.018);
    grilleInner.add(bulb);

    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.32),
      mats.headlightGlass,
    );
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1, 0.35, 1);
    lens.position.set(hx, hy, 0.030);
    lens.renderOrder = 6;
    grilleInner.add(lens);
  }

  // =========================================================================
  // 5. ROUNDED LARGE BLACK FRONT & REAR BUMPERS
  // =========================================================================
  const frontBumperGroup = buildRoundedBlackBumper(true, mats);
  const rearBumperGroup = buildRoundedBlackBumper(false, mats);

  // =========================================================================
  // 6. FORWARD-HINGED CLAMSHELL HOOD (Sloped flush with fenders, meets nose header)
  // =========================================================================
  const hoodBasePos: [number, number, number] = [0, 0.912, 1.715];
  const hoodPivot = new THREE.Group();
  hoodPivot.userData.basePos = hoodBasePos;
  hoodPivot.position.set(...hoodBasePos);

  const hoodSlopedGroup = new THREE.Group();
  hoodSlopedGroup.rotation.x = 0.052; // tilts rear of hood up to Y=0.968 at cowl Z=0.64
  hoodPivot.add(hoodSlopedGroup);

  const hoodPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.26, 0.042, 1.07),
    mats.bodyPaint,
  );
  hoodPanel.position.set(0, 0.022, -0.535);
  hoodPanel.castShadow = true;
  hoodPanel.receiveShadow = true;
  hoodSlopedGroup.add(hoodPanel);

  // Under-hood black sound-deadening insulation pad (visible when hood opens!)
  const hoodInsulator = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.012, 0.96),
    mats.interiorCarpet,
  );
  hoodInsulator.position.set(0, -0.002, -0.53);
  hoodSlopedGroup.add(hoodInsulator);

  // Center Niva power bulge
  const hoodBulge = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.018, 0.98),
    mats.bodyPaint,
  );
  hoodBulge.position.set(0, 0.045, -0.52);
  hoodSlopedGroup.add(hoodBulge);

  // Smooth rounded front lip nose wrapping cleanly above nose header
  const hoodNoseGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.26, 18);
  hoodNoseGeo.rotateZ(Math.PI / 2);
  const hoodNose = new THREE.Mesh(hoodNoseGeo, mats.bodyPaint);
  hoodNose.position.set(0, 0.016, 0.002);
  hoodSlopedGroup.add(hoodNose);

  // Black hood air intake grille louvers near windshield
  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.01, 0.022),
      mats.matteBlackPlastic,
    );
    louver.position.set(0, 0.052, -0.89 - i * 0.032);
    hoodSlopedGroup.add(louver);
  }

  // =========================================================================
  // 7. SEAMLESS TOP-HINGED REAR HATCHBACK TAILGATE ("багажник як на фото")
  // =========================================================================
  const tailgateBasePos: [number, number, number] = [0, roofY - 0.015, -1.29];
  const tailgatePivot = new THREE.Group();
  tailgatePivot.userData.basePos = tailgateBasePos;
  tailgatePivot.position.set(...tailgateBasePos);

  // All local coordinates are relative to hinge at (0, 1.585, -1.29)
  // Upper sloped window hatch goes from local (0, 0) down to (0, -0.615, -0.45)
  const hTopY = 0.0;
  const hTopZ = 0.0;
  const hBotY = beltY - tailgateBasePos[1] + 0.01; // ~-0.615
  const hBotZ = -1.745 - tailgateBasePos[2]; // ~-0.455

  // Outer painted left & right trapezoidal hatch frame pillars
  for (const side of [-1, 1]) {
    const pillar = createQuadPanel(
      [side * 0.59, hBotY, hBotZ],
      [side * 0.655, hBotY, hBotZ],
      [side * 0.655, hTopY, hTopZ],
      [side * 0.59, hTopY, hTopZ],
      0.045,
      mats.bodyPaint,
    );
    pillar.castShadow = true;
    tailgatePivot.add(pillar);
  }

  // Top & bottom painted hatch crossbars
  const hTopBar = createQuadPanel(
    [-0.65, hTopY - 0.055, hTopZ - 0.04],
    [0.65, hTopY - 0.055, hTopZ - 0.04],
    [0.65, hTopY, hTopZ],
    [-0.65, hTopY, hTopZ],
    0.045,
    mats.bodyPaint,
  );
  tailgatePivot.add(hTopBar);

  const hMidBar = createQuadPanel(
    [-0.65, hBotY - 0.02, hBotZ - 0.015],
    [0.65, hBotY - 0.02, hBotZ - 0.015],
    [0.65, hBotY + 0.055, hBotZ + 0.04],
    [-0.65, hBotY + 0.055, hBotZ + 0.04],
    0.045,
    mats.bodyPaint,
  );
  tailgatePivot.add(hMidBar);

  // Flush trapezoidal rear hatch glass + black rubber seal + chrome insert
  const hgBL: [number, number, number] = [-0.595, hBotY + 0.05, hBotZ + 0.036];
  const hgBR: [number, number, number] = [0.595, hBotY + 0.05, hBotZ + 0.036];
  const hgTR: [number, number, number] = [0.585, hTopY - 0.05, hTopZ - 0.036];
  const hgTL: [number, number, number] = [-0.585, hTopY - 0.05, hTopZ - 0.036];

  const tgGlass = createQuadPanel(hgBL, hgBR, hgTR, hgTL, 0.012, mats.glass);
  tgGlass.renderOrder = 5;
  tailgatePivot.add(tgGlass);

  const tgRubber = createQuadSealFrame(hgBL, hgBR, hgTR, hgTL, 0.019, mats.rubberTrim);
  tailgatePivot.add(tgRubber);

  const tgChrome = createQuadSealFrame(
    [-0.578, hBotY + 0.062, hBotZ + 0.045],
    [0.578, hBotY + 0.062, hBotZ + 0.045],
    [0.568, hTopY - 0.062, hTopZ - 0.045],
    [-0.568, hTopY - 0.062, hTopZ - 0.045],
    0.007,
    mats.chrome,
  );
  tailgatePivot.add(tgChrome);

  // Lower vertical tailgate metal panel (flush between left & right rear corners, down to Y=0.56)
  const tgLower = new THREE.Mesh(
    new THREE.BoxGeometry(1.28, 0.42, 0.052),
    mats.bodyPaint,
  );
  tgLower.position.set(0, hBotY - 0.21, hBotZ - 0.018);
  tgLower.castShadow = true;
  tgLower.receiveShadow = true;
  tailgatePivot.add(tgLower);

  // Inner tailgate trim card (so inside looks finished when opened!)
  const tgInnerTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.20, 0.36, 0.02),
    mats.interiorDash,
  );
  tgInnerTrim.position.set(0, hBotY - 0.20, hBotZ + 0.012);
  tailgatePivot.add(tgInnerTrim);

  // Rear wiper, chrome hatch handle, and LADA 1600 badge
  const rearWiper = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.014, 0.014),
    mats.matteBlackPlastic,
  );
  rearWiper.position.set(0.08, hBotY + 0.14, hBotZ + 0.09);
  rearWiper.rotation.z = 0.14;
  tailgatePivot.add(rearWiper);

  const tgHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.032, 0.028),
    mats.chrome,
  );
  tgHandle.position.set(0, hBotY - 0.34, hBotZ - 0.045);
  tailgatePivot.add(tgHandle);

  const tgBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.046),
    mats.rearBadgeMat,
  );
  tgBadge.rotation.y = Math.PI;
  tgBadge.position.set(-0.36, hBotY - 0.22, hBotZ - 0.046);
  tailgatePivot.add(tgBadge);

  // =========================================================================
  // 8. ARTICULATED FRONT DOORS (Zero-gap upper window frame matching A/B pillars)
  // =========================================================================
  const doorLeftBasePos: [number, number, number] = [beltW, beltY, 0.62];
  const doorRightBasePos: [number, number, number] = [-beltW, beltY, 0.62];

  const buildDoor = (isLeft: boolean): THREE.Group => {
    const sideSign = isLeft ? 1 : -1;
    const pivot = new THREE.Group();
    const basePos = isLeft ? doorLeftBasePos : doorRightBasePos;
    pivot.userData.basePos = basePos;
    pivot.position.set(...basePos);

    // Lower door outer skin (flush with front fender & rear quarter at +-halfW)
    const doorLower = new THREE.Mesh(
      new THREE.BoxGeometry(0.062, 0.56, 1.07),
      mats.bodyPaint,
    );
    doorLower.position.set(sideSign * -0.011, -0.285, -0.535);
    doorLower.castShadow = true;
    doorLower.receiveShadow = true;
    pivot.add(doorLower);

    // Door horizontal beltline crease
    const doorCrease = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.02, 1.05),
      mats.bodyPaint,
    );
    doorCrease.position.set(sideSign * 0.026, -0.07, -0.535);
    pivot.add(doorCrease);

    // Interior door trim panel + armrest + window crank
    const doorCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.48, 0.98),
      mats.interiorDash,
    );
    doorCard.position.set(sideSign * -0.048, -0.285, -0.535);
    pivot.add(doorCard);

    const armrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.038, 0.30),
      mats.matteBlackPlastic,
    );
    armrest.position.set(sideSign * -0.072, -0.24, -0.56);
    pivot.add(armrest);

    // Exterior chrome pull door handle + push-button lock
    const handleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.032, 0.16),
      mats.chrome,
    );
    handleBar.position.set(sideSign * 0.028, -0.10, -0.92);
    pivot.add(handleBar);

    const handleBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.018, 0.03),
      mats.matteBlackPlastic,
    );
    handleBtn.position.set(sideSign * 0.028, -0.10, -0.975);
    pivot.add(handleBtn);

    // Upper window frame tilted at exact greenhouse tumblehome angle & X-plane (-0.026)
    const ghH = Math.hypot(beltW - roofW, roofY - beltY);
    const upperX = sideSign * -0.026;
    const upper = new THREE.Group();
    upper.rotation.z = sideSign * tumbleAngle;

    // Rear vertical edge of door frame (sits flush against B-pillar)
    const uRear = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, ghH, 0.044),
      mats.bodyPaint,
    );
    uRear.position.set(upperX, ghH * 0.5, -1.045);
    upper.add(uRear);

    // Top horizontal door frame (sits flush under headerRail)
    const uTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.038, 0.74),
      mats.bodyPaint,
    );
    uTop.position.set(upperX, ghH - 0.022, -0.71);
    upper.add(uTop);

    // Sloped front A-pillar edge of door window (tucked cleanly inside A-pillar without double-bar)
    const aSlope = -Math.atan2(0.36, ghH);
    const aLen = Math.hypot(0.36, ghH);
    const uFront = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, aLen, 0.034),
      mats.bodyPaint,
    );
    uFront.position.set(upperX, ghH * 0.5, -0.205);
    uFront.rotation.x = aSlope;
    upper.add(uFront);

    // Signature vertical chrome divider bar separating triangular vent glass & main glass
    const ventDivider = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, ghH - 0.02, 0.022),
      mats.chrome,
    );
    ventDivider.position.set(upperX, ghH * 0.5, -0.365);
    upper.add(ventDivider);

    // Door window sill rubber + chrome beltline strip
    const sillRubber = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.024, 1.04),
      mats.rubberTrim,
    );
    sillRubber.position.set(upperX, 0.008, -0.53);
    upper.add(sillRubber);

    const sillChrome = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.012, 1.02),
      mats.chrome,
    );
    sillChrome.position.set(upperX, 0.018, -0.53);
    upper.add(sillChrome);

    // Door main window glass (fills exact rectangle between ventDivider and uRear)
    const mainGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, ghH - 0.045, 0.675),
      mats.glass,
    );
    mainGlass.position.set(upperX, ghH * 0.5 - 0.005, -0.70);
    mainGlass.renderOrder = 5;
    upper.add(mainGlass);

    // Triangular front vent quarter-glass (fills exact triangle from Z=-0.365 to sloped uFront)
    const ventShape = new THREE.Shape();
    ventShape.moveTo(-0.365, 0.015);
    ventShape.lineTo(-0.025, 0.015);
    ventShape.lineTo(-0.365, ghH - 0.03);
    ventShape.closePath();
    const ventGeo = new THREE.ExtrudeGeometry(ventShape, {
      depth: 0.01,
      bevelEnabled: false,
    });
    ventGeo.rotateY(-Math.PI / 2);
    const ventGlass = new THREE.Mesh(ventGeo, mats.glass);
    ventGlass.position.set(upperX + 0.005, 0, 0);
    ventGlass.renderOrder = 5;
    upper.add(ventGlass);

    pivot.add(upper);

    // Classic black rectangular exterior side mirror
    const mirrorStalk = new THREE.Mesh(
      new THREE.BoxGeometry(0.082, 0.016, 0.022),
      mats.matteBlackPlastic,
    );
    mirrorStalk.position.set(sideSign * 0.042, 0.025, -0.30);
    mirrorStalk.rotation.z = sideSign * 0.22;
    pivot.add(mirrorStalk);

    const mirrorHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.112, 0.076, 0.046),
      mats.matteBlackPlastic,
    );
    mirrorHousing.position.set(sideSign * 0.11, 0.048, -0.315);
    mirrorHousing.rotation.y = sideSign * -0.16;
    mirrorHousing.castShadow = true;
    pivot.add(mirrorHousing);

    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.095, 0.06),
      mats.chrome,
    );
    mirrorGlass.rotation.y = Math.PI + sideSign * -0.16;
    mirrorGlass.position.set(sideSign * 0.106, 0.048, -0.339);
    pivot.add(mirrorGlass);

    return pivot;
  };

  const doorLeftPivot = buildDoor(true);
  const doorRightPivot = buildDoor(false);

  // =========================================================================
  // 9. GTA-STYLE SEALED INTERIOR CABIN & REAR CARGO BAY TUB
  // =========================================================================
  const interiorGroup = new THREE.Group();

  // Stepped floor carpet: wide across cabin footwell, narrowed to ±0.55m between rear wheelhouses!
  const cabinCarpet = new THREE.Mesh(
    new THREE.BoxGeometry(1.44, 0.032, 1.18),
    mats.interiorCarpet,
  );
  cabinCarpet.position.set(0, 0.34, 0.07);
  interiorGroup.add(cabinCarpet);

  const cargoCarpet = new THREE.Mesh(
    new THREE.BoxGeometry(1.10, 0.032, 1.20),
    mats.interiorCarpet,
  );
  cargoCarpet.position.set(0, 0.34, -1.11);
  interiorGroup.add(cargoCarpet);

  // Inner rear cargo bay wheelhouse humps + upper shelf trim panels (all strictly clear of ±0.575m wheel wells!)
  for (const side of [-1, 1]) {
    const cargoUpperTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.14, 1.24),
      mats.interiorDash,
    );
    cargoUpperTrim.position.set(side * 0.72, 0.89, -1.11);
    interiorGroup.add(cargoUpperTrim);

    const cargoRearTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.50, 0.18),
      mats.interiorDash,
    );
    cargoRearTrim.position.set(side * 0.66, 0.62, -1.64);
    interiorGroup.add(cargoRearTrim);

    const wheelHump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.075, 20, 1, false, 0, Math.PI),
      mats.interiorCarpet,
    );
    wheelHump.rotation.z = Math.PI / 2;
    wheelHump.position.set(side * 0.535, 0.34, rearAxleZ);
    interiorGroup.add(wheelHump);
  }

  // Rear trunk sill threshold (painted body inner trim at rear hatch lip)
  const trunkThreshold = new THREE.Mesh(
    new THREE.BoxGeometry(1.34, 0.18, 0.08),
    mats.bodyPaintMatteInner,
  );
  trunkThreshold.position.set(0, 0.44, -1.70);
  interiorGroup.add(trunkThreshold);

  // Central transmission tunnel
  const tunnel = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.15, 1.45),
    mats.interiorCarpet,
  );
  tunnel.position.set(0, 0.41, -0.10);
  interiorGroup.add(tunnel);

  // 3 signature Lada Niva levers (5-speed shifter + Hi/Lo + Diff Lock)
  const addLever = (x: number, z: number, h: number, tiltX: number) => {
    const boot = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.07, 10),
      mats.rubberTrim,
    );
    boot.position.set(x, 0.50, z);
    interiorGroup.add(boot);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.009, h, 8),
      mats.chrome,
    );
    shaft.position.set(x, 0.50 + h * 0.45, z - Math.sin(tiltX) * h * 0.45);
    shaft.rotation.x = tiltX;
    interiorGroup.add(shaft);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 12, 10),
      mats.matteBlackPlastic,
    );
    knob.position.set(x, 0.50 + h * 0.9, z - Math.sin(tiltX) * h * 0.9);
    interiorGroup.add(knob);
  };
  addLever(0, 0.25, 0.30, -0.25);
  addLever(-0.045, 0.08, 0.22, -0.15);
  addLever(0.045, 0.06, 0.20, -0.15);

  // Classic VAZ-2121 padded dashboard & lower footwell kick panels
  const dashBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.24, 0.36),
    mats.interiorDash,
  );
  dashBody.position.set(0, 0.86, 0.48);
  interiorGroup.add(dashBody);

  const clusterBinnacle = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.14, 0.12),
    mats.matteBlackPlastic,
  );
  clusterBinnacle.position.set(0.35, 0.92, 0.38);
  interiorGroup.add(clusterBinnacle);

  const clusterFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.115),
    mats.dashClusterMat,
  );
  clusterFace.rotation.y = Math.PI;
  clusterFace.position.set(0.35, 0.92, 0.318);
  interiorGroup.add(clusterFace);

  // Classic 2-spoke steering wheel
  const steerCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.032, 0.32, 10),
    mats.matteBlackPlastic,
  );
  steerCol.rotation.x = 1.12;
  steerCol.position.set(0.35, 0.89, 0.27);
  interiorGroup.add(steerCol);

  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.015, 10, 28),
    mats.matteBlackPlastic,
  );
  wheelRim.position.set(0.35, 0.95, 0.14);
  wheelRim.rotation.x = -0.45;
  interiorGroup.add(wheelRim);

  const wheelSpoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.025, 0.015),
    mats.matteBlackPlastic,
  );
  wheelSpoke.position.set(0.35, 0.95, 0.14);
  wheelSpoke.rotation.x = -0.45;
  interiorGroup.add(wheelSpoke);

  const wheelHub = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.055, 0.035),
    mats.matteBlackPlastic,
  );
  wheelHub.position.set(0.35, 0.95, 0.14);
  wheelHub.rotation.x = -0.45;
  interiorGroup.add(wheelHub);

  // Interior rearview mirror & sun visors
  const intMirrorStalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8),
    mats.matteBlackPlastic,
  );
  intMirrorStalk.position.set(0, 1.48, 0.32);
  interiorGroup.add(intMirrorStalk);

  const intMirrorBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.048, 0.022),
    mats.matteBlackPlastic,
  );
  intMirrorBody.position.set(0, 1.44, 0.31);
  interiorGroup.add(intMirrorBody);

  // Front Bucket Seats & Rear Folding Bench Seat
  const buildSeat = (xPos: number) => {
    const sGroup = new THREE.Group();
    sGroup.position.set(xPos, 0.40, -0.18);

    const cushion = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.12, 0.48),
      mats.seatMaterial,
    );
    cushion.position.set(0, 0.06, 0.04);
    cushion.rotation.x = -0.06;
    sGroup.add(cushion);

    const backrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.56, 0.12),
      mats.seatMaterial,
    );
    backrest.position.set(0, 0.36, -0.18);
    backrest.rotation.x = -0.16;
    sGroup.add(backrest);

    const headrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.09),
      mats.seatMaterial,
    );
    headrest.position.set(0, 0.72, -0.25);
    sGroup.add(headrest);

    return sGroup;
  };
  interiorGroup.add(buildSeat(0.35));
  interiorGroup.add(buildSeat(-0.35));

  const rearCushion = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.14, 0.46),
    mats.seatMaterial,
  );
  rearCushion.position.set(0, 0.46, -0.92);
  interiorGroup.add(rearCushion);

  const rearBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.50, 0.13),
    mats.seatMaterial,
  );
  rearBack.position.set(0, 0.72, -1.12);
  rearBack.rotation.x = -0.16;
  interiorGroup.add(rearBack);

  // =========================================================================
  // 10. HIGHLY DETAILED ENGINE BAY ("під капот постав мотор якісно пророблений")
  // =========================================================================
  const engineGroup = new THREE.Group();

  // Sealed inner engine bay tub: firewall, left/right inner fender aprons, strut towers & front core support
  const firewall = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.62, 0.045),
    mats.bodyPaintMatteInner,
  );
  firewall.position.set(0, 0.66, 0.64);
  engineGroup.add(firewall);

  const coreSupport = new THREE.Mesh(
    new THREE.BoxGeometry(1.40, 0.34, 0.045),
    mats.bodyPaintMatteInner,
  );
  coreSupport.position.set(0, 0.72, 1.72);
  engineGroup.add(coreSupport);

  for (const side of [-1, 1]) {
    const innerApron = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.50, 1.08),
      mats.bodyPaintMatteInner,
    );
    innerApron.position.set(side * 0.63, 0.68, 1.18);
    engineGroup.add(innerApron);

    // Front suspension shock/strut towers with 3 top nuts
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.125, 0.32, 16),
      mats.bodyPaintMatteInner,
    );
    tower.position.set(side * 0.50, 0.68, frontAxleZ);
    engineGroup.add(tower);

    const towerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.025, 12),
      mats.rubberTrim,
    );
    towerCap.position.set(side * 0.50, 0.845, frontAxleZ);
    engineGroup.add(towerCap);
  }

  // Inline-4 1.7L Engine Block + Oil Pan + Cylinder Head + Ribbed Valve Cover
  const oilPan = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.14, 0.52),
    mats.chassisSteel,
  );
  oilPan.position.set(0, 0.44, 1.16);
  engineGroup.add(oilPan);

  const block = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.24, 0.54),
    mats.engineBlock,
  );
  block.position.set(0, 0.62, 1.16);
  engineGroup.add(block);

  const cylHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.11, 0.52),
    mats.brushedAluminum,
  );
  cylHead.position.set(0, 0.785, 1.16);
  engineGroup.add(cylHead);

  const valveCover = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.072, 0.48),
    mats.brushedAluminum,
  );
  valveCover.position.set(0, 0.87, 1.16);
  engineGroup.add(valveCover);

  // Valve cover cooling ribs & oil filler cap
  for (let r = 0; r < 5; r++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.186, 0.008, 0.014),
      mats.chrome,
    );
    rib.position.set(0, 0.908, 0.98 + r * 0.085);
    engineGroup.add(rib);
  }

  const oilCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.022, 14),
    mats.matteBlackPlastic,
  );
  oilCap.position.set(0, 0.916, 1.33);
  engineGroup.add(oilCap);

  // Iconic Round Blue VAZ Air Cleaner Housing + Wingnut + Warm-air Intake Snorkel
  const airFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.162, 0.162, 0.072, 26),
    mats.engineBlueFilter,
  );
  airFilter.position.set(0.09, 0.942, 1.18);
  engineGroup.add(airFilter);

  const airWingnut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.018, 8),
    mats.chrome,
  );
  airWingnut.position.set(0.09, 0.984, 1.18);
  engineGroup.add(airWingnut);

  const snorkelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.94, 1.24),
    new THREE.Vector3(0.32, 0.92, 1.32),
    new THREE.Vector3(0.30, 0.82, 1.48),
  ]);
  const snorkelTube = new THREE.Mesh(
    new THREE.TubeGeometry(snorkelCurve, 14, 0.024, 10, false),
    mats.matteBlackPlastic,
  );
  engineGroup.add(snorkelTube);

  // 4-Branch Tubular Exhaust Manifold (-X side) + 4-Runner Intake Manifold (+X side)
  for (let c = 0; c < 4; c++) {
    const cz = 1.00 + c * 0.11;
    const exCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.12, 0.77, cz),
      new THREE.Vector3(-0.22, 0.75, cz),
      new THREE.Vector3(-0.24, 0.62, 1.16),
    ]);
    const exRunner = new THREE.Mesh(
      new THREE.TubeGeometry(exCurve, 12, 0.017, 8, false),
      mats.exhaustManifoldIron,
    );
    engineGroup.add(exRunner);

    const inCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.12, 0.79, cz),
      new THREE.Vector3(0.20, 0.80, cz),
      new THREE.Vector3(0.18, 0.86, 1.18),
    ]);
    const inRunner = new THREE.Mesh(
      new THREE.TubeGeometry(inCurve, 10, 0.016, 8, false),
      mats.brushedAluminum,
    );
    engineGroup.add(inRunner);
  }

  // Front Accessory Drive: Pulleys, Alternator, V-Belt & 4-Blade Mechanical Cooling Fan
  const pulleyGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.024, 18);
  pulleyGeo.rotateX(Math.PI / 2);

  const crankPulley = new THREE.Mesh(pulleyGeo, mats.chassisSteel);
  crankPulley.position.set(0, 0.56, 1.445);
  engineGroup.add(crankPulley);

  const waterPumpPulley = new THREE.Mesh(pulleyGeo, mats.chassisSteel);
  waterPumpPulley.scale.setScalar(0.85);
  waterPumpPulley.position.set(0, 0.71, 1.445);
  engineGroup.add(waterPumpPulley);

  // Alternator + Copper Winding + Pulley
  const alternator = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.14, 16),
    mats.brushedAluminum,
  );
  alternator.rotation.x = Math.PI / 2;
  alternator.position.set(-0.18, 0.67, 1.36);
  engineGroup.add(alternator);

  const altPulley = new THREE.Mesh(pulleyGeo, mats.chrome);
  altPulley.scale.setScalar(0.55);
  altPulley.position.set(-0.18, 0.67, 1.445);
  engineGroup.add(altPulley);

  // Drive V-Belt looping crank, water pump, and alternator pulleys
  const beltCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.04, 0.55, 1.445),
      new THREE.Vector3(0.035, 0.73, 1.445),
      new THREE.Vector3(-0.20, 0.69, 1.445),
      new THREE.Vector3(-0.17, 0.62, 1.445),
      new THREE.Vector3(-0.04, 0.54, 1.445),
    ],
    true,
  );
  const vBelt = new THREE.Mesh(
    new THREE.TubeGeometry(beltCurve, 28, 0.008, 6, true),
    mats.rubberTrim,
  );
  engineGroup.add(vBelt);

  // 4-Blade Orange Cooling Fan on water pump snout
  const fanHub = new THREE.Group();
  fanHub.position.set(0, 0.71, 1.475);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.14, 0.008),
      mats.fanBladeOrange,
    );
    const ang = (b / 4) * Math.PI * 2 + 0.35;
    blade.position.set(Math.cos(ang) * 0.075, Math.sin(ang) * 0.075, 0);
    blade.rotation.z = ang - Math.PI / 2;
    blade.rotation.y = 0.32;
    fanHub.add(blade);
  }
  engineGroup.add(fanHub);

  // Distributor + 4 Spark Plug Wires (+X side of block)
  const distributor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.024, 0.09, 12),
    mats.copperWire,
  );
  distributor.position.set(0.16, 0.70, 1.28);
  distributor.rotation.z = -0.35;
  engineGroup.add(distributor);

  for (let s = 0; s < 4; s++) {
    const sz = 1.01 + s * 0.105;
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.17, 0.74, 1.28),
      new THREE.Vector3(0.22, 0.84, (1.28 + sz) * 0.5),
      new THREE.Vector3(0.12, 0.82, sz),
    ]);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(wireCurve, 10, 0.0045, 6, false),
      mats.matteBlackPlastic,
    );
    engineGroup.add(wire);
  }

  // Finned Radiator Core + Upper/Lower Coolant Hoses + Expansion Tank
  const radiator = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.35, 0.055),
    mats.radiatorCore,
  );
  radiator.position.set(0, 0.68, 1.62);
  engineGroup.add(radiator);

  const radTopTank = new THREE.Mesh(
    new THREE.BoxGeometry(0.60, 0.045, 0.072),
    mats.matteBlackPlastic,
  );
  radTopTank.position.set(0, 0.865, 1.62);
  engineGroup.add(radTopTank);

  const upperHoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.86, 1.60),
    new THREE.Vector3(-0.14, 0.85, 1.50),
    new THREE.Vector3(0, 0.78, 1.42),
  ]);
  const upperHose = new THREE.Mesh(
    new THREE.TubeGeometry(upperHoseCurve, 14, 0.02, 8, false),
    mats.rubberTrim,
  );
  engineGroup.add(upperHose);

  // 12V Battery with Red/Black Terminals + Hold-down Bracket (-X front corner)
  const battery = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.175, 0.24),
    mats.matteBlackPlastic,
  );
  battery.position.set(-0.42, 0.72, 1.48);
  engineGroup.add(battery);

  const posTerm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.024, 10),
    mats.batteryRed,
  );
  posTerm.position.set(-0.37, 0.818, 1.41);
  engineGroup.add(posTerm);

  const negTerm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.024, 10),
    mats.chrome,
  );
  negTerm.position.set(-0.47, 0.818, 1.41);
  engineGroup.add(negTerm);

  // Vacuum Brake Booster & Master Cylinder on Firewall (+X driver side)
  const brakeBooster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.065, 20),
    mats.matteBlackPlastic,
  );
  brakeBooster.rotation.x = Math.PI / 2;
  brakeBooster.position.set(0.36, 0.78, 0.70);
  engineGroup.add(brakeBooster);

  const masterCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.11, 12),
    mats.brushedAluminum,
  );
  masterCyl.rotation.x = Math.PI / 2;
  masterCyl.position.set(0.36, 0.78, 0.79);
  engineGroup.add(masterCyl);

  const fluidRes = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.068, 0.085),
    mats.positionLampWhite,
  );
  fluidRes.position.set(0.36, 0.84, 0.79);
  engineGroup.add(fluidRes);

  // Washer Fluid Reservoir on +X inner fender
  const washerTank = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.15, 0.17),
    mats.positionLampWhite,
  );
  washerTank.position.set(0.45, 0.72, 1.44);
  engineGroup.add(washerTank);

  return {
    bodyShellGroup,
    hoodPivot,
    tailgatePivot,
    doorLeftPivot,
    doorRightPivot,
    frontBumperGroup,
    rearBumperGroup,
    grilleGroup,
    interiorGroup,
    engineGroup,
  };
}
