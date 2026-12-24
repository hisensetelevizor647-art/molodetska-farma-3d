import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/K700_New.glb`;

const SCALE = 1.10;
const RAW_MIN_Y = -1.35;
const HINGE_X_RAW = 0.18;
const HINGE_Z = -HINGE_X_RAW * SCALE; // -0.198
const WHEEL_RADIUS = 0.734 * SCALE; // 0.807

interface K700Template {
  scene: THREE.Group;
}

let cachedTemplate: K700Template | null = null;
let templatePromise: Promise<K700Template> | null = null;

function loadK700Template(): Promise<K700Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<K700Template>((resolve, reject) => {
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

function toGamePos(x: number, y: number, z: number): [number, number, number] {
  return [z * SCALE, (y - RAW_MIN_Y) * SCALE, -x * SCALE];
}

function toGameDir(x: number, y: number, z: number): [number, number, number] {
  return [z, y, -x];
}

function buildSubGeometry(
  posArr: number[],
  nrmArr: number[],
  uvArr: number[],
  hasNrm: boolean,
  hasUv: boolean,
  center?: THREE.Vector3,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  if (center) {
    for (let i = 0; i < posArr.length; i += 3) {
      posArr[i] -= center.x;
      posArr[i + 1] -= center.y;
      posArr[i + 2] -= center.z;
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  if (hasNrm) geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrmArr, 3));
  else geo.computeVertexNormals();
  if (hasUv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  return geo;
}

function pushTriangle(
  dst: { pos: number[]; nrm: number[]; uv: number[] },
  positions: Float32Array | ArrayLike<number>,
  normals: Float32Array | ArrayLike<number> | null,
  uvs: Float32Array | ArrayLike<number> | null,
  wm: THREE.Matrix4,
  nm: THREE.Matrix3,
  i0: number,
  i1: number,
  i2: number,
  vTmp: THREE.Vector3,
  nTmp: THREE.Vector3,
) {
  for (const idx of [i0, i1, i2]) {
    vTmp.set(positions[idx * 3], positions[idx * 3 + 1], positions[idx * 3 + 2]).applyMatrix4(wm);
    const [gx, gy, gz] = toGamePos(vTmp.x, vTmp.y, vTmp.z);
    dst.pos.push(gx, gy, gz);
    if (normals) {
      nTmp.set(normals[idx * 3], normals[idx * 3 + 1], normals[idx * 3 + 2]).applyMatrix3(nm).normalize();
      const [nx, ny, nz] = toGameDir(nTmp.x, nTmp.y, nTmp.z);
      dst.nrm.push(nx, ny, nz);
    }
    if (uvs) {
      dst.uv.push(uvs[idx * 2], uvs[idx * 2 + 1]);
    }
  }
}

export function buildK700FromGlb(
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
  const isDefaultYellow = lowerHex === '#e5a41e' || lowerHex === '#d1932c' || lowerHex === '#f0b828';

  // Paintable material (preserves GLB diffuse/normal/roughness maps once loaded)
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isDefaultYellow ? 0xffffff : paintHex),
      roughness: 0.48,
      metalness: 0.18,
      clearcoat: 0.25,
      clearcoatRoughness: 0.32,
      side: THREE.DoubleSide,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8ec2d8),
      transparent: true,
      opacity: 0.30,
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
      color: 0xf4f8fc,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.12,
      roughness: 0.16,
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
  const beaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.08,
      toneMapped: false,
    }),
  );

  // Articulated center-pivot frames ("переломка" like T-150K)
  const frontFramePivot = new THREE.Group();
  frontFramePivot.position.set(0, 0, HINGE_Z);
  tiltGroup.add(frontFramePivot);
  const frontHalf = new THREE.Group();
  frontHalf.position.set(0, 0, -HINGE_Z);
  frontFramePivot.add(frontHalf);

  const rearFramePivot = new THREE.Group();
  rearFramePivot.position.set(0, 0, HINGE_Z);
  tiltGroup.add(rearFramePivot);
  const rearHalf = new THREE.Group();
  rearHalf.position.set(0, 0, -HINGE_Z);
  rearFramePivot.add(rearHalf);

  // Cab door pivots
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(0.88, 2.0, 1.25);
  frontHalf.add(doorLeftPivot);
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(-0.88, 2.0, 1.25);
  frontHalf.add(doorRightPivot);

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

  // Rotating amber roof beacon flush on cab roof
  const beaconBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.095, 0.045, 14)), lampBackMat);
  beaconBase.position.set(0, 3.31, 1.05);
  frontHalf.add(beaconBase);
  const beaconMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.08, 0.16, 12)), beaconMat);
  beaconMesh.position.set(0, 3.40, 1.05);
  frontHalf.add(beaconMesh);

  // Flush front headlights on nose grille (with solid black rear backing)
  for (const side of [-1, 1] as const) {
    addBox(frontHalf, 0.22, 0.16, 0.05, lampBackMat, side * 0.64, 1.48, 3.13);
    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.072, 14)), headLensMat);
    lens.position.set(side * 0.64, 1.48, 3.162);
    frontHalf.add(lens);
  }

  // Flush rear red/amber taillight clusters on rear mudguard beam
  for (const side of [-1, 1] as const) {
    addBox(rearHalf, 0.26, 0.10, 0.06, lampBackMat, side * 0.86, 1.56, -2.50);
    addBox(rearHalf, 0.13, 0.07, 0.015, tailRedMat, side * 0.82, 1.56, -2.535);
    addBox(rearHalf, 0.08, 0.07, 0.015, amberMat, side * 0.93, 1.56, -2.535);
  }

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 56, Math.PI / 5.2, 0.54, 1.35);
      spot.position.set(side * 0.64, 1.48, 3.18);
      spot.target.position.set(side * 0.72, 0.1, 22);
      frontHalf.add(spot);
      frontHalf.add(spot.target);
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
    beaconMat.emissiveIntensity = blinkOn ? 2.4 : 0.45;
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 6.2 : 0;
    }
  };

  const wheels: THREE.Group[] = [];
  let disposed = false;

  void loadK700Template()
    .then(({ scene }) => {
      if (disposed) return;
      scene.updateMatrixWorld(true);

      const frontBody = { pos: [] as number[], nrm: [] as number[], uv: [] as number[] };
      const rearBody = { pos: [] as number[], nrm: [] as number[], uv: [] as number[] };
      const wheelBuckets = [
        { pos: [] as number[], nrm: [] as number[], uv: [] as number[], isFront: true },  // FL
        { pos: [] as number[], nrm: [] as number[], uv: [] as number[], isFront: true },  // FR
        { pos: [] as number[], nrm: [] as number[], uv: [] as number[], isFront: false }, // RL
        { pos: [] as number[], nrm: [] as number[], uv: [] as number[], isFront: false }, // RR
      ];

      let texCopied = false;
      const v0 = new THREE.Vector3();
      const v1 = new THREE.Vector3();
      const v2 = new THREE.Vector3();
      const nTmp = new THREE.Vector3();
      const nMat = new THREE.Matrix3();

      scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
        const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!texCopied && origMat && origMat instanceof THREE.MeshStandardMaterial) {
          if (origMat.map) paintMaterial.map = origMat.map;
          if (origMat.normalMap) paintMaterial.normalMap = origMat.normalMap;
          if (origMat.roughnessMap) paintMaterial.roughnessMap = origMat.roughnessMap;
          if (origMat.metalnessMap) paintMaterial.metalnessMap = origMat.metalnessMap;
          paintMaterial.needsUpdate = true;
          texCopied = true;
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

        const nm = (obj.name || '').toLowerCase();
        const isWheelMesh = nm === 'object_7' || nm === 'object_10';
        const triCount = index ? index.count / 3 : posAttr.count / 3;

        for (let t = 0; t < triCount; t++) {
          const i0 = index ? index.getX(t * 3) : t * 3;
          const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

          v0.set(posArr[i0 * 3], posArr[i0 * 3 + 1], posArr[i0 * 3 + 2]).applyMatrix4(wm);
          v1.set(posArr[i1 * 3], posArr[i1 * 3 + 1], posArr[i1 * 3 + 2]).applyMatrix4(wm);
          v2.set(posArr[i2 * 3], posArr[i2 * 3 + 1], posArr[i2 * 3 + 2]).applyMatrix4(wm);
          const cx = ((v0.x + v1.x + v2.x) / 3);
          const cz = ((v0.z + v1.z + v2.z) / 3);
          const gcx = cz * SCALE;
          const gcz = -cx * SCALE;

          if (isWheelMesh) {
            const wi = gcz >= 0 ? (gcx >= 0 ? 0 : 1) : (gcx >= 0 ? 2 : 3);
            pushTriangle(wheelBuckets[wi], posArr, nrmArr, uvArr, wm, nMat, i0, i1, i2, v0, nTmp);
          } else if (gcz >= HINGE_Z) {
            pushTriangle(frontBody, posArr, nrmArr, uvArr, wm, nMat, i0, i1, i2, v0, nTmp);
          } else {
            pushTriangle(rearBody, posArr, nrmArr, uvArr, wm, nMat, i0, i1, i2, v0, nTmp);
          }
        }
      });

      if (frontBody.pos.length > 0) {
        const fg = track(buildSubGeometry(frontBody.pos, frontBody.nrm, frontBody.uv, frontBody.nrm.length > 0, frontBody.uv.length > 0));
        const fm = new THREE.Mesh(fg, paintMaterial);
        fm.castShadow = true;
        fm.receiveShadow = true;
        frontHalf.add(fm);
      }
      if (rearBody.pos.length > 0) {
        const rg = track(buildSubGeometry(rearBody.pos, rearBody.nrm, rearBody.uv, rearBody.nrm.length > 0, rearBody.uv.length > 0));
        const rm = new THREE.Mesh(rg, paintMaterial);
        rm.castShadow = true;
        rm.receiveShadow = true;
        rearHalf.add(rm);
      }

      for (const wb of wheelBuckets) {
        if (wb.pos.length === 0) continue;
        const box = new THREE.Box3();
        const pt = new THREE.Vector3();
        for (let i = 0; i < wb.pos.length; i += 3) {
          box.expandByPoint(pt.set(wb.pos[i], wb.pos[i + 1], wb.pos[i + 2]));
        }
        const center = box.getCenter(new THREE.Vector3());
        const wgGeo = track(buildSubGeometry(wb.pos, wb.nrm, wb.uv, wb.nrm.length > 0, wb.uv.length > 0, center));
        const wm = new THREE.Mesh(wgGeo, paintMaterial);
        wm.castShadow = true;
        wm.receiveShadow = true;
        const wg = new THREE.Group();
        wg.position.copy(center);
        wg.add(wm);
        (wb.isFront ? frontHalf : rearHalf).add(wg);
        wheels.push(wg);
      }
    })
    .catch((err) => {
      console.warn('[K-700] Failed to load K700_New.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots: [],
    frontFramePivot,
    rearFramePivot,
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
export function preloadK700Glb(): Promise<unknown> {
  return loadK700Template().catch(() => {});
}
