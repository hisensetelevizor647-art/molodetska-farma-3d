import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/UAZ_452_Bukhanka.glb`;

// Raw AABB: X=[-1.329, 1.329], Y=[-0.231, 2.163], Z=[-2.541, 2.572] (-Z nose, -X left)
// Scale 0.87 + Y+0.231 + rotateY(PI) -> length 4.45m, height 2.08m, wheelbase 2.38m, r=0.318m, +Z forward, +X left
const MODEL_SCALE = 0.87;
const MODEL_OFFSET_Y = 0.231;

const GAME_TRANSFORM = new THREE.Matrix4()
  .makeScale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE)
  .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
  .multiply(new THREE.Matrix4().makeTranslation(0, MODEL_OFFSET_Y, 0));

// Exact A-pillar door hinges computed from doorL_kuzov_0 / doorP_kuzov_0 bounds
const LEFT_DOOR_HINGE = new THREE.Vector3(0.95, 0, 1.81);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.95, 0, 1.81);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';
type BucketKey = 'body' | 'leftDoor' | 'rightDoor' | WheelKey;
type MatKind =
  | 'paint'
  | 'glass'
  | 'lampCover'
  | 'headlight'
  | 'taillight'
  | 'turn'
  | 'chrome'
  | 'rim'
  | 'tire'
  | 'metalDark'
  | 'orig';

interface MergedPart {
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  castShadow: boolean;
}

interface RawPiece {
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
}

interface Uaz452Template {
  bodyParts: MergedPart[];
  leftDoorParts: MergedPart[];
  rightDoorParts: MergedPart[];
  wheelParts: Record<WheelKey, MergedPart[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
}

let cachedTemplate: Uaz452Template | null = null;
let templatePromise: Promise<Uaz452Template> | null = null;

function normName(s: string | undefined | null): string {
  return (s || '').replace(/[\s._-]/g, '').toLowerCase();
}

function findAncestorName(obj: THREE.Object3D, targetNorm: string): THREE.Object3D | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (normName(cur.name) === targetNorm) return cur;
    cur = cur.parent;
  }
  return null;
}

function classifyMaterial(matName: string): MatKind {
  const n = normName(matName);
  if (n === 'kuzov') return 'paint';
  if (n === 'steklo') return 'glass';
  if (n === 'material') return 'headlight';
  if (n === 'material6') return 'lampCover';
  if (n === 'material7') return 'turn';
  if (n === 'material8') return 'taillight';
  if (n === 'zerkalo') return 'chrome';
  if (n === 'disk') return 'rim';
  if (n === 'rezina') return 'tire';
  if (n === 'metalchern') return 'metalDark';
  return 'orig';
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

function mergePieces(pieces: RawPiece[], pivot: THREE.Vector3): MergedPart[] {
  const groups = new Map<MatKind, THREE.BufferGeometry[]>();
  const shift = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);

  for (const p of pieces) {
    const prepared = prepareForMerge(p.geometry);
    p.geometry.dispose();
    if (!prepared) continue;
    prepared.applyMatrix4(shift);
    let arr = groups.get(p.matKind);
    if (!arr) {
      arr = [];
      groups.set(p.matKind, arr);
    }
    arr.push(prepared);
  }

  const out: MergedPart[] = [];
  for (const [matKind, geos] of groups) {
    if (geos.length === 0) continue;
    let merged: THREE.BufferGeometry | null = null;
    if (geos.length === 1) {
      merged = geos[0];
    } else {
      merged = mergeGeometries(geos, false);
      for (const piece of geos) piece.dispose();
    }
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const isClear = matKind === 'glass' || matKind === 'lampCover';
    out.push({ geometry: merged, matKind, castShadow: !isClear });
  }
  return out;
}

function loadUaz452Template(): Promise<Uaz452Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<Uaz452Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const buckets: Record<BucketKey, RawPiece[]> = {
            body: [],
            leftDoor: [],
            rightDoor: [],
            fl: [],
            fr: [],
            rl: [],
            rr: [],
          };

          const wheelBoxes: Record<WheelKey, THREE.Box3> = {
            fl: new THREE.Box3(),
            fr: new THREE.Box3(),
            rl: new THREE.Box3(),
            rr: new THREE.Box3(),
          };

          const tmpMat = new THREE.Matrix4();
          const tmpBox = new THREE.Box3();
          const tmpCenter = new THREE.Vector3();

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const origMat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            const matKind = classifyMaterial(origMat?.name || obj.name);

            tmpMat.multiplyMatrices(GAME_TRANSFORM, obj.matrixWorld);
            const geo = obj.geometry.clone();
            geo.applyMatrix4(tmpMat);
            geo.computeBoundingBox();
            if (!geo.boundingBox) {
              geo.dispose();
              return;
            }
            tmpBox.copy(geo.boundingBox);
            tmpBox.getCenter(tmpCenter);

            if (findAncestorName(obj, 'wheel')) {
              const wk: WheelKey =
                tmpCenter.z >= 0
                  ? tmpCenter.x >= 0
                    ? 'fl'
                    : 'fr'
                  : tmpCenter.x >= 0
                    ? 'rl'
                    : 'rr';
              buckets[wk].push({ geometry: geo, matKind });
              wheelBoxes[wk].union(tmpBox);
            } else if (findAncestorName(obj, 'doorl')) {
              buckets.leftDoor.push({ geometry: geo, matKind });
            } else if (findAncestorName(obj, 'doorp')) {
              buckets.rightDoor.push({ geometry: geo, matKind });
            } else {
              buckets.body.push({ geometry: geo, matKind });
            }
          });

          const wheelCenters = {} as Record<WheelKey, THREE.Vector3>;
          let maxR = 0;
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const c = new THREE.Vector3();
            wheelBoxes[wk].getCenter(c);
            const r = (wheelBoxes[wk].max.y - wheelBoxes[wk].min.y) * 0.5;
            if (r > maxR) maxR = r;
            wheelCenters[wk] = c;
          }
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            wheelCenters[wk].y = maxR;
          }

          const template: Uaz452Template = {
            bodyParts: mergePieces(buckets.body, new THREE.Vector3(0, 0, 0)),
            leftDoorParts: mergePieces(buckets.leftDoor, LEFT_DOOR_HINGE),
            rightDoorParts: mergePieces(buckets.rightDoor, RIGHT_DOOR_HINGE),
            wheelParts: {
              fl: mergePieces(buckets.fl, wheelCenters.fl),
              fr: mergePieces(buckets.fr, wheelCenters.fr),
              rl: mergePieces(buckets.rl, wheelCenters.rl),
              rr: mergePieces(buckets.rr, wheelCenters.rr),
            },
            wheelCenters,
            wheelRadius: maxR,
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

export function buildUaz452FromGlb(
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
  root.name = 'Vehicle_uaz452';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = 'UAZ_452_Body';
  tiltGroup.add(modelRoot);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'UAZ_Door_L';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'UAZ_Door_R';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot, rightDoorPivot);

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

  // Materials
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.34,
      metalness: 0.16,
      clearcoat: 0.56,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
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

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      roughness: 0.14,
      metalness: 0.94,
      side: THREE.DoubleSide,
    }),
  );

  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaeb6c0,
      roughness: 0.38,
      metalness: 0.52,
      side: THREE.DoubleSide,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c1f24,
      roughness: 0.90,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );

  const metalDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262c,
      roughness: 0.65,
      metalness: 0.35,
      side: THREE.DoubleSide,
    }),
  );

  const interiorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2b2f35,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );

  // Lightweight cab interior (floor pan, dash, steering wheel, front seats)
  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material = interiorMat,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    modelRoot.add(m);
  };
  addBox(1.62, 0.08, 3.6, 0, 0.72, -0.05); // cab/cargo floor
  addBox(1.58, 0.36, 0.38, 0, 1.18, 1.80); // front dashboard
  addBox(0.32, 0.36, 0.68, 0, 0.96, 1.24); // center engine doghouse
  for (const sx of [-0.44, 0.44]) {
    addBox(0.46, 0.14, 0.44, sx, 0.98, 1.24); // seat cushion
    addBox(0.44, 0.50, 0.12, sx, 1.26, 1.04); // seat backrest
  }
  const steerGeo = track(new THREE.TorusGeometry(0.18, 0.022, 8, 20));
  const steerWheel = new THREE.Mesh(steerGeo, metalDarkMat);
  steerWheel.position.set(0.44, 1.30, 1.56);
  steerWheel.rotation.x = -0.68;
  modelRoot.add(steerWheel);

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff5d6, 0, 36, Math.PI / 5, 0.46);
      spot.position.set(side * 0.64, 0.98, 2.12);
      const target = new THREE.Object3D();
      target.position.set(side * 0.54, 0.1, 16.5);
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
    headlightMat.emissiveIntensity = headlightsOn ? 2.6 : 0.08;
    taillightMat.color.setHex(headlightsOn ? 0xff2b14 : 0x8f1d1d);
    taillightMat.emissiveIntensity = headlightsOn ? 2.2 : 0.06;
    turnMat.color.setHex(blinkOn ? 0xffb703 : headlightsOn ? 0xc27b12 : 0x7c5310);
    turnMat.emissiveIntensity = blinkOn ? 2.6 : headlightsOn ? 0.35 : 0.04;
    if (headlightSpots) {
      const intensity = headlightsOn ? 3.8 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  const resolveMaterial = (matKind: MatKind): THREE.Material => {
    switch (matKind) {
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
      case 'chrome':
        return chromeMat;
      case 'rim':
        return rimMat;
      case 'tire':
        return tireMat;
      case 'metalDark':
      default:
        return metalDarkMat;
    }
  };

  // Lightweight temporary fallback shell shown only while the GLB downloads
  const fallbackGroup = new THREE.Group();
  const fbBody = new THREE.Mesh(track(new THREE.BoxGeometry(1.90, 1.48, 4.35)), paintMaterial);
  fbBody.position.set(0, 1.24, 0);
  fallbackGroup.add(fbBody);
  for (const [fx, fz] of [[0.82, 1.18], [-0.82, 1.18], [0.82, -1.18], [-0.82, -1.18]] as const) {
    const fw = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12)).rotateZ(Math.PI / 2), tireMat);
    fw.position.set(fx, 0.32, fz);
    fallbackGroup.add(fw);
  }
  modelRoot.add(fallbackGroup);

  const attachTemplate = (tpl: Uaz452Template) => {
    if (disposed) return;
    if (fallbackGroup.parent) fallbackGroup.parent.remove(fallbackGroup);

    const addPart = (parent: THREE.Object3D, part: MergedPart) => {
      const mesh = new THREE.Mesh(part.geometry, resolveMaterial(part.matKind));
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    };

    for (const p of tpl.bodyParts) addPart(modelRoot, p);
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

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    const attemptLoad = (retriesLeft: number) => {
      if (disposed) return;
      void loadUaz452Template()
        .then(attachTemplate)
        .catch((err) => {
          if (disposed) return;
          if (retriesLeft > 0) {
            setTimeout(() => attemptLoad(retriesLeft - 1), 800);
          } else {
            console.error('Failed to load UAZ_452_Bukhanka.glb:', err);
          }
        });
    };
    attemptLoad(3);
  }

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.318,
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
export function preloadUaz452Glb(): Promise<unknown> {
  return loadUaz452Template().catch(() => {});
}
