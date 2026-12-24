import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/UAZ_469_Clean.glb`;

// Already in meters, +Z forward, +X left; lift Y by +0.027 so all 4 tires sit flush on y=0
const MODEL_OFFSET_Y = 0.027;

const WHEEL_CENTERS = {
  fl: new THREE.Vector3(0.771, 0.404, 1.222),
  fr: new THREE.Vector3(-0.771, 0.404, 1.222),
  rl: new THREE.Vector3(0.771, 0.404, -1.262),
  rr: new THREE.Vector3(-0.771, 0.404, -1.262),
} as const;

type WheelKey = keyof typeof WHEEL_CENTERS;

// Front door hinges in grounded game space (+Z forward, +X left)
const LEFT_DOOR_HINGE = new THREE.Vector3(0.86, 0, 0.54);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.86, 0, 0.54);

type MatKind =
  | 'paint'
  | 'roof'
  | 'glass'
  | 'headlight'
  | 'taillight'
  | 'turn'
  | 'chrome'
  | 'tire'
  | 'interior'
  | 'darkMetal';

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  castShadow: boolean;
}

interface Uaz469Template {
  mainParts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  wheels: Record<WheelKey, { name: string; geometry: THREE.BufferGeometry; matKind: MatKind }[]>;
}

let cachedTemplate: Uaz469Template | null = null;
let templatePromise: Promise<Uaz469Template> | null = null;

function normName(s: string | undefined | null): string {
  return (s || '').replace(/[\s._-]/g, '').toLowerCase();
}

function findAncestorMatch(obj: THREE.Object3D, matches: Set<string>): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (matches.has(normName(cur.name))) return true;
    cur = cur.parent;
  }
  return false;
}

function classifyMaterial(matNorm: string): MatKind {
  if (
    matNorm === 'paintbody' ||
    matNorm === 'paintbody001' ||
    matNorm === 'paintbody2' ||
    matNorm === 'painbump'
  ) {
    return 'paint';
  }
  if (matNorm === 'roof') return 'roof';
  if (matNorm === 'windows') return 'glass';
  if (matNorm === 'chrome' || matNorm === 'mirror') return 'chrome';
  if (matNorm === 'tire') return 'tire';
  if (
    matNorm === 'interior' ||
    matNorm === 'interior2' ||
    matNorm === 'interior3' ||
    matNorm === 'interior4'
  ) {
    return 'interior';
  }
  return 'darkMetal';
}

function buildSubsetGeometry(
  src: THREE.BufferGeometry,
  triIndices: number[],
): THREE.BufferGeometry {
  const srcPos = src.getAttribute('position') as THREE.BufferAttribute;
  const srcNorm = src.getAttribute('normal') as THREE.BufferAttribute | undefined;

  const remap = new Map<number, number>();
  const outPos: number[] = [];
  const outNorm: number[] = [];
  const outIdx: number[] = [];

  for (let i = 0; i < triIndices.length; i++) {
    const oldVi = triIndices[i];
    let newVi = remap.get(oldVi);
    if (newVi === undefined) {
      newVi = remap.size;
      remap.set(oldVi, newVi);
      outPos.push(srcPos.getX(oldVi), srcPos.getY(oldVi), srcPos.getZ(oldVi));
      if (srcNorm) outNorm.push(srcNorm.getX(oldVi), srcNorm.getY(oldVi), srcNorm.getZ(oldVi));
    }
    outIdx.push(newVi);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (srcNorm) geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  else geo.computeVertexNormals();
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

function loadUaz469Template(): Promise<Uaz469Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<Uaz469Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const shiftY = new THREE.Matrix4().makeTranslation(0, MODEL_OFFSET_Y, 0);
          const wheelAncestors = new Set(['wheel00239']);
          const doorAncestors = new Set(['door5', 'door0017']);
          const lightAncestors = new Set(['light22']);
          const searchLightAncestors = new Set(['light00124']);

          const mainParts: MeshPart[] = [];
          const leftDoorParts: MeshPart[] = [];
          const rightDoorParts: MeshPart[] = [];
          const wheels: Uaz469Template['wheels'] = {
            fl: [],
            fr: [],
            rl: [],
            rr: [],
          };

          const tmpMat = new THREE.Matrix4();

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const origMat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            const matNorm = normName(origMat?.name);
            const matKind = classifyMaterial(matNorm);

            tmpMat.multiplyMatrices(shiftY, obj.matrixWorld);
            const worldGeo = obj.geometry.clone();
            worldGeo.applyMatrix4(tmpMat);

            // 1. Split wheels into 4 spinning & front-steering groups
            if (findAncestorMatch(obj, wheelAncestors)) {
              const split = splitTriangles<WheelKey>(worldGeo, (cx, _cy, cz) =>
                cz >= 0 ? (cx >= 0 ? 'fl' : 'fr') : cx >= 0 ? 'rl' : 'rr',
              );
              worldGeo.dispose();
              const wheelMatKind: MatKind = matNorm === 'tire' ? 'tire' : 'darkMetal';
              for (const wk of Object.keys(split) as WheelKey[]) {
                const g = split[wk];
                const wc = WHEEL_CENTERS[wk];
                g.translate(-wc.x, -wc.y, -wc.z);
                g.computeBoundingBox();
                g.computeBoundingSphere();
                wheels[wk].push({
                  name: `${obj.name}_${wk}`,
                  geometry: g,
                  matKind: wheelMatKind,
                });
              }
              return;
            }

            // 2. Split front left & right doors for opening animation
            if (findAncestorMatch(obj, doorAncestors)) {
              const split = splitTriangles<'left' | 'right' | 'body'>(worldGeo, (cx, _cy, cz) => {
                if (cz > -0.25 && cx > 0.35) return 'left';
                if (cz > -0.25 && cx < -0.35) return 'right';
                return 'body';
              });
              worldGeo.dispose();
              if (split.left) {
                split.left.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
                leftDoorParts.push({
                  name: `${obj.name}_L`,
                  geometry: split.left,
                  matKind,
                  castShadow: matKind !== 'glass',
                });
              }
              if (split.right) {
                split.right.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
                rightDoorParts.push({
                  name: `${obj.name}_R`,
                  geometry: split.right,
                  matKind,
                  castShadow: matKind !== 'glass',
                });
              }
              if (split.body) {
                mainParts.push({
                  name: `${obj.name}_rear`,
                  geometry: split.body,
                  matKind,
                  castShadow: matKind !== 'glass',
                });
              }
              return;
            }

            // 3. Split Light_22 lenses into headlights, turn signals, and taillights
            if (findAncestorMatch(obj, lightAncestors) && matNorm === 'light') {
              const split = splitTriangles<'head' | 'tail' | 'turn'>(worldGeo, (cx, cy, cz) => {
                if (cz > 0.5) {
                  return cy > 0.90 && Math.abs(cx) < 0.72 ? 'head' : 'turn';
                }
                if (cz < -0.5) {
                  return cy > 0.80 ? 'tail' : 'turn';
                }
                return 'turn';
              });
              worldGeo.dispose();
              if (split.head) {
                mainParts.push({
                  name: `${obj.name}_head`,
                  geometry: split.head,
                  matKind: 'headlight',
                  castShadow: false,
                });
              }
              if (split.tail) {
                mainParts.push({
                  name: `${obj.name}_tail`,
                  geometry: split.tail,
                  matKind: 'taillight',
                  castShadow: false,
                });
              }
              if (split.turn) {
                mainParts.push({
                  name: `${obj.name}_turn`,
                  geometry: split.turn,
                  matKind: 'turn',
                  castShadow: false,
                });
              }
              return;
            }

            // 4. A-pillar searchlight lens
            if (findAncestorMatch(obj, searchLightAncestors) && matNorm === 'light') {
              mainParts.push({
                name: obj.name,
                geometry: worldGeo,
                matKind: 'headlight',
                castShadow: false,
              });
              return;
            }

            // 5. Regular body/interior/roof mesh
            mainParts.push({
              name: obj.name,
              geometry: worldGeo,
              matKind,
              castShadow: matKind !== 'glass',
            });
          });

          const template: Uaz469Template = {
            mainParts,
            leftDoorParts,
            rightDoorParts,
            wheels,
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

export function buildUaz469FromGlb(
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
  root.name = 'Vehicle_uaz469';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = 'UAZ_469_Body';
  tiltGroup.add(modelRoot);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'UAZ469_Door_L';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'UAZ469_Door_R';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot, rightDoorPivot);

  const frontPivotL = new THREE.Group();
  frontPivotL.position.copy(WHEEL_CENTERS.fl);
  const frontPivotR = new THREE.Group();
  frontPivotR.position.copy(WHEEL_CENTERS.fr);

  const wheelFL = new THREE.Group();
  const wheelFR = new THREE.Group();
  const wheelRL = new THREE.Group();
  wheelRL.position.copy(WHEEL_CENTERS.rl);
  const wheelRR = new THREE.Group();
  wheelRR.position.copy(WHEEL_CENTERS.rr);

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

  // Clean, guaranteed-opaque PBR materials
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      alphaTest: 0,
      side: THREE.DoubleSide,
    }),
  );

  const roofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3a4035,
      roughness: 0.90,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );

  const interiorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2f2d2a,
      roughness: 0.85,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262c,
      roughness: 0.65,
      metalness: 0.32,
      side: THREE.DoubleSide,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      roughness: 0.16,
      metalness: 0.88,
      side: THREE.DoubleSide,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ec5d8),
      transparent: true,
      opacity: 0.30,
      roughness: 0.08,
      metalness: 0.08,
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
      const spot = new THREE.SpotLight(0xfff5d6, 0, 36, Math.PI / 5, 0.46);
      spot.position.set(side * 0.58, 1.02, 1.85);
      const target = new THREE.Object3D();
      target.position.set(side * 0.48, 0.12, 16.5);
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
      case 'roof':
        return roofMat;
      case 'glass':
        return glassMat;
      case 'headlight':
        return headlightMat;
      case 'taillight':
        return taillightMat;
      case 'turn':
        return turnMat;
      case 'chrome':
        return chromeMat;
      case 'tire':
        return tireMat;
      case 'interior':
        return interiorMat;
      case 'darkMetal':
      default:
        return darkMetalMat;
    }
  };

  const attachTemplate = (tpl: Uaz469Template) => {
    if (disposed) return;

    const addPart = (parent: THREE.Object3D, part: MeshPart) => {
      const mesh = new THREE.Mesh(part.geometry, resolveMaterial(part.matKind));
      mesh.name = part.name;
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    };

    for (const p of tpl.mainParts) addPart(modelRoot, p);
    for (const p of tpl.leftDoorParts) addPart(leftDoorPivot, p);
    for (const p of tpl.rightDoorParts) addPart(rightDoorPivot, p);

    for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
      const parent = wheelGroups[wk];
      for (const wp of tpl.wheels[wk]) {
        const mesh = new THREE.Mesh(wp.geometry, resolveMaterial(wp.matKind));
        mesh.name = wp.name;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
      }
    }

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    const attemptLoad = (retriesLeft: number) => {
      if (disposed) return;
      void loadUaz469Template()
        .then(attachTemplate)
        .catch((err) => {
          if (disposed) return;
          if (retriesLeft > 0) {
            setTimeout(() => attemptLoad(retriesLeft - 1), 800);
          } else {
            console.error('Failed to load UAZ_469_Clean.glb:', err);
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
    wheelRadius: 0.404,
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
export function preloadUaz469Glb(): Promise<unknown> {
  return loadUaz469Template().catch(() => {});
}
