import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/LAZ_699_New.glb`;

const SCALE = 0.94;
const Y_OFFSET = 0.01;
const WHEEL_RADIUS = 0.45 * SCALE; // 0.423

interface LazTemplate {
  scene: THREE.Group;
}

let cachedTemplate: LazTemplate | null = null;
let templatePromise: Promise<LazTemplate> | null = null;

function loadLazTemplate(): Promise<LazTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<LazTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        cachedTemplate = { scene: gltf.scene };
        resolve(cachedTemplate);
      },
      undefined,
      (err) => {
        templatePromise = null;
        reject(err);
      },
    );
  });

  return templatePromise;
}

function makeGeo(
  pos: number[],
  nrm: number[],
  uv: number[],
  center?: THREE.Vector3,
): THREE.BufferGeometry {
  if (center) {
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] -= center.x;
      pos[i + 1] -= center.y;
      pos[i + 2] -= center.z;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nrm.length > 0) geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  else geo.computeVertexNormals();
  if (uv.length > 0) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

export function buildLaz699FromGlb(
  paintHex: string,
  includeHeadlightSpots = true,
): AdditionalVehicleRig {
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    disposables.push(v);
    return v;
  };

  const lowerHex = paintHex.toLowerCase();
  const isDefaultAlpine = lowerHex === '#eef0f2' || lowerHex === '#eceee9' || lowerHex === '#f3f5f7';

  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isDefaultAlpine ? 0xffffff : paintHex),
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      side: THREE.FrontSide,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x88bdd6),
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const lampBackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6f9fc,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.12,
      roughness: 0.14,
      metalness: 0.05,
      side: THREE.FrontSide,
      toneMapped: false,
    }),
  );
  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff1e08,
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // Flush front headlights & amber turn pods
  for (const side of [-1, 1] as const) {
    addBox(tiltGroup, 0.28, 0.14, 0.04, lampBackMat, side * 0.86, 0.72, 5.01);
    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.058, 12)), headLensMat);
    lens.position.set(side * 0.80, 0.72, 5.035);
    tiltGroup.add(lens);
    const turn = new THREE.Mesh(track(new THREE.CircleGeometry(0.036, 10)), amberMat);
    turn.position.set(side * 0.94, 0.72, 5.035);
    tiltGroup.add(turn);
  }

  // Flush rear taillight clusters
  for (const side of [-1, 1] as const) {
    addBox(tiltGroup, 0.22, 0.16, 0.04, lampBackMat, side * 0.92, 0.82, -5.00);
    addBox(tiltGroup, 0.10, 0.11, 0.015, tailRedMat, side * 0.88, 0.82, -5.025);
    addBox(tiltGroup, 0.06, 0.11, 0.015, amberMat, side * 0.97, 0.82, -5.025);
  }

  // Full Soviet LAZ-699 «Турист» interior salon + window pillars
  const pillarMat = track(new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.65, metalness: 0.25 }));
  const floorMat = track(new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.88, metalness: 0.08 }));
  const wallMat = track(new THREE.MeshStandardMaterial({ color: 0x8c877c, roughness: 0.82, metalness: 0.06 }));
  const dashMat = track(new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.72, metalness: 0.16 }));
  const seatMat = track(new THREE.MeshStandardMaterial({ color: 0x7a242c, roughness: 0.84, metalness: 0.05 }));
  const headrestMat = track(new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 0.90 }));
  const rackMat = track(new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.55, metalness: 0.45 }));
  const railMat = track(new THREE.MeshStandardMaterial({ color: 0xd4c890, roughness: 0.35, metalness: 0.65 }));
  const domeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xffe8a3,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    }),
  );

  // Window pillars framing the panoramic glass
  addBox(tiltGroup, 0.05, 1.08, 0.06, pillarMat, 0, 2.06, 4.86); // front windshield center mullion
  for (const side of [-1, 1] as const) {
    addBox(tiltGroup, 0.07, 1.08, 0.07, pillarMat, side * 1.08, 2.06, 4.74); // front A-pillar
    addBox(tiltGroup, 0.07, 1.08, 0.07, pillarMat, side * 1.06, 2.06, -4.68); // rear corner pillar
    for (const pz of [3.75, 2.45, 1.15, -0.15, -1.45, -2.75, -4.05]) {
      addBox(tiltGroup, 0.055, 1.08, 0.065, pillarMat, side * 1.12, 2.06, pz);
    }
  }

  // Floor & interior lower side wall liners
  addBox(tiltGroup, 2.14, 0.06, 9.05, floorMat, 0, 0.94, 0.02);
  for (const side of [-1, 1] as const) {
    addBox(tiltGroup, 0.05, 0.56, 8.90, wallMat, side * 1.06, 1.24, 0.02);
  }

  // Curved LAZ front dashboard, binnacle, steering wheel & shifter
  addBox(tiltGroup, 2.10, 0.42, 0.52, dashMat, 0, 1.32, 4.52);
  addBox(tiltGroup, 0.56, 0.14, 0.28, pillarMat, 0.68, 1.56, 4.56);
  const steerWheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.21, 0.024, 8, 18)), pillarMat);
  steerWheel.position.set(0.68, 1.66, 4.34);
  steerWheel.rotation.x = Math.PI * 0.34;
  tiltGroup.add(steerWheel);
  const steerCol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.036, 0.48, 8)), pillarMat);
  steerCol.position.set(0.68, 1.44, 4.44);
  steerCol.rotation.x = Math.PI * 0.18;
  tiltGroup.add(steerCol);
  const shifter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 6)), pillarMat);
  shifter.position.set(0.34, 1.32, 4.24);
  tiltGroup.add(shifter);

  // Driver seat + low partition behind driver
  addBox(tiltGroup, 0.28, 0.22, 0.30, pillarMat, 0.68, 1.06, 4.02);
  addBox(tiltGroup, 0.48, 0.14, 0.46, seatMat, 0.68, 1.20, 4.02);
  addBox(tiltGroup, 0.46, 0.62, 0.10, seatMat, 0.68, 1.54, 3.80);
  addBox(tiltGroup, 0.62, 0.96, 0.06, wallMat, 0.68, 1.46, 3.58);

  // 8 rows of Soviet tourist double seats with iconic white linen headrest covers
  for (let row = 0; row < 8; row++) {
    const rz = 2.95 - row * 0.88;
    for (const side of [-1, 1] as const) {
      addBox(tiltGroup, 0.10, 0.22, 0.10, pillarMat, side * 0.70, 1.06, rz);
      addBox(tiltGroup, 0.76, 0.14, 0.42, seatMat, side * 0.70, 1.18, rz);
      addBox(tiltGroup, 0.76, 0.62, 0.09, seatMat, side * 0.70, 1.52, rz - 0.19);
      addBox(tiltGroup, 0.72, 0.16, 0.10, headrestMat, side * 0.70, 1.80, rz - 0.19);
    }
  }

  // Rear 5-seat bench
  addBox(tiltGroup, 2.04, 0.16, 0.48, seatMat, 0, 1.20, -4.22);
  addBox(tiltGroup, 2.04, 0.64, 0.10, seatMat, 0, 1.54, -4.42);
  addBox(tiltGroup, 2.00, 0.16, 0.11, headrestMat, 0, 1.82, -4.42);

  // Overhead luggage racks, grab rails & 4 ceiling dome lights
  for (const side of [-1, 1] as const) {
    addBox(tiltGroup, 0.38, 0.04, 7.60, rackMat, side * 0.86, 2.34, -0.35);
    addBox(tiltGroup, 0.025, 0.025, 7.40, railMat, side * 0.62, 2.36, -0.35);
  }
  for (const dz of [2.6, 0.7, -1.2, -3.1]) {
    addBox(tiltGroup, 0.28, 0.04, 0.16, domeMat, 0, 2.58, dz);
  }

  // Opening door pivots
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(1.22, 1.35, 4.45);
  tiltGroup.add(doorLeftPivot);
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(-1.22, 1.35, 4.45);
  tiltGroup.add(doorRightPivot);

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 50, Math.PI / 5.4, 0.55, 1.35);
      spot.position.set(side * 0.86, 0.72, 5.06);
      spot.target.position.set(side * 0.92, 0.1, 22);
      tiltGroup.add(spot);
      tiltGroup.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    rig.headlightSpots = headlightSpots;
    return headlightSpots;
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headLensMat.emissiveIntensity = headlightsOn ? 2.5 : 0.12;
    tailRedMat.emissiveIntensity = headlightsOn ? 1.85 : 0.1;
    amberMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.3 : 0.1;
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 5.8 : 0;
    }
  };

  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  let disposed = false;

  void loadLazTemplate()
    .then(({ scene }) => {
      if (disposed) return;
      scene.updateMatrixWorld(true);

      const body = { pos: [] as number[], nrm: [] as number[], uv: [] as number[] };
      const glass = { pos: [] as number[], nrm: [] as number[], uv: [] as number[] };
      const wheelSpecs = [
        { cx: 1.05 * SCALE, cy: 0.45 * SCALE + Y_OFFSET, cz: 3.13 * SCALE, front: true, pos: [] as number[], nrm: [] as number[], uv: [] as number[] },
        { cx: -1.05 * SCALE, cy: 0.45 * SCALE + Y_OFFSET, cz: 3.13 * SCALE, front: true, pos: [] as number[], nrm: [] as number[], uv: [] as number[] },
        { cx: 1.05 * SCALE, cy: 0.45 * SCALE + Y_OFFSET, cz: -2.67 * SCALE, front: false, pos: [] as number[], nrm: [] as number[], uv: [] as number[] },
        { cx: -1.05 * SCALE, cy: 0.45 * SCALE + Y_OFFSET, cz: -2.67 * SCALE, front: false, pos: [] as number[], nrm: [] as number[], uv: [] as number[] },
      ];

      const v0 = new THREE.Vector3();
      const v1 = new THREE.Vector3();
      const v2 = new THREE.Vector3();
      const nTmp = new THREE.Vector3();
      const nMat = new THREE.Matrix3();

      scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
        const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (origMat && origMat instanceof THREE.MeshStandardMaterial && origMat.map) {
          paintMaterial.map = origMat.map;
          paintMaterial.needsUpdate = true;
        }

        const geo = obj.geometry;
        const posAttr = geo.getAttribute('position');
        if (!posAttr) return;
        const nrmAttr = geo.getAttribute('normal');
        const uvAttr = geo.getAttribute('uv');
        const posArr = posAttr.array;
        const nrmArr = nrmAttr ? nrmAttr.array : null;
        const uvArr = uvAttr ? uvAttr.array : null;
        const index = geo.getIndex();
        const wm = obj.matrixWorld;
        nMat.getNormalMatrix(wm);
        const triCount = index ? index.count / 3 : posAttr.count / 3;

        for (let t = 0; t < triCount; t++) {
          const i0 = index ? index.getX(t * 3) : t * 3;
          const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

          v0.set(posArr[i0 * 3], posArr[i0 * 3 + 1], posArr[i0 * 3 + 2]).applyMatrix4(wm);
          v1.set(posArr[i1 * 3], posArr[i1 * 3 + 1], posArr[i1 * 3 + 2]).applyMatrix4(wm);
          v2.set(posArr[i2 * 3], posArr[i2 * 3 + 1], posArr[i2 * 3 + 2]).applyMatrix4(wm);

          const cx = (v0.x + v1.x + v2.x) / 3;
          const cy = (v0.y + v1.y + v2.y) / 3;
          const cz = (v0.z + v1.z + v2.z) / 3;
          const minY = Math.min(v0.y, v1.y, v2.y);
          const maxY = Math.max(v0.y, v1.y, v2.y);
          const minAbsX = Math.min(Math.abs(v0.x), Math.abs(v1.x), Math.abs(v2.x));
          const maxAbsX = Math.max(Math.abs(v0.x), Math.abs(v1.x), Math.abs(v2.x));

          let dst = body;
          const inTireBand = minAbsX >= 0.865 && maxAbsX <= 1.20 && maxY <= 1.00;
          if (inTireBand && Math.hypot(cy - 0.485, cz - 3.141) < 0.54) {
            dst = cx > 0 ? wheelSpecs[0] : wheelSpecs[1];
          } else if (inTireBand && Math.hypot(cy - 0.485, cz + 2.682) < 0.54) {
            dst = cx > 0 ? wheelSpecs[2] : wheelSpecs[3];
          } else if (minY >= 1.55 && maxY <= 2.78 && maxY - minY > 0.6) {
            dst = glass;
          }

          for (const idx of [i0, i1, i2]) {
            v0.set(posArr[idx * 3], posArr[idx * 3 + 1], posArr[idx * 3 + 2]).applyMatrix4(wm);
            dst.pos.push(v0.x * SCALE, v0.y * SCALE + Y_OFFSET, v0.z * SCALE);
            if (nrmArr) {
              nTmp.set(nrmArr[idx * 3], nrmArr[idx * 3 + 1], nrmArr[idx * 3 + 2]).applyMatrix3(nMat).normalize();
              dst.nrm.push(nTmp.x, nTmp.y, nTmp.z);
            }
            if (uvArr) {
              dst.uv.push(uvArr[idx * 2], uvArr[idx * 2 + 1]);
            }
          }
        }
      });

      if (body.pos.length > 0) {
        const bm = new THREE.Mesh(track(makeGeo(body.pos, body.nrm, body.uv)), paintMaterial);
        bm.castShadow = true;
        bm.receiveShadow = true;
        tiltGroup.add(bm);
      }
      if (glass.pos.length > 0) {
        const gm = new THREE.Mesh(track(makeGeo(glass.pos, glass.nrm, glass.uv)), glassMat);
        gm.castShadow = false;
        gm.receiveShadow = true;
        tiltGroup.add(gm);
      }

      for (const ws of wheelSpecs) {
        if (ws.pos.length === 0) continue;
        const box = new THREE.Box3();
        const pt = new THREE.Vector3();
        for (let i = 0; i < ws.pos.length; i += 3) {
          box.expandByPoint(pt.set(ws.pos[i], ws.pos[i + 1], ws.pos[i + 2]));
        }
        const center = box.getCenter(new THREE.Vector3());
        const wm = new THREE.Mesh(track(makeGeo(ws.pos, ws.nrm, ws.uv, center)), paintMaterial);
        wm.castShadow = true;
        wm.receiveShadow = true;
        const wg = new THREE.Group();
        wg.add(wm);
        wheels.push(wg);
        if (ws.front) {
          const sp = new THREE.Group();
          sp.position.copy(center);
          sp.add(wg);
          tiltGroup.add(sp);
          frontSteerPivots.push(sp);
        } else {
          wg.position.copy(center);
          tiltGroup.add(wg);
        }
      }
    })
    .catch((err) => {
      console.warn('[LAZ-699] Failed to load LAZ_699_New.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    wheelRadius: WHEEL_RADIUS,
    paintMaterial,
    glassMat,
    leftDoorPivot: doorLeftPivot,
    rightDoorPivot: doorRightPivot,
    headlightSpots,
    ensureHeadlightSpots,
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };

  if (includeHeadlightSpots) {
    ensureHeadlightSpots();
  }

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadLaz699Glb(): Promise<unknown> {
  return loadLazTemplate().catch(() => {});
}
