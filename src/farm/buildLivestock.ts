import * as THREE from 'three';
import { MAP_SCALE } from '../game/mapLayout';
import { groundHeightAt } from '../game/terrainMath';

export interface AnimalActor {
  root: THREE.Group;
  headGroup: THREE.Group;
  tailGroup?: THREE.Group;
  legs: THREE.Mesh[];
  homeX: number;
  homeZ: number;
  wanderRadius: number;
  phaseOffset: number;
  walkSpeed: number;
  kind: 'cow' | 'pig' | 'sheep';
}

export interface LivestockRig {
  group: THREE.Group;
  update: (elapsedSec: number) => void;
  addAnimal: (kind: 'cow' | 'sheep' | 'pig') => void;
  removeAnimal: (kind: 'cow' | 'sheep' | 'pig') => boolean;
  dispose: () => void;
}

/**
 * Builds detailed multi-part organic 3D farm animals (5 Cows, 5 Sheep, 5 Pigs at start)
 * with sculpted anatomy, eyes, nostrils, horns, hooves, udders, curly fleece & swinging tails.
 */
export function buildLivestock(worldGroup: THREE.Group): LivestockRig {
  const group = new THREE.Group();
  worldGroup.add(group);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const cowWhite = track(new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.84 }));
  const cowBrown = track(new THREE.MeshStandardMaterial({ color: 0x7a4626, roughness: 0.85 }));
  const cowSpot = track(new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.88 }));
  const hoofMat = track(new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.72 }));
  const hornMat = track(new THREE.MeshStandardMaterial({ color: 0xdfd4ae, roughness: 0.5 }));
  const muzzleMat = track(new THREE.MeshStandardMaterial({ color: 0xe2a8a0, roughness: 0.74 }));
  const eyeMat = track(new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.12, metalness: 0.2 }));

  const pigPink = track(new THREE.MeshStandardMaterial({ color: 0xf4adb9, roughness: 0.72 }));
  const pigDark = track(new THREE.MeshStandardMaterial({ color: 0xd68393, roughness: 0.78 }));

  const sheepWool = track(new THREE.MeshStandardMaterial({ color: 0xf4f2eb, roughness: 0.96 }));
  const sheepCream = track(new THREE.MeshStandardMaterial({ color: 0xe7e2d3, roughness: 0.96 }));
  const sheepFace = track(new THREE.MeshStandardMaterial({ color: 0x282524, roughness: 0.82 }));

  const actors: AnimalActor[] = [];

  const createCow = (x: number, z: number, brownVariant: boolean, phase: number) => {
    const coatMat = brownVariant ? cowBrown : cowWhite;
    const root = new THREE.Group();

    // Sculpted rounded barrel torso + muscular shoulders & hindquarters
    const barrel = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.42, 0.92, 8, 14)).rotateX(Math.PI / 2),
      coatMat,
    );
    barrel.scale.set(0.95, 1.04, 1.0);
    barrel.position.set(0, 0.98, 0);
    barrel.castShadow = true;
    root.add(barrel);

    // Holstein black patches or Simmental cream saddle
    const patchMat = brownVariant ? cowWhite : cowSpot;
    const patch1 = new THREE.Mesh(track(new THREE.SphereGeometry(0.36, 12, 10)), patchMat);
    patch1.scale.set(1.14, 0.78, 1.05);
    patch1.position.set(0.02, 1.08, 0.24);
    root.add(patch1);
    const patch2 = new THREE.Mesh(track(new THREE.SphereGeometry(0.33, 12, 10)), patchMat);
    patch2.scale.set(1.12, 0.72, 0.95);
    patch2.position.set(-0.02, 0.96, -0.44);
    root.add(patch2);

    // Detailed pink milk udder + 4 teats
    const udder = new THREE.Mesh(track(new THREE.SphereGeometry(0.20, 12, 10)), muzzleMat);
    udder.scale.set(1.0, 0.78, 1.12);
    udder.position.set(0, 0.57, -0.34);
    root.add(udder);
    const teatGeo = track(new THREE.CylinderGeometry(0.018, 0.014, 0.08, 6));
    for (const [tx, tz] of [
      [-0.07, -0.28],
      [0.07, -0.28],
      [-0.07, -0.40],
      [0.07, -0.40],
    ]) {
      const teat = new THREE.Mesh(teatGeo, muzzleMat);
      teat.position.set(tx, 0.45, tz);
      root.add(teat);
    }

    // Swinging tail with dark hair tuft
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 1.12, -0.84);
    const tailRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.018, 0.58, 8)), coatMat);
    tailRod.position.set(0, -0.28, -0.05);
    tailRod.rotation.x = 0.18;
    const tailTuft = new THREE.Mesh(track(new THREE.ConeGeometry(0.05, 0.16, 8)), cowSpot);
    tailTuft.position.set(0, -0.58, -0.10);
    tailTuft.rotation.x = Math.PI;
    tailGroup.add(tailRod, tailTuft);
    root.add(tailGroup);

    // Sculpted Head, Neck, Curved Horns, Eyes & Nostrils
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.12, 0.78);
    root.add(headGroup);

    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.30, 0.52, 12)), coatMat);
    neck.position.set(0, 0.04, 0.08);
    neck.rotation.x = 0.55;
    headGroup.add(neck);

    const skull = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.34, 0.44)), coatMat);
    skull.position.set(0, 0.16, 0.32);
    skull.castShadow = true;
    headGroup.add(skull);

    const muzzle = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.20, 0.18)), muzzleMat);
    muzzle.position.set(0, 0.08, 0.56);
    headGroup.add(muzzle);
    for (const s of [-1, 1]) {
      // Glossy eyes + nostrils + curved horns + sculpted ears
      const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.035, 8, 8)), eyeMat);
      eye.position.set(s * 0.18, 0.22, 0.38);
      headGroup.add(eye);
      const nostril = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 6, 6)), hoofMat);
      nostril.position.set(s * 0.08, 0.10, 0.65);
      headGroup.add(nostril);
      const horn = new THREE.Mesh(track(new THREE.ConeGeometry(0.042, 0.24, 8)), hornMat);
      horn.position.set(s * 0.20, 0.36, 0.22);
      horn.rotation.set(0.28, 0, s * -0.68);
      headGroup.add(horn);
      const ear = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.07, 0.09)), coatMat);
      ear.position.set(s * 0.25, 0.24, 0.19);
      ear.rotation.z = s * -0.25;
      headGroup.add(ear);
    }

    // Jointed legs with dark hooves
    const legGeo = track(new THREE.CylinderGeometry(0.078, 0.058, 0.64, 10));
    const hoofGeo = track(new THREE.CylinderGeometry(0.064, 0.072, 0.09, 10));
    const legs: THREE.Mesh[] = [];
    for (const [lx, lz] of [
      [0.24, 0.54],
      [-0.24, 0.54],
      [0.24, -0.54],
      [-0.24, -0.54],
    ]) {
      const leg = new THREE.Mesh(legGeo, coatMat);
      leg.position.set(lx, 0.36, lz);
      leg.castShadow = true;
      const hoof = new THREE.Mesh(hoofGeo, hoofMat);
      hoof.position.set(0, -0.31, 0.01);
      leg.add(hoof);
      root.add(leg);
      legs.push(leg);
    }

    root.position.set(x, groundHeightAt(x, z), z);
    group.add(root);
    actors.push({
      root,
      headGroup,
      tailGroup,
      legs,
      homeX: x,
      homeZ: z,
      wanderRadius: 7.0,
      phaseOffset: phase,
      walkSpeed: 0.22,
      kind: 'cow',
    });
  };

  const createPig = (x: number, z: number, phase: number) => {
    const root = new THREE.Group();
    // Plump rounded barrel body
    const body = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.26, 0.52, 8, 14)).rotateX(Math.PI / 2),
      pigPink,
    );
    body.scale.set(1.06, 0.96, 1.0);
    body.position.set(0, 0.44, 0);
    body.castShadow = true;
    root.add(body);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.48, 0.44);
    root.add(headGroup);

    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 12, 10)), pigPink);
    head.scale.set(0.95, 0.92, 1.08);
    head.position.set(0, 0.01, 0.10);
    head.castShadow = true;
    headGroup.add(head);

    const snout = new THREE.Mesh(track(new THREE.CylinderGeometry(0.088, 0.102, 0.11, 14)).rotateX(Math.PI / 2), pigDark);
    snout.position.set(0, -0.04, 0.31);
    headGroup.add(snout);

    for (const s of [-1, 1]) {
      const nostril = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 6, 6)), hoofMat);
      nostril.position.set(s * 0.032, -0.04, 0.365);
      headGroup.add(nostril);
      const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 8, 8)), eyeMat);
      eye.position.set(s * 0.13, 0.06, 0.24);
      headGroup.add(eye);
      // Folded floppy pink ears
      const ear = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.14, 0.04)), pigDark);
      ear.position.set(s * 0.16, 0.16, 0.10);
      ear.rotation.set(0.55, 0, s * -0.45);
      headGroup.add(ear);
    }

    // Curly corkscrew tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.50, -0.50);
    const tail = new THREE.Mesh(track(new THREE.TorusGeometry(0.06, 0.018, 8, 14)), pigDark);
    tailGroup.add(tail);
    root.add(tailGroup);

    const legGeo = track(new THREE.CylinderGeometry(0.056, 0.042, 0.26, 8));
    const hoofGeo = track(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 8));
    const legs: THREE.Mesh[] = [];
    for (const [lx, lz] of [
      [0.15, 0.27],
      [-0.15, 0.27],
      [0.15, -0.27],
      [-0.15, -0.27],
    ]) {
      const leg = new THREE.Mesh(legGeo, pigPink);
      leg.position.set(lx, 0.16, lz);
      leg.castShadow = true;
      const hoof = new THREE.Mesh(hoofGeo, hoofMat);
      hoof.position.set(0, -0.13, 0);
      leg.add(hoof);
      root.add(leg);
      legs.push(leg);
    }

    root.position.set(x, groundHeightAt(x, z), z);
    group.add(root);
    actors.push({
      root,
      headGroup,
      tailGroup,
      legs,
      homeX: x,
      homeZ: z,
      wanderRadius: 5.2,
      phaseOffset: phase,
      walkSpeed: 0.36,
      kind: 'pig',
    });
  };

  const createSheep = (x: number, z: number, phase: number) => {
    const root = new THREE.Group();
    // Multi-puff curly wool fleece body!
    const puffCoords: [number, number, number, number, boolean][] = [
      [0, 0.60, 0.0, 0.38, true],
      [0, 0.58, -0.32, 0.32, false],
      [0, 0.62, 0.28, 0.31, true],
      [0.20, 0.58, -0.05, 0.26, false],
      [-0.20, 0.58, -0.05, 0.26, false],
      [0, 0.74, -0.06, 0.27, true],
    ];
    for (const [px, py, pz, pr, bright] of puffCoords) {
      const puff = new THREE.Mesh(
        track(new THREE.IcosahedronGeometry(pr, 1)),
        bright ? sheepWool : sheepCream,
      );
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      root.add(puff);
    }
    // Fluffy wool tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.56, -0.60);
    const tail = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 8)), sheepWool);
    tailGroup.add(tail);
    root.add(tailGroup);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.68, 0.48);
    root.add(headGroup);

    const head = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.125, 0.16, 6, 10)).rotateX(Math.PI / 2),
      sheepFace,
    );
    head.position.set(0, -0.02, 0.14);
    head.castShadow = true;
    headGroup.add(head);

    const tuft = new THREE.Mesh(track(new THREE.SphereGeometry(0.15, 10, 8)), sheepWool);
    tuft.position.set(0, 0.12, 0.06);
    headGroup.add(tuft);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 8, 8)), cowWhite);
      eye.position.set(s * 0.10, 0.03, 0.22);
      headGroup.add(eye);
      const ear = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.055, 0.075)), sheepFace);
      ear.position.set(s * 0.17, 0.04, 0.06);
      ear.rotation.z = s * -0.42;
      headGroup.add(ear);
    }

    const legGeo = track(new THREE.CylinderGeometry(0.046, 0.036, 0.40, 8));
    const legs: THREE.Mesh[] = [];
    for (const [lx, lz] of [
      [0.15, 0.26],
      [-0.15, 0.26],
      [0.15, -0.26],
      [-0.15, -0.26],
    ]) {
      const leg = new THREE.Mesh(legGeo, sheepFace);
      leg.position.set(lx, 0.20, lz);
      leg.castShadow = true;
      root.add(leg);
      legs.push(leg);
    }

    root.position.set(x, groundHeightAt(x, z), z);
    group.add(root);
    actors.push({
      root,
      headGroup,
      tailGroup,
      legs,
      homeX: x,
      homeZ: z,
      wanderRadius: 6.0,
      phaseOffset: phase,
      walkSpeed: 0.28,
      kind: 'sheep',
    });
  };

  const S = MAP_SCALE;

  // Starting Herds: EXACTLY 5 Cows, 5 Sheep, 5 Pigs in their fenced enclosures!
  // Pasture 1: 5 Cows at South Farm (42*S, 124*S)
  createCow(38 * S, 121 * S, false, 0.0);
  createCow(44 * S, 125 * S, true, 1.4);
  createCow(47 * S, 120 * S, false, 2.7);
  createCow(40 * S, 128 * S, true, 4.1);
  createCow(43 * S, 122 * S, false, 5.4);

  // Pasture 2: 5 Pigs at NE Woodland Farm (156*S, -206*S)
  createPig(154 * S, -204 * S, 0.3);
  createPig(158 * S, -207 * S, 1.6);
  createPig(155 * S, -209 * S, 2.9);
  createPig(159 * S, -204 * S, 4.2);
  createPig(156 * S, -206 * S, 5.5);

  // Pasture 3: 5 Sheep on Central-East Peninsula (106*S, -34*S)
  createSheep(104 * S, -32 * S, 0.5);
  createSheep(108 * S, -36 * S, 1.9);
  createSheep(105 * S, -38 * S, 3.2);
  createSheep(110 * S, -33 * S, 4.8);
  createSheep(103 * S, -36 * S, 5.9);

  const update = (elapsedSec: number) => {
    for (const a of actors) {
      const t = elapsedSec * a.walkSpeed + a.phaseOffset;
      const nx = a.homeX + Math.sin(t) * a.wanderRadius;
      const nz = a.homeZ + Math.cos(t * 0.72) * a.wanderRadius;
      const dx = Math.cos(t) * a.walkSpeed * a.wanderRadius;
      const dz = -Math.sin(t * 0.72) * a.walkSpeed * 0.72 * a.wanderRadius;

      a.root.position.set(nx, groundHeightAt(nx, nz), nz);
      a.root.rotation.y = Math.atan2(dx, dz);

      const stride = Math.sin(elapsedSec * 4.5 + a.phaseOffset) * 0.32;
      a.legs[0].rotation.x = stride;
      a.legs[3].rotation.x = stride;
      a.legs[1].rotation.x = -stride;
      a.legs[2].rotation.x = -stride;

      // Occasional grazing head dip & tail swish
      a.headGroup.rotation.x = Math.max(0, Math.sin(elapsedSec * 1.1 + a.phaseOffset)) * 0.45;
      if (a.tailGroup) {
        a.tailGroup.rotation.z = Math.sin(elapsedSec * 3.8 + a.phaseOffset) * 0.25;
      }
    }
  };

  const addAnimal = (kind: 'cow' | 'sheep' | 'pig') => {
    const idx = actors.length;
    const angle = idx * 2.15;
    const jitterR = 3 + (idx % 4) * 1.8;
    if (kind === 'cow') {
      createCow(42 * S + Math.cos(angle) * jitterR, 124 * S + Math.sin(angle) * jitterR, idx % 2 === 0, angle);
    } else if (kind === 'sheep') {
      createSheep(106 * S + Math.cos(angle) * jitterR, -34 * S + Math.sin(angle) * jitterR, angle);
    } else {
      createPig(156 * S + Math.cos(angle) * jitterR, -206 * S + Math.sin(angle) * jitterR, angle);
    }
  };

  const removeAnimal = (kind: 'cow' | 'sheep' | 'pig'): boolean => {
    for (let i = actors.length - 1; i >= 0; i--) {
      if (actors[i].kind === kind) {
        group.remove(actors[i].root);
        actors.splice(i, 1);
        return true;
      }
    }
    return false;
  };

  return {
    group,
    update,
    addAnimal,
    removeAnimal,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
