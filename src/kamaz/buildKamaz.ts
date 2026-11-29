import * as THREE from 'three';
import { KAMAZ_DEFAULT_COLORS, KAMAZ_SPECS } from '../game/config';
import type { CargoType } from '../game/types';
import type { NivaMaterials } from '../niva/materials';

export interface KamazWheelAssembly {
  steerPivot: THREE.Group;
  spinGroup: THREE.Group;
  isFront: boolean;
}

export interface KamazRig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  cabTiltPivot: THREE.Group;
  doorLeftPivot: THREE.Group;
  doorRightPivot: THREE.Group;
  bedPivot: THREE.Group;
  tailgatePivot: THREE.Group;
  wheels: KamazWheelAssembly[];
  cargoGrainMesh: THREE.Mesh;
  cargoHayGroup: THREE.Group;
  cargoSunflowerGroup: THREE.Group;
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  cabPaintMat: THREE.MeshPhysicalMaterial;
  cabInnerMat: THREE.MeshStandardMaterial;
  bedPaintMat: THREE.MeshStandardMaterial;
  setCargo: (cargo: CargoType) => void;
  setLightingState: (headlightsOn: boolean, blinkOn: boolean) => void;
  dispose: () => void;
}

function makeKamazBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#33363d';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '900 78px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KAMAZ', c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeKamazPlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F2F4F7';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#111827';
  ctx.font = '800 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('КА 5321 МФ', 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildKamaz(
  mats: NivaMaterials,
  opts?: { cabHex?: string; includeHeadlightSpots?: boolean },
): KamazRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const root = new THREE.Group();
  root.name = 'Kamaz_53215';

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const cabHex = opts?.cabHex ?? KAMAZ_DEFAULT_COLORS.cabOrange;
  const cabPair = mats.createZilCabMaterial(cabHex);
  const cabPaintMat = cabPair.cab;
  const cabInnerMat = cabPair.inner;
  const bedPaintMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(cabHex).multiplyScalar(0.94),
      roughness: 0.45,
      metalness: 0.14,
    }),
  );

  const woodExtMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcfb182, roughness: 0.88, metalness: 0.02 }),
  );
  const fenderMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.72, metalness: 0.12 }),
  );
  const hubMat = track(
    new THREE.MeshStandardMaterial({ color: 0x92999e, roughness: 0.36, metalness: 0.72 }),
  );

  const badgeTex = track(makeKamazBadgeTexture());
  const badgeMat = track(
    new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.35, metalness: 0.2 }),
  );
  const plateTex = track(makeKamazPlateTexture());
  const plateMat = track(
    new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4, metalness: 0.1 }),
  );

  const roofBeaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xea7615,
      emissive: 0xff7b00,
      emissiveIntensity: 0.15,
      roughness: 0.22,
    }),
  );
  const fogLampMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef5ff,
      emissive: 0xfff3d0,
      emissiveIntensity: 0.12,
      roughness: 0.14,
    }),
  );
  const headBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff5db,
      emissive: 0xffdf9e,
      emissiveIntensity: 0.12,
      roughness: 0.18,
    }),
  );
  const turnMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe06d12,
      emissive: 0xff7b00,
      emissiveIntensity: 0.1,
      roughness: 0.25,
    }),
  );
  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa61515,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.08,
      roughness: 0.25,
    }),
  );

  const addMesh = (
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

  // =========================================================================
  // 1. 6x4 CHASSIS LADDER FRAME, AXLES, FUEL TANK & AIR TANKS
  // =========================================================================
  for (const sx of [-0.43, 0.43]) {
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.24, 6.75)), mats.chassisSteel, sx, 0.72, -0.35);
  }
  for (const cz of [2.85, 1.85, 0.35, -1.35, -2.65, -3.60]) {
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.92, 0.18, 0.10)), mats.chassisSteel, 0, 0.72, cz);
  }

  // Front steer axle + Tandem rear axles (midAxleZ & rearAxleZ)
  for (const az of [KAMAZ_SPECS.frontAxleZ, KAMAZ_SPECS.midAxleZ, KAMAZ_SPECS.rearAxleZ]) {
    addMesh(
      tiltGroup,
      track(new THREE.CylinderGeometry(0.085, 0.085, 1.88, 12)).rotateZ(Math.PI / 2),
      mats.chassisSteel,
      0,
      KAMAZ_SPECS.wheelRadius,
      az,
    );
    if (az < 0) {
      addMesh(
        tiltGroup,
        track(new THREE.SphereGeometry(0.17, 12, 10)),
        mats.chassisSteel,
        0,
        KAMAZ_SPECS.wheelRadius,
        az,
      );
    }
  }

  // Large Left Cylindrical Fuel Tank (+X side between cab & mid axle)
  const fuelTank = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.28, 0.28, 1.32, 20)).rotateX(Math.PI / 2),
    fenderMat,
  );
  fuelTank.position.set(0.84, 0.68, 0.05);
  fuelTank.castShadow = true;
  tiltGroup.add(fuelTank);
  for (const bz of [-0.38, 0.48]) {
    addMesh(
      tiltGroup,
      track(new THREE.TorusGeometry(0.285, 0.02, 8, 22)),
      mats.chassisSteel,
      0.84,
      0.68,
      bz,
    );
  }
  // Fuel filler neck & straps
  addMesh(tiltGroup, track(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12)), mats.chrome, 0.84, 0.97, 0.45);
  // Side Exhaust Pipe
  addMesh(
    tiltGroup,
    track(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 12)).rotateX(Math.PI / 2),
    mats.exhaustMetal,
    0.58,
    0.44,
    -0.35,
  );

  // Right Battery Box + Air Reservoirs (-X side)
  addMesh(tiltGroup, track(new THREE.BoxGeometry(0.36, 0.34, 0.62)), fenderMat, -0.78, 0.66, 0.25);
  for (const ry of [0.58, 0.78]) {
    addMesh(
      tiltGroup,
      track(new THREE.CylinderGeometry(0.12, 0.12, 0.78, 14)).rotateX(Math.PI / 2),
      mats.chassisSteel,
      -0.78,
      ry,
      -0.42,
    );
  }

  // =========================================================================
  // 2. SIX HEAVY 6x4 WHEELS (Front Single Steer + Tandem Dual Rear Wheels)
  // =========================================================================
  const wheels: KamazWheelAssembly[] = [];

  const createKamazWheel = (isFront: boolean, isLeft: boolean, zPos: number): KamazWheelAssembly => {
    const steerPivot = new THREE.Group();
    const xCenter = isLeft
      ? isFront
        ? KAMAZ_SPECS.frontTrackWidth * 0.5
        : KAMAZ_SPECS.rearTrackWidth * 0.5
      : -(isFront ? KAMAZ_SPECS.frontTrackWidth * 0.5 : KAMAZ_SPECS.rearTrackWidth * 0.5);
    steerPivot.position.set(xCenter, KAMAZ_SPECS.wheelRadius, zPos);
    tiltGroup.add(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    const R = KAMAZ_SPECS.wheelRadius;
    const W = KAMAZ_SPECS.tireWidth;
    const rimR = KAMAZ_SPECS.rimRadius;
    const outSign = isLeft ? 1 : -1;

    const addSingleTire = (xOff: number) => {
      const hw = W * 0.45;
      const pts: THREE.Vector2[] = [
        new THREE.Vector2(rimR - 0.015, -hw * 0.86),
        new THREE.Vector2(rimR + 0.055, -hw),
        new THREE.Vector2(R - 0.045, -hw),
        new THREE.Vector2(R - 0.008, -hw * 0.78),
        new THREE.Vector2(R, 0),
        new THREE.Vector2(R - 0.008, hw * 0.78),
        new THREE.Vector2(R - 0.045, hw),
        new THREE.Vector2(rimR + 0.055, hw),
        new THREE.Vector2(rimR - 0.015, hw * 0.86),
      ];
      const swGeo = track(new THREE.LatheGeometry(pts, 36));
      swGeo.rotateZ(-Math.PI / 2);
      const swMesh = new THREE.Mesh(swGeo, mats.tireSidewallRubber);
      swMesh.position.x = xOff;
      swMesh.castShadow = true;
      swMesh.receiveShadow = true;
      spinGroup.add(swMesh);

      const bandGeo = track(new THREE.CylinderGeometry(R, R, W * 0.76, 36, 1, true));
      bandGeo.rotateZ(Math.PI / 2);
      const bandMesh = new THREE.Mesh(bandGeo, mats.tireTreadRubber);
      bandMesh.position.x = xOff;
      bandMesh.castShadow = true;
      spinGroup.add(bandMesh);

      // Full-width snug steel wheel barrel seated tightly inside the tire bead (ZERO gap between tire & rim!)
      const barrelGeo = track(new THREE.CylinderGeometry(rimR + 0.012, rimR + 0.012, W * 0.86, 28)).rotateZ(Math.PI / 2);
      const barrelMesh = new THREE.Mesh(barrelGeo, hubMat);
      barrelMesh.position.x = xOff;
      barrelMesh.castShadow = true;
      spinGroup.add(barrelMesh);

      // Raised outer steel rim bead ring flush against the rubber sidewall
      const beadRingGeo = track(new THREE.TorusGeometry(rimR + 0.006, 0.016, 8, 28));
      beadRingGeo.rotateY(Math.PI / 2);
      const beadRing = new THREE.Mesh(beadRingGeo, hubMat);
      beadRing.position.x = xOff + outSign * (hw * 0.84);
      spinGroup.add(beadRing);
    };

    if (isFront) {
      addSingleTire(0);
      // Center planetary hub & 10-stud lug ring flush on the steel wheel face
      const hub = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.145, 0.155, 0.16, 18)).rotateZ(Math.PI / 2),
        hubMat,
      );
      hub.position.x = outSign * 0.10;
      spinGroup.add(hub);
      const hubCap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.085, 0.095, 0.08, 16)).rotateZ(Math.PI / 2),
        mats.chassisSteel,
      );
      hubCap.position.x = outSign * 0.17;
      spinGroup.add(hubCap);
      for (let s = 0; s < 10; s++) {
        const a = (s / 10) * Math.PI * 2;
        const lug = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 6)).rotateZ(Math.PI / 2),
          mats.chrome,
        );
        lug.position.set(outSign * 0.16, Math.cos(a) * 0.195, Math.sin(a) * 0.195);
        spinGroup.add(lug);
      }
    } else {
      // Tandem rear dual tires (спарка) — both inner & outer tires have snug full-width steel rims!
      addSingleTire(-outSign * 0.17);
      addSingleTire(outSign * 0.17);
      // Inner spacer drum connecting dual wheel rims seamlessly
      const spacer = new THREE.Mesh(
        track(new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.36, 20)).rotateZ(Math.PI / 2),
        mats.chassisSteel,
      );
      spinGroup.add(spacer);
      // Outer recessed rear hub + planetary axle cap
      const axleCap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.145, 0.16, 0.24, 16)).rotateZ(Math.PI / 2),
        mats.chassisSteel,
      );
      axleCap.position.x = outSign * 0.22;
      spinGroup.add(axleCap);
      for (let s = 0; s < 10; s++) {
        const a = (s / 10) * Math.PI * 2;
        const lug = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 6)).rotateZ(Math.PI / 2),
          mats.chrome,
        );
        lug.position.set(outSign * 0.29, Math.cos(a) * 0.195, Math.sin(a) * 0.195);
        spinGroup.add(lug);
      }
    }

    return { steerPivot, spinGroup, isFront };
  };

  wheels.push(createKamazWheel(true, true, KAMAZ_SPECS.frontAxleZ));
  wheels.push(createKamazWheel(true, false, KAMAZ_SPECS.frontAxleZ));
  wheels.push(createKamazWheel(false, true, KAMAZ_SPECS.midAxleZ));
  wheels.push(createKamazWheel(false, false, KAMAZ_SPECS.midAxleZ));
  wheels.push(createKamazWheel(false, true, KAMAZ_SPECS.rearAxleZ));
  wheels.push(createKamazWheel(false, false, KAMAZ_SPECS.rearAxleZ));

  // Front Black Full-Width Wheel Arches + Mudflaps (covers full front tire width & meets cab bottom cleanly at y = 1.18!)
  for (const side of [-1, 1]) {
    const archShape = new THREE.Shape();
    // Outer radius 0.645 from y=0.54 reaches y=1.185 — welded seamlessly flush to cab bottom (y=1.18), zero inside cab!
    archShape.absarc(0, 0, 0.645, 0.12, Math.PI - 0.12, false);
    archShape.absarc(0, 0, 0.585, Math.PI - 0.12, 0.12, true);
    archShape.closePath();
    // Depth 0.36 spans full tire width from inner wheel edge (0.82) to outer flare (1.18)
    const archGeo = track(new THREE.ExtrudeGeometry(archShape, { depth: 0.36, bevelEnabled: false }));
    archGeo.rotateY(Math.PI / 2);
    const arch = new THREE.Mesh(archGeo, fenderMat);
    arch.position.set(side > 0 ? 0.82 : -1.18, KAMAZ_SPECS.wheelRadius, KAMAZ_SPECS.frontAxleZ);
    arch.castShadow = true;
    tiltGroup.add(arch);
    // Front wheel rear mudflap aligned cleanly with rear edge of front arch
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.36, 0.44, 0.04)), fenderMat, side * 1.00, 0.42, 1.22);
  }

  // Rear Tandem Mudguard Wings (cleanly above rear dual tires y=1.08, strictly BELOW dump bed floor y=1.28!)
  for (const side of [-1, 1]) {
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.62, 0.045, 2.62)), fenderMat, side * 0.95, 1.15, -2.0);
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.62, 0.52, 0.04)), fenderMat, side * 0.95, 0.44, -3.32);
    // Mudguard support brackets mounted to chassis rails
    for (const bz of [-1.05, -2.0, -2.95]) {
      addMesh(tiltGroup, track(new THREE.BoxGeometry(0.54, 0.05, 0.05)), mats.chassisSteel, side * 0.70, 1.09, bz);
    }
  }

  // Steel dump-body sub-frame longitudinal rails between main chassis (y=0.84) and elevated dump bed (y=1.28)
  for (const sx of [-0.43, 0.43]) {
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.11, 0.42, 4.35)), mats.chassisSteel, sx, 1.05, -1.42);
  }

  // =========================================================================
  // 3. CABIN OVER ENGINE (KAMAZ-53215 FORWARD-TILTING CAB + ENGINE UNDERNEATH)
  // =========================================================================
  // V8 Diesel Engine Block sitting directly on front chassis frame under cab
  addMesh(tiltGroup, track(new THREE.BoxGeometry(0.76, 0.56, 1.05)), mats.engineBlock, 0, 1.02, 1.92);
  addMesh(tiltGroup, track(new THREE.BoxGeometry(0.84, 0.14, 0.92)), mats.engineBlueFilter, 0, 1.32, 1.92);
  addMesh(tiltGroup, track(new THREE.BoxGeometry(0.72, 0.54, 0.10)), mats.radiatorCore, 0, 1.08, 2.58);

  // Heavy Front Channel Bumper with white plate, twin rectangular headlights, orange side blinkers, and twin bottom square fog lamps
  const bumper = new THREE.Group();
  bumper.position.set(0, 0.80, 2.95);
  tiltGroup.add(bumper);
  addMesh(bumper, track(new THREE.BoxGeometry(2.36, 0.30, 0.24)), fenderMat, 0, 0, 0);
  // White front plate
  addMesh(bumper, track(new THREE.BoxGeometry(0.56, 0.13, 0.02)), plateMat, 0, -0.01, 0.125);
  // Inset Headlights + Orange Vertical Blinker Slats
  for (const side of [-1, 1]) {
    addMesh(bumper, track(new THREE.BoxGeometry(0.28, 0.17, 0.04)), mats.matteBlackPlastic, side * 0.82, 0, 0.11);
    addMesh(bumper, track(new THREE.BoxGeometry(0.22, 0.13, 0.02)), headBulbMat, side * 0.82, 0, 0.132);
    addMesh(bumper, track(new THREE.BoxGeometry(0.06, 0.15, 0.02)), turnMat, side * 1.02, 0, 0.13);
    // Twin bottom auxiliary fog lamps under bumper
    for (const fx of [0.70, 0.88]) {
      addMesh(bumper, track(new THREE.BoxGeometry(0.14, 0.10, 0.09)), mats.matteBlackPlastic, side * fx, -0.21, 0.06);
      addMesh(bumper, track(new THREE.BoxGeometry(0.12, 0.08, 0.02)), fogLampMat, side * fx, -0.21, 0.11);
    }
  }

  // Forward-tilting cab pivot (hinged at front bumper mount y=1.05, z=2.86)
  const cabTiltPivot = new THREE.Group();
  cabTiltPivot.position.set(0, 1.05, 2.86);
  tiltGroup.add(cabTiltPivot);

  const cabLocal = new THREE.Group();
  cabLocal.position.set(0, -1.05, -2.86);
  cabTiltPivot.add(cabLocal);

  // Lower cab nose & grille panel (bottom cleanly at y = 1.18, ABOVE front tires & wheel arches!)
  addMesh(cabLocal, track(new THREE.BoxGeometry(2.20, 0.72, 1.56)), cabPaintMat, 0, 1.54, 2.18);
  // Rear cab wall WITH genuine open rear window cutout so you can see backward from inside the cab!
  addMesh(cabLocal, track(new THREE.BoxGeometry(2.18, 0.82, 0.24)), cabPaintMat, 0, 1.59, 1.48); // lower rear wall
  addMesh(cabLocal, track(new THREE.BoxGeometry(2.18, 0.22, 0.24)), cabPaintMat, 0, 2.58, 1.48); // upper rear header
  for (const side of [-1, 1]) {
    addMesh(cabLocal, track(new THREE.BoxGeometry(0.42, 0.52, 0.24)), cabPaintMat, side * 0.88, 2.24, 1.48); // rear corner pillars
  }
  // Roof
  addMesh(cabLocal, track(new THREE.BoxGeometry(2.16, 0.14, 1.48)), cabPaintMat, 0, 2.74, 2.08);
  // Roof raised air scoop visor + 3 center amber lamps + 2 silver corner horns
  addMesh(cabLocal, track(new THREE.BoxGeometry(0.76, 0.09, 0.36)), cabPaintMat, 0, 2.85, 2.26);
  for (const lx of [-0.22, 0, 0.22]) {
    addMesh(cabLocal, track(new THREE.SphereGeometry(0.045, 10, 8)), roofBeaconMat, lx, 2.83, 2.52);
  }
  for (const side of [-1, 1]) {
    addMesh(cabLocal, track(new THREE.ConeGeometry(0.045, 0.24, 10)).rotateX(Math.PI / 2), mats.chrome, side * 0.94, 2.83, 2.48);
  }

  // Front Recessed Grille (3 horizontal slots + Black KAMAZ badge)
  addMesh(cabLocal, track(new THREE.BoxGeometry(1.74, 0.42, 0.06)), mats.matteBlackPlastic, 0, 1.46, 2.94);
  for (const gy of [1.34, 1.46, 1.58]) {
    addMesh(cabLocal, track(new THREE.BoxGeometry(1.70, 0.045, 0.04)), cabPaintMat, 0, gy, 2.965);
  }
  addMesh(cabLocal, track(new THREE.BoxGeometry(0.62, 0.13, 0.04)), badgeMat, 0, 1.60, 2.98);

  // Windshield Frame (A-pillars, Black Seal, Panoramic Glass & 3 Wipers)
  for (const side of [-1, 1]) {
    addMesh(cabLocal, track(new THREE.BoxGeometry(0.11, 0.84, 0.14)), cabPaintMat, side * 1.04, 2.29, 2.78, 0.16, 0, 0);
  }
  addMesh(cabLocal, track(new THREE.BoxGeometry(2.14, 0.11, 0.14)), cabPaintMat, 0, 2.69, 2.70);
  // Perimeter rubber gasket strips (NEVER a solid black slab blocking the windshield!)
  addMesh(cabLocal, track(new THREE.BoxGeometry(1.98, 0.045, 0.04)), mats.rubberTrim, 0, 2.64, 2.72, 0.16, 0, 0);
  addMesh(cabLocal, track(new THREE.BoxGeometry(1.98, 0.045, 0.04)), mats.rubberTrim, 0, 1.92, 2.83, 0.16, 0, 0);
  for (const side of [-1, 1]) {
    addMesh(cabLocal, track(new THREE.BoxGeometry(0.045, 0.74, 0.04)), mats.rubberTrim, side * 0.97, 2.28, 2.78, 0.16, 0, 0);
  }
  addMesh(cabLocal, track(new THREE.BoxGeometry(1.90, 0.70, 0.025)), mats.glass, 0, 2.28, 2.785, 0.16, 0, 0);
  for (const wx of [-0.54, 0.02, 0.56]) {
    addMesh(cabLocal, track(new THREE.BoxGeometry(0.42, 0.025, 0.02)), mats.matteBlackPlastic, wx, 1.96, 2.86, 0, 0, 0.35);
  }

  // Rear cab window & vertical black air intake duct behind cab
  addMesh(cabLocal, track(new THREE.BoxGeometry(1.34, 0.48, 0.025)), mats.glass, 0, 2.24, 1.48);
  addMesh(cabLocal, track(new THREE.BoxGeometry(0.12, 0.82, 0.18)), fenderMat, 1.12, 2.28, 1.38);

  // Detailed KAMAZ Cab Interior: sculpted dash with instrument gauges, angled steering column, 4-spoke wheel, gearshift & pedals!
  addMesh(cabLocal, track(new THREE.BoxGeometry(1.88, 0.34, 0.42)), mats.interiorDash, 0, 1.80, 2.52);
  addMesh(cabLocal, track(new THREE.BoxGeometry(0.68, 0.14, 0.12)), mats.matteBlackPlastic, 0.54, 1.98, 2.56); // gauge hood
  addMesh(cabLocal, track(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14)).rotateX(Math.PI / 2), headBulbMat, 0.38, 1.98, 2.49);
  addMesh(cabLocal, track(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14)).rotateX(Math.PI / 2), turnMat, 0.54, 1.98, 2.49);
  addMesh(cabLocal, track(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14)).rotateX(Math.PI / 2), fogLampMat, 0.69, 1.98, 2.49);
  // Tilted steering column + 4-spoke steering wheel + chrome center hub
  addMesh(cabLocal, track(new THREE.CylinderGeometry(0.032, 0.038, 0.52, 10)).rotateX(Math.PI / 2), mats.matteBlackPlastic, 0.54, 1.78, 2.50, 0.65, 0, 0);
  const kWheel = new THREE.Group();
  kWheel.position.set(0.54, 1.96, 2.34);
  kWheel.rotation.x = 0.65;
  cabLocal.add(kWheel);
  addMesh(kWheel, track(new THREE.TorusGeometry(0.24, 0.026, 10, 26)), mats.matteBlackPlastic);
  addMesh(kWheel, track(new THREE.CylinderGeometry(0.055, 0.055, 0.045, 14)).rotateX(Math.PI / 2), mats.chrome);
  for (let sp = 0; sp < 4; sp++) {
    const a = (sp * Math.PI) / 2;
    addMesh(kWheel, track(new THREE.BoxGeometry(0.018, 0.23, 0.016)), mats.matteBlackPlastic, Math.sin(a) * 0.115, Math.cos(a) * 0.115, 0, 0, 0, -a);
  }
  // Gearshift lever + knob + 3 floor pedals
  addMesh(cabLocal, track(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 8)), mats.chassisSteel, 0.18, 1.58, 2.18, -0.18, 0, 0);
  addMesh(cabLocal, track(new THREE.SphereGeometry(0.036, 10, 8)), mats.matteBlackPlastic, 0.18, 1.82, 2.13);
  for (const px of [0.38, 0.54, 0.68]) {
    addMesh(cabLocal, track(new THREE.BoxGeometry(0.075, 0.022, 0.13)), mats.matteBlackPlastic, px, 1.36, 2.48, -0.55, 0, 0);
  }
  addMesh(cabLocal, track(new THREE.BoxGeometry(0.54, 0.58, 0.48)), mats.seatMaterial, 0.54, 1.64, 1.88);
  addMesh(cabLocal, track(new THREE.BoxGeometry(0.54, 0.58, 0.48)), mats.seatMaterial, -0.54, 1.64, 1.88);

  // Left & Right Articulated Cab Doors + Vertical Black Mirrors
  const buildDoor = (side: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.10, 0, 2.66);
    cabLocal.add(pivot);

    addMesh(pivot, track(new THREE.BoxGeometry(0.08, 0.74, 0.94)), cabPaintMat, -side * 0.02, 1.54, -0.47);
    addMesh(pivot, track(new THREE.BoxGeometry(0.06, 0.78, 0.09)), cabPaintMat, -side * 0.02, 2.28, -0.05);
    addMesh(pivot, track(new THREE.BoxGeometry(0.06, 0.78, 0.09)), cabPaintMat, -side * 0.02, 2.28, -0.89);
    addMesh(pivot, track(new THREE.BoxGeometry(0.06, 0.08, 0.92)), cabPaintMat, -side * 0.02, 2.64, -0.47);
    addMesh(pivot, track(new THREE.BoxGeometry(0.025, 0.68, 0.76)), mats.glass, -side * 0.02, 2.27, -0.47);
    addMesh(pivot, track(new THREE.BoxGeometry(0.02, 0.04, 0.14)), mats.matteBlackPlastic, side * 0.03, 1.74, -0.78);
    // Side mirror bracket + dual vertical black housings
    addMesh(pivot, track(new THREE.BoxGeometry(0.22, 0.02, 0.02)), mats.matteBlackPlastic, side * 0.11, 2.30, -0.14);
    addMesh(pivot, track(new THREE.BoxGeometry(0.22, 0.02, 0.02)), mats.matteBlackPlastic, side * 0.11, 1.96, -0.14);
    addMesh(pivot, track(new THREE.BoxGeometry(0.06, 0.34, 0.16)), fenderMat, side * 0.22, 2.22, -0.14);
    addMesh(pivot, track(new THREE.BoxGeometry(0.06, 0.14, 0.15)), fenderMat, side * 0.22, 1.96, -0.14);

    return pivot;
  };
  const doorLeftPivot = buildDoor(1);
  const doorRightPivot = buildDoor(-1);

  // =========================================================================
  // 4. HEAVY RIBBED DUMP BED WITH WOOD RIM & DYNAMIC CARGO (CLEANLY ABOVE REAR WHEELS & FENDERS!)
  // =========================================================================
  const bedPivot = new THREE.Group();
  // Elevated cleanly at y = 1.28 so bed floor clears rear mudguards (y = 1.17) and dual tires (y = 1.08)!
  bedPivot.position.set(0, 1.28, -3.15);
  tiltGroup.add(bedPivot);

  const bedLen = 4.45;
  const bedW = 2.46;
  const bedLocal = new THREE.Group();
  bedLocal.position.set(0, 0, 1.75);
  bedPivot.add(bedLocal);

  // Steel bed floor + front visor bulkhead over cab gap
  addMesh(bedLocal, track(new THREE.BoxGeometry(bedW, 0.12, bedLen)), bedPaintMat, 0, 0.06, 0);
  addMesh(bedLocal, track(new THREE.BoxGeometry(bedW, 1.22, 0.10)), bedPaintMat, 0, 0.69, bedLen * 0.5 - 0.05);
  addMesh(bedLocal, track(new THREE.BoxGeometry(bedW + 0.04, 0.12, 0.32)), bedPaintMat, 0, 1.32, bedLen * 0.5 + 0.06);

  // Ribbed orange side walls + light wood extension top boards (NO black tarp roll on left edge!)
  for (const side of [-1, 1]) {
    addMesh(bedLocal, track(new THREE.BoxGeometry(0.09, 0.98, bedLen)), bedPaintMat, side * (bedW * 0.5 - 0.045), 0.60, 0);
    // Vertical structural ribs matching the KAMAZ-53215
    for (let r = -2; r <= 2; r++) {
      addMesh(
        bedLocal,
        track(new THREE.BoxGeometry(0.11, 1.00, 0.12)),
        bedPaintMat,
        side * (bedW * 0.5 - 0.01),
        0.60,
        r * 0.95,
      );
    }
    // Wood top rim
    addMesh(
      bedLocal,
      track(new THREE.BoxGeometry(0.075, 0.22, bedLen)),
      woodExtMat,
      side * (bedW * 0.5 - 0.045),
      1.20,
      0,
    );
  }

  // Swinging Rear Tailgate
  const tailgatePivot = new THREE.Group();
  tailgatePivot.position.set(0, 1.28, -bedLen * 0.5 + 0.05);
  bedLocal.add(tailgatePivot);
  addMesh(tailgatePivot, track(new THREE.BoxGeometry(bedW - 0.12, 1.12, 0.08)), bedPaintMat, 0, -0.57, 0);
  addMesh(tailgatePivot, track(new THREE.BoxGeometry(bedW - 0.14, 0.20, 0.06)), woodExtMat, 0, 0.06, 0);

  // Rear Taillights under frame
  for (const side of [-1, 1]) {
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.32, 0.12, 0.08)), fenderMat, side * 0.85, 0.70, -3.65);
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.14, 0.09, 0.02)), tailRedMat, side * 0.78, 0.70, -3.695);
    addMesh(tiltGroup, track(new THREE.BoxGeometry(0.12, 0.09, 0.02)), turnMat, side * 0.93, 0.70, -3.695);
  }

  // Dynamic Cargo Meshes inside KAMAZ dump bed
  const cargoGrainMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(bedW - 0.22, 0.65, bedLen - 0.24)),
    mats.grainGold,
  );
  cargoGrainMesh.position.set(0, 0.45, 0);
  cargoGrainMesh.visible = false;
  bedLocal.add(cargoGrainMesh);

  const cargoHayGroup = new THREE.Group();
  cargoHayGroup.visible = false;
  const hayMat = track(new THREE.MeshStandardMaterial({ color: 0xd9ad3c, roughness: 0.94 }));
  const baleGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 0.88, 14));
  baleGeo.rotateZ(Math.PI / 2);
  for (const [bx, by, bz] of [
    [-0.5, 0.55, 1.1],
    [0.5, 0.55, 1.1],
    [-0.5, 0.55, -0.05],
    [0.5, 0.55, -0.05],
    [-0.5, 0.55, -1.2],
    [0.5, 0.55, -1.2],
  ]) {
    const bale = new THREE.Mesh(baleGeo, hayMat);
    bale.position.set(bx, by, bz);
    bale.castShadow = true;
    cargoHayGroup.add(bale);
  }
  bedLocal.add(cargoHayGroup);

  const cargoSunflowerGroup = new THREE.Group();
  cargoSunflowerGroup.visible = false;
  const sfMat = track(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.92 }));
  const sfMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(bedW - 0.22, 0.68, bedLen - 0.24)),
    sfMat,
  );
  sfMesh.position.set(0, 0.46, 0);
  cargoSunflowerGroup.add(sfMesh);
  bedLocal.add(cargoSunflowerGroup);

  // =========================================================================
  // 5. HEADLIGHT SPOTLIGHTS & PUBLIC CONTROLS
  // =========================================================================
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff1d6, 0, 42, Math.PI / 5, 0.45, 1.2);
      spot.position.set(side * 0.82, 0.84, 3.08);
      const target = new THREE.Object3D();
      target.position.set(side * 0.65, 0.1, 14.0);
      tiltGroup.add(spot, target);
      spot.target = target;
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    return headlightSpots;
  };
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  const setCargo = (cargo: CargoType) => {
    cargoGrainMesh.visible = cargo === 'grain';
    cargoHayGroup.visible = cargo === 'hay';
    cargoSunflowerGroup.visible = cargo === 'sunflower';
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headBulbMat.emissiveIntensity = headlightsOn ? 4.2 : 0.12;
    fogLampMat.emissiveIntensity = headlightsOn ? 2.6 : 0.12;
    tailRedMat.emissiveIntensity = headlightsOn ? 2.8 : 0.08;
    turnMat.emissiveIntensity = blinkOn ? 3.2 : headlightsOn ? 0.4 : 0.1;
    roofBeaconMat.emissiveIntensity = blinkOn || headlightsOn ? 2.4 : 0.15;
    if (headlightSpots) {
      const intensity = headlightsOn ? 4.2 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  return {
    root,
    tiltGroup,
    cabTiltPivot,
    doorLeftPivot,
    doorRightPivot,
    bedPivot,
    tailgatePivot,
    wheels,
    cargoGrainMesh,
    cargoHayGroup,
    cargoSunflowerGroup,
    headlightSpots,
    ensureHeadlightSpots,
    cabPaintMat,
    cabInnerMat,
    bedPaintMat,
    setCargo,
    setLightingState,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
