import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/VAZ_2101_Optimized.glb`;

// GLB world space (meters, +Z forward, tire bottom Y=0.000, r=0.298) -> Game space
const MODEL_SCALE = 1.0;
const MODEL_OFFSET_Y = 0;
const MODEL_OFFSET_Z = 0.33; // centers 4.23m sedan at Z=0 (front axle +1.49, rear axle -1.03)

const WHEEL_CENTERS = {
  fl: new THREE.Vector3(0.71, 0.298, 1.163),
  fr: new THREE.Vector3(-0.71, 0.298, 1.163),
  rl: new THREE.Vector3(0.71, 0.298, -1.359),
  rr: new THREE.Vector3(-0.71, 0.298, -1.359),
} as const;

type WheelKey = keyof typeof WHEEL_CENTERS;

// Front A-pillar door hinges in GLB world space
const LEFT_DOOR_HINGE = new THREE.Vector3(0.82, 0, 0.53);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.82, 0, 0.53);

type MatKind = 'paint' | 'glass' | 'headlight' | 'taillight' | 'turn' | 'orig';

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface Vaz2101Template {
  mainParts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  wheels: Record<WheelKey, { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }[]>;
  paintSourceMat: THREE.MeshStandardMaterial | null;
}

let cachedTemplate: Vaz2101Template | null = null;
let templatePromise: Promise<Vaz2101Template> | null = null;

function buildSubsetGeometry(
  src: THREE.BufferGeometry,
  triIndices: number[],
): THREE.BufferGeometry {
  const srcPos = src.getAttribute('position') as THREE.BufferAttribute;
  const srcNorm = src.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const srcUv = src.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const srcUv1 = src.getAttribute('uv1') as THREE.BufferAttribute | undefined;

  const remap = new Map<number, number>();
  const outPos: number[] = [];
  const outNorm: number[] = [];
  const outUv: number[] = [];
  const outUv1: number[] = [];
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
      if (srcUv) outUv.push(srcUv.getX(oldVi), srcUv.getY(oldVi));
      if (srcUv1) outUv1.push(srcUv1.getX(oldVi), srcUv1.getY(oldVi));
    }
    outIdx.push(newVi);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (srcNorm) geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  if (srcUv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  if (srcUv1) geo.setAttribute('uv1', new THREE.Float32BufferAttribute(outUv1, 2));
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

function loadVaz2101Template(): Promise<Vaz2101Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  templatePromise = new Promise<Vaz2101Template>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      GLB_URL,
      (gltf) => {
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);

        const mainParts: MeshPart[] = [];
        const leftDoorParts: MeshPart[] = [];
        const rightDoorParts: MeshPart[] = [];
        const wheels: Vaz2101Template['wheels'] = {
          fl: [],
          fr: [],
          rl: [],
          rr: [],
        };
        let paintSourceMat: THREE.MeshStandardMaterial | null = null;

        const wheelMeshes = new Set([
          'Object_91',
          'Object_93',
          'Object_94',
          'Object_96',
          'Object_97',
        ]);
        const fullFrontDoorMeshes = new Set(['Object_20', 'Object_33', 'Object_34']);
        const leftMirrorMeshes = new Set(['Object_75', 'Object_76', 'Object_77']);
        const sharedDoorTrimMeshes = new Set([
          'Object_6',
          'Object_22',
          'Object_23',
          'Object_24',
          'Object_28',
          'Object_31',
          'Object_99',
        ]);

        scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const name = obj.name;
          const mat = obj.material as THREE.MeshStandardMaterial;
          const matName = mat?.name || '';

          if (matName === 'Paint_body' && !paintSourceMat) {
            paintSourceMat = mat;
          }

          const worldGeo = obj.geometry.clone();
          worldGeo.applyMatrix4(obj.matrixWorld);
          worldGeo.computeBoundingBox();
          worldGeo.computeBoundingSphere();

          // 1. 4 Wheels (rims, hubcaps, brakes, tires)
          if (wheelMeshes.has(name)) {
            const split = splitTriangles<WheelKey>(worldGeo, (cx, _cy, cz) => {
              const side = cx >= 0 ? 'l' : 'r';
              const axle = cz >= 0 ? 'f' : 'r';
              return `${axle}${side}` as WheelKey;
            });
            for (const key of Object.keys(split) as WheelKey[]) {
              const g = split[key];
              const c = WHEEL_CENTERS[key];
              g.translate(-c.x, -c.y, -c.z);
              wheels[key].push({ name: `${name}_${key}`, geometry: g, material: mat });
            }
            worldGeo.dispose();
            return;
          }

          const baseMatKind: MatKind =
            matName === 'Paint_body'
              ? 'paint'
              : matName === 'Windows_glass'
                ? 'glass'
                : 'orig';

          // 2. Full front door panels + inner trims
          if (fullFrontDoorMeshes.has(name)) {
            const split = splitTriangles<'left' | 'right'>(worldGeo, (cx) =>
              cx >= 0 ? 'left' : 'right',
            );
            if (split.left) {
              split.left.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
              leftDoorParts.push({
                name: `${name}_L`,
                geometry: split.left,
                matKind: baseMatKind,
                origMaterial: mat,
                castShadow: true,
              });
            }
            if (split.right) {
              split.right.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
              rightDoorParts.push({
                name: `${name}_R`,
                geometry: split.right,
                matKind: baseMatKind,
                origMaterial: mat,
                castShadow: true,
              });
            }
            worldGeo.dispose();
            return;
          }

          // 3. Left chrome side mirror moves with left front door
          if (leftMirrorMeshes.has(name)) {
            worldGeo.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
            leftDoorParts.push({
              name: `${name}_MirrorL`,
              geometry: worldGeo,
              matKind: baseMatKind,
              origMaterial: mat,
              castShadow: true,
            });
            return;
          }

          // 4. Shared front+rear door trim, moldings, chrome frames & door glass
          if (sharedDoorTrimMeshes.has(name)) {
            const isGlass = name === 'Object_99';
            const split = splitTriangles<'main' | 'left' | 'right'>(worldGeo, (cx, _cy, cz) => {
              if (cz > -0.365 && cz < 0.545 && Math.abs(cx) > 0.6) {
                return cx >= 0 ? 'left' : 'right';
              }
              return 'main';
            });
            if (split.main) {
              mainParts.push({
                name: `${name}_Main`,
                geometry: split.main,
                matKind: baseMatKind,
                origMaterial: mat,
                castShadow: !isGlass,
              });
            }
            if (split.left) {
              split.left.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
              leftDoorParts.push({
                name: `${name}_L`,
                geometry: split.left,
                matKind: baseMatKind,
                origMaterial: mat,
                castShadow: !isGlass,
              });
            }
            if (split.right) {
              split.right.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
              rightDoorParts.push({
                name: `${name}_R`,
                geometry: split.right,
                matKind: baseMatKind,
                origMaterial: mat,
                castShadow: !isGlass,
              });
            }
            worldGeo.dispose();
            return;
          }

          // 5. Front lights (Object_64): round headlights (cy > 0.54) + lower amber turn signals
          if (name === 'Object_64') {
            const split = splitTriangles<'head' | 'turn'>(worldGeo, (_cx, cy) =>
              cy > 0.54 ? 'head' : 'turn',
            );
            if (split.head) {
              mainParts.push({
                name: 'VAZ2101_Headlights',
                geometry: split.head,
                matKind: 'headlight',
                origMaterial: mat,
                castShadow: false,
              });
            }
            if (split.turn) {
              mainParts.push({
                name: 'VAZ2101_FrontTurns',
                geometry: split.turn,
                matKind: 'turn',
                origMaterial: mat,
                castShadow: false,
              });
            }
            worldGeo.dispose();
            return;
          }

          // 6. Rear lights (Object_67): outer amber turn signals (|cx| > 0.59) + inner red taillights
          if (name === 'Object_67') {
            const split = splitTriangles<'turn' | 'tail'>(worldGeo, (cx) =>
              Math.abs(cx) > 0.59 ? 'turn' : 'tail',
            );
            if (split.turn) {
              mainParts.push({
                name: 'VAZ2101_RearTurns',
                geometry: split.turn,
                matKind: 'turn',
                origMaterial: mat,
                castShadow: false,
              });
            }
            if (split.tail) {
              mainParts.push({
                name: 'VAZ2101_Taillights',
                geometry: split.tail,
                matKind: 'taillight',
                origMaterial: mat,
                castShadow: false,
              });
            }
            worldGeo.dispose();
            return;
          }

          mainParts.push({
            name,
            geometry: worldGeo,
            matKind: baseMatKind,
            origMaterial: mat,
            castShadow: baseMatKind !== 'glass',
          });
        });

        const template: Vaz2101Template = {
          mainParts,
          leftDoorParts,
          rightDoorParts,
          wheels,
          paintSourceMat,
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

export function buildVaz2101FromGlb(
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const root = new THREE.Group();
  root.name = 'VAZ_2101_GLB';

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = 'VAZ2101_GLB_Root';
  modelRoot.scale.setScalar(MODEL_SCALE);
  modelRoot.position.set(0, MODEL_OFFSET_Y, MODEL_OFFSET_Z);
  tiltGroup.add(modelRoot);

  // Synchronous 4-wheel & 2-front-door pivots
  const frontPivotL = new THREE.Group();
  frontPivotL.position.copy(WHEEL_CENTERS.fl);
  const frontWheelL = new THREE.Group();
  frontPivotL.add(frontWheelL);
  modelRoot.add(frontPivotL);

  const frontPivotR = new THREE.Group();
  frontPivotR.position.copy(WHEEL_CENTERS.fr);
  const frontWheelR = new THREE.Group();
  frontPivotR.add(frontWheelR);
  modelRoot.add(frontPivotR);

  const rearWheelL = new THREE.Group();
  rearWheelL.position.copy(WHEEL_CENTERS.rl);
  modelRoot.add(rearWheelL);

  const rearWheelR = new THREE.Group();
  rearWheelR.position.copy(WHEEL_CENTERS.rr);
  modelRoot.add(rearWheelR);

  const wheelGroups: Record<WheelKey, THREE.Group> = {
    fl: frontWheelL,
    fr: frontWheelR,
    rl: rearWheelL,
    rr: rearWheelR,
  };

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'VAZ2101_LeftDoorPivot';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  modelRoot.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'VAZ2101_RightDoorPivot';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  modelRoot.add(rightDoorPivot);

  const wheels: THREE.Group[] = [frontWheelL, frontWheelR, rearWheelL, rearWheelR];
  const frontSteerPivots: THREE.Group[] = [frontPivotL, frontPivotR];

  let disposed = false;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const instanceDisposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    instanceDisposables.push(d);
    return d;
  };

  // Per-instance paintable body material (greyscale weathered Paint_body maps bound on load)
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      side: THREE.DoubleSide,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16222c,
      transparent: true,
      opacity: 0.5,
      roughness: 0.08,
      metalness: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: 0xfff4d6,
      emissiveIntensity: 0.08,
      roughness: 0.12,
      metalness: 0.08,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const taillightMat = track(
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

  const turnMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 0.06,
      roughness: 0.2,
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
      spot.position.set(side * 0.62, 0.65, 1.98);
      const target = new THREE.Object3D();
      target.position.set(side * 0.55, 0.08, 16.0);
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

  const resolveMaterial = (part: MeshPart): THREE.Material => {
    switch (part.matKind) {
      case 'paint':
        return paintMaterial;
      case 'glass':
        return glassMat;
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

  const attachTemplate = (tpl: Vaz2101Template) => {
    if (disposed) return;

    if (tpl.paintSourceMat) {
      if (tpl.paintSourceMat.map) paintMaterial.map = tpl.paintSourceMat.map;
      if (tpl.paintSourceMat.roughnessMap) {
        paintMaterial.roughnessMap = tpl.paintSourceMat.roughnessMap;
      }
      if (tpl.paintSourceMat.metalnessMap) {
        paintMaterial.metalnessMap = tpl.paintSourceMat.metalnessMap;
      }
      paintMaterial.needsUpdate = true;
    }

    const addPart = (parent: THREE.Object3D, part: MeshPart) => {
      const mesh = new THREE.Mesh(part.geometry, resolveMaterial(part));
      mesh.name = part.name;
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    };

    for (const p of tpl.mainParts) addPart(modelRoot, p);
    for (const p of tpl.leftDoorParts) addPart(leftDoorPivot, p);
    for (const p of tpl.rightDoorParts) addPart(rightDoorPivot, p);

    for (const key of Object.keys(tpl.wheels) as WheelKey[]) {
      const parent = wheelGroups[key];
      for (const wp of tpl.wheels[key]) {
        const mesh = new THREE.Mesh(wp.geometry, wp.material);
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
    void loadVaz2101Template().then(attachTemplate).catch((err) => {
      console.error('Failed to load VAZ_2101_Optimized.glb:', err);
    });
  }

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.298,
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
export function preloadVaz2101Glb(): Promise<unknown> {
  return loadVaz2101Template().catch(() => {});
}
