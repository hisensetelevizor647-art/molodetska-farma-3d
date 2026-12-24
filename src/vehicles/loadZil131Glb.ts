import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';
import { addSideBadgePair, makeCrispBadgeMaterial } from './wheelAndBadgeUtils';

const GLB_URL = `${import.meta.env.BASE_URL}models/Zil_131_Optimized.glb`;

// Already in meters, +Z forward, +X left; lift Y by +0.02 so all 6 tires sit flush on y=0.000
const MODEL_OFFSET_Y = 0.02;

type WheelKey = 'fl' | 'fr' | 'ml' | 'mr' | 'rl' | 'rr';

const WHEEL_AXLE_NODE_MAP: Record<string, [WheelKey, WheelKey]> = {
  kolesolow001koleso1k0: ['fl', 'fr'], // front axle Z ≈ +2.265
  kolesolow002koleso1k0: ['ml', 'mr'], // mid axle   Z ≈ -0.995
  kolesolow003koleso1k0: ['rl', 'rr'], // rear axle  Z ≈ -2.220
};

// Rear-bed decal/taillight planes that float after stripping kuzov_4k/tent_2k
const SKIP_NODES = new Set(['plane065lowrama4k0', 'plane064lowrama4k0']);

const DEFAULT_ARMY_GREEN = '#45593c';

const LEFT_DOOR_HINGE = new THREE.Vector3(0.98, 0, 1.68);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.98, 0, 1.68);

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  isCab: boolean;
  isGlass?: boolean;
  isInterior?: boolean;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface Zil131Template {
  parts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  wheels: Record<WheelKey, { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
  cabGreyMap: THREE.Texture | null;
  cabHasTranslucentGlass: boolean;
  cabRoughnessMap: THREE.Texture | null;
  cabNormalMap: THREE.Texture | null;
}

let cachedTemplate: Zil131Template | null = null;
let templatePromise: Promise<Zil131Template> | null = null;

function normName(s: string | undefined | null): string {
  return (s || '').replace(/[\s._-]/g, '').toLowerCase();
}

function makeCabNeutralGreyscaleTexture(
  srcTex: THREE.Texture | null,
): { texture: THREE.Texture | null; hasTranslucentGlass: boolean } {
  if (!srcTex || !srcTex.image) return { texture: null, hasTranslucentGlass: false };
  try {
    const img = srcTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
    const w = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width || 0;
    const h = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height || 0;
    if (!w || !h) return { texture: srcTex, hasTranslucentGlass: false };

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { texture: srcTex, hasTranslucentGlass: false };
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    let maxLum = 1;
    let semiAlphaCount = 0;
    let sampleCount = 0;
    for (let i = 0; i < px.length; i += 16) {
      const a = px[i + 3];
      sampleCount++;
      if (a > 24 && a < 224) semiAlphaCount++;
      if (a >= 200) {
        const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        if (lum > maxLum) maxLum = lum;
      }
    }

    if (maxLum < 20) return { texture: null, hasTranslucentGlass: false };
    const gain = Math.min(2.6, 238 / Math.max(40, maxLum));
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      if (a < 220) continue; // Keep translucent/cutout window glass tints untouched
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = Math.max(115, Math.min(255, Math.round(lum * gain)));
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
      // Preserve alpha channel untouched
    }
    ctx.putImageData(data, 0, 0);

    const out = new THREE.CanvasTexture(canvas);
    out.colorSpace = THREE.SRGBColorSpace;
    out.flipY = srcTex.flipY;
    out.wrapS = srcTex.wrapS;
    out.wrapT = srcTex.wrapT;
    out.needsUpdate = true;

    return {
      texture: out,
      hasTranslucentGlass: semiAlphaCount / Math.max(1, sampleCount) > 0.005,
    };
  } catch {
    return { texture: srcTex, hasTranslucentGlass: false };
  }
}

function buildSubsetGeometry(
  src: THREE.BufferGeometry,
  triIndices: number[],
): THREE.BufferGeometry {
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

function splitTriangles<K extends string>(
  worldGeo: THREE.BufferGeometry,
  classify: (cx: number, cy: number, cz: number) => K,
): Record<K, THREE.BufferGeometry> {
  const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
  const index = worldGeo.getIndex();
  const triCount = index ? index.count / 3 : pos.count / 3;
  const getIdx = (k: number) => (index ? index.getX(k) : k);

  const buckets = new Map<K, number[]>();
  for (let t = 0; t < triCount; t++) {
    const i0 = getIdx(t * 3);
    const i1 = getIdx(t * 3 + 1);
    const i2 = getIdx(t * 3 + 2);
    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
    const k = classify(cx, cy, cz);
    let arr = buckets.get(k);
    if (!arr) {
      arr = [];
      buckets.set(k, arr);
    }
    arr.push(i0, i1, i2);
  }

  const out = {} as Record<K, THREE.BufferGeometry>;
  for (const [k, tris] of buckets) {
    if (tris.length > 0) out[k] = buildSubsetGeometry(worldGeo, tris);
  }
  return out;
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
  } else {
    const swap = (attr: THREE.BufferAttribute | undefined) => {
      if (!attr) return;
      for (let i = 0; i < attr.count; i += 3) {
        for (let k = 0; k < attr.itemSize; k++) {
          const i1 = (i + 1) * attr.itemSize + k;
          const i2 = (i + 2) * attr.itemSize + k;
          const tmp = attr.array[i1];
          (attr.array as Float32Array)[i1] = attr.array[i2];
          (attr.array as Float32Array)[i2] = tmp;
        }
      }
      attr.needsUpdate = true;
    };
    swap(geo.getAttribute('position') as THREE.BufferAttribute);
    swap(geo.getAttribute('normal') as THREE.BufferAttribute);
    swap(geo.getAttribute('uv') as THREE.BufferAttribute);
  }
}

function loadZil131Template(): Promise<Zil131Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<Zil131Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const shiftY = new THREE.Matrix4().makeTranslation(0, MODEL_OFFSET_Y, 0);
          const tmpMat = new THREE.Matrix4();
          const tmpBox = new THREE.Box3();

          const parts: MeshPart[] = [];
          const leftDoorParts: MeshPart[] = [];
          const rightDoorParts: MeshPart[] = [];
          const rawWheels: Record<WheelKey, { name: string; geo: THREE.BufferGeometry; mat: THREE.Material }[]> = {
            fl: [],
            fr: [],
            ml: [],
            mr: [],
            rl: [],
            rr: [],
          };
          const wheelBoxes: Record<WheelKey, THREE.Box3> = {
            fl: new THREE.Box3(),
            fr: new THREE.Box3(),
            ml: new THREE.Box3(),
            mr: new THREE.Box3(),
            rl: new THREE.Box3(),
            rr: new THREE.Box3(),
          };

          let cabGreyMap: THREE.Texture | null = null;
          let cabHasTranslucentGlass = false;
          let cabRoughnessMap: THREE.Texture | null = null;
          let cabNormalMap: THREE.Texture | null = null;

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const nameNorm = normName(obj.name);
            const parentNorm = normName(obj.parent?.name);
            if (SKIP_NODES.has(nameNorm) || SKIP_NODES.has(parentNorm)) return;

            const origMat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            const matNorm = normName(origMat?.name);

            if (origMat) {
              origMat.side = THREE.DoubleSide;
              if (origMat instanceof THREE.MeshStandardMaterial) {
                if (matNorm === 'kabina2k' && !cabGreyMap) {
                  const res = makeCabNeutralGreyscaleTexture(origMat.map);
                  cabGreyMap = res.texture;
                  cabHasTranslucentGlass = res.hasTranslucentGlass;
                  cabRoughnessMap = origMat.roughnessMap;
                  cabNormalMap = origMat.normalMap;
                }
                if (matNorm === 'rama4k') {
                  // Prevent alpha-BLEND Z-sorting glitches on opaque chassis rails & brackets
                  origMat.transparent = false;
                  origMat.alphaTest = 0.35;
                  origMat.depthWrite = true;
                  origMat.needsUpdate = true;
                }
              }
            }

            tmpMat.multiplyMatrices(shiftY, obj.matrixWorld);
            const worldGeo = obj.geometry.clone();
            worldGeo.applyMatrix4(tmpMat);
            if (tmpMat.determinant() < 0) {
              flipTriangleWinding(worldGeo);
            }
            worldGeo.computeBoundingBox();
            if (!worldGeo.boundingBox) {
              worldGeo.dispose();
              return;
            }

            // 1. Split wheel axle meshes into left (+X) and right (-X) spinning wheels
            const axlePair = WHEEL_AXLE_NODE_MAP[nameNorm] ?? WHEEL_AXLE_NODE_MAP[parentNorm];
            if (axlePair) {
              const [leftKey, rightKey] = axlePair;
              const split = splitTriangles<WheelKey>(worldGeo, (cx) =>
                cx >= 0 ? leftKey : rightKey,
              );
              worldGeo.dispose();
              for (const wk of Object.keys(split) as WheelKey[]) {
                const g = split[wk];
                g.computeBoundingBox();
                if (g.boundingBox) wheelBoxes[wk].union(g.boundingBox);
                rawWheels[wk].push({
                  name: `${obj.name}_${wk}`,
                  geo: g,
                  mat: origMat ?? new THREE.MeshStandardMaterial({ color: 0x333333 }),
                });
              }
              return;
            }

            tmpBox.copy(worldGeo.boundingBox);
            if (matNorm === 'kabina2k') {
              const isInt =
                nameNorm.includes('torpeda') ||
                nameNorm.includes('sidenya') ||
                nameNorm.includes('rul') ||
                nameNorm.includes('pol');
              if (isInt) {
                parts.push({
                  name: obj.name,
                  geometry: worldGeo,
                  isCab: false,
                  isInterior: true,
                  origMaterial: origMat,
                  castShadow: true,
                });
                return;
              }
              // Strict all-3-vertices check so long cab panels never pull into doors;
              // also split out windshield, rear window & door windows into transparent glassMat!
              const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
              const idx = worldGeo.getIndex();
              const triCount = idx ? idx.count / 3 : pos.count / 3;
              const getIdx = (k: number) => (idx ? idx.getX(k) : k);
              const bTris: number[] = [];
              const gTris: number[] = [];
              const lTris: number[] = [];
              const lGlassTris: number[] = [];
              const rTris: number[] = [];
              const rGlassTris: number[] = [];
              const inDoor = (vi: number, sign: 1 | -1) => {
                const vx = pos.getX(vi);
                const vy = pos.getY(vi);
                const vz = pos.getZ(vi);
                return (
                  (sign > 0 ? vx > 0.74 : vx < -0.74) &&
                  vy > 1.00 &&
                  vy <= 2.315 &&
                  vz > 0.74 &&
                  vz < 1.70
                );
              };
              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
                const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
                const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
                const minY = Math.min(pos.getY(i0), pos.getY(i1), pos.getY(i2));
                const maxY = Math.max(pos.getY(i0), pos.getY(i1), pos.getY(i2));
                const isFrontGlass =
                  cy > 1.72 && cy < 2.28 && cz > 1.56 && cz < 1.90 && Math.abs(cx) < 0.78;
                const isRearGlass =
                  cy > 1.74 && cy < 2.24 && cz > 0.65 && cz < 0.79 && Math.abs(cx) < 0.70;
                const isLeftGlass =
                  cx > 0.75 &&
                  cy > 1.94 &&
                  cy < 2.28 &&
                  minY >= 1.87 &&
                  maxY <= 2.315 &&
                  cz > 0.78 &&
                  cz < 1.60;
                const isRightGlass =
                  cx < -0.75 &&
                  cy > 1.94 &&
                  cy < 2.28 &&
                  minY >= 1.87 &&
                  maxY <= 2.315 &&
                  cz > 0.78 &&
                  cz < 1.60;

                if (inDoor(i0, 1) && inDoor(i1, 1) && inDoor(i2, 1)) {
                  if (isLeftGlass) lGlassTris.push(i0, i1, i2);
                  else lTris.push(i0, i1, i2);
                } else if (inDoor(i0, -1) && inDoor(i1, -1) && inDoor(i2, -1)) {
                  if (isRightGlass) rGlassTris.push(i0, i1, i2);
                  else rTris.push(i0, i1, i2);
                } else if (isFrontGlass || isRearGlass) {
                  gTris.push(i0, i1, i2);
                } else {
                  bTris.push(i0, i1, i2);
                }
              }

              if (lTris.length > 0 || rTris.length > 0 || gTris.length > 0 || lGlassTris.length > 0 || rGlassTris.length > 0) {
                if (bTris.length > 0) {
                  parts.push({
                    name: obj.name,
                    geometry: buildSubsetGeometry(worldGeo, bTris),
                    isCab: true,
                    origMaterial: origMat,
                    castShadow: true,
                  });
                }
                if (gTris.length > 0) {
                  parts.push({
                    name: `${obj.name}_Glass`,
                    geometry: buildSubsetGeometry(worldGeo, gTris),
                    isCab: false,
                    isGlass: true,
                    origMaterial: origMat,
                    castShadow: false,
                  });
                }
                if (lTris.length > 0) {
                  const lg = buildSubsetGeometry(worldGeo, lTris);
                  lg.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
                  lg.computeBoundingBox();
                  lg.computeBoundingSphere();
                  leftDoorParts.push({
                    name: `${obj.name}_LeftDoor`,
                    geometry: lg,
                    isCab: true,
                    origMaterial: origMat,
                    castShadow: true,
                  });
                }
                if (lGlassTris.length > 0) {
                  const lgg = buildSubsetGeometry(worldGeo, lGlassTris);
                  lgg.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
                  lgg.computeBoundingBox();
                  lgg.computeBoundingSphere();
                  leftDoorParts.push({
                    name: `${obj.name}_LeftDoorGlass`,
                    geometry: lgg,
                    isCab: false,
                    isGlass: true,
                    origMaterial: origMat,
                    castShadow: false,
                  });
                }
                if (rTris.length > 0) {
                  const rg = buildSubsetGeometry(worldGeo, rTris);
                  rg.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
                  rg.computeBoundingBox();
                  rg.computeBoundingSphere();
                  rightDoorParts.push({
                    name: `${obj.name}_RightDoor`,
                    geometry: rg,
                    isCab: true,
                    origMaterial: origMat,
                    castShadow: true,
                  });
                }
                if (rGlassTris.length > 0) {
                  const rgg = buildSubsetGeometry(worldGeo, rGlassTris);
                  rgg.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
                  rgg.computeBoundingBox();
                  rgg.computeBoundingSphere();
                  rightDoorParts.push({
                    name: `${obj.name}_RightDoorGlass`,
                    geometry: rgg,
                    isCab: false,
                    isGlass: true,
                    origMaterial: origMat,
                    castShadow: false,
                  });
                }
                worldGeo.dispose();
                return;
              }
            }
            parts.push({
              name: obj.name,
              geometry: worldGeo,
              isCab: matNorm === 'kabina2k',
              origMaterial: origMat,
              castShadow: true,
            });
          });

          const wheelCenters = {} as Record<WheelKey, THREE.Vector3>;
          let wheelRadius = 0;
          for (const wk of ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'] as WheelKey[]) {
            const box = wheelBoxes[wk];
            const c = new THREE.Vector3();
            if (!box.isEmpty()) {
              box.getCenter(c);
              const r = (box.max.y - box.min.y) * 0.5;
              if (r > wheelRadius) wheelRadius = r;
            }
            wheelCenters[wk] = c;
          }
          if (wheelRadius <= 0) wheelRadius = 0.57;
          for (const wk of ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'] as WheelKey[]) {
            wheelCenters[wk].y = wheelRadius;
          }

          const wheels = {} as Zil131Template['wheels'];
          for (const wk of ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'] as WheelKey[]) {
            const wc = wheelCenters[wk];
            wheels[wk] = rawWheels[wk].map((rw) => {
              rw.geo.translate(-wc.x, -wc.y, -wc.z);
              rw.geo.computeBoundingBox();
              rw.geo.computeBoundingSphere();
              return { name: rw.name, geometry: rw.geo, material: rw.mat };
            });
          }

          const tpl: Zil131Template = {
            parts,
            leftDoorParts,
            rightDoorParts,
            wheels,
            wheelCenters,
            wheelRadius,
            cabGreyMap,
            cabHasTranslucentGlass,
            cabRoughnessMap,
            cabNormalMap,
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

export function buildZil131FromGlb(
  variant: 'tractor' | 'tanker',
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const isTanker = variant === 'tanker';
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelHolder = new THREE.Group();
  tiltGroup.add(modelHolder);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'Zil131_LeftDoorPivot';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'Zil131_RightDoorPivot';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  tiltGroup.add(rightDoorPivot);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    disposables.push(v);
    return v;
  };

  // Paint material colors the cab on the tractor and the fuel cistern on the tanker
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: isTanker ? 0.36 : 0.56,
      metalness: isTanker ? 0.16 : 0.08,
      clearcoat: isTanker ? 0.48 : 0.15,
      clearcoatRoughness: 0.25,
      side: THREE.FrontSide,
    }),
  );

  // Tanker keeps classic army-green cab while paintMaterial colors the cylindrical cistern
  const cabMaterial = isTanker
    ? track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(DEFAULT_ARMY_GREEN),
          roughness: 0.58,
          metalness: 0.08,
          side: THREE.FrontSide,
        }),
      )
    : paintMaterial;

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

  // Flush emissive lamp materials (DoubleSide + toneMapped: false)
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ec5d8),
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef5fc,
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

  // Light emitters matched to ZIL-131 GLB headlamp bounds (Cylinder.101/018/017 at ±0.86, 1.23, 2.97..2.98)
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

  for (const side of [-1, 1] as const) {
    // Front round headlights flush against GLB headlamp bezels
    addEmitter(new THREE.CircleGeometry(0.068, 18), headLensMat, side * 0.86, 1.23, 2.985);
    // Front outer turn signals (matching Cylinder.020 at ±0.99, 1.205, 2.96)
    addEmitter(new THREE.CircleGeometry(0.036, 12), amberMat, side * 0.985, 1.205, 2.97);
    // Upper fender parking/turn indicator pods
    addEmitter(new THREE.BoxGeometry(0.08, 0.055, 0.09), amberMat, side * 0.86, 1.44, 2.92);
  }

  // Variant superstructure anchored directly onto the ZIL-131 frame rails (top Y ≈ 1.06, subframe Y ≈ 1.16)
  if (isTanker) {
    // Rear steel mounting deck & under-run bumper at z = -3.62
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.08, 3.82)), darkMetal);
    deck.position.set(0, 1.16, -1.52);
    deck.castShadow = true;
    deck.receiveShadow = true;
    tiltGroup.add(deck);

    // Cylindrical fuel cistern (z ∈ [-3.35, +0.35], center z = -1.50, len = 3.70)
    const cisternGeo = track(new THREE.CylinderGeometry(0.92, 0.92, 3.70, 24)).rotateX(Math.PI / 2);
    cisternGeo.scale(1.16, 0.86, 1.0);
    const cistern = new THREE.Mesh(cisternGeo, paintMaterial);
    cistern.position.set(0, 1.98, -1.50);
    cistern.castShadow = true;
    cistern.receiveShadow = true;
    tiltGroup.add(cistern);

    // Steel cradle saddles connecting cistern to frame deck
    for (const sz of [-0.20, -1.50, -2.80]) {
      const saddle = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 0.34, 0.22)), darkMetal);
      saddle.position.set(0, 1.32, sz);
      saddle.castShadow = true;
      tiltGroup.add(saddle);
    }

    // "ВОГНЕНЕБЕЗПЕЧНО" side safety plaques
    const fireBadgeMat = makeCrispBadgeMaterial(track, 'ВОГНЕНЕБЕЗПЕЧНО', {
      bg: '#ea580c',
      fg: '#ffffff',
      border: '#111827',
      aspect: 6.2,
    });
    addSideBadgePair(tiltGroup, track, fireBadgeMat, darkMetal, {
      xAbs: 1.08,
      y: 2.00,
      z: -1.50,
      length: 2.40,
      height: 0.36,
    });

    // Twin top manhole domes
    for (const mz of [-0.55, -2.25]) {
      const dome = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.31, 0.24, 16)), darkMetal);
      dome.position.set(0, 2.82, mz);
      dome.castShadow = true;
      tiltGroup.add(dome);
    }

    // Side hose storage tubes & walk rails
    for (const side of [-1, 1] as const) {
      const hose = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.08, 0.08, 3.38, 12)).rotateX(Math.PI / 2),
        matteBlack,
      );
      hose.position.set(side * 1.08, 1.32, -1.50);
      hose.castShadow = true;
      tiltGroup.add(hose);
    }

    // Rear pump cabinet + bumper + flush taillight/turn clusters
    const pumpBox = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.72, 0.56)), darkMetal);
    pumpBox.position.set(0, 1.44, -3.40);
    pumpBox.castShadow = true;
    pumpBox.receiveShadow = true;
    tiltGroup.add(pumpBox);

    const rearBumper = new THREE.Mesh(track(new THREE.BoxGeometry(2.14, 0.16, 0.14)), darkMetal);
    rearBumper.position.set(0, 0.90, -3.52);
    rearBumper.castShadow = true;
    tiltGroup.add(rearBumper);

    for (const side of [-1, 1] as const) {
      // Brackets linking bumper to frame rails
      const brk = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.22, 0.42)), darkMetal);
      brk.position.set(side * 0.41, 0.94, -3.30);
      tiltGroup.add(brk);
      // Taillight housing + red brake + amber turn emitter
      const hsg = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.12, 0.06)), matteBlack);
      hsg.position.set(side * 0.82, 0.90, -3.58);
      tiltGroup.add(hsg);
      addEmitter(new THREE.BoxGeometry(0.16, 0.08, 0.02), tailRedMat, side * 0.77, 0.90, -3.62);
      addEmitter(new THREE.BoxGeometry(0.10, 0.08, 0.02), amberMat, side * 0.91, 0.90, -3.62);
    }
  } else {
    // ЗІЛ-131В Сідельний Тягач: steel mounting deck + fifth-wheel saddle at z = -2.32 (matches rearHitchZ = -2.32)
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(1.08, 0.10, 2.25)), darkMetal);
    deck.position.set(0, 1.12, -2.02);
    deck.castShadow = true;
    deck.receiveShadow = true;
    tiltGroup.add(deck);

    // Fifth-wheel saddle ("Сідло") pedestal & coupling plate
    const saddleBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.10, 0.96)), darkMetal);
    saddleBase.position.set(0, 1.18, -2.32);
    saddleBase.castShadow = true;
    tiltGroup.add(saddleBase);

    const saddlePlate = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.50, 0.54, 0.10, 20)),
      matteBlack,
    );
    saddlePlate.position.set(0, 1.26, -1.62);
    saddlePlate.castShadow = true;
    tiltGroup.add(saddlePlate);

    // Steel diamond-plate catwalk deck, vertical exhaust, air-brake hose tower & spare tire behind cab
    const catwalk = new THREE.Mesh(track(new THREE.BoxGeometry(1.58, 0.08, 1.10)), darkMetal);
    catwalk.position.set(0, 1.14, 0.05);
    catwalk.castShadow = true;
    catwalk.receiveShadow = true;
    tiltGroup.add(catwalk);

    const exhaust = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 1.55, 10)), matteBlack);
    exhaust.position.set(-0.88, 1.82, 0.56);
    exhaust.castShadow = true;
    tiltGroup.add(exhaust);

    const airTower = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.88, 0.16)), darkMetal);
    airTower.position.set(0.45, 1.62, 0.42);
    tiltGroup.add(airTower);

    const spareTire = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.44, 0.44, 0.26, 16)).rotateZ(Math.PI / 2),
      matteBlack,
    );
    spareTire.position.set(0, 1.58, 0.24);
    spareTire.castShadow = true;
    tiltGroup.add(spareTire);

    // Rear tandem-axle steel mudguards + mudflaps
    for (const side of [-1, 1] as const) {
      const mg = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.06, 2.45)), darkMetal);
      mg.position.set(side * 1.04, 1.24, -1.62);
      mg.castShadow = true;
      tiltGroup.add(mg);
      const flap = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.40, 0.04)), matteBlack);
      flap.position.set(side * 1.04, 1.02, -2.84);
      tiltGroup.add(flap);
    }

    // Rear bumper crossmember anchored to frame rails at z = -3.38 + flush taillights/turn signals
    const rearBumper = new THREE.Mesh(track(new THREE.BoxGeometry(2.12, 0.16, 0.14)), darkMetal);
    rearBumper.position.set(0, 0.92, -3.38);
    rearBumper.castShadow = true;
    tiltGroup.add(rearBumper);

    for (const side of [-1, 1] as const) {
      const brk = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.24, 0.42)), darkMetal);
      brk.position.set(side * 0.41, 0.95, -3.16);
      tiltGroup.add(brk);
      const hsg = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.12, 0.06)), matteBlack);
      hsg.position.set(side * 0.82, 0.92, -3.44);
      tiltGroup.add(hsg);
      addEmitter(new THREE.BoxGeometry(0.16, 0.08, 0.02), tailRedMat, side * 0.77, 0.92, -3.48);
      addEmitter(new THREE.BoxGeometry(0.10, 0.08, 0.02), amberMat, side * 0.91, 0.92, -3.48);
    }
  }

  // Headlight SpotLights (real beams)
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 56, Math.PI / 5.4, 0.56, 1.35);
      spot.position.set(side * 0.86, 1.24, 3.22);
      spot.target.position.set(side * 0.92, 0.1, 20);
      tiltGroup.add(spot);
      tiltGroup.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    if (rigRef) rigRef.headlightSpots = headlightSpots;
    return headlightSpots;
  };

  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  let rigRef: AdditionalVehicleRig | null = null;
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
        sp.intensity = headlightsOn ? 6.5 : 0;
      }
    }
  };

  let disposed = false;
  const attachTemplate = (tpl: Zil131Template) => {
      if (disposed) return;
      if (rigRef) rigRef.wheelRadius = tpl.wheelRadius;

      // Restore authentic ZIL-131 contoured glazing while keeping opaque metal bright
      if (tpl.cabGreyMap) {
        cabMaterial.map = tpl.cabGreyMap;
        cabMaterial.transparent = tpl.cabHasTranslucentGlass;
        cabMaterial.alphaTest = tpl.cabHasTranslucentGlass ? 0.05 : 0;
        cabMaterial.depthWrite = true;
        cabMaterial.side = THREE.DoubleSide;
      } else {
        cabMaterial.transparent = false;
        cabMaterial.opacity = 1;
        cabMaterial.depthWrite = true;
        cabMaterial.alphaTest = 0;
      }
      cabMaterial.needsUpdate = true;

      for (const p of tpl.parts) {
        const mat = p.isGlass
          ? glassMat
          : p.isInterior
            ? darkMetal
            : p.isCab
              ? cabMaterial
              : p.origMaterial ?? darkMetal;
        const m = new THREE.Mesh(p.geometry, mat);
        m.name = p.name;
        m.castShadow = p.castShadow;
        m.receiveShadow = !p.isGlass;
        modelHolder.add(m);
      }
      for (const p of tpl.leftDoorParts) {
        const m = new THREE.Mesh(p.geometry, p.isGlass ? glassMat : cabMaterial);
        m.name = p.name;
        m.castShadow = !p.isGlass;
        m.receiveShadow = !p.isGlass;
        leftDoorPivot.add(m);
      }
      for (const p of tpl.rightDoorParts) {
        const m = new THREE.Mesh(p.geometry, p.isGlass ? glassMat : cabMaterial);
        m.name = p.name;
        m.castShadow = !p.isGlass;
        m.receiveShadow = !p.isGlass;
        rightDoorPivot.add(m);
      }

      const order: WheelKey[] = ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'];
      for (const wk of order) {
        const wc = tpl.wheelCenters[wk];
        const pivot = new THREE.Group();
        pivot.position.copy(wc);
        const wheelGroup = new THREE.Group();
        for (const wp of tpl.wheels[wk]) {
          const m = new THREE.Mesh(wp.geometry, wp.material);
          m.name = wp.name;
          m.castShadow = true;
          m.receiveShadow = true;
          wheelGroup.add(m);
        }
        pivot.add(wheelGroup);
        tiltGroup.add(pivot);
        wheels.push(wheelGroup);
        if (wk === 'fl' || wk === 'fr') frontSteerPivots.push(pivot);
      }

      setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    const attemptLoad = (retriesLeft: number) => {
      if (disposed) return;
      void loadZil131Template()
        .then(attachTemplate)
        .catch((err) => {
          if (disposed) return;
          if (retriesLeft > 0) {
            setTimeout(() => attemptLoad(retriesLeft - 1), 800);
          } else {
            console.error(`[loadZil131Glb] Failed to load ${GLB_URL}:`, err);
          }
        });
    };
    attemptLoad(3);
  }

  rigRef = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.57,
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
  if (opts?.includeHeadlightSpots) {
    ensureHeadlightSpots();
  }

  return rigRef;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadZil131Glb(): Promise<unknown> {
  return loadZil131Template().catch(() => {});
}
