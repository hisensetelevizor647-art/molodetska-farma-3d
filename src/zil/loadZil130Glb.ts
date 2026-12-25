import * as THREE from 'three';
import { createSharedGltfLoader } from '../vehicles/sharedGltfLoader';
import { ZIL_DEFAULT_COLORS } from '../game/config';
import type { CargoType } from '../game/types';
import type { NivaMaterials } from '../niva/materials';
import { addSideBadgePair, makeCrispBadgeMaterial } from '../vehicles/wheelAndBadgeUtils';
import type { Zil130Rig, ZilWheelAssembly } from './buildZil130';

const GLB_URL = `${import.meta.env.BASE_URL}models/Zil_130_Optimized.glb`;

// Uniform scale 0.94 + rotateY(-PI/2): GLB +X (front) -> +Z (forward), GLB -Z (left) -> +X (left).
// Wheel radius = 0.51m (matches ZIL_SPECS.wheelRadius=0.49), wheelbase = 3.71m (matches 3.68m).
const GAME_TRANSFORM = new THREE.Matrix4()
  .makeScale(0.94, 0.94, 0.94)
  .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));

const BED_HINGE = new THREE.Vector3(0, 1.04, -2.55);
const LEFT_DOOR_HINGE = new THREE.Vector3(0.94, 0, 1.70);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.94, 0, 1.70);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';

interface Zil130Template {
  chassisGeo: THREE.BufferGeometry | null;
  cabGeo: THREE.BufferGeometry | null;
  leftDoorGeo: THREE.BufferGeometry | null;
  rightDoorGeo: THREE.BufferGeometry | null;
  bedGeo: THREE.BufferGeometry | null;
  glassGeos: THREE.BufferGeometry[];
  leftDoorGlassGeos: THREE.BufferGeometry[];
  rightDoorGlassGeos: THREE.BufferGeometry[];
  wheels: Record<WheelKey, THREE.BufferGeometry | null>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
  origMaterial: THREE.Material | null;
  cabGreyMap: THREE.Texture | null;
}

let cachedTemplate: Zil130Template | null = null;
let templatePromise: Promise<Zil130Template> | null = null;

function normName(s: string | undefined | null): string {
  return (s || '').replace(/[\s._-]/g, '').toLowerCase();
}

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
    const gain = Math.min(2.4, 240 / Math.max(40, maxLum));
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

function flipTriangleWinding(geo: THREE.BufferGeometry) {
  const index = geo.getIndex();
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      index.setX(i + 1, c);
      index.setX(i + 2, b);
    }
    index.needsUpdate = true;
  }
}

function loadZil130Template(): Promise<Zil130Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
  templatePromise = new Promise<Zil130Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const tmpMat = new THREE.Matrix4();
          let chassisGeo: THREE.BufferGeometry | null = null;
          let cabGeo: THREE.BufferGeometry | null = null;
          let leftDoorGeo: THREE.BufferGeometry | null = null;
          let rightDoorGeo: THREE.BufferGeometry | null = null;
          let bedGeo: THREE.BufferGeometry | null = null;
          const glassGeos: THREE.BufferGeometry[] = [];
          const leftDoorGlassGeos: THREE.BufferGeometry[] = [];
          const rightDoorGlassGeos: THREE.BufferGeometry[] = [];
          const wheels: Zil130Template['wheels'] = { fl: null, fr: null, rl: null, rr: null };
          const wheelCenters: Zil130Template['wheelCenters'] = {
            fl: new THREE.Vector3(0.894, 0.51, 2.142),
            fr: new THREE.Vector3(-0.894, 0.51, 2.142),
            rl: new THREE.Vector3(0.87, 0.51, -1.57),
            rr: new THREE.Vector3(-0.87, 0.51, -1.57),
          };
          let wheelRadius = 0.51;
          let origMaterial: THREE.Material | null = null;
          let cabGreyMap: THREE.Texture | null = null;

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const mat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            const matNorm = normName(mat?.name);
            const objNorm = normName(obj.name);

            tmpMat.multiplyMatrices(GAME_TRANSFORM, obj.matrixWorld);
            const worldGeo = obj.geometry.clone();
            worldGeo.applyMatrix4(tmpMat);
            if (tmpMat.determinant() < 0) flipTriangleWinding(worldGeo);

            if (matNorm === '23default' || objNorm === 'object5') {
              const gPos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
              const gIdx = worldGeo.getIndex();
              const gTriCount = gIdx ? gIdx.count / 3 : gPos.count / 3;
              const gGetIdx = (k: number) => (gIdx ? gIdx.getX(k) : k);
              const gb: number[] = [];
              const gl: number[] = [];
              const gr: number[] = [];
              for (let t = 0; t < gTriCount; t++) {
                const i0 = gGetIdx(t * 3);
                const i1 = gGetIdx(t * 3 + 1);
                const i2 = gGetIdx(t * 3 + 2);
                const cx = (gPos.getX(i0) + gPos.getX(i1) + gPos.getX(i2)) / 3;
                const cy = (gPos.getY(i0) + gPos.getY(i1) + gPos.getY(i2)) / 3;
                const cz = (gPos.getZ(i0) + gPos.getZ(i1) + gPos.getZ(i2)) / 3;
                if (cy > 1.20 && cy < 2.24 && cz > 0.56 && cz < 1.68 && cx > 0.62) {
                  gl.push(i0, i1, i2);
                } else if (cy > 1.20 && cy < 2.24 && cz > 0.56 && cz < 1.68 && cx < -0.62) {
                  gr.push(i0, i1, i2);
                } else {
                  gb.push(i0, i1, i2);
                }
              }
              const bg = buildSubsetGeometry(worldGeo, gb);
              if (bg) glassGeos.push(bg);
              const lg = buildSubsetGeometry(worldGeo, gl);
              if (lg) {
                lg.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
                lg.computeBoundingBox();
                lg.computeBoundingSphere();
                leftDoorGlassGeos.push(lg);
              }
              const rg = buildSubsetGeometry(worldGeo, gr);
              if (rg) {
                rg.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
                rg.computeBoundingBox();
                rg.computeBoundingSphere();
                rightDoorGlassGeos.push(rg);
              }
              worldGeo.dispose();
              return;
            }

            if (mat) {
              mat.side = THREE.DoubleSide;
              origMaterial = mat;
              if (mat instanceof THREE.MeshStandardMaterial && !cabGreyMap && mat.map) {
                cabGreyMap = makeNeutralGreyscaleTexture(mat.map);
              }
            }

            // All-3-vertices triangle splitting on Object_4 (Material__129)
            const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
            const index = worldGeo.getIndex();
            const triCount = index ? index.count / 3 : pos.count / 3;
            const getIdx = (k: number) => (index ? index.getX(k) : k);

            const buckets: Record<WheelKey | 'bed' | 'cab' | 'leftDoor' | 'rightDoor' | 'chassis', number[]> = {
              fl: [],
              fr: [],
              rl: [],
              rr: [],
              bed: [],
              cab: [],
              leftDoor: [],
              rightDoor: [],
              chassis: [],
            };

            const isVertInWheel = (vi: number, zc: number, yc: number, rLim: number, xMin: number, sign: 1 | -1) => {
              const vx = pos.getX(vi);
              const vy = pos.getY(vi);
              const vz = pos.getZ(vi);
              return Math.hypot(vz - zc, vy - yc) < rLim && (sign > 0 ? vx > xMin : vx < -xMin);
            };

            for (let t = 0; t < triCount; t++) {
              const i0 = getIdx(t * 3);
              const i1 = getIdx(t * 3 + 1);
              const i2 = getIdx(t * 3 + 2);

              if (
                isVertInWheel(i0, 2.14, 0.50, 0.54, 0.65, 1) &&
                isVertInWheel(i1, 2.14, 0.50, 0.54, 0.65, 1) &&
                isVertInWheel(i2, 2.14, 0.50, 0.54, 0.65, 1)
              ) {
                buckets.fl.push(i0, i1, i2);
              } else if (
                isVertInWheel(i0, 2.14, 0.50, 0.54, 0.65, -1) &&
                isVertInWheel(i1, 2.14, 0.50, 0.54, 0.65, -1) &&
                isVertInWheel(i2, 2.14, 0.50, 0.54, 0.65, -1)
              ) {
                buckets.fr.push(i0, i1, i2);
              } else if (
                isVertInWheel(i0, -1.57, 0.50, 0.54, 0.48, 1) &&
                isVertInWheel(i1, -1.57, 0.50, 0.54, 0.48, 1) &&
                isVertInWheel(i2, -1.57, 0.50, 0.54, 0.48, 1)
              ) {
                buckets.rl.push(i0, i1, i2);
              } else if (
                isVertInWheel(i0, -1.57, 0.50, 0.54, 0.48, -1) &&
                isVertInWheel(i1, -1.57, 0.50, 0.54, 0.48, -1) &&
                isVertInWheel(i2, -1.57, 0.50, 0.54, 0.48, -1)
              ) {
                buckets.rr.push(i0, i1, i2);
              } else {
                const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
                const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
                const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
                if (cz < 0.52 && cy > 1.04) {
                  buckets.bed.push(i0, i1, i2);
                } else if (cy > 0.86 && cy < 2.24 && cz > 0.56 && cz < 1.68 && cx > 0.72) {
                  buckets.leftDoor.push(i0, i1, i2);
                } else if (cy > 0.86 && cy < 2.24 && cz > 0.56 && cz < 1.68 && cx < -0.72) {
                  buckets.rightDoor.push(i0, i1, i2);
                } else if (cz >= 0.52 && cy >= 0.85) {
                  buckets.cab.push(i0, i1, i2);
                } else {
                  buckets.chassis.push(i0, i1, i2);
                }
              }
            }

            let maxR = 0;
            for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
              const g = buildSubsetGeometry(worldGeo, buckets[wk]);
              if (g && g.boundingBox) {
                const r = (g.boundingBox.max.y - g.boundingBox.min.y) * 0.5;
                if (r > maxR) maxR = r;
                g.boundingBox.getCenter(wheelCenters[wk]);
                wheels[wk] = g;
              }
            }
            if (maxR > 0.2) wheelRadius = maxR;
            for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
              const g = wheels[wk];
              if (!g) continue;
              wheelCenters[wk].y = wheelRadius;
              g.translate(-wheelCenters[wk].x, -wheelCenters[wk].y, -wheelCenters[wk].z);
              g.computeBoundingBox();
              g.computeBoundingSphere();
            }

            bedGeo = buildSubsetGeometry(worldGeo, buckets.bed);
            if (bedGeo) {
              bedGeo.translate(-BED_HINGE.x, -BED_HINGE.y, -BED_HINGE.z);
              bedGeo.computeBoundingBox();
              bedGeo.computeBoundingSphere();
            }
            cabGeo = buildSubsetGeometry(worldGeo, buckets.cab);
            leftDoorGeo = buildSubsetGeometry(worldGeo, buckets.leftDoor);
            if (leftDoorGeo) {
              leftDoorGeo.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
              leftDoorGeo.computeBoundingBox();
              leftDoorGeo.computeBoundingSphere();
            }
            rightDoorGeo = buildSubsetGeometry(worldGeo, buckets.rightDoor);
            if (rightDoorGeo) {
              rightDoorGeo.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
              rightDoorGeo.computeBoundingBox();
              rightDoorGeo.computeBoundingSphere();
            }
            chassisGeo = buildSubsetGeometry(worldGeo, buckets.chassis);
            worldGeo.dispose();
          });

          const tpl: Zil130Template = {
            chassisGeo,
            cabGeo,
            leftDoorGeo,
            rightDoorGeo,
            bedGeo,
            glassGeos,
            leftDoorGlassGeos,
            rightDoorGlassGeos,
            wheels,
            wheelCenters,
            wheelRadius,
            origMaterial,
            cabGreyMap,
          };
          cachedTemplate = tpl;
          resolve(tpl);
        } catch (err) {
          templatePromise = null;
          reject(err);
        }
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

export function buildZil130FromGlb(
  mats: NivaMaterials,
  opts?: { cabHex?: string; includeHeadlightSpots?: boolean; variant?: 'tipper' | 'tanker' },
): Zil130Rig {
  const isTanker = opts?.variant === 'tanker';
  const useSpots = opts?.includeHeadlightSpots ?? true;
  const cabHex = opts?.cabHex ?? ZIL_DEFAULT_COLORS.cabBlue;

  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const hoodPivot = new THREE.Group();
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.copy(LEFT_DOOR_HINGE);
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.copy(RIGHT_DOOR_HINGE);
  const tailgatePivot = new THREE.Group();
  const bedPivot = new THREE.Group();
  bedPivot.position.copy(BED_HINGE);
  tiltGroup.add(hoodPivot, doorLeftPivot, doorRightPivot, tailgatePivot, bedPivot);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    disposables.push(v);
    return v;
  };

  // Paintable cab material (recolored live by FarmSceneManager via v.zilRig.cabPaintMat.color.set(...))
  const cabPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(cabHex),
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const cabInnerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b444f,
      roughness: 0.72,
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
  const darkMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.62,
      metalness: 0.55,
    }),
  );
  const matteBlack = track(
    new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.78,
      metalness: 0.25,
    }),
  );

  // Flush emissive lamp emitters (DoubleSide + toneMapped: false)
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

  const addEmitter = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    tiltGroup.add(m);
    return m;
  };

  // Solid dark-metal rear cross-bumper bar connecting the frame rails
  const rearBumperBar = new THREE.Mesh(track(new THREE.BoxGeometry(1.96, 0.12, 0.10)), darkMetal);
  rearBumperBar.position.set(0, 0.88, -3.18);
  rearBumperBar.castShadow = true;
  rearBumperBar.receiveShadow = true;
  tiltGroup.add(rearBumperBar);

  for (const side of [-1, 1] as const) {
    // Front round headlights (exact center of lower big round bezels)
    addEmitter(new THREE.CircleGeometry(0.082, 18), headLensMat, side * 0.769, 1.070, 2.988);
    // Front amber turn signals (exact center of upper small round bezels)
    addEmitter(new THREE.CircleGeometry(0.036, 14), amberMat, side * 0.768, 1.242, 2.992);
    // Rear taillight + turn cluster (flush on rear cross-bumper bar)
    const hsg = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.10, 0.05)), matteBlack);
    hsg.position.set(side * 0.78, 0.88, -3.23);
    tiltGroup.add(hsg);
    addEmitter(new THREE.BoxGeometry(0.14, 0.07, 0.02), tailRedMat, side * 0.74, 0.88, -3.265);
    addEmitter(new THREE.BoxGeometry(0.085, 0.07, 0.02), amberMat, side * 0.86, 0.88, -3.265);
  }
  // 3 roof clearance amber markers
  for (const rx of [-0.22, 0, 0.22]) {
    addEmitter(new THREE.SphereGeometry(0.036, 10, 8), amberMat, rx, 2.34, 1.56);
  }

  // Cargo visuals (tipper variant holds visible grain/hay/sunflower inside bedPivot)
  const cargoGrainMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.04, 0.42, 3.40)),
    mats.grainGold,
  );
  cargoGrainMesh.position.set(0, 0.57, 1.15);
  cargoGrainMesh.visible = false;
  cargoGrainMesh.castShadow = true;
  bedPivot.add(cargoGrainMesh);

  const cargoHayGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const bale = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.42, 0.42, 0.92, 14)).rotateZ(Math.PI / 2),
      mats.grainGold,
    );
    bale.position.set(i % 2 === 0 ? -0.48 : 0.48, 0.62, i < 2 ? 0.45 : 1.75);
    bale.castShadow = true;
    cargoHayGroup.add(bale);
  }
  cargoHayGroup.visible = false;
  bedPivot.add(cargoHayGroup);

  const sunflowerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x26231d,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const cargoSunflowerGroup = new THREE.Group();
  const sunHeap = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.04, 0.42, 3.40)),
    sunflowerMat,
  );
  sunHeap.position.set(0, 0.57, 1.15);
  sunHeap.castShadow = true;
  cargoSunflowerGroup.add(sunHeap);
  cargoSunflowerGroup.visible = false;
  bedPivot.add(cargoSunflowerGroup);

  const setCargo = (cargo: CargoType) => {
    if (isTanker) {
      cargoGrainMesh.visible = false;
      cargoHayGroup.visible = false;
      cargoSunflowerGroup.visible = false;
      return;
    }
    cargoGrainMesh.visible = cargo === 'grain';
    cargoHayGroup.visible = cargo === 'hay';
    cargoSunflowerGroup.visible = cargo === 'sunflower';
  };

  if (isTanker) {
    // Cylindrical water cistern ("ВОДА · МОЛОКО") on steel cradle saddles
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 0.08, 3.40)), darkMetal);
    deck.position.set(0, 0.96, -1.38);
    deck.castShadow = true;
    deck.receiveShadow = true;
    tiltGroup.add(deck);

    for (const sz of [-0.25, -1.38, -2.50]) {
      const saddle = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.34, 0.22)), darkMetal);
      saddle.position.set(0, 1.16, sz);
      saddle.castShadow = true;
      tiltGroup.add(saddle);
    }

    const cisternGeo = track(new THREE.CylinderGeometry(0.84, 0.84, 3.30, 24)).rotateX(Math.PI / 2);
    cisternGeo.scale(1.14, 0.86, 1.0);
    const cistern = new THREE.Mesh(cisternGeo, cabPaintMat);
    cistern.position.set(0, 1.76, -1.38);
    cistern.castShadow = true;
    cistern.receiveShadow = true;
    tiltGroup.add(cistern);

    const waterBadgeMat = makeCrispBadgeMaterial(track, 'ВОДА · МОЛОКО', {
      bg: '#2b7bb9',
      fg: '#ffffff',
      border: '#0f172a',
      aspect: 5.6,
    });
    addSideBadgePair(tiltGroup, track, waterBadgeMat, darkMetal, {
      xAbs: 0.98,
      y: 1.78,
      z: -1.38,
      length: 2.24,
      height: 0.36,
    });

    // Twin top hatches
    for (const hz of [-0.62, -2.08]) {
      const hatch = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.26, 0.20, 16)), darkMetal);
      hatch.position.set(0, 2.50, hz);
      hatch.castShadow = true;
      tiltGroup.add(hatch);
    }

    // Side hoses
    for (const side of [-1, 1] as const) {
      const hose = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.072, 0.072, 3.05, 12)).rotateX(Math.PI / 2),
        matteBlack,
      );
      hose.position.set(side * 0.98, 1.14, -1.38);
      hose.castShadow = true;
      tiltGroup.add(hose);
    }

    // Rear valve manifold cabinet
    const valveBox = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.62, 0.44)), darkMetal);
    valveBox.position.set(0, 1.24, -3.14);
    valveBox.castShadow = true;
    tiltGroup.add(valveBox);
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 52, Math.PI / 5.4, 0.56, 1.35);
      spot.position.set(side * 0.769, 1.070, 3.02);
      spot.target.position.set(side * 0.80, 0.1, 19);
      tiltGroup.add(spot);
      tiltGroup.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    if (rigRef) rigRef.headlightSpots = headlightSpots;
    return headlightSpots;
  };
  if (useSpots) {
    ensureHeadlightSpots();
  }

  let rigRef: Zil130Rig | null = null;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    lastHeadlightsOn = headlightsOn;
    lastBlinkOn = blinkOn;
    headLensMat.emissiveIntensity = headlightsOn ? 2.5 : 0.1;
    tailRedMat.emissiveIntensity = headlightsOn ? 1.85 : 0.08;
    amberMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.3 : 0.08;
    if (headlightSpots) {
      for (const sp of headlightSpots) {
        sp.intensity = headlightsOn ? 6.0 : 0;
      }
    }
  };

  // Synchronous wheel assemblies so FarmSceneManager can steer/spin immediately
  const wheels: ZilWheelAssembly[] = [];
  const wheelKeys: WheelKey[] = ['fl', 'fr', 'rl', 'rr'];
  const defaultCenters: Record<WheelKey, THREE.Vector3> = {
    fl: new THREE.Vector3(0.894, 0.51, 2.142),
    fr: new THREE.Vector3(-0.894, 0.51, 2.142),
    rl: new THREE.Vector3(0.87, 0.51, -1.57),
    rr: new THREE.Vector3(-0.87, 0.51, -1.57),
  };
  const wheelMap = {} as Record<WheelKey, ZilWheelAssembly>;
  for (const wk of wheelKeys) {
    const steerPivot = new THREE.Group();
    steerPivot.position.copy(defaultCenters[wk]);
    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);
    tiltGroup.add(steerPivot);
    const asm: ZilWheelAssembly = {
      steerPivot,
      spinGroup,
      isFront: wk === 'fl' || wk === 'fr',
    };
    wheelMap[wk] = asm;
    wheels.push(asm);
  }

  let disposed = false;

  const attachTemplate = (tpl: Zil130Template) => {
    if (disposed) return;

    if (tpl.cabGreyMap) {
      cabPaintMat.map = tpl.cabGreyMap;
      cabPaintMat.needsUpdate = true;
    }

    const baseMat = tpl.origMaterial ?? darkMetal;

    if (tpl.chassisGeo) {
      const m = new THREE.Mesh(tpl.chassisGeo, baseMat);
      m.name = 'Zil130_Chassis';
      m.castShadow = true;
      m.receiveShadow = true;
      tiltGroup.add(m);
    }

    if (tpl.cabGeo) {
      const m = new THREE.Mesh(tpl.cabGeo, cabPaintMat);
      m.name = 'Zil130_Cab';
      m.castShadow = true;
      m.receiveShadow = true;
      tiltGroup.add(m);
    }

    if (tpl.leftDoorGeo) {
      const m = new THREE.Mesh(tpl.leftDoorGeo, cabPaintMat);
      m.name = 'Zil130_LeftDoor';
      m.castShadow = true;
      m.receiveShadow = true;
      doorLeftPivot.add(m);
    }

    if (tpl.rightDoorGeo) {
      const m = new THREE.Mesh(tpl.rightDoorGeo, cabPaintMat);
      m.name = 'Zil130_RightDoor';
      m.castShadow = true;
      m.receiveShadow = true;
      doorRightPivot.add(m);
    }

    if (!isTanker && tpl.bedGeo) {
      const m = new THREE.Mesh(tpl.bedGeo, baseMat);
      m.name = 'Zil130_Bed';
      m.castShadow = true;
      m.receiveShadow = true;
      bedPivot.add(m);
    }

    for (const gg of tpl.glassGeos) {
      const m = new THREE.Mesh(gg, glassMat);
      m.name = 'Zil130_Glass';
      m.castShadow = false;
      m.receiveShadow = false;
      tiltGroup.add(m);
    }
    for (const gg of tpl.leftDoorGlassGeos) {
      const m = new THREE.Mesh(gg, glassMat);
      m.name = 'Zil130_LeftDoorGlass';
      m.castShadow = false;
      m.receiveShadow = false;
      doorLeftPivot.add(m);
    }
    for (const gg of tpl.rightDoorGlassGeos) {
      const m = new THREE.Mesh(gg, glassMat);
      m.name = 'Zil130_RightDoorGlass';
      m.castShadow = false;
      m.receiveShadow = false;
      doorRightPivot.add(m);
    }

    for (const wk of wheelKeys) {
      const wg = tpl.wheels[wk];
      if (!wg) continue;
      wheelMap[wk].steerPivot.position.copy(tpl.wheelCenters[wk]);
      const m = new THREE.Mesh(wg, baseMat);
      m.name = `Zil130_Wheel_${wk}`;
      m.castShadow = true;
      m.receiveShadow = true;
      wheelMap[wk].spinGroup.add(m);
    }

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadZil130Template()
      .then(attachTemplate)
      .catch((err) => {
        console.error(`[loadZil130Glb] Failed to load ${GLB_URL}:`, err);
      });
  }

  const rig: Zil130Rig = {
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
    headlightSpots,
    ensureHeadlightSpots,
    cabPaintMat,
    cabInnerMat,
    setCargo,
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };
  rigRef = rig;

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadZil130Glb(): Promise<unknown> {
  return loadZil130Template().catch(() => {});
}
