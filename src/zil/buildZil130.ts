import * as THREE from 'three';
import { ZIL_SPECS } from '../game/config';
import type { CargoType } from '../game/types';
import type { NivaMaterials } from '../niva/materials';
import { addSideBadgePair, makeCrispBadgeMaterial } from '../vehicles/wheelAndBadgeUtils';
import { buildZil130FromGlb } from './loadZil130Glb';

export interface ZilWheelAssembly {
  steerPivot: THREE.Group;
  spinGroup: THREE.Group;
  isFront: boolean;
}

export interface Zil130Rig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  hoodPivot: THREE.Group;
  doorLeftPivot: THREE.Group;
  doorRightPivot: THREE.Group;
  bedPivot: THREE.Group;
  tailgatePivot: THREE.Group;
  wheels: ZilWheelAssembly[];
  cargoGrainMesh: THREE.Mesh;
  cargoHayGroup: THREE.Group;
  cargoSunflowerGroup: THREE.Group;
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  cabPaintMat: THREE.MeshPhysicalMaterial;
  cabInnerMat: THREE.MeshStandardMaterial;
  setCargo: (cargo: CargoType) => void;
  setLightingState?: (headlightsOn: boolean, blinkOn: boolean) => void;
  dispose?: () => void;
}

function createZilWheel(
  mats: NivaMaterials,
  isFront: boolean,
  isLeft: boolean,
  isDualRear: boolean,
): ZilWheelAssembly {
  const steerPivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  steerPivot.add(spinGroup);

  const R = ZIL_SPECS.wheelRadius; // 0.49
  const W = ZIL_SPECS.tireWidth; // 0.28
  const rimR = ZIL_SPECS.rimRadius; // 0.275
  const outSign = isLeft ? 1 : -1;

  const buildSingleTire = (xOffset: number, flipDishOut: boolean) => {
    const hw = W * 0.46;
    const tPts: THREE.Vector2[] = [
      new THREE.Vector2(rimR - 0.01, -hw * 0.8),
      new THREE.Vector2(rimR + 0.045, -hw),
      new THREE.Vector2(R - 0.046, -hw),
      new THREE.Vector2(R - 0.008, -hw * 0.80),
      new THREE.Vector2(R - 0.001, 0),
      new THREE.Vector2(R - 0.008, hw * 0.80),
      new THREE.Vector2(R - 0.046, hw),
      new THREE.Vector2(rimR + 0.045, hw),
      new THREE.Vector2(rimR - 0.01, hw * 0.8),
    ];
    const tGeo = new THREE.LatheGeometry(tPts, 44);
    tGeo.rotateZ(-Math.PI / 2);
    const tMesh = new THREE.Mesh(tGeo, mats.tireSidewallRubber);
    tMesh.position.x = xOffset;
    tMesh.castShadow = true;
    tMesh.receiveShadow = true;
    spinGroup.add(tMesh);

    const bandGeo = new THREE.CylinderGeometry(R, R, W * 0.76, 44, 1, true);
    bandGeo.rotateZ(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, mats.tireTreadRubber);
    band.position.x = xOffset;
    band.castShadow = true;
    spinGroup.add(band);

    const sign = flipDishOut ? 1 : -1;

    // 1. Stepped heavy steel rim outer barrel + inner lip (LatheGeometry)
    const rPts: THREE.Vector2[] = [
      new THREE.Vector2(rimR - 0.025, -hw * 0.74),
      new THREE.Vector2(rimR + 0.008, -hw * 0.78),
      new THREE.Vector2(rimR + 0.008, hw * 0.78),
      new THREE.Vector2(rimR - 0.012, hw * 0.74),
      new THREE.Vector2(rimR - 0.042, hw * 0.42),
    ];
    const rGeo = new THREE.LatheGeometry(rPts, 36);
    if (!flipDishOut) rGeo.scale(1, -1, 1);
    rGeo.rotateZ(-Math.PI / 2);
    const rMesh = new THREE.Mesh(rGeo, mats.zilRimSilver);
    rMesh.position.x = xOffset;
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    spinGroup.add(rMesh);

    // Iconic ZIL-130 split lock ring & outer bead lip around rim perimeter
    const beadRingGeo = new THREE.TorusGeometry(rimR - 0.004, 0.011, 10, 36);
    beadRingGeo.rotateY(Math.PI / 2);
    const beadRing = new THREE.Mesh(beadRingGeo, mats.zilRimSilver);
    beadRing.position.x = xOffset + sign * hw * 0.70;
    spinGroup.add(beadRing);

    const splitRingGeo = new THREE.TorusGeometry(rimR - 0.028, 0.007, 8, 36);
    splitRingGeo.rotateY(Math.PI / 2);
    const splitRing = new THREE.Mesh(splitRingGeo, mats.exhaustMetal);
    splitRing.position.x = xOffset + sign * hw * 0.54;
    spinGroup.add(splitRing);

    // 2. Stamped Steel Truck Wheel Disc with 6 Prominent Oval Hand-Hole Cutouts!
    const discR = rimR - 0.032; // 0.243
    const discShape = new THREE.Shape();
    discShape.absarc(0, 0, discR, 0, Math.PI * 2, false);

    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      const holePath = new THREE.Path();
      const holeCenterR = 0.168;
      const rx = 0.048;
      const ry = 0.029;
      const segs = 14;
      for (let s = 0; s <= segs; s++) {
        const theta = (s / segs) * Math.PI * 2;
        const lx = Math.cos(theta) * ry;
        const ly = Math.sin(theta) * rx;
        const px = Math.cos(a0) * (holeCenterR + lx) - Math.sin(a0) * ly;
        const py = Math.sin(a0) * (holeCenterR + lx) + Math.cos(a0) * ly;
        if (s === 0) holePath.moveTo(px, py);
        else holePath.lineTo(px, py);
      }
      discShape.holes.push(holePath);
    }

    const discGeo = new THREE.ExtrudeGeometry(discShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 32,
    });
    discGeo.rotateY(flipDishOut ? Math.PI / 2 : -Math.PI / 2);
    const discMesh = new THREE.Mesh(discGeo, mats.zilRimSilver);
    discMesh.position.x = xOffset + sign * hw * 0.26;
    discMesh.castShadow = true;
    discMesh.receiveShadow = true;
    spinGroup.add(discMesh);

    // Matte-black recessed inner brake drum behind the stamped disc for sharp cutout depth contrast
    const drumMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.215, 0.055, 28),
      mats.rubberTrim,
    );
    drumMesh.rotation.z = Math.PI / 2;
    drumMesh.position.x = xOffset - sign * hw * 0.02;
    spinGroup.add(drumMesh);

    // 3. 8 Heavy Steel Lug Studs & Prominent Stepped Central Truck Hub (exact Ref Photo 1!)
    const nutGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.028, 6);
    nutGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const nut = new THREE.Mesh(nutGeo, mats.chassisSteel);
      nut.position.set(xOffset + sign * hw * 0.40, Math.sin(a) * 0.102, Math.cos(a) * 0.102);
      spinGroup.add(nut);
    }

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.078, 0.085, 20),
      mats.matteBlackPlastic,
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.set(xOffset + sign * hw * 0.44, 0, 0);
    spinGroup.add(hub);

    const hubCapTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.060, 0.028, 18),
      mats.zilRimSilver,
    );
    hubCapTip.rotation.z = Math.PI / 2;
    hubCapTip.position.set(xOffset + sign * hw * 0.64, 0, 0);
    spinGroup.add(hubCapTip);
  };

  if (isDualRear) {
    // Dual rear tires (спарка)
    buildSingleTire(outSign * 0.16, isLeft);
    buildSingleTire(-outSign * 0.16, !isLeft);
  } else {
    buildSingleTire(0, isLeft);
  }

  return { steerPivot, spinGroup, isFront };
}

/**
 * Builds the iconic Soviet ZIL-130 agricultural tipper/cargo truck
 * matching Reference Photo 1 (image_668706dc.png):
 * - Turquoise-blue rounded hood & cab + 3 amber roof clearance lights
 * - White rounded front grille mask with 4 horizontal slots, round headlamps & upper amber turn signals
 * - Heavy black channel front bumper with twin curved tow hooks + ЗІЛ-130 plate
 * - Openable doors, alligator hood with V8 engine, and tall green ribbed tipping cargo bed
 */
export function buildZil130(
  mats: NivaMaterials,
  opts?: { cabHex?: string; includeHeadlightSpots?: boolean; variant?: 'tipper' | 'tanker' },
): Zil130Rig {
  return buildZil130FromGlb(mats, opts);
}

// Legacy procedural builder kept for reference (unused)
export function _buildZil130Legacy(
  mats: NivaMaterials,
  opts?: { cabHex?: string; includeHeadlightSpots?: boolean; variant?: 'tipper' | 'tanker' },
): Zil130Rig {
  const isTanker = opts?.variant === 'tanker';
  const cabMats = opts?.cabHex
    ? mats.createZilCabMaterial(opts.cabHex)
    : { cab: mats.zilCabPaint, inner: mats.zilCabInner };
  const useSpots = opts?.includeHeadlightSpots ?? true;

  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const { frontAxleZ, rearAxleZ, frontTrackWidth, rearTrackWidth, wheelRadius } = ZIL_SPECS;

  // =========================================================================
  // 1. LADDER CHASSIS FRAME, AXLES, FUEL TANK & FLAT UNDER-BED MUDGUARDS
  // =========================================================================
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.20, 5.75),
      mats.chassisSteel,
    );
    rail.position.set(side * 0.44, 0.64, -0.08);
    rail.castShadow = true;
    tiltGroup.add(rail);

    // Longitudinal tipper subframe beams supporting raised bed cleanly above rear dual tires
    const subBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.26, 2.76),
      mats.chassisSteel,
    );
    subBeam.position.set(side * 0.44, 0.89, -1.52);
    tiltGroup.add(subBeam);
  }

  // Front beam axle & rear heavy banjo differential
  const frontBeam = new THREE.Mesh(
    new THREE.BoxGeometry(frontTrackWidth - 0.1, 0.08, 0.09),
    mats.chassisSteel,
  );
  frontBeam.position.set(0, wheelRadius, frontAxleZ);
  tiltGroup.add(frontBeam);

  const rearBanjo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, rearTrackWidth - 0.15, 14),
    mats.chassisSteel,
  );
  rearBanjo.rotation.z = Math.PI / 2;
  rearBanjo.position.set(0, wheelRadius, rearAxleZ);
  tiltGroup.add(rearBanjo);

  const rearDiff = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 14, 12),
    mats.chassisSteel,
  );
  rearDiff.position.set(0, wheelRadius, rearAxleZ);
  tiltGroup.add(rearDiff);

  // Side black rectangular fuel tank & metal step under cab
  const fuelTank = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.34, 0.88),
    mats.matteBlackPlastic,
  );
  fuelTank.position.set(0.76, 0.68, -0.05);
  fuelTank.castShadow = true;
  tiltGroup.add(fuelTank);

  for (const side of [-1, 1]) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.035, 0.52),
      mats.chassisSteel,
    );
    step.position.set(side * 0.88, 0.68, 0.68);
    tiltGroup.add(step);

    // Clean flat horizontal truck mudguard deck tucked strictly BELOW the flat cargo bed (no bulging round arches!)
    const flatMudDeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.028, 1.06),
      mats.matteBlackPlastic,
    );
    flatMudDeck.position.set(side * 0.88, 1.005, rearAxleZ);
    flatMudDeck.castShadow = true;
    tiltGroup.add(flatMudDeck);

    // Short angled front/rear splash wings on the flat mudguard shelf
    const frontSplash = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.026, 0.22),
      mats.matteBlackPlastic,
    );
    frontSplash.position.set(side * 0.88, 0.94, rearAxleZ + 0.59);
    frontSplash.rotation.x = 0.68;
    tiltGroup.add(frontSplash);

    const rearSplash = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.026, 0.22),
      mats.matteBlackPlastic,
    );
    rearSplash.position.set(side * 0.88, 0.94, rearAxleZ - 0.59);
    rearSplash.rotation.x = -0.68;
    tiltGroup.add(rearSplash);

    // Rear dual-wheel vertical rubber mudflap anchored solidly to rear splash wing + chassis strut (zero floating!)
    const rFlap = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.66, 0.025),
      mats.rubberTrim,
    );
    rFlap.position.set(side * 0.88, 0.56, rearAxleZ - 0.66);
    rFlap.castShadow = true;
    tiltGroup.add(rFlap);

    const mudStrut = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.04, 0.04),
      mats.chassisSteel,
    );
    mudStrut.position.set(side * 0.66, 0.86, rearAxleZ - 0.64);
    tiltGroup.add(mudStrut);
  }

  // =========================================================================
  // 2. HEAVY BLACK CHANNEL FRONT BUMPER WITH TWIN CURVED TOW HOOKS (Photo 1)
  // =========================================================================
  const frontBumper = new THREE.Group();
  const fbMain = new THREE.Mesh(
    new THREE.BoxGeometry(2.14, 0.19, 0.16),
    mats.bumperMatteBlack,
  );
  fbMain.position.set(0, 0.64, 2.86);
  fbMain.castShadow = true;
  frontBumper.add(fbMain);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.185, 0.22),
      mats.bumperMatteBlack,
    );
    wing.position.set(side * 1.05, 0.64, 2.76);
    wing.rotation.y = side * -0.18;
    frontBumper.add(wing);

    // Iconic twin heavy curved tow hooks sitting on top of the ZIL-130 bumper!
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.46, 0.72, 2.83),
      new THREE.Vector3(side * 0.46, 0.83, 2.86),
      new THREE.Vector3(side * 0.46, 0.81, 2.93),
    ]);
    const hook = new THREE.Mesh(
      new THREE.TubeGeometry(hookCurve, 12, 0.022, 8, false),
      mats.chassisSteel,
    );
    hook.castShadow = true;
    frontBumper.add(hook);
  }

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.13, 0.02),
    mats.zilPlateMat,
  );
  plate.position.set(0, 0.635, 2.945);
  frontBumper.add(plate);
  tiltGroup.add(frontBumper);

  // =========================================================================
  // 3. WHITE FRONT GRILLE MASK + ROUND HEADLAMPS + AMBER TURN SIGNALS (Photo 1)
  // =========================================================================
  const maskGroup = new THREE.Group();
  // Main rounded white fascia
  const maskShape = new THREE.Shape();
  maskShape.moveTo(-0.98, 0.74);
  maskShape.lineTo(0.98, 0.74);
  maskShape.quadraticCurveTo(1.04, 1.32, 0.82, 1.41);
  maskShape.lineTo(-0.82, 1.41);
  maskShape.quadraticCurveTo(-1.04, 1.32, -0.98, 0.74);
  maskShape.closePath();

  const maskGeo = new THREE.ExtrudeGeometry(maskShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  const whiteMask = new THREE.Mesh(maskGeo, mats.zilMaskWhite);
  whiteMask.position.set(0, 0, 2.66);
  whiteMask.castShadow = true;
  whiteMask.receiveShadow = true;
  maskGroup.add(whiteMask);

  // Dark radiator recess + 3 thick horizontal white ZIL grille bars across center
  const radBacking = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.44, 0.04),
    mats.matteBlackPlastic,
  );
  radBacking.position.set(0, 1.07, 2.835);
  maskGroup.add(radBacking);

  for (let b = 0; b < 3; b++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.052, 0.045),
      mats.zilMaskWhite,
    );
    bar.position.set(0, 0.945 + b * 0.125, 2.852);
    bar.castShadow = true;
    maskGroup.add(bar);
  }
  const centerVert = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.42, 0.042),
    mats.zilMaskWhite,
  );
  centerVert.position.set(0, 1.07, 2.852);
  maskGroup.add(centerVert);

  // Twin lower round headlights + upper amber round turn-signal pods
  for (const side of [-1, 1]) {
    const hx = side * 0.76;
    const hy = 0.96;

    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.018, 12, 24),
      mats.matteBlackPlastic,
    );
    bezel.position.set(hx, hy, 2.848);
    maskGroup.add(bezel);

    const chromeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.112, 0.012, 10, 24),
      mats.chrome,
    );
    chromeRing.position.set(hx, hy, 2.856);
    maskGroup.add(chromeRing);

    const refCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.048, 0.05, 20, 1, true),
      mats.zilHeadlightReflector,
    );
    refCone.rotation.x = Math.PI / 2;
    refCone.position.set(hx, hy, 2.835);
    maskGroup.add(refCone);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 10),
      mats.zilHeadlightBulb,
    );
    bulb.position.set(hx, hy, 2.836);
    maskGroup.add(bulb);

    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.108, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.32),
      mats.headlightGlass,
    );
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1, 0.35, 1);
    lens.position.set(hx, hy, 2.845);
    lens.renderOrder = 6;
    maskGroup.add(lens);

    // Upper amber round turn indicator pod right above headlight
    const turnPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.062, 0.04, 16),
      mats.chrome,
    );
    turnPod.rotation.x = Math.PI / 2;
    turnPod.position.set(hx, 1.21, 2.842);
    maskGroup.add(turnPod);

    const turnLens = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 16, 10),
      mats.zilTurnAmber,
    );
    turnLens.scale.set(1, 1, 0.55);
    turnLens.position.set(hx, 1.21, 2.860);
    maskGroup.add(turnLens);
  }
  tiltGroup.add(maskGroup);

  // =========================================================================
  // 4. FLARED BLUE FRONT FENDERS, ENGINE BAY & BULBOUS ALLIGATOR HOOD
  // =========================================================================
  for (const side of [-1, 1]) {
    // Sweeping flared ZIL-130 front fender wrapping cleanly over big front wheel
    const fenderShape = new THREE.Shape();
    fenderShape.moveTo(0.92, 0.70);
    fenderShape.lineTo(frontAxleZ - 0.56, 0.70);
    fenderShape.absarc(frontAxleZ, wheelRadius + 0.06, 0.56, Math.PI + 0.12, -0.1, true);
    fenderShape.lineTo(2.68, 0.74);
    fenderShape.lineTo(2.68, 1.30);
    fenderShape.quadraticCurveTo(2.15, 1.38, 1.15, 1.34);
    fenderShape.lineTo(0.88, 1.32);
    fenderShape.closePath();

    const fGeo = new THREE.ExtrudeGeometry(fenderShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 24,
    });
    fGeo.rotateY(-Math.PI / 2);
    const fender = new THREE.Mesh(fGeo, cabMats.cab);
    fender.position.set(side === 1 ? 1.06 : -0.64, 0, 0);
    fender.castShadow = true;
    fender.receiveShadow = true;
    tiltGroup.add(fender);

    // Sealed black inner fender apron & wheelhouse arch liner (eliminates open void inside front fenders!)
    const fApron = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.56, 1.48),
      mats.matteBlackPlastic,
    );
    fApron.position.set(side * 0.64, 1.05, 1.88);
    tiltGroup.add(fApron);

    // Side amber oval repeater on fender
    const fMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 12, 10),
      mats.zilTurnAmber,
    );
    fMarker.scale.set(0.6, 0.85, 1.1);
    fMarker.position.set(side * 1.10, 1.15, 2.28);
    tiltGroup.add(fMarker);

    // 4-slot cowl air louver vents behind fender on cab side
    for (let v = 0; v < 4; v++) {
      const vent = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.022, 0.16),
        mats.matteBlackPlastic,
      );
      vent.position.set(side * 0.94, 1.36 + v * 0.035, 1.22);
      tiltGroup.add(vent);
    }
  }

  // ZIL-130 V8 6.0L Engine under the hood
  const engineGroup = new THREE.Group();
  const v8Block = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.42, 0.78),
    mats.zilV8Blue,
  );
  v8Block.position.set(0, 1.02, 1.85);
  engineGroup.add(v8Block);

  for (const side of [-1, 1]) {
    const bank = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.20, 0.72),
      mats.brushedAluminum,
    );
    bank.position.set(side * 0.24, 1.24, 1.85);
    bank.rotation.z = side * -0.55;
    engineGroup.add(bank);

    const manifold = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.10, 0.64),
      mats.exhaustManifoldIron,
    );
    manifold.position.set(side * 0.34, 1.10, 1.85);
    engineGroup.add(manifold);
  }
  const v8AirCleaner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.14, 20),
    mats.matteBlackPlastic,
  );
  v8AirCleaner.position.set(0, 1.39, 1.85);
  engineGroup.add(v8AirCleaner);

  const v8Radiator = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.56, 0.09),
    mats.radiatorCore,
  );
  v8Radiator.position.set(0, 1.10, 2.52);
  engineGroup.add(v8Radiator);

  const v8Fan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16),
    mats.fanBladeOrange,
  );
  v8Fan.rotation.x = Math.PI / 2;
  v8Fan.position.set(0, 1.12, 2.40);
  engineGroup.add(v8Fan);

  const v8Hose = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.42, 10),
    mats.rubberTrim,
  );
  v8Hose.rotation.x = Math.PI / 2;
  v8Hose.position.set(0.14, 1.28, 2.34);
  engineGroup.add(v8Hose);

  tiltGroup.add(engineGroup);

  // Rear-hinged bulbous blue ZIL-130 alligator hood (opens upward from cowl!)
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, 1.46, 1.18);
  tiltGroup.add(hoodPivot);

  const hoodBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.16, 1.52),
    cabMats.cab,
  );
  hoodBody.position.set(0, 0.02, 0.74);
  hoodBody.castShadow = true;
  hoodPivot.add(hoodBody);

  // Rounded bulbous top crown & front nose of ZIL alligator hood (smooth extruded arch along +Z)
  const crownShape = new THREE.Shape();
  crownShape.moveTo(-0.66, 0.0);
  crownShape.quadraticCurveTo(-0.62, 0.14, 0, 0.165);
  crownShape.quadraticCurveTo(0.62, 0.14, 0.66, 0.0);
  crownShape.closePath();

  const crownGeo = new THREE.ExtrudeGeometry(crownShape, {
    depth: 1.44,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 16,
  });
  const hoodCrown = new THREE.Mesh(crownGeo, cabMats.cab);
  hoodCrown.position.set(0, 0.06, 0.02);
  hoodCrown.castShadow = true;
  hoodPivot.add(hoodCrown);

  // =========================================================================
  // 5. ICONIC ZIL-130 ROUNDED CAB, PANORAMIC WINDSHIELD, ROOF LIGHTS & DOORS
  // =========================================================================
  // Cab rear wall, firewall, floor & roof
  const cabFloor = new THREE.Mesh(
    new THREE.BoxGeometry(1.78, 0.12, 1.24),
    mats.chassisSteel,
  );
  cabFloor.position.set(0, 0.80, 0.56);
  tiltGroup.add(cabFloor);

  const cabBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.86, 1.42, 0.12),
    cabMats.cab,
  );
  cabBack.position.set(0, 1.54, -0.02);
  cabBack.castShadow = true;
  tiltGroup.add(cabBack);

  const cabBackGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.42, 0.04),
    mats.glass,
  );
  cabBackGlass.position.set(0, 1.88, -0.03);
  cabBackGlass.renderOrder = 5;
  tiltGroup.add(cabBackGlass);

  const cabCowl = new THREE.Mesh(
    new THREE.BoxGeometry(1.84, 0.64, 0.18),
    cabMats.cab,
  );
  cabCowl.position.set(0, 1.16, 1.12);
  cabCowl.castShadow = true;
  tiltGroup.add(cabCowl);

  // Rounded cab roof cap + sun brow visor
  const cabRoof = new THREE.Mesh(
    new THREE.BoxGeometry(1.86, 0.14, 1.18),
    cabMats.cab,
  );
  cabRoof.position.set(0, 2.26, 0.52);
  cabRoof.castShadow = true;
  tiltGroup.add(cabRoof);

  const cabVisor = new THREE.Mesh(
    new THREE.BoxGeometry(1.84, 0.06, 0.22),
    cabMats.cab,
  );
  cabVisor.position.set(0, 2.24, 1.14);
  cabVisor.rotation.x = 0.18;
  tiltGroup.add(cabVisor);

  // 3 Iconic Orange Roof Clearance Lights ("автопоїзд")
  for (const rx of [-0.18, 0, 0.18]) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 8),
      mats.zilTurnAmber,
    );
    marker.position.set(rx, 2.34, 0.94);
    tiltGroup.add(marker);
  }

  // Windshield A-pillars + flush glass + rubber seal + twin wipers
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.76, 0.10),
      cabMats.cab,
    );
    pillar.position.set(side * 0.88, 1.86, 1.04);
    pillar.rotation.x = -0.22;
    tiltGroup.add(pillar);
  }

  const wsGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.68, 0.66, 0.015),
    mats.glass,
  );
  wsGlass.position.set(0, 1.85, 1.05);
  wsGlass.rotation.x = -0.22;
  wsGlass.renderOrder = 5;
  tiltGroup.add(wsGlass);

  const wsSeal = new THREE.Mesh(
    new THREE.BoxGeometry(1.74, 0.70, 0.012),
    mats.rubberTrim,
  );
  wsSeal.position.set(0, 1.85, 1.04);
  wsSeal.rotation.x = -0.22;
  // Center divider strip for classic ZIL-130 look
  const wsCenterBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.68, 0.03),
    mats.rubberTrim,
  );
  wsCenterBar.position.set(0, 1.85, 1.055);
  wsCenterBar.rotation.x = -0.22;
  tiltGroup.add(wsCenterBar);

  for (const wx of [-0.36, 0.28]) {
    const wiper = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.018, 0.018),
      mats.matteBlackPlastic,
    );
    wiper.position.set(wx, 1.54, 1.15);
    wiper.rotation.z = 0.12;
    tiltGroup.add(wiper);
  }

  // Cab Interior (3-person vinyl bench, big steering wheel, tall truck gearshift, dash)
  const cabBench = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.22, 0.56),
    mats.seatMaterial,
  );
  cabBench.position.set(0, 1.04, 0.36);
  tiltGroup.add(cabBench);

  const cabBackrest = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.62, 0.16),
    mats.seatMaterial,
  );
  cabBackrest.position.set(0, 1.38, 0.12);
  cabBackrest.rotation.x = -0.1;
  tiltGroup.add(cabBackrest);

  const cabDash = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.28, 0.32),
    cabMats.inner,
  );
  cabDash.position.set(0, 1.32, 0.94);
  tiltGroup.add(cabDash);

  const truckWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.018, 10, 24),
    mats.matteBlackPlastic,
  );
  truckWheel.position.set(0.44, 1.44, 0.68);
  truckWheel.rotation.x = -0.68;
  tiltGroup.add(truckWheel);

  // Articulated Cab Doors + Big Rectangular Mirrors on Twin Tubular Arms (Photo 1!)
  const buildCabDoor = (isLeft: boolean) => {
    const s = isLeft ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.92, 1.40, 1.04);

    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.68, 0.98),
      cabMats.cab,
    );
    doorPanel.position.set(s * -0.02, -0.24, -0.50);
    doorPanel.castShadow = true;
    pivot.add(doorPanel);

    const doorCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.56, 0.88),
      mats.interiorDash,
    );
    doorCard.position.set(s * -0.06, -0.24, -0.50);
    pivot.add(doorCard);

    const doorHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.035, 0.16),
      mats.chrome,
    );
    doorHandle.position.set(s * 0.03, -0.04, -0.84);
    pivot.add(doorHandle);

    // Door upper window frame + glass
    const dTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.05, 0.96),
      cabMats.cab,
    );
    dTop.position.set(s * -0.02, 0.78, -0.50);
    pivot.add(dTop);

    const dRear = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.72, 0.06),
      cabMats.cab,
    );
    dRear.position.set(s * -0.02, 0.44, -0.96);
    pivot.add(dRear);

    const dGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.68, 0.86),
      mats.glass,
    );
    dGlass.position.set(s * -0.02, 0.44, -0.50);
    dGlass.renderOrder = 5;
    pivot.add(dGlass);

    // Iconic wide ZIL-130 mirror on twin black tubular triangle brackets
    for (const armY of [0.18, 0.56]) {
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 0.34, 8),
        mats.matteBlackPlastic,
      );
      arm.rotation.z = Math.PI / 2 - s * 0.25;
      arm.position.set(s * 0.15, armY, -0.20);
      pivot.add(arm);
    }
    const mirrorHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.34, 0.19),
      mats.matteBlackPlastic,
    );
    mirrorHead.position.set(s * 0.29, 0.38, -0.22);
    mirrorHead.rotation.y = s * -0.25;
    mirrorHead.castShadow = true;
    pivot.add(mirrorHead);

    return pivot;
  };

  const doorLeftPivot = buildCabDoor(true);
  const doorRightPivot = buildCabDoor(false);
  tiltGroup.add(doorLeftPivot, doorRightPivot);

  // =========================================================================
  // 6. TALL GREEN RIBBED CARGO BED (tipper) OR GLEAMING MILK/WATER CISTERN (tanker)
  // =========================================================================
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 1.06, -2.63); // sits cleanly atop subframe beams with flat underside above rear duals!
  tiltGroup.add(bedPivot);

  const tailgatePivot = new THREE.Group();
  tailgatePivot.position.set(0, 1.22, -0.40);
  bedPivot.add(tailgatePivot);

  if (isTanker) {
    // Authentic Farm-ZIL-130 Milk / Water Tanker Cistern ("ВОДА · МОЛОКО" — AC-4.2 / Г6-ОПА-15.5)
    const tankWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb,
      roughness: 0.24,
      metalness: 0.22,
      clearcoat: 0.65,
    });
    const tankBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.34, metalness: 0.2 });
    const tankNoopTrack = <T extends { dispose: () => void }>(res: T): T => res;

    // 3 heavy chassis mounting cradle saddles
    for (const cz of [0.05, 1.05, 2.05]) {
      const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 0.16), mats.chassisSteel);
      cradle.position.set(0, 0.11, cz);
      cradle.castShadow = true;
      bedPivot.add(cradle);
    }

    // Gleaming oval insulated cistern barrel + rounded front & rear end-caps
    const barrelGeo = new THREE.CylinderGeometry(0.84, 0.84, 2.94, 24);
    barrelGeo.rotateX(Math.PI / 2);
    barrelGeo.scale(1.14, 0.84, 1.0);
    const barrel = new THREE.Mesh(barrelGeo, tankWhiteMat);
    barrel.position.set(0, 0.86, 1.05);
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    bedPivot.add(barrel);

    // Lower sky-blue decorative skirt band along cistern flanks + 3 chrome retaining straps
    const skirtGeo = new THREE.CylinderGeometry(0.845, 0.845, 2.86, 24, 1, true, Math.PI * 0.25, Math.PI * 0.5);
    skirtGeo.rotateX(Math.PI / 2);
    skirtGeo.scale(1.14, 0.84, 1.0);
    for (const sz of [0.05, 1.05, 2.05]) {
      const strapGeo = new THREE.TorusGeometry(0.85, 0.022, 8, 28);
      strapGeo.scale(1.14, 0.84, 1.0);
      const strap = new THREE.Mesh(strapGeo, mats.chrome);
      strap.position.set(0, 0.86, sz);
      bedPivot.add(strap);
    }

    // Rounded domed front & rear tank bulkheads
    for (const ez of [-0.42, 2.52]) {
      const capGeo = new THREE.SphereGeometry(0.835, 20, 14);
      capGeo.scale(1.14, 0.84, 0.24);
      const cap = new THREE.Mesh(capGeo, tankWhiteMat);
      cap.position.set(0, 0.86, ez);
      cap.castShadow = true;
      bedPivot.add(cap);
    }

    // Twin top stainless manhole domes + hinged lids + side catwalk planks + rear boarding ladder
    for (const mz of [0.55, 1.55]) {
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.22, 16), mats.chrome);
      dome.position.set(0, 1.62, mz);
      dome.castShadow = true;
      bedPivot.add(dome);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.05, 16), tankBlueMat);
      lid.position.set(0, 1.74, mz);
      bedPivot.add(lid);
    }
    for (const side of [-1, 1]) {
      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 2.65), mats.chassisSteel);
      catwalk.position.set(side * 0.52, 1.56, 1.05);
      bedPivot.add(catwalk);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 2.55), mats.chrome);
      rail.position.set(side * 0.62, 1.72, 1.05);
      bedPivot.add(rail);
      // 4 vertical stanchion posts anchoring the top chrome safety rail solidly to the catwalk (zero floating!)
      for (const pz of [-0.15, 0.65, 1.45, 2.25]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6), mats.chrome);
        post.position.set(side * 0.62, 1.64, pz);
        bedPivot.add(post);
      }
    }
    // Rear stainless valve/pump box mounted cleanly atop rear subframe + solidly anchored ladder
    const pumpBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.44, 0.34), mats.chassisSteel);
    pumpBox.position.set(0, 0.24, -0.34);
    bedPivot.add(pumpBox);
    for (const lx of [-0.18, 0.18]) {
      const stile = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.28, 8), mats.chassisSteel);
      stile.position.set(lx, 0.94, -0.54);
      bedPivot.add(stile);
      // Horizontal anchor brackets connecting ladder stiles to rear tank bulkhead & pump box
      for (const by of [0.36, 1.44]) {
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.18), mats.chassisSteel);
        brk.position.set(lx, by, -0.46);
        bedPivot.add(brk);
      }
    }
    for (let r = 0; r < 5; r++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 8), mats.chassisSteel);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, 0.42 + r * 0.25, -0.54);
      bedPivot.add(rung);
    }
    // Full-width rear steel underrun bumper beam anchoring both rear taillights solidly to the ZIL-130 chassis!
    const rearBumperBar = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.14, 0.12), mats.chassisSteel);
    rearBumperBar.position.set(0, 0.68, -2.80);
    rearBumperBar.castShadow = true;
    tiltGroup.add(rearBumperBar);
    // Crisp blue-white "ВОДА · МОЛОКО" side placards on both flanks
    const waterBadgeMat = makeCrispBadgeMaterial(tankNoopTrack, 'ВОДА · МОЛОКО', {
      bg: '#0284c7',
      fg: '#ffffff',
      border: '#bae6fd',
      aspect: 5.8,
    });
    addSideBadgePair(bedPivot, tankNoopTrack, waterBadgeMat, mats.chassisSteel, {
      xAbs: 0.97,
      y: 0.88,
      z: 1.05,
      length: 2.08,
      height: 0.34,
    });
  } else {
    // Flat steel-framed cargo bed floor + 4 transverse under-bed support crossmembers
    const bedFloor = new THREE.Mesh(
      new THREE.BoxGeometry(2.26, 0.08, 2.96),
      mats.zilBedGreen,
    );
    bedFloor.position.set(0, 0.04, 1.05);
    bedFloor.castShadow = true;
    bedFloor.receiveShadow = true;
    bedPivot.add(bedFloor);

    for (let cb = 0; cb < 4; cb++) {
      const crossBeam = new THREE.Mesh(
        new THREE.BoxGeometry(2.16, 0.06, 0.075),
        mats.chassisSteel,
      );
      crossBeam.position.set(0, -0.025, -0.22 + cb * 0.84);
      bedPivot.add(crossBeam);
    }

    // Front bulkhead behind cab
    const bedFront = new THREE.Mesh(
      new THREE.BoxGeometry(2.26, 1.24, 0.08),
      mats.zilBedGreen,
    );
    bedFront.position.set(0, 0.66, 2.48);
    bedFront.castShadow = true;
    bedPivot.add(bedFront);

    // Left & Right tall ribbed sideboards with vertical exterior stake ribs (exact Photo 1!)
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 1.22, 2.95),
        mats.zilBedGreen,
      );
      sideWall.position.set(side * 1.10, 0.65, 1.05);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      bedPivot.add(sideWall);

      // 4 vertical steel stake ribs + 4 horizontal plank ribs (darker contrast trim)
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const vPost = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 1.24, 0.07),
          mats.zilBedTrim,
        );
        vPost.position.set(side * 1.15, 0.65, -0.32 + sIdx * 0.90);
        vPost.castShadow = true;
        bedPivot.add(vPost);
      }
      for (let rIdx = 0; rIdx < 4; rIdx++) {
        const hRib = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, 0.048, 2.95),
          mats.zilBedTrim,
        );
        hRib.position.set(side * 1.14, 0.22 + rIdx * 0.29, 1.05);
        bedPivot.add(hRib);
      }
      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.095, 0.05, 2.97),
        mats.zilBedTrim,
      );
      topRail.position.set(side * 1.10, 1.26, 1.05);
      bedPivot.add(topRail);
    }

    const rearBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 1.16, 0.07),
      mats.zilBedGreen,
    );
    rearBoard.position.set(0, -0.58, 0);
    rearBoard.castShadow = true;
    tailgatePivot.add(rearBoard);
  }

  // Rear frame taillights & mudflaps (on chassis below bed)
  for (const side of [-1, 1]) {
    const tlBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.10, 0.06),
      mats.matteBlackPlastic,
    );
    tlBox.position.set(side * 0.78, 0.68, -2.86);
    tiltGroup.add(tlBox);

    const tlRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.07, 0.02),
      mats.zilTaillightRed,
    );
    tlRed.position.set(side * 0.74, 0.68, -2.89);
    tiltGroup.add(tlRed);

    const tlAmber = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.07, 0.02),
      mats.zilTurnAmber,
    );
    tlAmber.position.set(side * 0.84, 0.68, -2.89);
    tiltGroup.add(tlAmber);
  }

  // Dynamic Visible Cargo inside bed (Wheat grain mound or Stacked Hay Bales)
  const cargoGrainMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.25, 0.62, 14),
    mats.grainGold,
  );
  cargoGrainMesh.scale.set(0.95, 1, 1.32);
  cargoGrainMesh.position.set(0, 0.42, 1.05);
  cargoGrainMesh.visible = false;
  bedPivot.add(cargoGrainMesh);

  const cargoHayGroup = new THREE.Group();
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const bale = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.46, 0.78),
        mats.grainGold,
      );
      bale.position.set(
        (row === 0 ? -0.48 : 0.48),
        0.34,
        0.18 + col * 0.88,
      );
      bale.castShadow = true;
      cargoHayGroup.add(bale);
    }
  }
  cargoHayGroup.visible = false;
  bedPivot.add(cargoHayGroup);

  const cargoSunflowerGroup = new THREE.Group();
  const seedBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.02, 1.2, 0.45, 14),
    mats.matteBlackPlastic,
  );
  seedBase.scale.set(0.95, 1, 1.28);
  seedBase.position.set(0, 0.32, 1.05);
  cargoSunflowerGroup.add(seedBase);
  for (let s = 0; s < 6; s++) {
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10),
      mats.grainGold,
    );
    head.position.set((s % 2 === 0 ? -0.42 : 0.42), 0.56, 0.35 + Math.floor(s / 2) * 0.72);
    head.rotation.x = 0.25;
    cargoSunflowerGroup.add(head);
  }
  cargoSunflowerGroup.visible = false;
  bedPivot.add(cargoSunflowerGroup);

  // =========================================================================
  // 7. WHEELS (2 FRONT STEERABLE + 2 DUAL REAR WHEEL ASSEMBLIES)
  // =========================================================================
  const wheelFL = createZilWheel(mats, true, true, false);
  wheelFL.steerPivot.position.set(frontTrackWidth / 2, wheelRadius, frontAxleZ);

  const wheelFR = createZilWheel(mats, true, false, false);
  wheelFR.steerPivot.position.set(-frontTrackWidth / 2, wheelRadius, frontAxleZ);

  const wheelRL = createZilWheel(mats, false, true, true);
  wheelRL.steerPivot.position.set(rearTrackWidth / 2, wheelRadius, rearAxleZ);

  const wheelRR = createZilWheel(mats, false, false, true);
  wheelRR.steerPivot.position.set(-rearTrackWidth / 2, wheelRadius, rearAxleZ);

  const wheels = [wheelFL, wheelFR, wheelRL, wheelRR];
  for (const w of wheels) {
    tiltGroup.add(w.steerPivot);
  }

  // =========================================================================
  // 8. VEHICLE-LOCAL HEADLIGHT SPOTLIGHTS (Follow truck dynamically!)
  // =========================================================================
  const makeSpot = (xOffset: number) => {
    const spot = new THREE.SpotLight(0xffe6b3, 0, 32, Math.PI / 4.8, 0.55, 1.5);
    spot.position.set(xOffset, 0.98, 2.92);
    spot.target.position.set(xOffset * 1.1, 0.1, 14.0);
    tiltGroup.add(spot);
    tiltGroup.add(spot.target);
    return spot;
  };
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = useSpots
    ? [makeSpot(0.76), makeSpot(-0.76)]
    : null;

  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (!headlightSpots) {
      headlightSpots = [makeSpot(0.76), makeSpot(-0.76)];
    }
    return headlightSpots;
  };

  const setCargo = (cargo: CargoType) => {
    cargoGrainMesh.visible = cargo === 'grain' || cargo === 'milk';
    cargoHayGroup.visible = cargo === 'hay';
    cargoSunflowerGroup.visible = cargo === 'sunflower';
  };

  return {
    root,
    tiltGroup,
    hoodPivot,
    doorLeftPivot,
    doorRightPivot,
    bedPivot,
    tailgatePivot,
    wheels,
    cargoGrainMesh,
    cargoHayGroup,
    cargoSunflowerGroup,
    get headlightSpots() {
      return headlightSpots;
    },
    ensureHeadlightSpots,
    cabPaintMat: cabMats.cab,
    cabInnerMat: cabMats.inner,
    setCargo,
  };
}
