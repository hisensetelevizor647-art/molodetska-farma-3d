import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import type { CargoType } from '../game/types';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/Gaz_52_Optimized.glb`;

const FRONT_AXLE_Z = 2.194;
const REAR_AXLE_Z = -1.501;
const WHEEL_RADIUS = 0.473;
const LEFT_DOOR_HINGE = new THREE.Vector3(0.94, 0, 1.56);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.94, 0, 1.56);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';

interface Gaz52Part {
  geo: THREE.BufferGeometry;
  mat: THREE.Material | null;
}

interface Gaz52Template {
  bodyParts: Gaz52Part[];
  cabParts: Gaz52Part[];
  glassParts: Gaz52Part[];
  leftDoorParts: Gaz52Part[];
  rightDoorParts: Gaz52Part[];
  leftDoorGlassParts: Gaz52Part[];
  rightDoorGlassParts: Gaz52Part[];
  wheels: Record<WheelKey, Gaz52Part[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
  cabGreyMap: THREE.Texture | null;
}

let cachedTemplate: Gaz52Template | null = null;
let templatePromise: Promise<Gaz52Template> | null = null;

function makeNeutralGreyscaleTexture(srcTex: THREE.Texture | null): THREE.Texture | null {
  if (!srcTex || !srcTex.image) return null;
  try {
    const img = srcTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
    const w = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width || 0;
    const h = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height || 0;
    if (!w || !h) return srcTex;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return srcTex;
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    let maxLum = 0;
    for (let i = 0; i < px.length; i += 16) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (lum > maxLum) maxLum = lum;
    }
    if (maxLum < 20) return null;
    const gain = Math.min(2.2, 240 / Math.max(50, maxLum));
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = Math.max(115, Math.min(255, Math.round(lum * gain)));
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
      px[i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);

    const out = new THREE.CanvasTexture(canvas);
    out.colorSpace = THREE.SRGBColorSpace;
    out.flipY = srcTex.flipY;
    out.wrapS = srcTex.wrapS;
    out.wrapT = srcTex.wrapT;
    out.needsUpdate = true;
    return out;
  } catch {
    return srcTex;
  }
}

function buildSubsetGeometry(
  src: THREE.BufferGeometry,
  triIndices: number[],
): THREE.BufferGeometry | null {
  if (triIndices.length === 0) return null;
  const srcPos = src.getAttribute('position') as THREE.BufferAttribute;
  const srcNorm = src.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const srcUv = src.getAttribute('uv') as THREE.BufferAttribute | undefined;

  const remap = new Map<number, number>();
  const outPos: number[] = [];
  const outNorm: number[] = [];
  const outUv: number[] = [];
  const outIdx: number[] = [];

  for (let i = 0; i < triIndices.length; i++) {
    const oldVi = triIndices[i];
    let newVi = remap.get(oldVi);
    if (newVi === undefined) {
      newVi = remap.size;
      remap.set(oldVi, newVi);
      outPos.push(srcPos.getX(oldVi), srcPos.getY(oldVi), srcPos.getZ(oldVi));
      if (srcNorm) outNorm.push(srcNorm.getX(oldVi), srcNorm.getY(oldVi), srcNorm.getZ(oldVi));
      if (srcUv) outUv.push(srcUv.getX(oldVi), srcUv.getY(oldVi));
    }
    outIdx.push(newVi);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (srcNorm) geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  if (srcUv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  geo.setIndex(outIdx);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function loadGaz52Template(): Promise<Gaz52Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
  templatePromise = new Promise<Gaz52Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        const bodyParts: Gaz52Part[] = [];
        const cabParts: Gaz52Part[] = [];
        const glassParts: Gaz52Part[] = [];
        const leftDoorParts: Gaz52Part[] = [];
        const rightDoorParts: Gaz52Part[] = [];
        const leftDoorGlassParts: Gaz52Part[] = [];
        const rightDoorGlassParts: Gaz52Part[] = [];
        const wheels: Gaz52Template['wheels'] = { fl: [], fr: [], rl: [], rr: [] };
        const wheelBoxes: Record<WheelKey, THREE.Box3> = {
          fl: new THREE.Box3(),
          fr: new THREE.Box3(),
          rl: new THREE.Box3(),
          rr: new THREE.Box3(),
        };
        const wheelCenters: Gaz52Template['wheelCenters'] = {
          fl: new THREE.Vector3(0.88, WHEEL_RADIUS, FRONT_AXLE_Z),
          fr: new THREE.Vector3(-0.88, WHEEL_RADIUS, FRONT_AXLE_Z),
          rl: new THREE.Vector3(0.86, WHEEL_RADIUS, REAR_AXLE_Z),
          rr: new THREE.Vector3(-0.86, WHEEL_RADIUS, REAR_AXLE_Z),
        };
        let cabGreyMap: THREE.Texture | null = null;

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
          const nm = obj.name;
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat) mat.side = THREE.DoubleSide;

          const geo = obj.geometry;
          const pos = geo.getAttribute('position') as THREE.BufferAttribute;
          const idx = geo.getIndex();
          const triCount = idx ? idx.count / 3 : pos.count / 3;
          const getIdx = (k: number) => (idx ? idx.getX(k) : k);

          if (nm === 'Gaz52_Glass') {
            const gb: number[] = [];
            const gl: number[] = [];
            const gr: number[] = [];
            for (let t = 0; t < triCount; t++) {
              const i0 = getIdx(t * 3), i1 = getIdx(t * 3 + 1), i2 = getIdx(t * 3 + 2);
              const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
              const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
              const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
              if (cy > 1.20 && cy < 2.28 && cz > 0.56 && cz < 1.56 && cx > 0.62) gl.push(i0, i1, i2);
              else if (cy > 1.20 && cy < 2.28 && cz > 0.56 && cz < 1.56 && cx < -0.62) gr.push(i0, i1, i2);
              else gb.push(i0, i1, i2);
            }
            const bg = buildSubsetGeometry(geo, gb);
            if (bg) glassParts.push({ geo: bg, mat: null });
            const lg = buildSubsetGeometry(geo, gl);
            if (lg) {
              lg.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
              lg.computeBoundingBox(); lg.computeBoundingSphere();
              leftDoorGlassParts.push({ geo: lg, mat: null });
            }
            const rg = buildSubsetGeometry(geo, gr);
            if (rg) {
              rg.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
              rg.computeBoundingBox(); rg.computeBoundingSphere();
              rightDoorGlassParts.push({ geo: rg, mat: null });
            }
            return;
          }

          if (nm === 'Gaz52_Cabin') {
            if (mat instanceof THREE.MeshStandardMaterial && mat.map && !cabGreyMap) {
              cabGreyMap = makeNeutralGreyscaleTexture(mat.map);
            }
            const body: number[] = [];
            const dl: number[] = [];
            const dr: number[] = [];
            for (let t = 0; t < triCount; t++) {
              const i0 = getIdx(t * 3), i1 = getIdx(t * 3 + 1), i2 = getIdx(t * 3 + 2);
              const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
              const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
              const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
              if (cy > 0.72 && cy < 2.28 && cz > 0.56 && cz < 1.56 && cx > 0.72) dl.push(i0, i1, i2);
              else if (cy > 0.72 && cy < 2.28 && cz > 0.56 && cz < 1.56 && cx < -0.72) dr.push(i0, i1, i2);
              else body.push(i0, i1, i2);
            }
            const bg = buildSubsetGeometry(geo, body);
            if (bg) cabParts.push({ geo: bg, mat: null });
            const lg = buildSubsetGeometry(geo, dl);
            if (lg) {
              lg.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
              lg.computeBoundingBox(); lg.computeBoundingSphere();
              leftDoorParts.push({ geo: lg, mat: null });
            }
            const rg = buildSubsetGeometry(geo, dr);
            if (rg) {
              rg.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
              rg.computeBoundingBox(); rg.computeBoundingSphere();
              rightDoorParts.push({ geo: rg, mat: null });
            }
            return;
          }

          // Gaz52_Back and Gaz52_Details: strip ALL mangled GLB wheel vertices cleanly (we build crisp procedural wheels below)
          const isVertInWheel = (vi: number, zc: number, xMin: number, sign: 1 | -1) => {
            const vx = pos.getX(vi), vy = pos.getY(vi), vz = pos.getZ(vi);
            return Math.hypot(vz - zc, vy - WHEEL_RADIUS) < 0.57 && (sign > 0 ? vx > xMin : vx < -xMin);
          };
          const b: Record<'body' | 'dl' | 'dr', number[]> = {
            body: [], dl: [], dr: [],
          };
          for (let t = 0; t < triCount; t++) {
            const i0 = getIdx(t * 3), i1 = getIdx(t * 3 + 1), i2 = getIdx(t * 3 + 2);
            const inWheel =
              isVertInWheel(i0, FRONT_AXLE_Z, 0.58, 1) || isVertInWheel(i1, FRONT_AXLE_Z, 0.58, 1) || isVertInWheel(i2, FRONT_AXLE_Z, 0.58, 1) ||
              isVertInWheel(i0, FRONT_AXLE_Z, 0.58, -1) || isVertInWheel(i1, FRONT_AXLE_Z, 0.58, -1) || isVertInWheel(i2, FRONT_AXLE_Z, 0.58, -1) ||
              isVertInWheel(i0, REAR_AXLE_Z, 0.48, 1) || isVertInWheel(i1, REAR_AXLE_Z, 0.48, 1) || isVertInWheel(i2, REAR_AXLE_Z, 0.48, 1) ||
              isVertInWheel(i0, REAR_AXLE_Z, 0.48, -1) || isVertInWheel(i1, REAR_AXLE_Z, 0.48, -1) || isVertInWheel(i2, REAR_AXLE_Z, 0.48, -1);
            if (inWheel) continue;
            const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
            const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
            const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
            if (cy > 0.72 && cy < 2.28 && cz > 0.56 && cz < 1.56 && cx > 0.72) b.dl.push(i0, i1, i2);
            else if (cy > 0.72 && cy < 2.28 && cz > 0.56 && cz < 1.56 && cx < -0.72) b.dr.push(i0, i1, i2);
            else b.body.push(i0, i1, i2);
          }
          const bg = buildSubsetGeometry(geo, b.body);
          if (bg) bodyParts.push({ geo: bg, mat });
          const lg = buildSubsetGeometry(geo, b.dl);
          if (lg) {
            lg.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
            lg.computeBoundingBox(); lg.computeBoundingSphere();
            leftDoorParts.push({ geo: lg, mat });
          }
          const rg = buildSubsetGeometry(geo, b.dr);
          if (rg) {
            rg.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
            rg.computeBoundingBox(); rg.computeBoundingSphere();
            rightDoorParts.push({ geo: rg, mat });
          }
        });

        let maxR = 0;
        for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
          if (!wheelBoxes[wk].isEmpty()) {
            const r = (wheelBoxes[wk].max.y - wheelBoxes[wk].min.y) * 0.5;
            if (r > maxR) maxR = r;
            wheelBoxes[wk].getCenter(wheelCenters[wk]);
          }
        }
        const wheelRadius = maxR > 0.2 ? maxR : WHEEL_RADIUS;
        for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
          wheelCenters[wk].y = wheelRadius;
          for (const part of wheels[wk]) {
            part.geo.translate(-wheelCenters[wk].x, -wheelCenters[wk].y, -wheelCenters[wk].z);
            part.geo.computeBoundingBox();
            part.geo.computeBoundingSphere();
          }
        }

        cachedTemplate = {
          bodyParts,
          cabParts,
          glassParts,
          leftDoorParts,
          rightDoorParts,
          leftDoorGlassParts,
          rightDoorGlassParts,
          wheels,
          wheelCenters,
          wheelRadius,
          cabGreyMap,
        };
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

export function buildGaz52FromGlb(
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

  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ec5d8),
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const matteBlack = track(
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.78, metalness: 0.25 }),
  );
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8fc,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.1,
      roughness: 0.16,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff1e08,
      emissiveIntensity: 0.08,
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
      emissiveIntensity: 0.08,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  // Door pivots
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot, rightDoorPivot);

  // Emitters
  const addEmitter = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    tiltGroup.add(m);
    return m;
  };
  for (const side of [-1, 1] as const) {
    // Front headlights flush on Gaz52_Cabin front face (z = 3.024 @ y=1.11, x=±0.818)
    const hlBezel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.086, 0.086, 0.025, 16)).rotateX(Math.PI / 2),
      matteBlack,
    );
    hlBezel.position.set(side * 0.818, 1.11, 3.016);
    tiltGroup.add(hlBezel);
    addEmitter(new THREE.CircleGeometry(0.076, 18), headLensMat, side * 0.818, 1.11, 3.030);
    // Front amber turn signal flush on Gaz52_Cabin front face (z = 3.001 @ y=1.35, x=±0.818)
    const trBezel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.044, 0.044, 0.022, 12)).rotateX(Math.PI / 2),
      matteBlack,
    );
    trBezel.position.set(side * 0.818, 1.35, 2.993);
    tiltGroup.add(trBezel);
    addEmitter(new THREE.CircleGeometry(0.036, 12), amberMat, side * 0.818, 1.35, 3.008);
    // Rear taillight clusters flush on actual rear crossbeam (y=1.18..1.30, z=-3.219, x=±0.88)
    const hsg = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.095, 0.05)), matteBlack);
    hsg.position.set(side * 0.88, 1.21, -3.205);
    tiltGroup.add(hsg);
    addEmitter(new THREE.BoxGeometry(0.13, 0.068, 0.016), tailRedMat, side * 0.84, 1.21, -3.234);
    addEmitter(new THREE.BoxGeometry(0.08, 0.068, 0.016), amberMat, side * 0.955, 1.21, -3.234);
  }
  for (const rx of [-0.22, 0, 0.22]) {
    addEmitter(new THREE.SphereGeometry(0.036, 10, 8), amberMat, rx, 2.40, 1.48);
  }

  // Visible cargo meshes inside the rear bed
  const grainMat = track(new THREE.MeshStandardMaterial({ color: 0xe2c35a, roughness: 0.92 }));
  const sunMat = track(new THREE.MeshStandardMaterial({ color: 0x26231d, roughness: 0.88 }));
  const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 }));

  const grainMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.96, 0.38, 3.2)), grainMat);
  grainMesh.position.set(0, 1.40, -1.35);
  grainMesh.visible = false;
  tiltGroup.add(grainMesh);

  const sunMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.96, 0.38, 3.2)), sunMat);
  sunMesh.position.set(0, 1.40, -1.35);
  sunMesh.visible = false;
  tiltGroup.add(sunMesh);

  const hayGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const bale = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.38, 0.38, 0.88, 12)).rotateZ(Math.PI / 2),
      grainMat,
    );
    bale.position.set(i % 2 === 0 ? -0.45 : 0.45, 1.48, i < 2 ? -0.65 : -1.95);
    hayGroup.add(bale);
  }
  hayGroup.visible = false;
  tiltGroup.add(hayGroup);

  const timberGroup = new THREE.Group();
  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const log = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.18, 0.18, 3.1, 10)).rotateX(Math.PI / 2),
        timberMat,
      );
      log.position.set(col * 0.44, 1.38 + row * 0.32, -1.35);
      timberGroup.add(log);
    }
  }
  timberGroup.visible = false;
  tiltGroup.add(timberGroup);

  const setCargo = (cargo: CargoType) => {
    grainMesh.visible = cargo === 'grain';
    sunMesh.visible = cargo === 'sunflower';
    hayGroup.visible = cargo === 'hay';
    timberGroup.visible = cargo === 'timber';
  };

  // Wheels
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelKeys: WheelKey[] = ['fl', 'fr', 'rl', 'rr'];
  const defaultCenters: Record<WheelKey, THREE.Vector3> = {
    fl: new THREE.Vector3(0.88, WHEEL_RADIUS, FRONT_AXLE_Z),
    fr: new THREE.Vector3(-0.88, WHEEL_RADIUS, FRONT_AXLE_Z),
    rl: new THREE.Vector3(0.86, WHEEL_RADIUS, REAR_AXLE_Z),
    rr: new THREE.Vector3(-0.86, WHEEL_RADIUS, REAR_AXLE_Z),
  };
  // Crisp procedural 24-segment GAZ-52 tires & maroon steel rims (no mangled GLB tire geometry)
  const tireMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.88, metalness: 0.05 }),
  );
  const rimRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6b2024, roughness: 0.45, metalness: 0.35 }),
  );
  const hubDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3a1417, roughness: 0.52, metalness: 0.4 }),
  );
  const lugMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb0b8c2, roughness: 0.35, metalness: 0.72 }),
  );
  const singleTireGeo = track(new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.24, 24).rotateZ(Math.PI / 2));
  const dualTireGeo = track(new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.20, 24).rotateZ(Math.PI / 2));
  const rimGeo = track(new THREE.CylinderGeometry(0.27, 0.27, 0.26, 20).rotateZ(Math.PI / 2));
  const rimDishGeo = track(new THREE.CylinderGeometry(0.19, 0.24, 0.06, 20).rotateZ(Math.PI / 2));
  const hubGeo = track(new THREE.CylinderGeometry(0.085, 0.095, 0.30, 14).rotateZ(Math.PI / 2));
  const lugGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6).rotateZ(Math.PI / 2));

  const steerMap = {} as Record<WheelKey, THREE.Group>;
  const spinMap = {} as Record<WheelKey, THREE.Group>;
  for (const wk of wheelKeys) {
    const steerPivot = new THREE.Group();
    steerPivot.position.copy(defaultCenters[wk]);
    const spinGroup = new THREE.Group();
    const isRear = wk === 'rl' || wk === 'rr';
    const outSign = wk === 'fl' || wk === 'rl' ? 1 : -1;

    if (isRear) {
      for (const offset of [-0.12, 0.12]) {
        const tire = new THREE.Mesh(dualTireGeo, tireMat);
        tire.position.x = offset;
        tire.castShadow = true;
        tire.receiveShadow = true;
        spinGroup.add(tire);
      }
      const rim = new THREE.Mesh(rimGeo, rimRedMat);
      rim.position.x = outSign * 0.08;
      spinGroup.add(rim);
      const dish = new THREE.Mesh(rimDishGeo, rimRedMat);
      dish.position.x = outSign * 0.20;
      spinGroup.add(dish);
      const hub = new THREE.Mesh(hubGeo, hubDarkMat);
      hub.position.x = outSign * 0.10;
      spinGroup.add(hub);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, lugMat);
        lug.position.set(outSign * 0.23, Math.sin(ang) * 0.135, Math.cos(ang) * 0.135);
        spinGroup.add(lug);
      }
    } else {
      const tire = new THREE.Mesh(singleTireGeo, tireMat);
      tire.castShadow = true;
      tire.receiveShadow = true;
      spinGroup.add(tire);
      const rim = new THREE.Mesh(rimGeo, rimRedMat);
      spinGroup.add(rim);
      const dish = new THREE.Mesh(rimDishGeo, rimRedMat);
      dish.position.x = outSign * 0.11;
      spinGroup.add(dish);
      const hub = new THREE.Mesh(hubGeo, hubDarkMat);
      spinGroup.add(hub);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, lugMat);
        lug.position.set(outSign * 0.14, Math.sin(ang) * 0.135, Math.cos(ang) * 0.135);
        spinGroup.add(lug);
      }
    }

    steerPivot.add(spinGroup);
    tiltGroup.add(steerPivot);
    steerMap[wk] = steerPivot;
    spinMap[wk] = spinGroup;
    wheels.push(spinGroup);
    if (wk === 'fl' || wk === 'fr') frontSteerPivots.push(steerPivot);
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 52, Math.PI / 5.4, 0.56, 1.35);
      spot.position.set(side * 0.818, 1.11, 3.05);
      spot.target.position.set(side * 0.84, 0.1, 19);
      tiltGroup.add(spot);
      tiltGroup.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    rig.headlightSpots = headlightSpots;
    return headlightSpots;
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headLensMat.emissiveIntensity = headlightsOn ? 2.5 : 0.1;
    tailRedMat.emissiveIntensity = headlightsOn ? 1.85 : 0.08;
    amberMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.3 : 0.08;
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 6.0 : 0;
    }
  };

  let disposed = false;
  void loadGaz52Template()
    .then((tpl) => {
      if (disposed) return;
      if (tpl.cabGreyMap) {
        paintMaterial.map = tpl.cabGreyMap;
        paintMaterial.needsUpdate = true;
      }
      for (const p of tpl.bodyParts) {
        const m = new THREE.Mesh(p.geo, p.mat ?? matteBlack);
        m.castShadow = true; m.receiveShadow = true;
        tiltGroup.add(m);
      }
      for (const p of tpl.cabParts) {
        const m = new THREE.Mesh(p.geo, paintMaterial);
        m.castShadow = true; m.receiveShadow = true;
        tiltGroup.add(m);
      }
      for (const p of tpl.glassParts) {
        tiltGroup.add(new THREE.Mesh(p.geo, glassMat));
      }
      for (const p of tpl.leftDoorParts) {
        const m = new THREE.Mesh(p.geo, p.mat ?? paintMaterial);
        m.castShadow = true; m.receiveShadow = true;
        leftDoorPivot.add(m);
      }
      for (const p of tpl.rightDoorParts) {
        const m = new THREE.Mesh(p.geo, p.mat ?? paintMaterial);
        m.castShadow = true; m.receiveShadow = true;
        rightDoorPivot.add(m);
      }
      for (const p of tpl.leftDoorGlassParts) leftDoorPivot.add(new THREE.Mesh(p.geo, glassMat));
      for (const p of tpl.rightDoorGlassParts) rightDoorPivot.add(new THREE.Mesh(p.geo, glassMat));
      for (const wk of wheelKeys) {
        steerMap[wk].position.copy(defaultCenters[wk]);
      }
      rig.wheelRadius = WHEEL_RADIUS;
    })
    .catch((err) => {
      console.warn('[GAZ-52] Failed to load Gaz_52_Optimized.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    setCargo,
    wheelRadius: WHEEL_RADIUS,
    paintMaterial,
    glassMat,
    headlightSpots,
    ensureHeadlightSpots,
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };

  if (includeHeadlightSpots) ensureHeadlightSpots();

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadGaz52Glb(): Promise<unknown> {
  return loadGaz52Template().catch(() => {});
}
