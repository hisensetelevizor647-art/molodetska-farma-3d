import * as THREE from 'three';
import type { HatStyle, PlayerSkinConfig } from '../game/playerSkin';
import type { VehicleKind } from '../game/types';
import type { NivaTextures } from '../niva/textures';

export interface FarmerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // shifted vertically for idle breath & climb-in crouch
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  armLeftPivot: THREE.Group;
  forearmLeftPivot: THREE.Group;
  armRightPivot: THREE.Group;
  forearmRightPivot: THREE.Group;
  legLeftPivot: THREE.Group;
  shinLeftPivot: THREE.Group;
  legRightPivot: THREE.Group;
  shinRightPivot: THREE.Group;
  shadowDisc: THREE.Mesh;
  applySkin: (skin: PlayerSkinConfig) => void;
  dispose: () => void;
}

export interface FarmerBuildOptions {
  shirtHex?: number;
  overallsHex?: number;
  hatHex?: number;
  hairHex?: number;
  skinHex?: number;
  bootsHex?: number;
  hatStyle?: HatStyle;
  noHat?: boolean;
}

/**
 * Builds a detailed GTA-style articulated 3D Ukrainian Farmer / NPC Driver character (~1.78m tall):
 * - Embroidered/plaid linen shirt sleeves + dark denim/canvas work overalls with brass buckles
 * - Straw farm hat or cap, sculpted brow, eyes, mustache & warm skin tone
 * - Articulated hips, knees, shoulders, elbows, boots & gloves for realistic walk, sprint,
 *   vehicle door-entry climb, GTA cab ejection tumble, and seated driving posture.
 */
export function buildFarmer(textures: NivaTextures, opts?: FarmerBuildOptions): FarmerRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const skinMat = track(
    new THREE.MeshStandardMaterial({
      color: opts?.skinHex ?? 0xe3ac84,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  const shirtMat = track(
    new THREE.MeshStandardMaterial({
      color: opts?.shirtHex ?? 0xd94832,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const shirtStripeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.85, metalness: 0.02 }),
  );
  const denimMat = track(
    new THREE.MeshStandardMaterial({
      color: opts?.overallsHex ?? 0x26446b,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const bootMat = track(
    new THREE.MeshStandardMaterial({
      color: opts?.bootsHex ?? 0x362418,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const hairMat = track(
    new THREE.MeshStandardMaterial({ color: opts?.hairHex ?? 0x422a1b, roughness: 0.85 }),
  );
  const strawMat = track(
    new THREE.MeshStandardMaterial({
      color: opts?.hatHex ?? 0xdeb962,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const beltBrassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9a632, roughness: 0.3, metalness: 0.8 }),
  );
  const eyeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.4 }),
  );

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shadowDisc = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.95, 0.95)),
    track(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    ),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Pelvis / Hips (Y = 0.88)
  const pelvis = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.16, 0.24)), denimMat);
  pelvis.position.set(0, 0.88, 0);
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  // Belt + brass buckle
  const belt = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.05, 0.26)), bootMat);
  belt.position.set(0, 0.95, 0);
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.055, 0.025)), beltBrassMat);
  buckle.position.set(0, 0.95, 0.135);
  bodyGroup.add(buckle);

  // Torso Pivot at waist (Y = 0.96)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.96, 0);
  bodyGroup.add(torsoPivot);

  // Shirt chest + overall bib & straps
  const chest = new THREE.Mesh(track(new THREE.BoxGeometry(0.40, 0.48, 0.24)), shirtMat);
  chest.position.set(0, 0.25, 0);
  chest.castShadow = true;
  torsoPivot.add(chest);

  const bibFront = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.34, 0.265)), denimMat);
  bibFront.position.set(0, 0.18, 0.008);
  torsoPivot.add(bibFront);

  // Embroidered collar accent & overall straps + brass buttons
  const collar = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.06, 0.22)), shirtStripeMat);
  collar.position.set(0, 0.49, 0.01);
  torsoPivot.add(collar);

  for (const sx of [-0.11, 0.11]) {
    const strap = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.48, 0.27)), denimMat);
    strap.position.set(sx, 0.26, 0);
    torsoPivot.add(strap);

    const button = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10)), beltBrassMat);
    button.rotation.x = Math.PI / 2;
    button.position.set(sx, 0.33, 0.14);
    torsoPivot.add(button);
  }

  // Head & Neck (Y = 0.54 relative to torsoPivot -> 1.50 world)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0);
  torsoPivot.add(headGroup);

  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.075, 0.10, 12)), skinMat);
  neck.position.set(0, 0.02, 0);
  headGroup.add(neck);

  const cranium = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.24, 0.22)), skinMat);
  cranium.position.set(0, 0.16, 0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const nose = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.055, 0.045)), skinMat);
  nose.position.set(0, 0.15, 0.125);
  headGroup.add(nose);

  const mustache = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.032, 0.035)), hairMat);
  mustache.position.set(0, 0.105, 0.118);
  headGroup.add(mustache);

  const beardChin = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.06, 0.12)), hairMat);
  beardChin.position.set(0, 0.06, 0.06);
  headGroup.add(beardChin);

  for (const ex of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.022, 0.02)), eyeMat);
    eye.position.set(ex, 0.185, 0.11);
    headGroup.add(eye);

    const ear = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.06, 0.045)), skinMat);
    ear.position.set(Math.sign(ex) * 0.12, 0.16, 0);
    headGroup.add(ear);
  }

  // Hair (shown when hatStyle === 'none')
  const hairTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.23, 0.075, 0.23)), hairMat);
  hairTop.position.set(0, 0.265, -0.005);
  hairTop.castShadow = true;
  headGroup.add(hairTop);

  // Straw Farmer Hat group
  const strawHatGroup = new THREE.Group();
  const hatCrown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.135, 0.10, 18)), strawMat);
  hatCrown.position.set(0, 0.30, 0);
  hatCrown.castShadow = true;
  strawHatGroup.add(hatCrown);
  const hatBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.132, 0.136, 0.025, 18)), shirtMat);
  hatBand.position.set(0, 0.265, 0);
  strawHatGroup.add(hatBand);
  const hatBrim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.25, 0.018, 22)), strawMat);
  hatBrim.position.set(0, 0.255, 0.01);
  hatBrim.castShadow = true;
  strawHatGroup.add(hatBrim);
  headGroup.add(strawHatGroup);

  // Baseball / Tractor Cap group
  const capHatGroup = new THREE.Group();
  const capCrown = new THREE.Mesh(track(new THREE.BoxGeometry(0.235, 0.09, 0.235)), strawMat);
  capCrown.position.set(0, 0.285, -0.005);
  capCrown.castShadow = true;
  capHatGroup.add(capCrown);
  const capVisor = new THREE.Mesh(track(new THREE.BoxGeometry(0.21, 0.02, 0.15)), strawMat);
  capVisor.position.set(0, 0.255, 0.14);
  capVisor.rotation.x = 0.12;
  capVisor.castShadow = true;
  capHatGroup.add(capVisor);
  headGroup.add(capHatGroup);

  // Safety Helmet group
  const helmetHatGroup = new THREE.Group();
  const helmetDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.155, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    strawMat,
  );
  helmetDome.position.set(0, 0.24, 0);
  helmetDome.castShadow = true;
  helmetHatGroup.add(helmetDome);
  const helmetRim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.175, 0.185, 0.02, 18)), strawMat);
  helmetRim.position.set(0, 0.245, 0.01);
  helmetHatGroup.add(helmetRim);
  headGroup.add(helmetHatGroup);

  const applyHatStyle = (style: HatStyle) => {
    hairTop.visible = style === 'none';
    strawHatGroup.visible = style === 'straw';
    capHatGroup.visible = style === 'cap';
    helmetHatGroup.visible = style === 'helmet';
  };
  const initialHatStyle: HatStyle = opts?.hatStyle ?? (opts?.noHat ? 'none' : 'straw');
  applyHatStyle(initialHatStyle);

  // Articulated Arms
  const buildArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.265, 0.43, 0);

    const shoulderPad = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 10, 10)), shirtMat);
    armPivot.add(shoulderPad);

    const upperArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.26, 0.11)), shirtMat);
    upperArm.position.set(0, -0.13, 0);
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.26, 0);
    armPivot.add(forearmPivot);

    const forearm = new THREE.Mesh(track(new THREE.BoxGeometry(0.095, 0.24, 0.095)), skinMat);
    forearm.position.set(0, -0.12, 0);
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const hand = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, 0.09, 0.085)), bootMat); // leather work gloves
    hand.position.set(0, -0.26, 0);
    forearmPivot.add(hand);

    torsoPivot.add(armPivot);
    return { armPivot, forearmPivot };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Articulated Legs
  const buildLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.105, 0.82, 0);

    const thigh = new THREE.Mesh(track(new THREE.BoxGeometry(0.145, 0.38, 0.155)), denimMat);
    thigh.position.set(0, -0.19, 0);
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.38, 0);
    legPivot.add(shinPivot);

    const shin = new THREE.Mesh(track(new THREE.BoxGeometry(0.13, 0.32, 0.14)), denimMat);
    shin.position.set(0, -0.16, 0);
    shin.castShadow = true;
    shinPivot.add(shin);

    const bootShaft = new THREE.Mesh(track(new THREE.BoxGeometry(0.135, 0.14, 0.145)), bootMat);
    bootShaft.position.set(0, -0.34, 0);
    shinPivot.add(bootShaft);

    const bootToe = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.09, 0.22)), bootMat);
    bootToe.position.set(0, -0.39, 0.035);
    bootToe.castShadow = true;
    shinPivot.add(bootToe);

    bodyGroup.add(legPivot);
    return { legPivot, shinPivot };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  return {
    root,
    bodyGroup,
    torsoPivot,
    headGroup,
    armLeftPivot: leftArm.armPivot,
    forearmLeftPivot: leftArm.forearmPivot,
    armRightPivot: rightArm.armPivot,
    forearmRightPivot: rightArm.forearmPivot,
    legLeftPivot: leftLeg.legPivot,
    shinLeftPivot: leftLeg.shinPivot,
    legRightPivot: rightLeg.legPivot,
    shinRightPivot: rightLeg.shinPivot,
    shadowDisc,
    applySkin: (skin: PlayerSkinConfig) => {
      shirtMat.color.setHex(skin.shirtColor);
      denimMat.color.setHex(skin.overallsColor);
      strawMat.color.setHex(skin.hatColor);
      skinMat.color.setHex(skin.skinColor);
      bootMat.color.setHex(skin.bootsColor);
      applyHatStyle(skin.hatStyle);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Updates skeletal articulation for idle, distance-synced walking/sprinting,
 * GTA vehicle climbing animation, or seated steering-wheel pose.
 */
export function updateFarmerAnimation(
  rig: FarmerRig,
  opts: {
    mode: 'idle' | 'walk' | 'sprint' | 'climbIn' | 'climbOut' | 'seated' | 'ejectedFall';
    walkDist: number;
    elapsedSec: number;
    transitionProgress?: number; // 0..1
    steerAngle?: number;
    vehicleKind?: VehicleKind;
  },
) {
  const { mode, walkDist, elapsedSec, transitionProgress = 0, steerAngle = 0, vehicleKind } = opts;

  if (mode === 'ejectedFall') {
    rig.shadowDisc.visible = true;
    rig.bodyGroup.scale.set(1, 1, 1);
    rig.legLeftPivot.scale.set(1, 1, 1);
    rig.legRightPivot.scale.set(1, 1, 1);

    const p = Math.max(0, Math.min(1, transitionProgress));
    if (p < 0.40) {
      // Phase 1: Yanked out of cab door & tumbling backward through the air onto the ground
      const t = p / 0.40;
      const ease = t * t * (3 - 2 * t);
      rig.bodyGroup.position.set(0, -0.74 * ease, 0);
      rig.bodyGroup.rotation.set(-1.42 * ease, 0, 0.22 * Math.sin(t * Math.PI));
      rig.torsoPivot.rotation.set(-0.22 * (1 - ease), 0.18 * Math.sin(t * Math.PI * 2), 0);
      rig.headGroup.rotation.set(0.28 * ease, 0, 0);
      rig.armLeftPivot.rotation.set(-2.05 + 0.85 * ease, 0, -0.58);
      rig.forearmLeftPivot.rotation.set(-0.55, 0, 0);
      rig.armRightPivot.rotation.set(-1.95 + 0.75 * ease, 0, 0.58);
      rig.forearmRightPivot.rotation.set(-0.50, 0, 0);
      rig.legLeftPivot.rotation.set(-0.95 * (1 - ease) - 0.18 * ease, 0, 0.12);
      rig.shinLeftPivot.rotation.set(0.75 * (1 - ease) + 0.22 * ease, 0, 0);
      rig.legRightPivot.rotation.set(-0.65 * (1 - ease) - 0.10 * ease, 0, -0.14);
      rig.shinRightPivot.rotation.set(0.55 * (1 - ease) + 0.16 * ease, 0, 0);
    } else if (p < 0.74) {
      // Phase 2: Sprawled flat on back on the ground, stunned & shaking head
      const t = (p - 0.40) / 0.34;
      const groan = Math.sin(t * Math.PI * 2);
      rig.bodyGroup.position.set(0, -0.74, 0);
      rig.bodyGroup.rotation.set(-1.42, 0, 0.14);
      rig.torsoPivot.rotation.set(0.12 * Math.abs(groan), 0, 0);
      rig.headGroup.rotation.set(0.32, groan * 0.26, 0);
      rig.armLeftPivot.rotation.set(-1.15, 0, -0.72);
      rig.forearmLeftPivot.rotation.set(-0.42, 0, 0);
      rig.armRightPivot.rotation.set(-1.10, 0, 0.68);
      rig.forearmRightPivot.rotation.set(-0.38, 0, 0);
      rig.legLeftPivot.rotation.set(-0.22, 0, 0.16);
      rig.shinLeftPivot.rotation.set(0.34, 0, 0);
      rig.legRightPivot.rotation.set(-0.12, 0, -0.18);
      rig.shinRightPivot.rotation.set(0.20, 0, 0);
    } else {
      // Phase 3: Scrambling up off the ground onto feet to sprint away!
      const t = (p - 0.74) / 0.26;
      const ease = t * t * (3 - 2 * t);
      rig.bodyGroup.position.set(0, -0.74 * (1 - ease), 0);
      rig.bodyGroup.rotation.set(-1.42 * (1 - ease) + 0.14 * ease, 0, 0.14 * (1 - ease));
      rig.torsoPivot.rotation.set(0.35 * Math.sin(t * Math.PI) + 0.14 * ease, 0, 0);
      rig.headGroup.rotation.set(0.25 * (1 - ease), 0, 0);
      rig.armLeftPivot.rotation.set(-1.15 * (1 - ease) + 0.35 * ease, 0, -0.45 * (1 - ease) - 0.08);
      rig.forearmLeftPivot.rotation.set(-0.55, 0, 0);
      rig.armRightPivot.rotation.set(-1.10 * (1 - ease) - 0.35 * ease, 0, 0.45 * (1 - ease) + 0.08);
      rig.forearmRightPivot.rotation.set(-0.55, 0, 0);
      const kneePush = Math.sin(t * Math.PI);
      rig.legLeftPivot.rotation.set(-0.85 * kneePush, 0, 0.05 * (1 - ease));
      rig.shinLeftPivot.rotation.set(1.05 * kneePush, 0, 0);
      rig.legRightPivot.rotation.set(-0.55 * kneePush, 0, -0.05 * (1 - ease));
      rig.shinRightPivot.rotation.set(0.75 * kneePush, 0, 0);
    }
    return;
  }

  rig.bodyGroup.rotation.set(0, 0, 0);

  if (mode === 'seated') {
    rig.shadowDisc.visible = false;
    // Tailored seated posture per vehicle so boots & knees ALWAYS stay inside each cabin's floor pan!
    const isLowCar =
      vehicleKind === 'niva' ||
      vehicleKind === 'uaz452' ||
      vehicleKind === 'vaz_2101' ||
      vehicleKind === 'vaz_2103' ||
      vehicleKind === 'vaz_2104' ||
      vehicleKind === 'vaz_2105' ||
      vehicleKind === 'vaz_2106' ||
      vehicleKind === 'vaz_2107' ||
      vehicleKind === 'vis_2345';
    const isCompactTractor =
      vehicleKind === 't25' ||
      vehicleKind === 'mtz82' ||
      vehicleKind === 'johnDeere' ||
      vehicleKind === 'fendt942' ||
      vehicleKind === 'case380';
    const bodyScale = isLowCar ? 0.78 : vehicleKind === 'man' ? 0.84 : 0.82;
    const bodyOffY = isLowCar ? -0.64 : -0.66;
    const legScaleY = isLowCar ? 0.66 : isCompactTractor ? 0.76 : 0.80;
    const legPitch = isLowCar ? -1.52 : isCompactTractor ? -1.38 : -1.36;
    const shinPitch = isLowCar ? 0.56 : isCompactTractor ? 0.90 : 0.92;

    rig.bodyGroup.position.set(0, bodyOffY, -0.02);
    rig.bodyGroup.scale.set(bodyScale * 0.95, bodyScale, bodyScale);
    rig.legLeftPivot.scale.set(1, legScaleY, 1);
    rig.legRightPivot.scale.set(1, legScaleY, 1);

    // Natural slight recline against backrest; keeps hat cleanly below roof headliner
    rig.torsoPivot.rotation.set(isLowCar ? -0.14 : -0.10, 0, 0);
    rig.headGroup.rotation.set(0.06, steerAngle * 0.25, 0);
    // Legs stretched forward inside pedal footwell (never poking below chassis floor!)
    rig.legLeftPivot.rotation.set(legPitch, 0, 0);
    rig.shinLeftPivot.rotation.set(shinPitch, 0, 0);
    rig.legRightPivot.rotation.set(legPitch, 0, 0);
    rig.shinRightPivot.rotation.set(shinPitch, 0, 0);
    // Arms reaching forward onto steering wheel
    rig.armLeftPivot.rotation.set(-1.18, 0, -0.15);
    rig.forearmLeftPivot.rotation.set(-0.32 + steerAngle * 0.25, 0, 0);
    rig.armRightPivot.rotation.set(-1.18, 0, 0.15);
    rig.forearmRightPivot.rotation.set(-0.32 - steerAngle * 0.25, 0, 0);
    return;
  }

  rig.bodyGroup.scale.set(1, 1, 1);
  rig.legLeftPivot.scale.set(1, 1, 1);
  rig.legRightPivot.scale.set(1, 1, 1);

  if (mode === 'climbIn' || mode === 'climbOut') {
    rig.shadowDisc.visible = true;
    const p = mode === 'climbIn' ? transitionProgress : 1 - transitionProgress;
    // Smoothly crouch & lift leg stepping up into vehicle doorway
    const liftArc = Math.sin(p * Math.PI);
    rig.bodyGroup.position.set(0, -0.72 * p + liftArc * 0.12, 0);
    rig.torsoPivot.rotation.set(0.18 * liftArc - 0.06 * p, 0, 0);
    rig.headGroup.rotation.set(-0.08 * liftArc, 0, 0);
    rig.legLeftPivot.rotation.set(-1.28 * p - 0.52 * liftArc, 0, 0);
    rig.shinLeftPivot.rotation.set(1.32 * (p + liftArc * 0.45), 0, 0);
    rig.legRightPivot.rotation.set(-1.28 * p, 0, 0);
    rig.shinRightPivot.rotation.set(1.22 * p, 0, 0);
    rig.armLeftPivot.rotation.set(-1.02 * Math.max(p, liftArc), 0, -0.15);
    rig.forearmLeftPivot.rotation.set(-0.42, 0, 0);
    rig.armRightPivot.rotation.set(-0.92 * Math.max(p, liftArc), 0, 0.15);
    rig.forearmRightPivot.rotation.set(-0.40, 0, 0);
    return;
  }

  rig.shadowDisc.visible = true;

  if (mode === 'walk' || mode === 'sprint') {
    const phase = walkDist * (mode === 'sprint' ? 3.2 : 2.8);
    const amp = mode === 'sprint' ? 0.72 : 0.48;
    const swing = Math.sin(phase) * amp;
    const bounce = Math.abs(Math.cos(phase)) * (mode === 'sprint' ? 0.065 : 0.035);

    rig.bodyGroup.position.set(0, bounce, 0);
    rig.torsoPivot.rotation.set(mode === 'sprint' ? 0.14 : 0.06, Math.cos(phase) * 0.07, 0);
    rig.headGroup.rotation.set(-0.04, 0, 0);

    rig.legLeftPivot.rotation.set(swing, 0, 0);
    rig.legRightPivot.rotation.set(-swing, 0, 0);
    rig.shinLeftPivot.rotation.set(Math.max(0, -Math.cos(phase)) * 0.55, 0, 0);
    rig.shinRightPivot.rotation.set(Math.max(0, Math.cos(phase)) * 0.55, 0, 0);

    rig.armLeftPivot.rotation.set(-swing * 0.85, 0, -0.08);
    rig.armRightPivot.rotation.set(swing * 0.85, 0, 0.08);
    rig.forearmLeftPivot.rotation.set(-0.35 - Math.max(0, -swing) * 0.4, 0, 0);
    rig.forearmRightPivot.rotation.set(-0.35 - Math.max(0, swing) * 0.4, 0, 0);
    return;
  }

  // Idle relaxed breathing stance
  const breath = Math.sin(elapsedSec * 2.1);
  rig.bodyGroup.position.set(0, breath * 0.01, 0);
  rig.torsoPivot.rotation.set(breath * 0.015, 0, 0);
  rig.headGroup.rotation.set(0, Math.sin(elapsedSec * 0.7) * 0.08, 0);
  rig.legLeftPivot.rotation.set(0, 0, 0.02);
  rig.legRightPivot.rotation.set(0, 0, -0.02);
  rig.shinLeftPivot.rotation.set(0, 0, 0);
  rig.shinRightPivot.rotation.set(0, 0, 0);
  rig.armLeftPivot.rotation.set(0.04, 0, -0.09);
  rig.armRightPivot.rotation.set(-0.04, 0, 0.09);
  rig.forearmLeftPivot.rotation.set(-0.18, 0, 0);
  rig.forearmRightPivot.rotation.set(-0.18, 0, 0);
}
