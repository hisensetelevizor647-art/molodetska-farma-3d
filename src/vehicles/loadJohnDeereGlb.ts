import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/JohnDeere_8R_Optimized.glb`;

// Coordinate mapping from [4] group_0_1768 local space to game vehicle space:
//   newX = (oldZ - Z0) * S   (+X = left, -X = right)
//   newY = (oldY - Y0) * S   (y = 0 = ground)
//   newZ = (X0 - oldX) * S   (+Z = forward nose, -Z = rear hitch)
const MODEL_SCALE = 0.72;
const MODEL_X0 = 3.735;
const MODEL_Y0 = 0.05;
const MODEL_Z0 = -4.425;

const GAME_TRANSFORM = new THREE.Matrix4()
  .makeRotationY(Math.PI / 2)
  .premultiply(new THREE.Matrix4().makeScale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE))
  .multiply(new THREE.Matrix4().makeTranslation(-MODEL_X0, -MODEL_Y0, -MODEL_Z0));

// Wait: let's verify mathematically:
// We want (oldX, oldY, oldZ) -> ((oldZ - Z0)*S, (oldY - Y0)*S, (X0 - oldX)*S)
// Step 1: translate by (-X0, -Y0, -Z0) => (dx, dy, dz) = (oldX - X0, oldY - Y0, oldZ - Z0)
// Step 2: rotateY(-PI/2): (x, y, z) -> (-z, y, x)  [Wait: rotateY(+PI/2) maps (1,0,0)->(0,0,-1) and (0,0,1)->(1,0,0)!]
//   Check THREE.Matrix4.makeRotationY(+PI/2):
//     [ cos, 0, sin, 0]   [ 0, 0, 1, 0]   [dx]   [ dz]
//     [  0,  1,  0,  0] * [ 0, 1, 0, 0] * [dy] = [ dy]
//     [-sin, 0, cos, 0]   [-1, 0, 0, 0]   [dz]   [-dx]
//   => (oldZ - Z0, oldY - Y0, X0 - oldX) !!
// Step 3: scale by S => ((oldZ - Z0)*S, (oldY - Y0)*S, (X0 - oldX)*S) !! Exact match.

const PAINT_MAT_NAMES = new Set(['id401', 'id1020', 'id654', 'id6039', 'id6147', 'id6331']);
const GLASS_MAT_NAMES = new Set(['id2794']);
const HEADLIGHT_MAT_NAMES = new Set(['id9167', 'id5951']);
const TAILLIGHT_MAT_NAMES = new Set(['id7361']);
const TURN_MAT_NAMES = new Set(['id547']);

type BucketKey =
  | 'body'
  | 'wheelFL'
  | 'wheelFR'
  | 'mudguardFL'
  | 'mudguardFR'
  | 'wheelRL'
  | 'wheelRR'
  | 'doorL'
  | 'doorR';

type MatKind = 'paint' | 'blackFront' | 'rimYellow' | 'glass' | 'headlight' | 'taillight' | 'turnL' | 'turnR' | 'orig';

interface MergedPart {
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface RawEntry {
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  matKey: string;
  origMaterial: THREE.Material | null;
  hasMap: boolean;
  isTransparent: boolean;
}

interface JohnDeereTemplate {
  bodyParts: MergedPart[];
  wheelParts: Record<'fl' | 'fr' | 'rl' | 'rr', MergedPart[]>;
  mudguardParts: Record<'fl' | 'fr', MergedPart[]>;
  wheelCenters: Record<'fl' | 'fr' | 'rl' | 'rr', THREE.Vector3>;
  wheelRadius: number;
  frontWheelRadius: number;
  doorLParts: MergedPart[];
  doorRParts: MergedPart[];
  doorLHinge: THREE.Vector3;
  doorRHinge: THREE.Vector3;
}

let cachedTemplate: JohnDeereTemplate | null = null;
let templatePromise: Promise<JohnDeereTemplate> | null = null;

function normName(s: string | undefined | null): string {
  return (s || '').replace(/[\s._-]/g, '').toLowerCase();
}

function splitGeometryByAbsX(
  src: THREE.BufferGeometry,
  splitAbsX: number,
): { inner: THREE.BufferGeometry | null; outer: THREE.BufferGeometry | null } {
  const nonIdx = src.index ? src.toNonIndexed() : src;
  const pos = nonIdx.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos || pos.count < 3) {
    if (src.index) nonIdx.dispose();
    return { inner: null, outer: null };
  }
  const norm = nonIdx.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const inPos: number[] = [];
  const inNorm: number[] = [];
  const outPos: number[] = [];
  const outNorm: number[] = [];

  type Vtx = { px: number; py: number; pz: number; nx: number; ny: number; nz: number; d: number };
  const lerpV = (a: Vtx, b: Vtx, t: number): Vtx => ({
    px: a.px + (b.px - a.px) * t,
    py: a.py + (b.py - a.py) * t,
    pz: a.pz + (b.pz - a.pz) * t,
    nx: a.nx + (b.nx - a.nx) * t,
    ny: a.ny + (b.ny - a.ny) * t,
    nz: a.nz + (b.nz - a.nz) * t,
    d: splitAbsX,
  });
  const pushTri = (a: Vtx, b: Vtx, c: Vtx, isInner: boolean) => {
    const tp = isInner ? inPos : outPos;
    const tn = isInner ? inNorm : outNorm;
    for (const v of [a, b, c]) {
      tp.push(v.px, v.py, v.pz);
      if (norm) tn.push(v.nx, v.ny, v.nz);
    }
  };

  for (let i = 0; i + 2 < pos.count; i += 3) {
    const verts: Vtx[] = [0, 1, 2].map((k) => {
      const idx = i + k;
      const px = pos.getX(idx);
      return {
        px,
        py: pos.getY(idx),
        pz: pos.getZ(idx),
        nx: norm ? norm.getX(idx) : 0,
        ny: norm ? norm.getY(idx) : 1,
        nz: norm ? norm.getZ(idx) : 0,
        d: Math.abs(px),
      };
    });
    const flags = verts.map((v) => v.d < splitAbsX);
    const inCount = (flags[0] ? 1 : 0) + (flags[1] ? 1 : 0) + (flags[2] ? 1 : 0);
    if (inCount === 3) {
      pushTri(verts[0], verts[1], verts[2], true);
    } else if (inCount === 0) {
      pushTri(verts[0], verts[1], verts[2], false);
    } else {
      // Exact plane clip against |x| = splitAbsX so the green/black seam is razor-straight
      const soloIsInner = inCount === 1;
      const soloIdx = flags.findIndex((f) => f === soloIsInner);
      const v0 = verts[soloIdx];
      const v1 = verts[(soloIdx + 1) % 3];
      const v2 = verts[(soloIdx + 2) % 3];
      const t01 = (splitAbsX - v0.d) / (v1.d - v0.d || 1e-6);
      const t02 = (splitAbsX - v0.d) / (v2.d - v0.d || 1e-6);
      const p01 = lerpV(v0, v1, t01);
      const p02 = lerpV(v0, v2, t02);
      pushTri(v0, p01, p02, soloIsInner);
      pushTri(p01, v1, v2, !soloIsInner);
      pushTri(p01, v2, p02, !soloIsInner);
    }
  }
  if (src.index) nonIdx.dispose();

  const makeGeo = (pArr: number[], nArr: number[]): THREE.BufferGeometry | null => {
    if (pArr.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
    if (nArr.length === pArr.length) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nArr, 3));
    } else {
      g.computeVertexNormals();
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  };
  return { inner: makeGeo(inPos, inNorm), outer: makeGeo(outPos, outNorm) };
}

function flipTriangleWinding(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (geo.index) geo.dispose();
  for (const attr of Object.values(nonIdx.attributes)) {
    const itemSize = attr.itemSize;
    const arr = attr.array as Float32Array;
    const count = attr.count;
    for (let t = 0; t + 2 < count; t += 3) {
      const i1 = (t + 1) * itemSize;
      const i2 = (t + 2) * itemSize;
      for (let k = 0; k < itemSize; k++) {
        const tmp = arr[i1 + k];
        arr[i1 + k] = arr[i2 + k];
        arr[i2 + k] = tmp;
      }
    }
    attr.needsUpdate = true;
  }
  return nonIdx;
}

function classifyMaterial(
  mat: THREE.Material | null,
  meshCenterX: number,
  bucket: BucketKey,
): { matKind: MatKind; matKey: string } {
  const n = normName(mat?.name);
  const isWheel =
    bucket === 'wheelFL' ||
    bucket === 'wheelFR' ||
    bucket === 'wheelRL' ||
    bucket === 'wheelRR';
  // Keep authentic John Deere yellow rims on all 4 wheels (rear dish uses ID1020, front dish uses ID2547, accents use ID648)
  if (isWheel && (n === 'id648' || n === 'id1020' || n === 'id2547')) {
    return { matKind: 'rimYellow', matKey: 'rimYellow' };
  }
  if (PAINT_MAT_NAMES.has(n)) return { matKind: 'paint', matKey: 'paint' };
  if (GLASS_MAT_NAMES.has(n)) return { matKind: 'glass', matKey: 'glass' };
  if (HEADLIGHT_MAT_NAMES.has(n)) return { matKind: 'headlight', matKey: 'headlight' };
  if (TAILLIGHT_MAT_NAMES.has(n)) return { matKind: 'taillight', matKey: 'taillight' };
  if (TURN_MAT_NAMES.has(n)) {
    return meshCenterX >= 0
      ? { matKind: 'turnL', matKey: 'turnL' }
      : { matKind: 'turnR', matKey: 'turnR' };
  }
  return { matKind: 'orig', matKey: `orig:${mat?.uuid || 'none'}` };
}

function findAncestor(node: THREE.Object3D, normalizedTargets: Set<string>): THREE.Object3D | null {
  let cur: THREE.Object3D | null = node;
  while (cur) {
    if (normalizedTargets.has(normName(cur.name))) return cur;
    cur = cur.parent;
  }
  return null;
}

function prepareForMerge(
  src: THREE.BufferGeometry,
  keepUv: boolean,
): THREE.BufferGeometry | null {
  const posAttr = src.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  let geo = src.index ? src.toNonIndexed() : src.clone();
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }

  // Strip extra attributes so every geometry in a material group matches identically
  const allowed = new Set<string>(['position', 'normal']);
  if (keepUv && geo.getAttribute('uv')) {
    allowed.add('uv');
  } else if (keepUv && !geo.getAttribute('uv')) {
    const count = geo.getAttribute('position').count;
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    allowed.add('uv');
  }

  for (const attrName of Object.keys(geo.attributes)) {
    if (!allowed.has(attrName)) {
      geo.deleteAttribute(attrName);
    }
  }
  return geo;
}

function mergeEntries(entries: RawEntry[], pivot: THREE.Vector3): MergedPart[] {
  const groups = new Map<string, { matKind: MatKind; origMaterial: THREE.Material | null; hasMap: boolean; isTransparent: boolean; geos: THREE.BufferGeometry[] }>();
  const shift = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);

  for (const e of entries) {
    const prepared = prepareForMerge(e.geometry, e.hasMap);
    e.geometry.dispose();
    if (!prepared) continue;
    prepared.applyMatrix4(shift);

    let g = groups.get(e.matKey);
    if (!g) {
      g = {
        matKind: e.matKind,
        origMaterial: e.origMaterial,
        hasMap: e.hasMap,
        isTransparent: e.isTransparent,
        geos: [],
      };
      groups.set(e.matKey, g);
    }
    g.geos.push(prepared);
  }

  const out: MergedPart[] = [];
  for (const g of groups.values()) {
    if (g.geos.length === 0) continue;
    let merged: THREE.BufferGeometry | null = null;
    if (g.geos.length === 1) {
      merged = g.geos[0];
    } else {
      merged = mergeGeometries(g.geos, false);
      for (const piece of g.geos) piece.dispose();
    }
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    // Ensure non-glass opaque/textured materials look clean under double-sided SketchUp faces
    if (g.origMaterial && g.matKind === 'orig') {
      g.origMaterial.side = THREE.DoubleSide;
      if (g.origMaterial instanceof THREE.MeshStandardMaterial) {
        if (g.origMaterial.roughness === undefined || g.origMaterial.roughness === 0) {
          g.origMaterial.roughness = 0.72;
        }
        g.origMaterial.needsUpdate = true;
      }
    }

    out.push({
      geometry: merged,
      matKind: g.matKind,
      origMaterial: g.origMaterial,
      castShadow: !g.isTransparent && g.matKind !== 'glass',
    });
  }
  return out;
}

function computeYawAngleFromWheelNode(wheelNode: THREE.Object3D): number {
  const worldMat = new THREE.Matrix4().multiplyMatrices(GAME_TRANSFORM, wheelNode.matrixWorld);
  const e = worldMat.elements;
  // Column 2 (local Z axis) points along the wheel rolling direction in SketchUp export
  const zx = e[8];
  const zz = e[10];
  return Math.atan2(zx, zz);
}

function loadJohnDeereTemplate(): Promise<JohnDeereTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
  templatePromise = new Promise<JohnDeereTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const targets = {
            wheelRR: new Set(['sketchupinstance0201']),
            wheelRL: new Set(['sketchupinstance1321']),
            wheelFR: new Set(['sketchupinstance13779']),
            mudguardFR: new Set(['sketchupinstance14791']),
            wheelFL: new Set(['sketchupinstance471591', 'linkervoorwiel10011590']),
            mudguardFL: new Set(['sketchupinstance481603']),
            doorL: new Set(['id2837336', 'id2969352']),
            doorR: new Set(['id2845337', 'id2953350']),
          };

          // Find exact pre-steer yaw angles of both front wheel assemblies
          let wheelFLNode: THREE.Object3D | null = null;
          let wheelFRNode: THREE.Object3D | null = null;
          rootObj.traverse((obj) => {
            const nn = normName(obj.name);
            if (!wheelFLNode && nn === 'sketchupinstance471591') wheelFLNode = obj;
            if (!wheelFRNode && nn === 'sketchupinstance13779') wheelFRNode = obj;
          });

          const yawFL = wheelFLNode ? computeYawAngleFromWheelNode(wheelFLNode) : 0;
          const yawFR = wheelFRNode ? computeYawAngleFromWheelNode(wheelFRNode) : 0;

          // Collect transformed geometries per bucket (un-steering deferred until centers are known)
          interface StagedMesh {
            bucket: BucketKey;
            isMudguard?: boolean;
            geometry: THREE.BufferGeometry;
            matKind: MatKind;
            matKey: string;
            origMaterial: THREE.Material | null;
            hasMap: boolean;
            isTransparent: boolean;
            box: THREE.Box3;
            matNameNorm: string;
          }

          const staged: StagedMesh[] = [];
          const tireBoxFL = new THREE.Box3();
          const tireBoxFR = new THREE.Box3();
          const tireBoxRL = new THREE.Box3();
          const tireBoxRR = new THREE.Box3();
          const doorLBox = new THREE.Box3();
          const doorRBox = new THREE.Box3();

          const tmpMat = new THREE.Matrix4();
          const tmpBox = new THREE.Box3();
          const tmpCenter = new THREE.Vector3();

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const origMat = Array.isArray(obj.material) ? obj.material[0] ?? null : obj.material ?? null;
            const matNameNorm = normName(origMat?.name);

            tmpMat.multiplyMatrices(GAME_TRANSFORM, obj.matrixWorld);
            let gameGeo = obj.geometry.clone();
            gameGeo.applyMatrix4(tmpMat);
            // Fix inverted winding on the ~704 mirrored SketchUp nodes (det < 0) so
            // gl_FrontFacing stays true and -X panels shade identically to +X panels.
            if (tmpMat.determinant() < 0) {
              gameGeo = flipTriangleWinding(gameGeo);
            }
            gameGeo.computeBoundingBox();
            if (!gameGeo.boundingBox) {
              gameGeo.dispose();
              return;
            }
            tmpBox.copy(gameGeo.boundingBox);
            tmpBox.getCenter(tmpCenter);

            let bucket: BucketKey = 'body';
            let isMudguard = false;

            if (findAncestor(obj, targets.wheelRR)) {
              // Keep the inner rear axle shaft tube (crosses near x=0) stationary in body
              if (matNameNorm === 'id654' && tmpBox.max.x > -0.3) {
                bucket = 'body';
              } else {
                bucket = 'wheelRR';
                if (matNameNorm === 'id19' || matNameNorm === 'id632' || matNameNorm === 'id648') {
                  tireBoxRR.union(tmpBox);
                }
              }
            } else if (findAncestor(obj, targets.wheelRL)) {
              if (matNameNorm === 'id654' && tmpBox.min.x < 0.3) {
                bucket = 'body';
              } else {
                bucket = 'wheelRL';
                if (matNameNorm === 'id19' || matNameNorm === 'id632' || matNameNorm === 'id648') {
                  tireBoxRL.union(tmpBox);
                }
              }
            } else if (findAncestor(obj, targets.wheelFR)) {
              bucket = 'wheelFR';
              tireBoxFR.union(tmpBox);
            } else if (findAncestor(obj, targets.mudguardFR)) {
              bucket = 'mudguardFR';
              isMudguard = true;
            } else if (findAncestor(obj, targets.wheelFL)) {
              bucket = 'wheelFL';
              tireBoxFL.union(tmpBox);
            } else if (findAncestor(obj, targets.mudguardFL)) {
              bucket = 'mudguardFL';
              isMudguard = true;
            } else if (findAncestor(obj, targets.doorL)) {
              bucket = 'doorL';
              doorLBox.union(tmpBox);
            } else if (findAncestor(obj, targets.doorR)) {
              bucket = 'doorR';
              doorRBox.union(tmpBox);
            }

            const { matKind, matKey } = classifyMaterial(origMat, tmpCenter.x, bucket);
            const isBlackFront =
              bucket === 'body' &&
              matKind === 'paint' &&
              tmpCenter.z > 2.38 &&
              tmpCenter.y < 1.85;
            const isRearFender =
              bucket === 'body' &&
              matKind === 'orig' &&
              !(origMat instanceof THREE.MeshStandardMaterial && Boolean(origMat.map)) &&
              !(Boolean(origMat?.transparent) && origMat.opacity < 0.99) &&
              tmpCenter.z < -0.15 &&
              tmpCenter.z > -1.85 &&
              tmpCenter.y > 1.05 &&
              tmpCenter.y < 1.98 &&
              Math.abs(tmpCenter.x) > 0.44;
            if (isRearFender && tmpBox.max.x - tmpBox.min.x > 0.20) {
              const midAbsX = (Math.abs(tmpBox.min.x) + Math.abs(tmpBox.max.x)) * 0.5;
              const { inner, outer } = splitGeometryByAbsX(gameGeo, midAbsX);
              gameGeo.dispose();
              if (inner && inner.boundingBox) {
                staged.push({
                  bucket,
                  isMudguard,
                  geometry: inner,
                  matKind: 'paint',
                  matKey: 'paint',
                  origMaterial: origMat,
                  hasMap: false,
                  isTransparent: false,
                  box: inner.boundingBox.clone(),
                  matNameNorm,
                });
              }
              if (outer && outer.boundingBox) {
                staged.push({
                  bucket,
                  isMudguard,
                  geometry: outer,
                  matKind: 'blackFront',
                  matKey: 'blackFront',
                  origMaterial: origMat,
                  hasMap: false,
                  isTransparent: false,
                  box: outer.boundingBox.clone(),
                  matNameNorm,
                });
              }
              return;
            }
            const isInnerRearFender = isRearFender && Math.abs(tmpCenter.x) < 0.80;
            const isOuterRearFender = isRearFender && Math.abs(tmpCenter.x) >= 0.80;
            const finalMatKind: MatKind = isBlackFront || isOuterRearFender
              ? 'blackFront'
              : isInnerRearFender
                ? 'paint'
                : matKind;
            const finalMatKey = isBlackFront || isOuterRearFender
              ? 'blackFront'
              : isInnerRearFender
                ? 'paint'
                : matKey;
            const hasMap =
              origMat instanceof THREE.MeshStandardMaterial &&
              Boolean(origMat.map) &&
              matKind === 'orig';
            const isTransparent =
              Boolean(origMat?.transparent) &&
              origMat.opacity < 0.99 &&
              matKind === 'orig';

            staged.push({
              bucket,
              isMudguard,
              geometry: gameGeo,
              matKind: finalMatKind,
              matKey: finalMatKey,
              origMaterial: origMat,
              hasMap,
              isTransparent,
              box: tmpBox.clone(),
              matNameNorm,
            });
          });

          // Compute wheel centers before un-steering
          const centerFL = new THREE.Vector3();
          const centerFR = new THREE.Vector3();
          const centerRL = new THREE.Vector3();
          const centerRR = new THREE.Vector3();
          tireBoxFL.getCenter(centerFL);
          tireBoxFR.getCenter(centerFR);
          tireBoxRL.getCenter(centerRL);
          tireBoxRR.getCenter(centerRR);

          // Build un-steering matrices around each front wheel center
          const buildUnsteerMat = (center: THREE.Vector3, yawRad: number) =>
            new THREE.Matrix4()
              .makeTranslation(center.x, center.y, center.z)
              .multiply(new THREE.Matrix4().makeRotationY(-yawRad))
              .multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));

          const unsteerFL = buildUnsteerMat(centerFL, yawFL);
          const unsteerFR = buildUnsteerMat(centerFR, yawFR);

          // Apply un-steering to front wheels and mudguards, and recompute tight ground Y bounds
          const unsteeredBoxFL = new THREE.Box3();
          const unsteeredBoxFR = new THREE.Box3();

          const rawBuckets: Record<BucketKey, RawEntry[]> = {
            body: [],
            wheelFL: [],
            wheelFR: [],
            mudguardFL: [],
            mudguardFR: [],
            wheelRL: [],
            wheelRR: [],
            doorL: [],
            doorR: [],
          };

          for (const sm of staged) {
            if (sm.bucket === 'wheelFL' || sm.bucket === 'mudguardFL') {
              sm.geometry.applyMatrix4(unsteerFL);
              if (!sm.isMudguard) {
                sm.geometry.computeBoundingBox();
                if (sm.geometry.boundingBox) unsteeredBoxFL.union(sm.geometry.boundingBox);
              }
            } else if (sm.bucket === 'wheelFR' || sm.bucket === 'mudguardFR') {
              sm.geometry.applyMatrix4(unsteerFR);
              if (!sm.isMudguard) {
                sm.geometry.computeBoundingBox();
                if (sm.geometry.boundingBox) unsteeredBoxFR.union(sm.geometry.boundingBox);
              }
            }
            rawBuckets[sm.bucket].push({
              geometry: sm.geometry,
              matKind: sm.matKind,
              matKey: sm.matKey,
              origMaterial: sm.origMaterial,
              hasMap: sm.hasMap,
              isTransparent: sm.isTransparent,
            });
          }

          // Recompute exact symmetric axle pivots & ground offsets
          const fCenterL = new THREE.Vector3();
          const fCenterR = new THREE.Vector3();
          unsteeredBoxFL.getCenter(fCenterL);
          unsteeredBoxFR.getCenter(fCenterR);

          const frontRadius = Math.max(
            (unsteeredBoxFL.max.y - unsteeredBoxFL.min.y) * 0.5,
            (unsteeredBoxFR.max.y - unsteeredBoxFR.min.y) * 0.5,
          );
          const rearRadius = Math.max(
            (tireBoxRL.max.y - tireBoxRL.min.y) * 0.5,
            (tireBoxRR.max.y - tireBoxRR.min.y) * 0.5,
          );

          // Ground tractor strictly on the rear tire bottom (minY)
          const groundMinY = Math.min(tireBoxRL.min.y, tireBoxRR.min.y);
          const bodyPivot = new THREE.Vector3(0, groundMinY, 0);

          const frontAxleZ = (fCenterL.z + fCenterR.z) * 0.5;
          const frontHalfX = (Math.abs(fCenterL.x) + Math.abs(fCenterR.x)) * 0.5;
          const rearAxleZ = (centerRL.z + centerRR.z) * 0.5;
          const rearHalfX = (Math.abs(centerRL.x) + Math.abs(centerRR.x)) * 0.5;

          // Pivot centers in grounded body space (where y = 0 is road surface)
          const wheelCenters = {
            fl: new THREE.Vector3(frontHalfX, frontRadius, frontAxleZ),
            fr: new THREE.Vector3(-frontHalfX, frontRadius, frontAxleZ),
            rl: new THREE.Vector3(rearHalfX, rearRadius, rearAxleZ),
            rr: new THREE.Vector3(-rearHalfX, rearRadius, rearAxleZ),
          };

          // For baking geometry relative to each pivot, subtract the pre-grounding wheel center
          const bakePivotFL = new THREE.Vector3(fCenterL.x, unsteeredBoxFL.min.y + frontRadius, fCenterL.z);
          const bakePivotFR = new THREE.Vector3(fCenterR.x, unsteeredBoxFR.min.y + frontRadius, fCenterR.z);
          const bakePivotRL = new THREE.Vector3(centerRL.x, tireBoxRL.min.y + rearRadius, centerRL.z);
          const bakePivotRR = new THREE.Vector3(centerRR.x, tireBoxRR.min.y + rearRadius, centerRR.z);

          // Rear-hinged cab door pivots (rear edge is min.z in game space)
          const doorLHinge = new THREE.Vector3(
            doorLBox.max.x - 0.01,
            (doorLBox.min.y + doorLBox.max.y) * 0.5 - groundMinY,
            doorLBox.min.z + 0.02,
          );
          const doorRHinge = new THREE.Vector3(
            doorRBox.min.x + 0.01,
            (doorRBox.min.y + doorRBox.max.y) * 0.5 - groundMinY,
            doorRBox.min.z + 0.02,
          );
          const bakeDoorL = new THREE.Vector3(doorLHinge.x, doorLHinge.y + groundMinY, doorLHinge.z);
          const bakeDoorR = new THREE.Vector3(doorRHinge.x, doorRHinge.y + groundMinY, doorRHinge.z);

          const template: JohnDeereTemplate = {
            bodyParts: mergeEntries(rawBuckets.body, bodyPivot),
            wheelParts: {
              fl: mergeEntries(rawBuckets.wheelFL, bakePivotFL),
              fr: mergeEntries(rawBuckets.wheelFR, bakePivotFR),
              rl: mergeEntries(rawBuckets.wheelRL, bakePivotRL),
              rr: mergeEntries(rawBuckets.wheelRR, bakePivotRR),
            },
            mudguardParts: {
              fl: mergeEntries(rawBuckets.mudguardFL, bakePivotFL),
              fr: mergeEntries(rawBuckets.mudguardFR, bakePivotFR),
            },
            wheelCenters,
            wheelRadius: rearRadius,
            frontWheelRadius: frontRadius,
            doorLParts: mergeEntries(rawBuckets.doorL, bakeDoorL),
            doorRParts: mergeEntries(rawBuckets.doorR, bakeDoorR),
            doorLHinge,
            doorRHinge,
          };

          cachedTemplate = template;
          resolve(template);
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

export type TractorBrand = 'jd' | 'fendt' | 'case';

function makeTractorBrandDecal(
  text: string,
  bgHex: string,
  fgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, c.width, 10);
  ctx.fillRect(0, c.height - 10, c.width, 10);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildJohnDeereFromGlb(
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
  brand: TractorBrand = 'jd',
): AdditionalVehicleRig {
  const isFendt = brand === 'fendt';
  const isCase = brand === 'case';
  const instanceDisposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    instanceDisposables.push(v);
    return v;
  };

  let disposed = false;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const root = new THREE.Group();
  root.name = 'Vehicle_johnDeere';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = 'JohnDeere_8R_Body';
  tiltGroup.add(modelRoot);

  // Wheel & steer pivots positioned synchronously; filled on GLB attach
  const frontPivotL = new THREE.Group();
  frontPivotL.name = 'JD_FrontSteer_L';
  const frontPivotR = new THREE.Group();
  frontPivotR.name = 'JD_FrontSteer_R';

  const wheelFL = new THREE.Group();
  wheelFL.name = 'JD_Wheel_FL';
  const wheelFR = new THREE.Group();
  wheelFR.name = 'JD_Wheel_FR';
  const wheelRL = new THREE.Group();
  wheelRL.name = 'JD_Wheel_RL';
  const wheelRR = new THREE.Group();
  wheelRR.name = 'JD_Wheel_RR';

  frontPivotL.add(wheelFL);
  frontPivotR.add(wheelFR);
  tiltGroup.add(frontPivotL, frontPivotR, wheelRL, wheelRR);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'JD_Door_L';
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'JD_Door_R';
  tiltGroup.add(leftDoorPivot, rightDoorPivot);

  const wheels: THREE.Group[] = [wheelFL, wheelFR, wheelRL, wheelRR];
  const frontSteerPivots: THREE.Group[] = [frontPivotL, frontPivotR];

  // Dynamic body paint material (bright John Deere light-green matching the CTS combine!)
  const lowHex = paintHex.toLowerCase();
  const effectiveHex =
    lowHex === '#3d523a' || lowHex === '#26402f' || lowHex === '#217629' || lowHex === '#2eb83d'
      ? '#1fa338'
      : paintHex;
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(effectiveHex),
      roughness: 0.40,
      metalness: 0.08,
      clearcoat: 0.50,
      clearcoatRoughness: 0.20,
      side: THREE.DoubleSide,
    }),
  );

  // Fendt & Case IH hood side plates + decals (concealing any baked John Deere text)
  if (isFendt || isCase) {
    const decalTex = track(
      isFendt
        ? makeTractorBrandDecal('FENDT 942 VARIO', '#202428', '#f8fafc', '#c81e1e')
        : makeTractorBrandDecal('CASE IH MAGNUM 380', '#1c1e22', '#f8fafc', '#c41e1a'),
    );
    const decalMat = track(
      new THREE.MeshStandardMaterial({
        map: decalTex,
        roughness: 0.36,
        metalness: 0.14,
      }),
    );
    for (const side of [-1, 1] as const) {
      const cover = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.14, 1.82)), paintMaterial);
      cover.position.set(side * 0.396, 1.67, 1.44);
      cover.rotation.x = 0.195;
      tiltGroup.add(cover);

      const decal = new THREE.Mesh(track(new THREE.PlaneGeometry(1.18, 0.13)), decalMat);
      decal.position.set(side * 0.015, 0, 0);
      decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      cover.add(decal);
    }
  }

  // Matte charcoal-black front grille / nose / front weight material
  const matteBlackFrontMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x181a1f,
      roughness: 0.72,
      metalness: 0.18,
      side: THREE.DoubleSide,
    }),
  );

  // Brand wheel rim material (untouched by body recoloring)
  const rimYellowMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isFendt ? 0xc81e1e : isCase ? 0xcbd5e1 : 0xfacc15),
      roughness: 0.34,
      metalness: 0.16,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
      side: THREE.DoubleSide,
    }),
  );

  // Translucent tinted cab glass so farmer & interior are clearly visible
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

  // Light lens materials
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef4fa,
      emissive: 0xfff6d8,
      emissiveIntensity: 0.08,
      roughness: 0.18,
      metalness: 0.06,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaa1d1d,
      emissive: 0xff1e08,
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const turnLeftMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8a5c0e,
      emissive: 0xff9d00,
      emissiveIntensity: 0.06,
      roughness: 0.22,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const turnRightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8a5c0e,
      emissive: 0xff9d00,
      emissiveIntensity: 0.06,
      roughness: 0.22,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff5d6, 0, 42, Math.PI / 5, 0.45);
      spot.position.set(side * 0.44, 1.52, 2.38);
      const target = new THREE.Object3D();
      target.position.set(side * 0.4, 0.1, 18.0);
      tiltGroup.add(spot, target);
      spot.target = target;
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    return headlightSpots;
  };
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    lastHeadlightsOn = headlightsOn;
    lastBlinkOn = blinkOn;
    headLensMat.color.setHex(headlightsOn ? 0xffffff : 0xdce5ee);
    headLensMat.emissiveIntensity = headlightsOn ? 2.8 : 0.08;
    tailRedMat.color.setHex(headlightsOn ? 0xff2b14 : 0x8f1d1d);
    tailRedMat.emissiveIntensity = headlightsOn ? 2.4 : 0.06;
    const turnColor = blinkOn ? 0xffb703 : headlightsOn ? 0xc27b12 : 0x7c5310;
    const turnEmissive = blinkOn ? 2.6 : headlightsOn ? 0.35 : 0.04;
    turnLeftMat.color.setHex(turnColor);
    turnLeftMat.emissiveIntensity = turnEmissive;
    turnRightMat.color.setHex(turnColor);
    turnRightMat.emissiveIntensity = turnEmissive;
    if (headlightSpots) {
      const intensity = headlightsOn ? 4.2 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  const resolveMaterial = (part: MergedPart): THREE.Material => {
    switch (part.matKind) {
      case 'paint':
        return paintMaterial;
      case 'blackFront':
        return matteBlackFrontMat;
      case 'rimYellow':
        return rimYellowMat;
      case 'glass':
        return glassMat;
      case 'headlight':
        return headLensMat;
      case 'taillight':
        return tailRedMat;
      case 'turnL':
        return turnLeftMat;
      case 'turnR':
        return turnRightMat;
      default:
        return part.origMaterial ?? paintMaterial;
    }
  };

  const attachTemplate = (tpl: JohnDeereTemplate) => {
    if (disposed) return;

    const addPart = (parent: THREE.Object3D, part: MergedPart) => {
      const mesh = new THREE.Mesh(part.geometry, resolveMaterial(part));
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    };

    for (const p of tpl.bodyParts) addPart(modelRoot, p);

    frontPivotL.position.copy(tpl.wheelCenters.fl);
    frontPivotR.position.copy(tpl.wheelCenters.fr);
    wheelFL.position.set(0, 0, 0);
    wheelFR.position.set(0, 0, 0);
    wheelRL.position.copy(tpl.wheelCenters.rl);
    wheelRR.position.copy(tpl.wheelCenters.rr);

    for (const p of tpl.wheelParts.fl) addPart(wheelFL, p);
    const frMirror = new THREE.Group();
    frMirror.scale.x = -1;
    for (const p of tpl.wheelParts.fl) addPart(frMirror, p);
    wheelFR.add(frMirror);
    for (const p of tpl.wheelParts.rl) addPart(wheelRL, p);
    for (const p of tpl.wheelParts.rr) addPart(wheelRR, p);
    // Mudguards attach to frontSteerPivots so they steer with the front wheels without spinning
    for (const p of tpl.mudguardParts.fl) addPart(frontPivotL, p);
    for (const p of tpl.mudguardParts.fr) addPart(frontPivotR, p);

    leftDoorPivot.position.copy(tpl.doorLHinge);
    rightDoorPivot.position.copy(tpl.doorRHinge);
    for (const p of tpl.doorLParts) addPart(leftDoorPivot, p);
    for (const p of tpl.doorRParts) addPart(rightDoorPivot, p);

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadJohnDeereTemplate().then(attachTemplate).catch((err) => {
      console.error('Failed to load JohnDeere_8R_Optimized.glb:', err);
    });
  }

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.88,
    paintMaterial,
    glassMat,
    headlightSpots,
    ensureHeadlightSpots,
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const d of instanceDisposables) d.dispose();
    },
  };
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadJohnDeereGlb(): Promise<unknown> {
  return loadJohnDeereTemplate().catch(() => {});
}
