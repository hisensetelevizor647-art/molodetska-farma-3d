import * as THREE from 'three';
import { NIVA_SPECS } from './config';
import type { NivaMaterials } from './materials';

export interface WheelAssembly {
  steerPivot: THREE.Group;
  spinGroup: THREE.Group;
  isFront: boolean;
  isLeft: boolean;
}

/**
 * Builds an authentic VAZ-2121 Lada Niva off-road wheel:
 * - Chunky VLi-5 knobby tire (Lathe profile + instanced perimeter shoulder lugs)
 * - Silver stamped steel rim with 8 ventilation holes, 5 chrome lug nuts, and domed chrome hubcap
 * - Inner brake disc / drum assembly visible behind the rim holes
 */
export function createNivaWheel(
  mats: NivaMaterials,
  isFront: boolean,
  isLeft: boolean,
): WheelAssembly {
  const steerPivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  steerPivot.add(spinGroup);

  const R = NIVA_SPECS.wheelRadius; // 0.345
  const W = NIVA_SPECS.tireWidth; // 0.215
  const rimR = NIVA_SPECS.rimRadius; // 0.205
  const halfW = W / 2;

  // Sign flips outer face toward +X (left side of car) or -X (right side of car)
  const outSign = isLeft ? 1 : -1;

  // 1. Tire Carcass (LatheGeometry revolved around Y, then rotated to X axis)
  const tirePts: THREE.Vector2[] = [
    new THREE.Vector2(rimR - 0.008, -halfW * 0.78),
    new THREE.Vector2(rimR + 0.035, -halfW * 0.96),
    new THREE.Vector2(R - 0.036, -halfW),
    new THREE.Vector2(R - 0.006, -halfW * 0.80),
    new THREE.Vector2(R - 0.001, 0),
    new THREE.Vector2(R - 0.006, halfW * 0.80),
    new THREE.Vector2(R - 0.036, halfW),
    new THREE.Vector2(rimR + 0.035, halfW * 0.96),
    new THREE.Vector2(rimR - 0.008, halfW * 0.78),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 44);
  tireGeo.rotateZ(-Math.PI / 2); // Lathe Y axis -> X axis
  const tireMesh = new THREE.Mesh(tireGeo, mats.tireSidewallRubber);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  spinGroup.add(tireMesh);

  // Outer cylindrical tread band with procedural herringbone albedo + bump (perfect circular silhouette)
  const treadBandGeo = new THREE.CylinderGeometry(
    R,
    R,
    W * 0.80,
    44,
    1,
    true,
  );
  treadBandGeo.rotateZ(Math.PI / 2);
  const treadBand = new THREE.Mesh(treadBandGeo, mats.tireTreadRubber);
  treadBand.castShadow = true;
  spinGroup.add(treadBand);

  // 2. Stamped Silver Steel Outer Rim Barrel & Lip Flange (LatheGeometry)
  const rimPts: THREE.Vector2[] = [
    new THREE.Vector2(rimR - 0.018, -halfW * 0.72),
    new THREE.Vector2(rimR + 0.008, -halfW * 0.78),
    new THREE.Vector2(rimR + 0.008, halfW * 0.78),
    new THREE.Vector2(rimR - 0.012, halfW * 0.74),
    new THREE.Vector2(rimR - 0.032, halfW * 0.44),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 36);
  if (!isLeft) {
    rimGeo.scale(1, -1, 1);
  }
  rimGeo.rotateZ(-Math.PI / 2);
  const rimMesh = new THREE.Mesh(rimGeo, mats.steelRim);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  spinGroup.add(rimMesh);

  // Outer curled bead flange ring for crisp highlight catch
  const rimLipGeo = new THREE.TorusGeometry(rimR + 0.001, 0.007, 10, 36);
  rimLipGeo.rotateY(Math.PI / 2);
  const rimLip = new THREE.Mesh(rimLipGeo, mats.steelRim);
  rimLip.position.x = outSign * (halfW * 0.74);
  spinGroup.add(rimLip);

  // 3. Stamped Steel Center Wheel Disc with 8 REAL Ventilation Cutouts (Shape + holes!)
  const discOuterR = rimR - 0.028; // 0.177
  const discShape = new THREE.Shape();
  discShape.absarc(0, 0, discOuterR, 0, Math.PI * 2, false);

  const holeCount = 8;
  const holeRadius = 0.021;
  const holeOrbitR = 0.132;
  for (let i = 0; i < holeCount; i++) {
    const a = (i / holeCount) * Math.PI * 2;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * holeOrbitR, Math.sin(a) * holeOrbitR, holeRadius, 0, Math.PI * 2, true);
    discShape.holes.push(h);
  }

  const discGeo = new THREE.ExtrudeGeometry(discShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 24,
  });
  discGeo.rotateY(isLeft ? Math.PI / 2 : -Math.PI / 2);
  const discMesh = new THREE.Mesh(discGeo, mats.steelRim);
  discMesh.position.x = outSign * (halfW * 0.34);
  discMesh.castShadow = true;
  discMesh.receiveShadow = true;
  spinGroup.add(discMesh);

  // Inner brake rotor / drum seated cleanly BEHIND the stamped disc (visible through real cutouts!)
  const brakeGeo = new THREE.CylinderGeometry(
    isFront ? 0.148 : 0.142,
    isFront ? 0.148 : 0.142,
    0.044,
    24,
  );
  brakeGeo.rotateZ(Math.PI / 2);
  const brakeMesh = new THREE.Mesh(brakeGeo, mats.chassisSteel);
  brakeMesh.position.set(outSign * (halfW * 0.12), 0, 0);
  spinGroup.add(brakeMesh);

  // 4. 5 Chrome Lug Nuts + Domed Chrome Center Hubcap
  const lugNutGeo = new THREE.CylinderGeometry(0.0085, 0.0095, 0.018, 6);
  lugNutGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const nut = new THREE.Mesh(lugNutGeo, mats.chrome);
    nut.position.set(
      outSign * (halfW * 0.48),
      Math.sin(a) * 0.068,
      Math.cos(a) * 0.068,
    );
    spinGroup.add(nut);
  }

  // Classic domed chrome hubcap
  const hubGeo = new THREE.SphereGeometry(
    0.052,
    24,
    14,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.48,
  );
  hubGeo.rotateZ(isLeft ? -Math.PI / 2 : Math.PI / 2);
  const hubCap = new THREE.Mesh(hubGeo, mats.chrome);
  hubCap.position.set(outSign * (halfW * 0.45), 0, 0);
  hubCap.scale.set(0.65, 1, 1);
  spinGroup.add(hubCap);

  return { steerPivot, spinGroup, isFront, isLeft };
}

function createHelicalSpringGeometry(
  coilRadius: number,
  wireRadius: number,
  height: number,
  turns: number,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const totalSteps = turns * 18;
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps;
    const angle = t * turns * Math.PI * 2;
    pts.push(
      new THREE.Vector3(
        Math.cos(angle) * coilRadius,
        t * height,
        Math.sin(angle) * coilRadius,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, totalSteps, wireRadius, 8, false);
}

/**
 * Builds the detailed Lada Niva undercarriage, suspension springs/shocks,
 * front & rear axles/differentials, exhaust system, and rubber mud flaps.
 */
export function buildChassisGroup(mats: NivaMaterials): THREE.Group {
  const group = new THREE.Group();
  const {
    frontAxleZ,
    rearAxleZ,
    trackWidth,
    chassisClearanceY,
    wheelRadius,
  } = NIVA_SPECS;
  const halfTrack = trackWidth / 2;

  // 1. Main Stepped Unibody Frame Rails & Zero-Clipping Floor Pan (Narrowed cleanly between wheel wells!)
  const midFloorPan = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.04, 1.22),
    mats.chassisSteel,
  );
  midFloorPan.position.set(0, chassisClearanceY + 0.03, 0.06);
  midFloorPan.castShadow = true;
  midFloorPan.receiveShadow = true;
  group.add(midFloorPan);

  const frontFloorPan = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.04, 0.90),
    mats.chassisSteel,
  );
  frontFloorPan.position.set(0, chassisClearanceY + 0.03, 1.12);
  group.add(frontFloorPan);

  const rearFloorPan = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.04, 1.16),
    mats.chassisSteel,
  );
  rearFloorPan.position.set(0, chassisClearanceY + 0.03, -1.13);
  rearFloorPan.castShadow = true;
  group.add(rearFloorPan);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.09, 3.45),
      mats.chassisSteel,
    );
    rail.position.set(side * 0.44, chassisClearanceY + 0.01, 0.02);
    rail.castShadow = true;
    group.add(rail);
  }

  // Front crossmember & steel skid plate (signature off-road Niva detail)
  const skidPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.025, 0.58),
    mats.chassisSteel,
  );
  skidPlate.position.set(0, chassisClearanceY - 0.02, frontAxleZ + 0.22);
  skidPlate.rotation.x = -0.22;
  group.add(skidPlate);

  // 2. Front Independent Suspension, Coil Springs & Yellow Shocks
  const springGeo = createHelicalSpringGeometry(0.052, 0.011, 0.28, 6);
  const shockGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.31, 12);
  const armGeo = new THREE.BoxGeometry(0.36, 0.032, 0.085);

  // Front differential housing
  const frontDiff = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 12),
    mats.chassisSteel,
  );
  frontDiff.position.set(0.06, wheelRadius - 0.02, frontAxleZ - 0.04);
  group.add(frontDiff);

  for (const side of [-1, 1]) {
    // Lower wishbone control arm (terminates cleanly at inner steering knuckle ±0.61)
    const lowerArm = new THREE.Mesh(armGeo, mats.chassisSteel);
    lowerArm.position.set(side * 0.43, wheelRadius - 0.04, frontAxleZ);
    lowerArm.rotation.z = side * 0.06;
    group.add(lowerArm);

    // Front half-shaft CV axle + inner CV boot at knuckle
    const halfShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.54, 10),
      mats.chassisSteel,
    );
    halfShaft.rotation.z = Math.PI / 2;
    halfShaft.position.set(side * 0.35, wheelRadius, frontAxleZ);
    group.add(halfShaft);

    const spring = new THREE.Mesh(springGeo, mats.suspensionSpring);
    spring.position.set(side * 0.47, wheelRadius + 0.01, frontAxleZ);
    group.add(spring);

    const shock = new THREE.Mesh(shockGeo, mats.shockYellow);
    shock.position.set(side * 0.51, wheelRadius + 0.14, frontAxleZ - 0.08);
    shock.rotation.z = side * -0.14;
    group.add(shock);
  }

  // 3. Rear Solid Live Axle, Hub Flanges, Differential Pumpkin, Trailing Links, Springs & Shocks
  const rearAxleTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, trackWidth - 0.14, 16),
    mats.chassisSteel,
  );
  rearAxleTube.rotation.z = Math.PI / 2;
  rearAxleTube.position.set(0, wheelRadius, rearAxleZ);
  rearAxleTube.castShadow = true;
  group.add(rearAxleTube);

  const rearDiff = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 16, 14),
    mats.chassisSteel,
  );
  rearDiff.position.set(0, wheelRadius, rearAxleZ);
  group.add(rearDiff);

  // Central driveshaft & transfer case
  const transferCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.16, 0.32),
    mats.engineBlock,
  );
  transferCase.position.set(0, chassisClearanceY + 0.04, 0.12);
  group.add(transferCase);

  const rearDriveshaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1.15, 12),
    mats.chassisSteel,
  );
  rearDriveshaft.rotation.x = Math.PI / 2;
  rearDriveshaft.position.set(0, wheelRadius + 0.01, -0.48);
  group.add(rearDriveshaft);

  for (const side of [-1, 1]) {
    // Axle backing flange seated neatly at inner wheel drum
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.038, 16),
      mats.chassisSteel,
    );
    flange.rotation.z = Math.PI / 2;
    flange.position.set(side * (halfTrack - 0.085), wheelRadius, rearAxleZ);
    group.add(flange);

    // Lower longitudinal trailing arm link from frame rail to rear axle
    const link = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8),
      mats.chassisSteel,
    );
    link.rotation.x = Math.PI / 2 + 0.06;
    link.position.set(side * 0.45, wheelRadius - 0.045, rearAxleZ + 0.28);
    group.add(link);

    const rSpring = new THREE.Mesh(springGeo, mats.suspensionSpring);
    rSpring.position.set(side * 0.47, wheelRadius + 0.02, rearAxleZ + 0.02);
    group.add(rSpring);

    const rShock = new THREE.Mesh(shockGeo, mats.shockYellow);
    rShock.position.set(side * 0.51, wheelRadius + 0.15, rearAxleZ - 0.08);
    rShock.rotation.z = side * -0.15;
    group.add(rShock);
  }

  // 4. Exhaust System (pipe, rear muffler, tailpipe sticking out under left rear)
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, chassisClearanceY + 0.08, 0.95),
    new THREE.Vector3(-0.22, chassisClearanceY - 0.01, 0.35),
    new THREE.Vector3(-0.24, chassisClearanceY - 0.01, -0.45),
    new THREE.Vector3(-0.34, chassisClearanceY + 0.04, -1.15),
    new THREE.Vector3(-0.36, chassisClearanceY + 0.01, -1.78),
  ]);
  const exhaustPipe = new THREE.Mesh(
    new THREE.TubeGeometry(exhaustCurve, 28, 0.022, 10, false),
    mats.exhaustMetal,
  );
  group.add(exhaustPipe);

  const muffler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.42, 16),
    mats.exhaustMetal,
  );
  muffler.rotation.x = Math.PI / 2;
  muffler.position.set(-0.32, chassisClearanceY + 0.02, -1.38);
  group.add(muffler);

  const tailTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.18, 12),
    mats.chrome,
  );
  tailTip.rotation.x = Math.PI / 2 + 0.08;
  tailTip.position.set(-0.36, chassisClearanceY - 0.005, -1.84);
  group.add(tailTip);

  // 5. Rear & Front Rubber Mud Flaps (iconic black square flaps behind rear tires)
  const flapGeo = new THREE.BoxGeometry(0.24, 0.24, 0.014);
  for (const side of [-1, 1]) {
    // Rear mud flaps (very visible in photo)
    const rearFlap = new THREE.Mesh(flapGeo, mats.rubberTrim);
    rearFlap.position.set(side * (halfTrack - 0.01), 0.24, rearAxleZ - 0.43);
    rearFlap.rotation.x = 0.14;
    rearFlap.castShadow = true;
    group.add(rearFlap);

    // Front mud flaps
    const frontFlap = new THREE.Mesh(flapGeo, mats.rubberTrim);
    frontFlap.position.set(side * (halfTrack - 0.01), 0.23, frontAxleZ - 0.43);
    frontFlap.rotation.x = 0.12;
    frontFlap.castShadow = true;
    group.add(frontFlap);
  }

  // 6. Front & Rear Steel Tow Hooks
  const hookGeo = new THREE.TorusGeometry(0.032, 0.008, 8, 16, Math.PI * 1.4);
  const frontHook = new THREE.Mesh(hookGeo, mats.chassisSteel);
  frontHook.position.set(-0.38, chassisClearanceY - 0.02, 1.82);
  frontHook.rotation.y = Math.PI / 2;
  group.add(frontHook);

  const rearHook = new THREE.Mesh(hookGeo, mats.chassisSteel);
  rearHook.position.set(0.38, chassisClearanceY - 0.02, -1.82);
  rearHook.rotation.y = Math.PI / 2;
  group.add(rearHook);

  return group;
}
