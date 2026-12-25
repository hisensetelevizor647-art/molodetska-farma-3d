import * as THREE from 'three';
import { createSharedGltfLoader } from '../vehicles/sharedGltfLoader';
import type { NivaMaterials } from '../niva/materials';
import type { TractorT25Rig } from './buildTractorAndImplements';

const GLB_URL = `${import.meta.env.BASE_URL}models/T25_Molodetske_Final.glb`;

// GLB space -> Game space alignment
// Rear wheels sit at (y=0.748, z=-1.395, r=0.748 => worldMinY = 0.000).
// Front steer pivots sit at (y=0.516, z=0.864, r=0.415 => worldMinY = +0.101).
const MODEL_SCALE = 0.88;
const FRONT_WHEEL_GAP_Y = 0.101;
const WHEELBASE_GLB = 0.864 - -1.395; // 2.259 m
const LEVEL_PITCH_X = Math.atan2(FRONT_WHEEL_GAP_Y, WHEELBASE_GLB); // ~0.0447 rad
const REAR_SHIFT_Y = 1.395 * Math.sin(LEVEL_PITCH_X); // ~0.0623 m
const MODEL_OFFSET_Y = -REAR_SHIFT_Y * MODEL_SCALE; // ~-0.055 m
const MODEL_OFFSET_Z = 0.35;

// Rear B-pillar hinge coordinates in GLB local space (doors open backward like a real T-25A)
const LEFT_DOOR_HINGE = new THREE.Vector3(0.682, 0, -0.95);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.673, 0, -0.95);

// Front steering pivot coordinates in GLB local space
const FRONT_PIVOT_L_POS = new THREE.Vector3(0.687, 0.516, 0.864);
const FRONT_PIVOT_R_POS = new THREE.Vector3(-0.695, 0.516, 0.864);

interface ComponentBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface SplitGeometries {
  main: THREE.BufferGeometry;
  leftDoor: THREE.BufferGeometry;
  rightDoor: THREE.BufferGeometry;
  fenderFL: THREE.BufferGeometry;
  fenderFR: THREE.BufferGeometry;
}

interface WheelTemplate {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

interface StaticMeshTemplate {
  name: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
}

interface TexturaMaskData {
  width: number;
  height: number;
  srcData: Uint8ClampedArray;
  mask: Float32Array;
  srcLum: Float32Array;
  refLum: number;
}

interface T25GlbTemplate {
  bodyMain: THREE.BufferGeometry;
  bodyLeftDoor: THREE.BufferGeometry;
  bodyRightDoor: THREE.BufferGeometry;
  bodyFenderFL: THREE.BufferGeometry;
  bodyFenderFR: THREE.BufferGeometry;
  glassMain: THREE.BufferGeometry;
  glassLeftDoor: THREE.BufferGeometry;
  glassRightDoor: THREE.BufferGeometry;
  lightGeos: {
    headlight: THREE.BufferGeometry | null;
    grilleLight: THREE.BufferGeometry | null;
    marker: THREE.BufferGeometry | null;
    taillight: THREE.BufferGeometry | null;
    worklight: THREE.BufferGeometry | null;
    turnL: THREE.BufferGeometry | null;
    turnR: THREE.BufferGeometry | null;
  };
  staticMeshes: StaticMeshTemplate[];
  wheels: {
    fl: WheelTemplate | null;
    fr: WheelTemplate | null;
    rl: WheelTemplate | null;
    rr: WheelTemplate | null;
  };
  baseTexturaMap: THREE.Texture | null;
  texturaMask: TexturaMaskData | null;
  recoloredCache: Map<string, THREE.CanvasTexture>;
}

let cachedTemplate: T25GlbTemplate | null = null;
let templatePromise: Promise<T25GlbTemplate> | null = null;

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
      if (srcNorm) {
        outNorm.push(srcNorm.getX(oldVi), srcNorm.getY(oldVi), srcNorm.getZ(oldVi));
      }
      if (srcUv) {
        outUv.push(srcUv.getX(oldVi), srcUv.getY(oldVi));
      }
    }
    outIdx.push(newVi);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (srcNorm) {
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  }
  if (srcUv) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  }
  geo.setIndex(outIdx);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function splitGeometryByPredicate(
  src: THREE.BufferGeometry,
  isLeftDoor: (b: ComponentBounds) => boolean,
  isRightDoor: (b: ComponentBounds) => boolean,
  isFenderFL?: (b: ComponentBounds) => boolean,
  isFenderFR?: (b: ComponentBounds) => boolean,
): SplitGeometries {
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const index = src.getIndex();
  const triCount = index ? index.count / 3 : pos.count / 3;
  const getIdx = (k: number) => (index ? index.getX(k) : k);

  // Weld spatially coincident vertices within 2 mm (quantize at 500 units/m)
  const keyToWeld = new Map<string, number>();
  const vToWeld = new Int32Array(pos.count);
  let nextId = 0;
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    let id = keyToWeld.get(k);
    if (id === undefined) {
      id = nextId++;
      keyToWeld.set(k, id);
    }
    vToWeld[i] = id;
  }

  const parent = new Int32Array(nextId);
  for (let i = 0; i < nextId; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let t = 0; t < triCount; t++) {
    const a = vToWeld[getIdx(t * 3)];
    const b = vToWeld[getIdx(t * 3 + 1)];
    const c = vToWeld[getIdx(t * 3 + 2)];
    union(a, b);
    union(b, c);
  }

  const boundsByRoot = new Map<number, ComponentBounds>();
  const triRoots = new Int32Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const r = find(vToWeld[getIdx(t * 3)]);
    triRoots[t] = r;
    let b = boundsByRoot.get(r);
    if (!b) {
      b = {
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
        minZ: Infinity,
        maxZ: -Infinity,
      };
      boundsByRoot.set(r, b);
    }
    for (let k = 0; k < 3; k++) {
      const vi = getIdx(t * 3 + k);
      const x = pos.getX(vi);
      const y = pos.getY(vi);
      const z = pos.getZ(vi);
      if (x < b.minX) b.minX = x;
      if (x > b.maxX) b.maxX = x;
      if (y < b.minY) b.minY = y;
      if (y > b.maxY) b.maxY = y;
      if (z < b.minZ) b.minZ = z;
      if (z > b.maxZ) b.maxZ = z;
    }
  }

  const classByRoot = new Map<number, 0 | 1 | 2 | 3 | 4>();
  for (const [r, b] of boundsByRoot) {
    if (isLeftDoor(b)) classByRoot.set(r, 1);
    else if (isRightDoor(b)) classByRoot.set(r, 2);
    else if (isFenderFL?.(b)) classByRoot.set(r, 3);
    else if (isFenderFR?.(b)) classByRoot.set(r, 4);
    else classByRoot.set(r, 0);
  }

  const mainTris: number[] = [];
  const leftTris: number[] = [];
  const rightTris: number[] = [];
  const fenderFLTris: number[] = [];
  const fenderFRTris: number[] = [];

  for (let t = 0; t < triCount; t++) {
    const cls = classByRoot.get(triRoots[t]) ?? 0;
    const i0 = getIdx(t * 3);
    const i1 = getIdx(t * 3 + 1);
    const i2 = getIdx(t * 3 + 2);
    if (cls === 1) leftTris.push(i0, i1, i2);
    else if (cls === 2) rightTris.push(i0, i1, i2);
    else if (cls === 3) fenderFLTris.push(i0, i1, i2);
    else if (cls === 4) fenderFRTris.push(i0, i1, i2);
    else mainTris.push(i0, i1, i2);
  }

  const leftGeo = buildSubsetGeometry(src, leftTris);
  leftGeo.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);

  const rightGeo = buildSubsetGeometry(src, rightTris);
  rightGeo.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);

  const fenderFLGeo = buildSubsetGeometry(src, fenderFLTris);
  fenderFLGeo.translate(-FRONT_PIVOT_L_POS.x, -FRONT_PIVOT_L_POS.y, -FRONT_PIVOT_L_POS.z);

  const fenderFRGeo = buildSubsetGeometry(src, fenderFRTris);
  fenderFRGeo.translate(-FRONT_PIVOT_R_POS.x, -FRONT_PIVOT_R_POS.y, -FRONT_PIVOT_R_POS.z);

  return {
    main: buildSubsetGeometry(src, mainTris),
    leftDoor: leftGeo,
    rightDoor: rightGeo,
    fenderFL: fenderFLGeo,
    fenderFR: fenderFRGeo,
  };
}

function buildTexturaMask(tex: THREE.Texture | null): TexturaMaskData | null {
  if (!tex || !tex.image) return null;
  const img = tex.image as CanvasImageSource & { width?: number; height?: number };
  const width = img.width || 1024;
  const height = img.height || 1024;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height);
  const srcData = new Uint8ClampedArray(imgData.data);

  const total = width * height;
  const mask = new Float32Array(total);
  const srcLum = new Float32Array(total);

  let refLumSum = 0;
  let refLumCount = 0;

  for (let py = 0; py < height; py++) {
    const v = py / height;
    for (let px = 0; px < width; px++) {
      const u = px / width;
      const i = py * width + px;
      const o = i * 4;
      const r = srcData[o];
      const g = srcData[o + 1];
      const b = srcData[o + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      srcLum[i] = lum;

      // Excluded non-paint regions (top-left origin, flipY = false)
      const inRubberMat = u < 0.535 && v < 0.68;
      const inSeatOrCanister = u >= 0.535 && v < 0.19;
      const inWireMesh = u >= 0.785 && v >= 0.475 && v < 0.675;
      const inTaillight = u < 0.315 && v >= 0.675 && v < 0.795;
      const inWhiteRoof = u >= 0.31 && u < 0.392 && v >= 0.675 && v < 0.77;
      const inBatteries = u >= 0.585 && v >= 0.665 && v < 0.8;
      const inDashboard = v >= 0.79;

      if (
        inRubberMat ||
        inSeatOrCanister ||
        inWireMesh ||
        inTaillight ||
        inWhiteRoof ||
        inBatteries ||
        inDashboard
      ) {
        continue;
      }

      // Solid paint swatches (bright red & darker terracotta used by cab/fenders/doors)
      const inBrightSwatch = u >= 0.394 && u <= 0.476 && v >= 0.68 && v <= 0.756;
      const inTerracottaSwatch = u >= 0.478 && u <= 0.583 && v >= 0.68 && v <= 0.764;
      if (inBrightSwatch || inTerracottaSwatch) {
        mask[i] = 1.0;
        refLumSum += lum;
        refLumCount++;
        continue;
      }

      // Photo regions (hood/engine side & front grille surround)
      const inHoodEngine = u >= 0.535 && v >= 0.19 && v < 0.478;
      const inFrontGrille = u >= 0.535 && u < 0.785 && v >= 0.478 && v < 0.675;
      if (inHoodEngine || inFrontGrille) {
        const maxGB = Math.max(g, b);
        const redness = (r - maxGB) / 255;
        const ratio = r / (maxGB + 1);
        if (r > 55 && redness > 0.14 && ratio > 1.32 && g >= b * 0.85) {
          const w = THREE.MathUtils.clamp((redness - 0.14) / 0.22, 0, 1);
          mask[i] = w;
          if (w >= 0.95) {
            refLumSum += lum;
            refLumCount++;
          }
        }
      }
    }
  }

  const refLum = refLumCount > 0 ? Math.max(20, refLumSum / refLumCount) : 95;
  return { width, height, srcData, mask, srcLum, refLum };
}

function normalizeHex(hex: string): string {
  const c = new THREE.Color(hex);
  return `#${c.getHexString().toUpperCase()}`;
}

function getRecoloredTextura(
  template: T25GlbTemplate,
  hex: string,
): THREE.Texture | null {
  const maskData = template.texturaMask;
  if (!maskData) return template.baseTexturaMap;

  const key = normalizeHex(hex);
  const existing = template.recoloredCache.get(key);
  if (existing) return existing;

  const target = new THREE.Color(key);
  // Convert linear Three.Color back to sRGB 0..255
  const srgb = { r: target.r, g: target.g, b: target.b };
  target.getRGB(srgb, THREE.SRGBColorSpace);
  const tr = srgb.r * 255;
  const tg = srgb.g * 255;
  const tb = srgb.b * 255;

  const { width, height, srcData, mask, srcLum, refLum } = maskData;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return template.baseTexturaMap;

  const out = ctx.createImageData(width, height);
  const dst = out.data;

  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const w = mask[i];
    if (w <= 0) {
      dst[o] = srcData[o];
      dst[o + 1] = srcData[o + 1];
      dst[o + 2] = srcData[o + 2];
      dst[o + 3] = 255;
      continue;
    }

    const lumScale = THREE.MathUtils.clamp(srcLum[i] / refLum, 0.28, 1.75);
    const nr = Math.min(255, tr * lumScale);
    const ng = Math.min(255, tg * lumScale);
    const nb = Math.min(255, tb * lumScale);

    dst[o] = srcData[o] + (nr - srcData[o]) * w;
    dst[o + 1] = srcData[o + 1] + (ng - srcData[o + 1]) * w;
    dst[o + 2] = srcData[o + 2] + (nb - srcData[o + 2]) * w;
    dst[o + 3] = 255;
  }

  ctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  template.recoloredCache.set(key, tex);
  return tex;
}

function loadT25Template(): Promise<T25GlbTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  templatePromise = new Promise<T25GlbTemplate>((resolve, reject) => {
    const loader = createSharedGltfLoader();
    loader.load(
      GLB_URL,
      (gltf) => {
        const scene = gltf.scene;
        let bodyGeo: THREE.BufferGeometry | null = null;
        let glassGeo: THREE.BufferGeometry | null = null;
        let baseTexturaMap: THREE.Texture | null = null;

        const lightGeos: T25GlbTemplate['lightGeos'] = {
          headlight: null,
          grilleLight: null,
          marker: null,
          taillight: null,
          worklight: null,
          turnL: null,
          turnR: null,
        };
        const staticMeshes: StaticMeshTemplate[] = [];
        const wheels: T25GlbTemplate['wheels'] = {
          fl: null,
          fr: null,
          rl: null,
          rr: null,
        };

        const staticNames = new Set([
          'Custom_Lamp_Housings',
          'Rear_Fender_Lamp_Housing',
          'Rear_Fender_Barrel',
          'Rear_Fender_Barrel_Straps',
          'Rear_Fender_Barrel_Cap',
          'Wiper_Pivot',
          'Hitch',
        ]);

        scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const name = obj.name;
          const mat = obj.material as THREE.MeshStandardMaterial;

          if (name === 'Body') {
            bodyGeo = obj.geometry;
            if (mat?.map) {
              baseTexturaMap = mat.map;
              baseTexturaMap.colorSpace = THREE.SRGBColorSpace;
              baseTexturaMap.flipY = false;
            }
          } else if (name === 'Glass') {
            glassGeo = obj.geometry;
          } else if (name === 'Headlight_Lenses') {
            lightGeos.headlight = obj.geometry;
          } else if (name === 'Grille_Headlight_Lenses') {
            lightGeos.grilleLight = obj.geometry;
          } else if (name === 'Marker_Lenses') {
            lightGeos.marker = obj.geometry;
          } else if (name === 'Taillight_Lenses') {
            lightGeos.taillight = obj.geometry;
            if (!baseTexturaMap && mat?.map) {
              baseTexturaMap = mat.map;
              baseTexturaMap.colorSpace = THREE.SRGBColorSpace;
              baseTexturaMap.flipY = false;
            }
          } else if (name === 'Worklight_Lenses') {
            lightGeos.worklight = obj.geometry;
          } else if (name === 'Turn_Signal_L') {
            lightGeos.turnL = obj.geometry;
          } else if (name === 'Turn_Signal_R') {
            lightGeos.turnR = obj.geometry;
          } else if (name === 'Wheel_FL') {
            wheels.fl = { geometry: obj.geometry, material: mat };
          } else if (name === 'Wheel_FR') {
            wheels.fr = { geometry: obj.geometry, material: mat };
          } else if (name === 'Wheel_RL') {
            wheels.rl = { geometry: obj.geometry, material: mat };
          } else if (name === 'Wheel_RR') {
            wheels.rr = { geometry: obj.geometry, material: mat };
          } else if (staticNames.has(name)) {
            staticMeshes.push({
              name,
              geometry: obj.geometry,
              material: mat,
              position: obj.position.clone(),
              quaternion: obj.quaternion.clone(),
              scale: obj.scale.clone(),
            });
          }
        });

        if (!bodyGeo || !glassGeo) {
          reject(new Error('T25_Molodetske_Final.glb is missing Body or Glass mesh'));
          return;
        }

        const bodySplit = splitGeometryByPredicate(
          bodyGeo,
          (b) =>
            b.minX > 0.54 &&
            b.maxX < 0.74 &&
            b.minY > 1.12 &&
            b.maxY < 2.48 &&
            b.minZ > -0.97 &&
            b.maxZ < -0.22 &&
            b.maxZ - b.minZ > 0.025,
          (b) =>
            b.maxX < -0.54 &&
            b.minX > -0.74 &&
            b.minY > 1.54 &&
            b.maxY < 2.48 &&
            b.minZ > -0.97 &&
            b.maxZ < -0.22 &&
            b.maxZ - b.minZ > 0.025,
          // Left front wheel fender + brackets (turn with frontPivotL)
          (b) =>
            b.minX > 0.52 &&
            b.maxX < 0.82 &&
            b.minY > 0.44 &&
            b.maxY < 1.06 &&
            b.minZ > 0.3 &&
            b.maxZ < 0.95,
          // Right front wheel fender + brackets (turn with frontPivotR)
          (b) =>
            b.maxX < -0.52 &&
            b.minX > -0.82 &&
            b.minY > 0.44 &&
            b.maxY < 1.06 &&
            b.minZ > 0.3 &&
            b.maxZ < 0.95,
        );

        const glassSplit = splitGeometryByPredicate(
          glassGeo,
          (b) => b.minX > 0.55 && b.maxZ > -0.35 && b.minZ > -0.96,
          (b) => b.maxX < -0.55 && b.maxZ > -0.35 && b.minZ > -0.96,
        );

        const texturaMask = buildTexturaMask(baseTexturaMap);

        const template: T25GlbTemplate = {
          bodyMain: bodySplit.main,
          bodyLeftDoor: bodySplit.leftDoor,
          bodyRightDoor: bodySplit.rightDoor,
          bodyFenderFL: bodySplit.fenderFL,
          bodyFenderFR: bodySplit.fenderFR,
          glassMain: glassSplit.main,
          glassLeftDoor: glassSplit.leftDoor,
          glassRightDoor: glassSplit.rightDoor,
          lightGeos,
          staticMeshes,
          wheels,
          baseTexturaMap,
          texturaMask,
          recoloredCache: new Map(),
        };

        cachedTemplate = template;
        resolve(template);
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

export function buildTractorT25FromGlb(
  _mats: NivaMaterials,
  opts?: { paintHex?: string; includeHeadlightSpots?: boolean },
): TractorT25Rig {
  const root = new THREE.Group();
  root.name = 'Tractor_T25A';

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = 'T25_GLB_Root';
  modelRoot.scale.setScalar(MODEL_SCALE);
  modelRoot.rotation.x = LEVEL_PITCH_X;
  modelRoot.position.set(0, MODEL_OFFSET_Y, MODEL_OFFSET_Z);
  tiltGroup.add(modelRoot);

  // Synchronous wheel & door pivots so FarmSceneManager & physics can drive them immediately
  const frontPivotL = new THREE.Group();
  frontPivotL.position.set(0.687, 0.516, 0.864);
  const frontWheelL = new THREE.Group();
  frontPivotL.add(frontWheelL);
  modelRoot.add(frontPivotL);

  const frontPivotR = new THREE.Group();
  frontPivotR.position.set(-0.695, 0.516, 0.864);
  const frontWheelR = new THREE.Group();
  frontPivotR.add(frontWheelR);
  modelRoot.add(frontPivotR);

  const rearWheelL = new THREE.Group();
  rearWheelL.position.set(0.613, 0.748, -1.395);
  modelRoot.add(rearWheelL);

  const rearWheelR = new THREE.Group();
  rearWheelR.position.set(-0.605, 0.748, -1.395);
  modelRoot.add(rearWheelR);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'T25_LeftDoorPivot';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  modelRoot.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'T25_RightDoorPivot';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  modelRoot.add(rightDoorPivot);

  // Compatibility stubs kept for TractorT25Rig interface
  const hoodPivot = new THREE.Group();
  const blowerGroup = new THREE.Group();
  modelRoot.add(hoodPivot, blowerGroup);

  let currentHex = opts?.paintHex ?? '#D1421F';
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;
  let disposed = false;
  let loadedTemplate: T25GlbTemplate | null = null;

  // Per-instance materials (never share across tractor instances so lights & paint stay independent)
  const instanceMaterials: THREE.Material[] = [];
  const trackMat = <T extends THREE.Material>(m: T): T => {
    instanceMaterials.push(m);
    return m;
  };

  const bodyPaintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: currentHex,
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.25,
    }),
  );

  const bodyTexMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.15,
    }),
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x16222c,
      transparent: true,
      opacity: 0.54,
      roughness: 0.08,
      metalness: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6eff7,
      emissive: 0xfff4d6,
      emissiveIntensity: 0.05,
      roughness: 0.12,
      metalness: 0.12,
    }),
  );

  const grilleLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce6f0,
      emissive: 0xfff6dc,
      emissiveIntensity: 0.05,
      roughness: 0.15,
      metalness: 0.15,
    }),
  );

  const markerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2f5fa,
      emissive: 0xfff7e0,
      emissiveIntensity: 0.05,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );

  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xff2208,
      emissiveIntensity: 0.05,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );

  const worklightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0ebf2,
      emissive: 0xfff8e6,
      emissiveIntensity: 0.05,
      roughness: 0.15,
      metalness: 0.15,
    }),
  );

  const turnLMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2850a,
      emissive: 0xff8c00,
      emissiveIntensity: 0.04,
      roughness: 0.22,
      metalness: 0.1,
    }),
  );

  const turnRMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2850a,
      emissive: 0xff8c00,
      emissiveIntensity: 0.04,
      roughness: 0.22,
      metalness: 0.1,
    }),
  );

  // Rear worklight SpotLights on tiltGroup (2 roof worklights + 1 left rear fender lamp)
  const rearWorkLights: THREE.SpotLight[] = [];
  for (const side of [-1, 1] as const) {
    const beam = new THREE.SpotLight(0xfff7e6, 0, 14, Math.PI / 3.5, 0.55, 1.4);
    beam.position.set(side * 0.35, 2.26, -1.16);
    const target = new THREE.Object3D();
    target.position.set(side * 0.35, 0.25, -5.8);
    tiltGroup.add(beam, target);
    beam.target = target;
    rearWorkLights.push(beam);
  }
  const fenderBeam = new THREE.SpotLight(0xfff4d6, 0, 12, Math.PI / 3.4, 0.5, 1.4);
  fenderBeam.position.set(0.54, 1.44, -1.28);
  const fenderTarget = new THREE.Object3D();
  fenderTarget.position.set(0.15, 0.25, -4.6);
  tiltGroup.add(fenderBeam, fenderTarget);
  fenderBeam.target = fenderTarget;
  rearWorkLights.push(fenderBeam);

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff5d6, 0, 32, Math.PI / 5, 0.45);
      spot.position.set(side * 0.4, 0.86, 1.44);
      const target = new THREE.Object3D();
      target.position.set(side * 0.32, 0.08, 11.0);
      tiltGroup.add(spot, target);
      spot.target = target;
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    return headlightSpots;
  };
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  const setPaintHex = (hex: string) => {
    currentHex = hex;
    bodyPaintMat.color.set(hex);
    if (loadedTemplate) {
      const tex = getRecoloredTextura(loadedTemplate, hex);
      if (tex && bodyTexMat.map !== tex) {
        bodyTexMat.map = tex;
        bodyTexMat.needsUpdate = true;
      }
    }
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    lastHeadlightsOn = headlightsOn;
    lastBlinkOn = blinkOn;
    headlightMat.emissiveIntensity = headlightsOn ? 3.8 : 0.05;
    grilleLightMat.emissiveIntensity = headlightsOn ? 3.5 : 0.05;
    markerMat.emissiveIntensity = headlightsOn ? 2.6 : 0.05;
    taillightMat.emissiveIntensity = headlightsOn ? 2.8 : 0.05;
    worklightMat.emissiveIntensity = headlightsOn ? 3.6 : 0.05;
    turnLMat.emissiveIntensity = blinkOn ? 4.0 : headlightsOn ? 0.35 : 0.04;
    turnRMat.emissiveIntensity = blinkOn ? 4.0 : headlightsOn ? 0.35 : 0.04;

    if (headlightSpots) {
      const intensity = headlightsOn ? 3.4 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
    const rearIntensity = headlightsOn ? 5.5 : 0;
    for (const light of rearWorkLights) {
      light.intensity = rearIntensity;
    }
  };

  const attachTemplate = (tpl: T25GlbTemplate) => {
    if (disposed) return;
    loadedTemplate = tpl;

    // Keep taillight_lens pointing to the ORIGINAL unmodified textura map
    if (tpl.baseTexturaMap) {
      taillightMat.map = tpl.baseTexturaMap;
      taillightMat.needsUpdate = true;
    }

    const addShadowMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      name: string,
      castShadow = true,
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Body (main + hinged doors + steerable front fenders)
    addShadowMesh(modelRoot, tpl.bodyMain, bodyTexMat, 'Body_Main');
    addShadowMesh(leftDoorPivot, tpl.bodyLeftDoor, bodyTexMat, 'Body_Door_L');
    addShadowMesh(rightDoorPivot, tpl.bodyRightDoor, bodyTexMat, 'Body_Door_R');
    addShadowMesh(frontPivotL, tpl.bodyFenderFL, bodyTexMat, 'Body_Fender_FL');
    addShadowMesh(frontPivotR, tpl.bodyFenderFR, bodyTexMat, 'Body_Fender_FR');

    // Glass (main + door panes, no shadow casting)
    addShadowMesh(modelRoot, tpl.glassMain, glassMat, 'Glass_Main', false);
    addShadowMesh(leftDoorPivot, tpl.glassLeftDoor, glassMat, 'Glass_Door_L', false);
    addShadowMesh(rightDoorPivot, tpl.glassRightDoor, glassMat, 'Glass_Door_R', false);

    // Light lenses (per-instance emissive materials)
    if (tpl.lightGeos.headlight) {
      addShadowMesh(modelRoot, tpl.lightGeos.headlight, headlightMat, 'Headlight_Lenses', false);
    }
    if (tpl.lightGeos.grilleLight) {
      addShadowMesh(
        modelRoot,
        tpl.lightGeos.grilleLight,
        grilleLightMat,
        'Grille_Headlight_Lenses',
        false,
      );
    }
    if (tpl.lightGeos.marker) {
      addShadowMesh(modelRoot, tpl.lightGeos.marker, markerMat, 'Marker_Lenses', false);
    }
    if (tpl.lightGeos.taillight) {
      addShadowMesh(modelRoot, tpl.lightGeos.taillight, taillightMat, 'Taillight_Lenses', false);
    }
    if (tpl.lightGeos.worklight) {
      addShadowMesh(modelRoot, tpl.lightGeos.worklight, worklightMat, 'Worklight_Lenses', false);
    }
    if (tpl.lightGeos.turnL) {
      addShadowMesh(modelRoot, tpl.lightGeos.turnL, turnLMat, 'Turn_Signal_L', false);
    }
    if (tpl.lightGeos.turnR) {
      addShadowMesh(modelRoot, tpl.lightGeos.turnR, turnRMat, 'Turn_Signal_R', false);
    }

    // Static hardware (lamp housings, wiper, hitch, rear fender barrel)
    for (const sm of tpl.staticMeshes) {
      const m = addShadowMesh(modelRoot, sm.geometry, sm.material, sm.name, true);
      m.position.copy(sm.position);
      if (sm.name === 'Hitch') {
        // Lower the orange double-jaw clevis so the implement hitch ring sits cleanly inside it
        m.position.y -= 0.09;
      }
      m.quaternion.copy(sm.quaternion);
      m.scale.copy(sm.scale);
    }

    // Wheels
    if (tpl.wheels.fl) {
      addShadowMesh(frontWheelL, tpl.wheels.fl.geometry, tpl.wheels.fl.material, 'Wheel_FL');
    }
    if (tpl.wheels.fr) {
      addShadowMesh(frontWheelR, tpl.wheels.fr.geometry, tpl.wheels.fr.material, 'Wheel_FR');
    }
    if (tpl.wheels.rl) {
      addShadowMesh(rearWheelL, tpl.wheels.rl.geometry, tpl.wheels.rl.material, 'Wheel_RL');
    }
    if (tpl.wheels.rr) {
      addShadowMesh(rearWheelR, tpl.wheels.rr.geometry, tpl.wheels.rr.material, 'Wheel_RR');
    }

    setPaintHex(currentHex);
    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadT25Template().then(attachTemplate).catch((err) => {
      console.error('Failed to load T25_Molodetske_Final.glb:', err);
    });
  }

  return {
    root,
    tiltGroup,
    frontPivotL,
    frontPivotR,
    frontWheelL,
    frontWheelR,
    rearWheelL,
    rearWheelR,
    leftDoorPivot,
    rightDoorPivot,
    hoodPivot,
    blowerGroup,
    headlightSpots,
    ensureHeadlightSpots,
    bodyPaintMat,
    glassMat,
    setPaintHex,
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const m of instanceMaterials) m.dispose();
    },
  };
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadTractorT25Glb(): Promise<unknown> {
  return loadT25Template().catch(() => {});
}
