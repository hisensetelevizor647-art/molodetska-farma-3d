import * as THREE from 'three';

export interface FreightTrainRig {
  root: THREE.Group;
  /** Articulated train consist: cars[0] = Diesel Locomotive, cars[1..N] = Coupled Grain Hopper Railcars. Each car faces +Z locally! */
  cars: THREE.Group[];
  wheels: THREE.Mesh[];
  setGrainLoaded: (loaded: boolean) => void;
  setHeadlights: (on: boolean) => void;
  dispose: () => void;
}

function makeTrainLiveryTex(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 96, 512, 18);
  ctx.fillStyle = fg;
  ctx.font = '900 44px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 52, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Articulated 3D Ukrainian Freight Diesel Locomotive (ТЕП70) + Grain Hopper Railcars.
 * Each car is an independent THREE.Group oriented along +Z so every wagon smoothly
 * articulates around every curved viaduct turn and climbs every steel truss bridge!
 */
export function buildFreightTrain(opts?: {
  liveryHex?: string;
  wagonCount?: number;
  label?: string;
}): FreightTrainRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };

  const root = new THREE.Group();
  root.name = 'FreightTrain_UZ_Grain';

  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(opts?.liveryHex ?? '#1d4ed8'),
      roughness: 0.34,
      metalness: 0.28,
      clearcoat: 0.5,
    }),
  );
  const yellowStripe = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38 }));
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.52, metalness: 0.72 }));
  const steelWheelMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.85 }));
  const wagonMat = track(new THREE.MeshStandardMaterial({ color: 0x993822, roughness: 0.56, metalness: 0.34 }));
  const grainMat = track(new THREE.MeshStandardMaterial({ color: 0xe3b84f, roughness: 0.9 }));
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.62,
    }),
  );
  const headMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff5d6,
      emissiveIntensity: 1.8,
      roughness: 0.1,
    }),
  );
  const tailMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff2222,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    }),
  );
  const decalMat = track(
    new THREE.MeshStandardMaterial({
      map: track(makeTrainLiveryTex(opts?.label ?? 'УКРЗАЛІЗНИЦЯ · ЗЕРНО', opts?.liveryHex ?? '#1d4ed8', '#ffffff')),
      roughness: 0.4,
    }),
  );

  const wheels: THREE.Mesh[] = [];
  // Wheels spin around X axis when car travels along +Z!
  const wheelGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 16));
  wheelGeo.rotateZ(Math.PI / 2);
  const axleGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 2.15, 10));
  axleGeo.rotateZ(Math.PI / 2);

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

  const addBogie = (parent: THREE.Object3D, cz: number) => {
    add(parent, track(new THREE.BoxGeometry(2.08, 0.34, 3.2)), darkSteel, 0, 0.56, cz);
    for (const wz of [-0.95, 0.95]) {
      add(parent, axleGeo, darkSteel, 0, 0.46, cz + wz);
      for (const side of [-1, 1]) {
        const w = add(parent, wheelGeo, steelWheelMat, side * 0.86, 0.46, cz + wz);
        wheels.push(w);
      }
    }
  };

  const cars: THREE.Group[] = [];

  // =========================================================================
  // 1. DIESEL LOCOMOTIVE (cars[0], centered at local (0,0,0), facing +Z!)
  // =========================================================================
  const loco = new THREE.Group();
  loco.name = 'Train_Locomotive';
  root.add(loco);
  cars.push(loco);

  addBogie(loco, -4.0);
  addBogie(loco, 4.0);
  // Heavy steel underframe + front & rear cowcatchers
  add(loco, track(new THREE.BoxGeometry(2.75, 0.44, 13.8)), darkSteel, 0, 1.04, 0);
  add(loco, track(new THREE.BoxGeometry(2.62, 0.72, 0.48)), yellowStripe, 0, 0.74, 7.05, 0.22, 0, 0);
  add(loco, track(new THREE.BoxGeometry(2.62, 0.72, 0.48)), yellowStripe, 0, 0.74, -7.05, -0.22, 0, 0);

  // Main Locomotive Body Hull + Yellow Ukrainian Stripe + Rooftop Fans
  add(loco, track(new THREE.BoxGeometry(2.72, 2.45, 13.4)), bodyMat, 0, 2.48, 0);
  add(loco, track(new THREE.BoxGeometry(2.78, 0.28, 13.48)), yellowStripe, 0, 1.56, 0);
  add(loco, track(new THREE.BoxGeometry(2.28, 0.32, 12.6)), darkSteel, 0, 3.84, 0);
  for (const fz of [-2.4, 0, 2.4]) {
    add(loco, track(new THREE.CylinderGeometry(0.55, 0.58, 0.22, 16)), darkSteel, 0, 4.08, fz);
  }
  // Dual-cab windshields, side windows & headlamps (+Z front, -Z rear)
  const lampGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14)).rotateX(Math.PI / 2);
  const searchGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 16)).rotateX(Math.PI / 2);
  for (const end of [-1, 1]) {
    add(loco, track(new THREE.BoxGeometry(2.28, 0.88, 0.08)), glassMat, 0, 2.94, end * 6.72);
    for (const side of [-1, 1]) {
      add(loco, track(new THREE.BoxGeometry(0.08, 0.82, 1.55)), glassMat, side * 1.38, 2.94, end * 5.2);
      add(loco, lampGeo, end > 0 ? headMat : tailMat, side * 0.92, 1.68, end * 6.76);
    }
    add(loco, searchGeo, headMat, 0, 3.54, end * 6.62);
  }
  // Livery nameplate on both sides (rotated to face ±X)
  for (const side of [-1, 1]) {
    add(loco, track(new THREE.BoxGeometry(0.04, 0.86, 4.8)), decalMat, side * 1.38, 2.48, 0);
  }

  // =========================================================================
  // 2. COUPLED OPEN-TOP GRAIN GONDOLA / TRAILER RAILCARS (hollow open bed like a grain trailer!)
  // =========================================================================
  const wagonCount = opts?.wagonCount ?? 3;
  const grainMeshes: THREE.Mesh[] = [];
  const chassisGeo = track(new THREE.BoxGeometry(2.68, 0.34, 11.4));
  const couplerGeo = track(new THREE.BoxGeometry(0.34, 0.22, 1.8));
  const floorGeo = track(new THREE.BoxGeometry(2.58, 0.14, 10.4));
  const sideWallGeo = track(new THREE.BoxGeometry(0.12, 1.88, 10.6));
  const endWallGeo = track(new THREE.BoxGeometry(2.74, 1.88, 0.12));
  const topRimSideGeo = track(new THREE.BoxGeometry(0.18, 0.10, 10.7));
  const topRimEndGeo = track(new THREE.BoxGeometry(2.80, 0.10, 0.18));
  const ribSideGeo = track(new THREE.BoxGeometry(0.08, 1.86, 0.14));
  const grainFillGeo = track(new THREE.BoxGeometry(2.44, 1.56, 10.2));
  const grainCrownGeo = track(new THREE.CylinderGeometry(1.18, 1.24, 10.1, 10, 1, false, 0, Math.PI));
  grainCrownGeo.rotateZ(Math.PI / 2);
  grainCrownGeo.rotateY(Math.PI / 2);
  const darkFloorMat = track(new THREE.MeshStandardMaterial({ color: 0x3b3733, roughness: 0.88, metalness: 0.3 }));

  for (let wi = 0; wi < wagonCount; wi++) {
    const car = new THREE.Group();
    car.name = `Train_OpenGrainWagon_${wi + 1}`;
    root.add(car);
    cars.push(car);

    // Front coupler linking toward previous car (+Z)
    add(car, couplerGeo, darkSteel, 0, 1.02, 6.2);
    addBogie(car, -3.6);
    addBogie(car, 3.6);
    add(car, chassisGeo, darkSteel, 0, 1.02, 0);
    // Open hollow interior floor deck (clearly visible when empty!)
    add(car, floorGeo, darkFloorMat, 0, 1.24, 0);
    // 4 Thin Hollow Perimeter Walls + Top Structural Rim Rails (OPEN TOP!)
    for (const side of [-1, 1]) {
      add(car, sideWallGeo, wagonMat, side * 1.31, 2.18, 0);
      add(car, topRimSideGeo, darkSteel, side * 1.31, 3.14, 0);
      for (let rib = -4.2; rib <= 4.3; rib += 2.1) {
        add(car, ribSideGeo, darkSteel, side * 1.39, 2.18, rib);
      }
    }
    for (const end of [-1, 1]) {
      add(car, endWallGeo, wagonMat, 0, 2.18, end * 5.24);
      add(car, topRimEndGeo, darkSteel, 0, 3.14, end * 5.24);
    }

    // Dynamic heaped golden grain cargo inside the open wagon (invisible when empty, heaped full when loaded!)
    const grainFill = add(car, grainFillGeo, grainMat, 0, 2.08, 0);
    const grainCrown = add(car, grainCrownGeo, grainMat, 0, 2.86, 0);
    grainCrown.scale.set(1, 0.36, 1);
    grainFill.visible = false;
    grainCrown.visible = false;
    grainMeshes.push(grainFill, grainCrown);
  }

  return {
    root,
    cars,
    wheels,
    setGrainLoaded: (loaded: boolean) => {
      for (const gm of grainMeshes) gm.visible = loaded;
    },
    setHeadlights: (on: boolean) => {
      headMat.emissiveIntensity = on ? 2.4 : 0.6;
    },
    dispose: () => {
      for (const d of disposable) d.dispose();
    },
  };
}
