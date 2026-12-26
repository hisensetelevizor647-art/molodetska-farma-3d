import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/Lada_Zhiguli_Pack.glb`;

export type LadaPackKind =
  | 'vaz_2103'
  | 'vaz_2104'
  | 'vaz_2105'
  | 'vaz_2106'
  | 'vaz_2107'
  | 'vis_2345';

const KIND_TO_SUFFIX: Record<LadaPackKind, string> = {
  vaz_2103: '03',
  vaz_2104: '04',
  vaz_2105: '05',
  vaz_2106: '06',
  vaz_2107: '07',
  vis_2345: '2345',
};

const PAINT_MAT_NAMES = new Set([
  '03paint',
  '04paint',
  '05paint',
  '06paint',
  '07paint',
  '2345paint',
]);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';
type MatKind = 'paint' | 'glass' | 'lampCover' | 'headlight' | 'taillight' | 'turn' | 'orig';

interface MergedPart {
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface LadaVariantTemplate {
  bodyParts: MergedPart[];
  leftDoorParts: MergedPart[];
  rightDoorParts: MergedPart[];
  leftDoorHinge: THREE.Vector3;
  rightDoorHinge: THREE.Vector3;
  wheelParts: Record<WheelKey, MergedPart[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
}

let cachedTemplates: Record<LadaPackKind, LadaVariantTemplate> | null = null;
let templatePromise: Promise<Record<LadaPackKind, LadaVariantTemplate>> | null = null;

function normName(s: string | undefined | null): string {
  return (s || '').replace(/[\s._-]/g, '').toLowerCase();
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

function classifyMaterial(mat: THREE.Material | null): { matKind: MatKind; matKey: string } {
  const n = normName(mat?.name);
  if (PAINT_MAT_NAMES.has(n)) return { matKind: 'paint', matKey: 'paint' };
  if (n === 'winglass') return { matKind: 'glass', matKey: 'glass' };
  if (n === 'hlglass') return { matKind: 'lampCover', matKey: 'lampCover' };
  if (n === 'hllight' || n === 'hllightbeam') return { matKind: 'headlight', matKey: 'headlight' };
  if (n === 'hlstop' || n === 'hlbackglass') return { matKind: 'taillight', matKey: 'taillight' };
  if (n === 'hlsignallightl' || n === 'hlsignallightr' || n === 'hlsignalglass') {
    return { matKind: 'turn', matKey: 'turn' };
  }
  return { matKind: 'orig', matKey: `orig:${mat?.uuid || 'none'}` };
}

function tuneOriginalMaterial(mat: THREE.Material | null): THREE.Material | null {
  if (!mat) return null;
  mat.side = THREE.DoubleSide;
  if (mat instanceof THREE.MeshStandardMaterial) {
    const n = normName(mat.name);
    if (n === 'wheeltire') {
      mat.color.setHex(0x1b1e23);
      mat.roughness = 0.88;
      mat.metalness = 0.04;
    } else if (n === 'wheelrim') {
      mat.color.setHex(0xb4bac4);
      mat.roughness = 0.34;
      mat.metalness = 0.55;
    } else if (n === 'wheelchrome' || n === 'jigchrome') {
      mat.color.setHex(0xd6dce4);
      mat.roughness = 0.22;
      mat.metalness = 0.88;
    } else if (n === 'jigplastic' || n === 'jigrubber' || n === 'jigmetalblack') {
      mat.color.setHex(0x1f2329);
      mat.roughness = 0.78;
      mat.metalness = 0.08;
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = 1;
      mat.polygonOffsetUnits = 1;
    } else if (n === 'hlplastic') {
      mat.color.setHex(0x22262c);
      mat.roughness = 0.72;
    } else if (n === 'hlchrome') {
      mat.color.setHex(0xdce2e8);
      mat.roughness = 0.18;
      mat.metalness = 0.92;
    }
    mat.needsUpdate = true;
  }
  return mat;
}

interface RawPiece {
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  matKey: string;
  origMaterial: THREE.Material | null;
}

function prepareForMerge(src: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const posAttr = src.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;
  const geo = src.index ? src.toNonIndexed() : src.clone();
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal') {
      geo.deleteAttribute(attrName);
    }
  }
  return geo;
}

function splitDoorFromRawPiece(
  piece: RawPiece,
  zMin: number,
  zMax: number,
): { body: RawPiece | null; left: RawPiece | null; right: RawPiece | null } {
  const geo = piece.geometry;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return { body: piece, left: null, right: null };
  const idx = geo.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const getIdx = (k: number) => (idx ? idx.getX(k) : k);

  const inZone = (vi: number, sign: 1 | -1) => {
    const vx = pos.getX(vi);
    const vy = pos.getY(vi);
    const vz = pos.getZ(vi);
    return (
      (sign > 0 ? vx > 0.56 : vx < -0.56) &&
      vy > 0.30 &&
      vy < 1.38 &&
      vz > zMin &&
      vz < zMax
    );
  };

  const bTris: number[] = [];
  const lTris: number[] = [];
  const rTris: number[] = [];

  for (let t = 0; t < triCount; t++) {
    const i0 = getIdx(t * 3);
    const i1 = getIdx(t * 3 + 1);
    const i2 = getIdx(t * 3 + 2);
    if (inZone(i0, 1) && inZone(i1, 1) && inZone(i2, 1)) lTris.push(i0, i1, i2);
    else if (inZone(i0, -1) && inZone(i1, -1) && inZone(i2, -1)) rTris.push(i0, i1, i2);
    else bTris.push(i0, i1, i2);
  }

  if (lTris.length === 0 && rTris.length === 0) {
    return { body: piece, left: null, right: null };
  }

  const norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const makeSub = (tris: number[]): RawPiece | null => {
    if (tris.length === 0) return null;
    const outPos: number[] = [];
    const outNorm: number[] = [];
    for (let i = 0; i < tris.length; i++) {
      const vi = tris[i];
      outPos.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
      if (norm) outNorm.push(norm.getX(vi), norm.getY(vi), norm.getZ(vi));
    }
    const sub = new THREE.BufferGeometry();
    sub.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
    if (norm) sub.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
    return {
      geometry: sub,
      matKind: piece.matKind,
      matKey: piece.matKey,
      origMaterial: piece.origMaterial,
    };
  };

  const body = makeSub(bTris);
  const left = makeSub(lTris);
  const right = makeSub(rTris);
  geo.dispose();
  return { body, left, right };
}

function mergePieces(pieces: RawPiece[], pivot: THREE.Vector3): MergedPart[] {
  const groups = new Map<
    string,
    { matKind: MatKind; origMaterial: THREE.Material | null; geos: THREE.BufferGeometry[] }
  >();
  const shift = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);

  for (const p of pieces) {
    const prepared = prepareForMerge(p.geometry);
    p.geometry.dispose();
    if (!prepared) continue;
    prepared.applyMatrix4(shift);

    let g = groups.get(p.matKey);
    if (!g) {
      g = { matKind: p.matKind, origMaterial: p.origMaterial, geos: [] };
      groups.set(p.matKey, g);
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

    const origMat = g.matKind === 'orig' ? tuneOriginalMaterial(g.origMaterial) : g.origMaterial;
    const isClear = g.matKind === 'glass' || g.matKind === 'lampCover';
    out.push({
      geometry: merged,
      matKind: g.matKind,
      origMaterial: origMat,
      castShadow: !isClear,
    });
  }
  return out;
}

function collectMeshes(rootNode: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  rootNode.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) meshes.push(obj);
  });
  return meshes;
}

function computeRawWorldBox(meshes: THREE.Mesh[]): THREE.Box3 {
  const box = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  for (const m of meshes) {
    const geo = m.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox) continue;
    tmpBox.copy(geo.boundingBox).applyMatrix4(m.matrixWorld);
    box.union(tmpBox);
  }
  return box;
}

function loadLadaPackTemplates(): Promise<Record<LadaPackKind, LadaVariantTemplate>> {
  if (cachedTemplates) return Promise.resolve(cachedTemplates);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
  templatePromise = new Promise<Record<LadaPackKind, LadaVariantTemplate>>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const byNorm = new Map<string, THREE.Object3D>();
          rootObj.traverse((obj) => {
            const nn = normName(obj.name);
            if (nn && !byNorm.has(nn)) byNorm.set(nn, obj);
          });

          const out = {} as Record<LadaPackKind, LadaVariantTemplate>;

          for (const kind of Object.keys(KIND_TO_SUFFIX) as LadaPackKind[]) {
            const suf = KIND_TO_SUFFIX[kind];
            const bodyNode = byNorm.get(`body${suf}`);
            const wheelNodes: Record<WheelKey, THREE.Object3D | undefined> = {
              fl: byNorm.get(`wheelfl${suf}`),
              fr: byNorm.get(`wheelfr${suf}`),
              rl: byNorm.get(`wheelrl${suf}`),
              rr: byNorm.get(`wheelrr${suf}`),
            };
            if (!bodyNode || !wheelNodes.fl || !wheelNodes.fr || !wheelNodes.rl || !wheelNodes.rr) {
              throw new Error(`Missing nodes for Lada variant ${kind} (suffix ${suf})`);
            }

            const wheelBoxes: Record<WheelKey, THREE.Box3> = {
              fl: computeRawWorldBox(collectMeshes(wheelNodes.fl)),
              fr: computeRawWorldBox(collectMeshes(wheelNodes.fr)),
              rl: computeRawWorldBox(collectMeshes(wheelNodes.rl)),
              rr: computeRawWorldBox(collectMeshes(wheelNodes.rr)),
            };

            const wheelCentersRaw: Record<WheelKey, THREE.Vector3> = {
              fl: new THREE.Vector3(),
              fr: new THREE.Vector3(),
              rl: new THREE.Vector3(),
              rr: new THREE.Vector3(),
            };
            let minY = Infinity;
            let maxWheelRadius = 0;
            for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
              wheelBoxes[wk].getCenter(wheelCentersRaw[wk]);
              if (wheelBoxes[wk].min.y < minY) minY = wheelBoxes[wk].min.y;
              const r = (wheelBoxes[wk].max.y - wheelBoxes[wk].min.y) * 0.5;
              if (r > maxWheelRadius) maxWheelRadius = r;
            }

            const cx =
              (wheelCentersRaw.fl.x +
                wheelCentersRaw.fr.x +
                wheelCentersRaw.rl.x +
                wheelCentersRaw.rr.x) *
              0.25;
            const cz =
              (wheelCentersRaw.fl.z +
                wheelCentersRaw.fr.z +
                wheelCentersRaw.rl.z +
                wheelCentersRaw.rr.z) *
              0.25;

            // Translate to origin & rotate 180 deg around Y so old -Z (nose) -> +Z (forward)
            const variantTransform = new THREE.Matrix4()
              .makeRotationY(Math.PI)
              .multiply(new THREE.Matrix4().makeTranslation(-cx, -minY, -cz));

            const buildPieces = (node: THREE.Object3D): RawPiece[] => {
              const pieces: RawPiece[] = [];
              const tmpMat = new THREE.Matrix4();
              for (const mesh of collectMeshes(node)) {
                const origMat = Array.isArray(mesh.material)
                  ? mesh.material[0] ?? null
                  : mesh.material ?? null;
                tmpMat.multiplyMatrices(variantTransform, mesh.matrixWorld);
                let geo = mesh.geometry.clone();
                geo.applyMatrix4(tmpMat);
                if (tmpMat.determinant() < 0) {
                  geo = flipTriangleWinding(geo);
                }
                const { matKind, matKey } = classifyMaterial(origMat);
                pieces.push({ geometry: geo, matKind, matKey, origMaterial: origMat });
              }
              return pieces;
            };

            const wheelCenters = {} as Record<WheelKey, THREE.Vector3>;
            for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
              wheelCenters[wk] = wheelCentersRaw[wk].clone().applyMatrix4(variantTransform);
              wheelCenters[wk].y = maxWheelRadius;
            }

            const zMin = kind === 'vis_2345' ? -0.15 : -0.30;
            const zMax = kind === 'vis_2345' ? 0.76 : 0.62;
            const leftDoorHinge = new THREE.Vector3(0.78, 0, zMax);
            const rightDoorHinge = new THREE.Vector3(-0.78, 0, zMax);

            const bodyPieces: RawPiece[] = [];
            const leftDoorPieces: RawPiece[] = [];
            const rightDoorPieces: RawPiece[] = [];
            for (const piece of buildPieces(bodyNode)) {
              const split = splitDoorFromRawPiece(piece, zMin, zMax);
              if (split.body) bodyPieces.push(split.body);
              if (split.left) leftDoorPieces.push(split.left);
              if (split.right) rightDoorPieces.push(split.right);
            }

            const bodyParts = mergePieces(bodyPieces, new THREE.Vector3(0, 0, 0));
            const leftDoorParts = mergePieces(leftDoorPieces, leftDoorHinge);
            const rightDoorParts = mergePieces(rightDoorPieces, rightDoorHinge);
            const wheelParts: Record<WheelKey, MergedPart[]> = {
              fl: mergePieces(buildPieces(wheelNodes.fl), wheelCenters.fl),
              fr: mergePieces(buildPieces(wheelNodes.fr), wheelCenters.fr),
              rl: mergePieces(buildPieces(wheelNodes.rl), wheelCenters.rl),
              rr: mergePieces(buildPieces(wheelNodes.rr), wheelCenters.rr),
            };

            out[kind] = {
              bodyParts,
              leftDoorParts,
              rightDoorParts,
              leftDoorHinge,
              rightDoorHinge,
              wheelParts,
              wheelCenters,
              wheelRadius: maxWheelRadius,
            };
          }

          cachedTemplates = out;
          resolve(out);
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

export function buildLadaPackFromGlb(
  kind: LadaPackKind,
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const instanceDisposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    instanceDisposables.push(v);
    return v;
  };

  let disposed = false;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const root = new THREE.Group();
  root.name = `Vehicle_${kind}`;
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = `Lada_${kind}_Body`;
  tiltGroup.add(modelRoot);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = `Lada_${kind}_LeftDoorPivot`;
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = `Lada_${kind}_RightDoorPivot`;
  modelRoot.add(leftDoorPivot, rightDoorPivot);

  const frontPivotL = new THREE.Group();
  const frontPivotR = new THREE.Group();
  const wheelFL = new THREE.Group();
  const wheelFR = new THREE.Group();
  const wheelRL = new THREE.Group();
  const wheelRR = new THREE.Group();
  frontPivotL.add(wheelFL);
  frontPivotR.add(wheelFR);
  tiltGroup.add(frontPivotL, frontPivotR, wheelRL, wheelRR);

  const wheelGroups: Record<WheelKey, THREE.Group> = {
    fl: wheelFL,
    fr: wheelFR,
    rl: wheelRL,
    rr: wheelRR,
  };
  const wheels: THREE.Group[] = [wheelFL, wheelFR, wheelRL, wheelRR];
  const frontSteerPivots: THREE.Group[] = [frontPivotL, frontPivotR];

  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.30,
      metalness: 0.25,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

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

  const lampCoverMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf4f8fc),
      transparent: true,
      opacity: 0.22,
      roughness: 0.10,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef4fa,
      emissive: 0xfff5d6,
      emissiveIntensity: 0.08,
      roughness: 0.18,
      metalness: 0.06,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff1e08,
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const turnMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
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
      const spot = new THREE.SpotLight(0xfff5d6, 0, 34, Math.PI / 5, 0.44);
      spot.position.set(side * 0.6, 0.62, 1.95);
      const target = new THREE.Object3D();
      target.position.set(side * 0.52, 0.08, 16.0);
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
    headlightMat.color.setHex(headlightsOn ? 0xffffff : 0xdce5ee);
    headlightMat.emissiveIntensity = headlightsOn ? 2.6 : 0.06;
    taillightMat.color.setHex(headlightsOn ? 0xff2b14 : 0x8f1d1d);
    taillightMat.emissiveIntensity = headlightsOn ? 2.2 : 0.05;
    turnMat.color.setHex(blinkOn ? 0xffb703 : headlightsOn ? 0xc27b12 : 0x7c5310);
    turnMat.emissiveIntensity = blinkOn ? 2.6 : headlightsOn ? 0.35 : 0.04;
    if (headlightSpots) {
      const intensity = headlightsOn ? 3.5 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  const resolveMaterial = (part: MergedPart): THREE.Material => {
    switch (part.matKind) {
      case 'paint':
        return paintMaterial;
      case 'glass':
        return glassMat;
      case 'lampCover':
        return lampCoverMat;
      case 'headlight':
        return headlightMat;
      case 'taillight':
        return taillightMat;
      case 'turn':
        return turnMat;
      default:
        return part.origMaterial ?? paintMaterial;
    }
  };

  const attachTemplate = (all: Record<LadaPackKind, LadaVariantTemplate>) => {
    if (disposed) return;
    const tpl = all[kind];
    if (!tpl) return;

    const addPart = (parent: THREE.Object3D, part: MergedPart) => {
      const mesh = new THREE.Mesh(part.geometry, resolveMaterial(part));
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    };

    for (const p of tpl.bodyParts) addPart(modelRoot, p);
    leftDoorPivot.position.copy(tpl.leftDoorHinge);
    rightDoorPivot.position.copy(tpl.rightDoorHinge);
    for (const p of tpl.leftDoorParts) addPart(leftDoorPivot, p);
    for (const p of tpl.rightDoorParts) addPart(rightDoorPivot, p);

    frontPivotL.position.copy(tpl.wheelCenters.fl);
    frontPivotR.position.copy(tpl.wheelCenters.fr);
    wheelFL.position.set(0, 0, 0);
    wheelFR.position.set(0, 0, 0);
    wheelRL.position.copy(tpl.wheelCenters.rl);
    wheelRR.position.copy(tpl.wheelCenters.rr);

    for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
      const parent = wheelGroups[wk];
      for (const p of tpl.wheelParts[wk]) addPart(parent, p);
    }

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplates) {
    attachTemplate(cachedTemplates);
  } else {
    void loadLadaPackTemplates().then(attachTemplate).catch((err) => {
      console.error('Failed to load Lada_Zhiguli_Pack.glb:', err);
    });
  }

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.275,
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
export function preloadLadaPackGlb(): Promise<unknown> {
  return loadLadaPackTemplates().catch(() => {});
}
