import * as THREE from 'three';
import type { ImplementKind } from '../game/types';
import { createDetailedWheel } from '../vehicles/wheelAndBadgeUtils';

export interface TillageImplementRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  toolBar: THREE.Group;
  setDropProgress: (progress: number) => void;
  dispose: () => void;
}

export function buildTillageImplement(
  kind: Extract<ImplementKind, 'plow_5furrow' | 'cultivator_kps4'>,
  paintHex: string,
): TillageImplementRig {
  const disposable: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposable.push(x);
    return x;
  };
  const root = new THREE.Group();
  root.name = kind === 'plow_5furrow' ? 'Plow_Kuhn_5Furrow' : 'Cultivator_KPS4';

  const effectiveHex =
    kind === 'plow_5furrow' && paintHex.toLowerCase() === '#9e1f19'
      ? '#dd3b14' // Iconic Kuhn bright orange-red
      : kind === 'cultivator_kps4' && paintHex.toLowerCase() === '#9e1f19'
        ? '#cf261e' // Iconic crimson red cultivator frame
        : paintHex;

  const paint = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(effectiveHex),
      roughness: 0.36,
      metalness: 0.24,
      clearcoat: 0.55,
    }),
  );
  const darkSteel = track(new THREE.MeshStandardMaterial({ color: 0x262a2f, roughness: 0.42, metalness: 0.72 }));
  const glossMoldboard = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2c3238,
      roughness: 0.22,
      metalness: 0.82,
      clearcoat: 0.5,
      side: THREE.DoubleSide,
    }),
  );
  const chrome = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 }));
  const rubber = track(new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.92 }));
  const hoseMat = track(new THREE.MeshStandardMaterial({ color: 0x141618, roughness: 0.82 }));
  const wheels: THREE.Group[] = [];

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

  const addBeam = (
    parent: THREE.Object3D,
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    w: number,
    d: number,
    mat: THREE.Material,
  ) => {
    const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
    const geo = track(new THREE.BoxGeometry(w, v1.distanceTo(v2), d));
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(v1).add(v2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const toolBar = new THREE.Group();
  root.add(toolBar);

  if (kind === 'plow_5furrow') {
    // =========================================================================
    // KUHN 5-FURROW REVERSIBLE PLOW (matching uploaded photo 2!)
    // Hitch ring at (0, 0.42, 0), plow extends backward along -Z
    // =========================================================================
    // 3-Point Hitch Headstock Tower & Hydraulic Turnover Cylinder
    add(root, track(new THREE.TorusGeometry(0.05, 0.015, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
    add(root, track(new THREE.BoxGeometry(0.92, 0.14, 0.14)), paint, 0, 0.46, -0.18);
    add(root, track(new THREE.BoxGeometry(0.24, 0.92, 0.22)), paint, 0, 0.86, -0.32);
    add(root, track(new THREE.BoxGeometry(0.32, 0.28, 0.56)), paint, 0, 0.72, -0.62);
    // Hydraulic turnover cylinder + chrome rod
    add(root, track(new THREE.CylinderGeometry(0.055, 0.055, 0.52, 12)).rotateX(Math.PI / 2), paint, 0.24, 0.82, -0.58);
    add(root, track(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 10)).rotateX(Math.PI / 2), chrome, 0.24, 0.82, -0.32);

    toolBar.position.set(0, 0.68, -0.78);

    // Diagonal heavy Kuhn square main beam spanning back-left for 5 staggered furrows
    addBeam(toolBar, [0, 0.04, 0], [-1.35, 0.04, -3.55], 0.18, 0.18, paint);
    // Parallel offset stabilizer link
    addBeam(toolBar, [0.22, 0.08, -0.05], [-0.45, 0.08, -1.65], 0.07, 0.07, paint);

    // Sculpted curved moldboard shape (matching the glossy swept-wing Kuhn blades!)
    const mbShape = new THREE.Shape();
    mbShape.moveTo(0, 0);
    mbShape.quadraticCurveTo(0.28, 0.24, 0.76, 0.34);
    mbShape.lineTo(0.84, 0.14);
    mbShape.quadraticCurveTo(0.38, -0.06, 0.08, -0.18);
    mbShape.closePath();
    const mbGeo = track(
      new THREE.ExtrudeGeometry(mbShape, {
        depth: 0.035,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      }),
    );

    const skimmerGeo = track(new THREE.BoxGeometry(0.26, 0.14, 0.03));

    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const bx = THREE.MathUtils.lerp(-0.12, -1.32, t);
      const bz = THREE.MathUtils.lerp(-0.28, -3.45, t);

      // Heavy Kuhn orange leg mount bracket on main beam
      add(toolBar, track(new THREE.BoxGeometry(0.14, 0.34, 0.26)), paint, bx, 0.04, bz);

      // DOUBLE-SIDED REVERSIBLE PLOW BODIES (lower working body + upper mirrored reversible body!)
      for (const vert of [-1, 1] as const) {
        const yOff = vert * 0.42;
        // Curved orange leg standard
        add(toolBar, track(new THREE.BoxGeometry(0.08, 0.62, 0.16)), paint, bx + 0.08, yOff * 0.72, bz - 0.06, vert * 0.18, 0, 0);
        // Glossy dark steel curved moldboard wing
        const wing = add(toolBar, mbGeo, glossMoldboard, bx + 0.06, yOff * 1.15, bz - 0.04, vert < 0 ? 0.12 : Math.PI - 0.12, -0.62, 0);
        wing.scale.set(1, vert < 0 ? 1 : -1, 1);
        // Share point & landslide
        add(toolBar, track(new THREE.BoxGeometry(0.38, 0.06, 0.05)), darkSteel, bx + 0.12, yOff * 1.38, bz + 0.06, 0, -0.58, 0);
        // Front skimmer / trashboard coulter
        add(toolBar, track(new THREE.BoxGeometry(0.05, 0.34, 0.08)), paint, bx + 0.22, yOff * 0.76, bz + 0.24);
        add(toolBar, skimmerGeo, glossMoldboard, bx + 0.24, yOff * 1.05, bz + 0.24, 0, -0.52, 0);
      }
    }

    // Rear Detailed Treaded + Bolted Depth Gauge Wheel mounted at tail of Kuhn plow beam
    const depthWheel = createDetailedWheel(track, {
      radius: 0.34,
      width: 0.22,
      side: -1,
      style: 'implement',
      rimMat: paint,
      tireMat: rubber,
      lugMat: hoseMat,
      hubMat: darkSteel,
      boltMat: chrome,
      lugCount: 12,
      boltCount: 6,
    });
    depthWheel.position.set(-1.55, 0.34, -4.35);
    root.add(depthWheel);
    wheels.push(depthWheel);
    addBeam(root, [-1.32, 0.72, -4.18], [-1.55, 0.34, -4.35], 0.08, 0.08, paint);

    return {
      root,
      wheels,
      toolBar,
      setDropProgress: (progress) => {
        const c = Math.max(0, Math.min(1, progress));
        toolBar.position.y = THREE.MathUtils.lerp(0.84, 0.56, c);
      },
      dispose: () => disposable.forEach((x) => x.dispose()),
    };
  }

  // ===========================================================================
  // KPS-4 WIDE TRAILED CULTIVATOR (matching uploaded photo 5!)
  // ===========================================================================
  // Triangular A-frame Drawbar with Hitch Ring at (0, 0.42, 0) + Hydraulic Lift Cylinder + Hoses
  add(root, track(new THREE.TorusGeometry(0.05, 0.015, 8, 16)), darkSteel, 0, 0.42, 0, Math.PI / 2, 0, 0);
  addBeam(root, [0, 0.44, 0], [0.95, 0.68, -1.65], 0.10, 0.10, paint);
  addBeam(root, [0, 0.44, 0], [-0.95, 0.68, -1.65], 0.10, 0.10, paint);
  addBeam(root, [0, 0.48, -0.45], [0, 0.76, -1.65], 0.08, 0.08, paint);
  // Hydraulic pitch cylinder on drawbar
  add(root, track(new THREE.CylinderGeometry(0.045, 0.045, 0.58, 10)).rotateX(Math.PI / 2), darkSteel, 0, 0.72, -1.05, -0.22, 0, 0);
  add(root, track(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8)).rotateX(Math.PI / 2), chrome, 0, 0.62, -0.68, -0.22, 0, 0);

  // Curved Black Hydraulic Hoses looping from drawbar to main frame (iconic look from photo 5!)
  for (const side of [-1, 1]) {
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.06, 0.48, -0.08),
      new THREE.Vector3(side * 0.35, 0.34, -0.75),
      new THREE.Vector3(side * 0.55, 0.46, -1.35),
      new THREE.Vector3(side * 0.42, 0.74, -1.85),
    ]);
    add(root, track(new THREE.TubeGeometry(hoseCurve, 18, 0.014, 6, false)), hoseMat);
  }

  // Wide Red Tubular Lattice Frame (4.2m working width!)
  toolBar.position.set(0, 0.72, -1.65);
  const frameW = 4.2;
  const rowZs = [0, -0.58, -1.16, -1.72];
  for (const rz of rowZs) {
    add(toolBar, track(new THREE.BoxGeometry(frameW, 0.10, 0.10)), paint, 0, 0, rz);
  }
  for (const rx of [-2.05, -1.02, 0, 1.02, 2.05]) {
    add(toolBar, track(new THREE.BoxGeometry(0.10, 0.10, 1.82)), paint, rx, 0, -0.86);
  }
  // Wing-fold hydraulic lift cylinders on top of frame
  for (const side of [-1, 1]) {
    add(toolBar, track(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 10)).rotateZ(Math.PI / 2), darkSteel, side * 1.15, 0.16, -0.58);
    add(toolBar, track(new THREE.CylinderGeometry(0.024, 0.024, 0.50, 8)).rotateZ(Math.PI / 2), chrome, side * 1.52, 0.16, -0.58);
  }

  // 3 Staggered Rows of Curved Black Spring S-Tines with Triangular Duckfoot Sweeps!
  const tineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0, -0.14, 0.08),
    new THREE.Vector3(0, -0.34, -0.08),
    new THREE.Vector3(0, -0.54, 0.05),
  ]);
  const tineGeo = track(new THREE.TubeGeometry(tineCurve, 12, 0.018, 6, false));
  const sweepGeo = track(new THREE.ConeGeometry(0.12, 0.18, 3));
  sweepGeo.rotateX(Math.PI / 2);

  for (let row = 0; row < 3; row++) {
    const count = row === 1 ? 7 : 6;
    const rz = -0.14 - row * 0.56;
    for (let c = 0; c < count; c++) {
      const tx = ((c / (count - 1)) - 0.5) * (frameW - 0.45);
      // Mounting clamp + curved S-tine + duckfoot sweep
      add(toolBar, track(new THREE.BoxGeometry(0.09, 0.14, 0.14)), darkSteel, tx, 0, rz);
      add(toolBar, tineGeo, darkSteel, tx, -0.02, rz);
      add(toolBar, sweepGeo, glossMoldboard, tx, -0.56, rz + 0.06);
    }
  }

  // Rear Toothed Crumbler Roller / Bar Harrow behind frame (matching photo 5!)
  const rollerZ = -2.26;
  for (const rx of [-1.95, 0, 1.95]) {
    addBeam(toolBar, [rx, 0.04, -1.72], [rx, -0.34, rollerZ], 0.06, 0.06, paint);
  }
  const rollerGroup = new THREE.Group();
  rollerGroup.position.set(0, -0.36, rollerZ);
  toolBar.add(rollerGroup);
  add(rollerGroup, track(new THREE.CylinderGeometry(0.04, 0.04, frameW - 0.1, 10)).rotateZ(Math.PI / 2), darkSteel);
  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2;
    add(
      rollerGroup,
      track(new THREE.BoxGeometry(frameW - 0.16, 0.025, 0.025)),
      darkSteel,
      0,
      Math.cos(a) * 0.18,
      Math.sin(a) * 0.18,
    );
  }
  wheels.push(rollerGroup);

  // Pair of Detailed Treaded + Bolted Transport Support Wheels under center frame
  for (const side of [-1, 1] as const) {
    const tw = createDetailedWheel(track, {
      radius: 0.36,
      width: 0.22,
      side,
      style: 'implement',
      rimMat: paint,
      tireMat: rubber,
      lugMat: hoseMat,
      hubMat: darkSteel,
      boltMat: chrome,
      lugCount: 14,
      boltCount: 6,
    });
    tw.position.set(side * 1.25, 0.36, -2.55);
    root.add(tw);
    wheels.push(tw);
  }

  return {
    root,
    wheels,
    toolBar,
    setDropProgress: (progress) => {
      const c = Math.max(0, Math.min(1, progress));
      toolBar.position.y = THREE.MathUtils.lerp(0.80, 0.56, c);
    },
    dispose: () => disposable.forEach((x) => x.dispose()),
  };
}
