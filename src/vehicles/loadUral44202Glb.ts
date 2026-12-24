import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CargoType } from '../game/types';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/Ural_44202_Optimized.glb`;

// GLB world space (meters, +Z forward, tire bottom Y=0.006, r=0.584) -> Game space
const MODEL_SCALE = 0.96;
const MODEL_OFFSET_Y = -0.006 * MODEL_SCALE; // ~-0.006 m
const MODEL_OFFSET_Z = -0.35; // axles: front +2.02, mid -1.56, rear -2.82

// 6 wheel hub centers in GLB world space
const WHEEL_CENTERS = {
  fl: new THREE.Vector3(0.998, 0.595, 2.465),
  fr: new THREE.Vector3(-0.998, 0.595, 2.465),
  ml: new THREE.Vector3(0.998, 0.595, -1.262),
  mr: new THREE.Vector3(-0.998, 0.595, -1.262),
  rl: new THREE.Vector3(0.998, 0.595, -2.569),
  rr: new THREE.Vector3(-0.998, 0.595, -2.569),
} as const;

type WheelKey = keyof typeof WHEEL_CENTERS;

// Front A-pillar door hinges in GLB world space
const LEFT_DOOR_HINGE = new THREE.Vector3(1.03, 0, 1.79);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-1.03, 0, 1.79);

type MatKind =
  | 'paintBody'
  | 'paintBump'
  | 'glass'
  | 'headlight'
  | 'taillight'
  | 'roofMarker'
  | 'turn'
  | 'orig';

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface UralGlbTemplate {
  mainParts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  wheels: Record<WheelKey, { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }[]>;
  paintBodySourceMat: THREE.MeshStandardMaterial | null;
  paintBumpSourceMat: THREE.MeshStandardMaterial | null;
}

let cachedTemplate: UralGlbTemplate | null = null;
let templatePromise: Promise<UralGlbTemplate> | null = null;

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
      if (srcUv) {
        outUv.push(srcUv.getX(oldVi), srcUv.getY(oldVi));
      }
      if (srcUv1) {
        outUv1.push(srcUv1.getX(oldVi), srcUv1.getY(oldVi));
      }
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

function loadUralTemplate(): Promise<UralGlbTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  templatePromise = new Promise<UralGlbTemplate>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      GLB_URL,
      (gltf) => {
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);

        const mainParts: MeshPart[] = [];
        const leftDoorParts: MeshPart[] = [];
        const rightDoorParts: MeshPart[] = [];
        const wheels: UralGlbTemplate['wheels'] = {
          fl: [],
          fr: [],
          ml: [],
          mr: [],
          rl: [],
          rr: [],
        };
        let paintBodySourceMat: THREE.MeshStandardMaterial | null = null;
        let paintBumpSourceMat: THREE.MeshStandardMaterial | null = null;

        const fullDoorMeshes = new Set([
          'Object_50',
          'Object_52',
          'Object_53',
          'Object_55',
          'Object_87',
          'Object_88',
        ]);
        const glassDoorMeshes = new Set(['Object_131', 'Object_133']);

        scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const name = obj.name;
          const mat = obj.material as THREE.MeshStandardMaterial;
          const matName = mat?.name || '';

          if (matName === 'Paint_body' && !paintBodySourceMat) {
            paintBodySourceMat = mat;
          } else if (matName === 'Paint_bump' && !paintBumpSourceMat) {
            paintBumpSourceMat = mat;
          }

          const worldGeo = obj.geometry.clone();
          worldGeo.applyMatrix4(obj.matrixWorld);
          worldGeo.computeBoundingBox();
          worldGeo.computeBoundingSphere();

          // 1. Split Tires (Object_125) and Rims (Object_126) into 6 individual centered wheels
          if (name === 'Object_125' || name === 'Object_126') {
            const split = splitTriangles<WheelKey>(worldGeo, (cx, _cy, cz) => {
              const side = cx >= 0 ? 'l' : 'r';
              const axle = cz > 1.0 ? 'f' : cz > -1.85 ? 'm' : 'r';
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
              ? 'paintBody'
              : matName === 'Paint_bump'
                ? 'paintBump'
                : matName === 'Windows_glass'
                  ? 'glass'
                  : 'orig';

          // 2. Full door meshes + handles + side mirrors
          if (fullDoorMeshes.has(name)) {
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

          // 3. Cab glass & gaskets (separate left/right door windows from fixed windshield/rear glass)
          if (glassDoorMeshes.has(name)) {
            const split = splitTriangles<'main' | 'left' | 'right'>(worldGeo, (cx, _cy, cz) => {
              if (cx > 0.85 && cz > 1.02 && cz < 1.82) return 'left';
              if (cx < -0.85 && cz > 1.02 && cz < 1.82) return 'right';
              return 'main';
            });
            const isGlass = name === 'Object_131';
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

          // 4. Lights: Object_73 split into front headlights (cz > 0) + rear taillights (cz <= 0)
          if (name === 'Object_73') {
            const split = splitTriangles<'front' | 'rear'>(worldGeo, (_cx, _cy, cz) =>
              cz > 0 ? 'front' : 'rear',
            );
            if (split.front) {
              mainParts.push({
                name: 'Ural_Headlights',
                geometry: split.front,
                matKind: 'headlight',
                origMaterial: mat,
                castShadow: false,
              });
            }
            if (split.rear) {
              mainParts.push({
                name: 'Ural_Taillights',
                geometry: split.rear,
                matKind: 'taillight',
                origMaterial: mat,
                castShadow: false,
              });
            }
            worldGeo.dispose();
            return;
          }
          if (name === 'Object_77') {
            mainParts.push({
              name: 'Ural_Searchlight',
              geometry: worldGeo,
              matKind: 'headlight',
              origMaterial: mat,
              castShadow: false,
            });
            return;
          }
          if (name === 'Object_79') {
            mainParts.push({
              name: 'Ural_RoofMarkers',
              geometry: worldGeo,
              matKind: 'roofMarker',
              origMaterial: mat,
              castShadow: false,
            });
            return;
          }
          if (name === 'Object_82') {
            const split = splitTriangles<'cab' | 'drop' | 'mid' | 'rear'>(
              worldGeo,
              (_cx, _cy, cz) => {
                if (cz > 0.5) return 'cab';
                if (cz > -0.5) return 'drop';
                if (cz > -2.5) return 'mid';
                return 'rear';
              },
            );
            if (split.cab) {
              mainParts.push({
                name: 'Ural_CabTurnSignals',
                geometry: split.cab,
                matKind: 'turn',
                origMaterial: mat,
                castShadow: false,
              });
            }
            if (split.mid) {
              mainParts.push({
                name: 'Ural_MidSideMarkers',
                geometry: split.mid,
                matKind: 'turn',
                origMaterial: mat,
                castShadow: false,
              });
            }
            if (split.rear) {
              // Slide rear-end markers forward onto the outer wall of the green rear fenders (Object_90)
              split.rear.translate(0, 0, 0.35);
              mainParts.push({
                name: 'Ural_RearSideMarkers',
                geometry: split.rear,
                matKind: 'turn',
                origMaterial: mat,
                castShadow: false,
              });
            }
            worldGeo.dispose();
            return;
          }
          if (name === 'Object_83') {
            const split = splitTriangles<'drop' | 'mid' | 'rear'>(
              worldGeo,
              (_cx, _cy, cz) => {
                if (cz > -0.5) return 'drop';
                if (cz > -2.5) return 'mid';
                return 'rear';
              },
            );
            if (split.mid) {
              mainParts.push({
                name: 'Ural_MidMarkerHousings',
                geometry: split.mid,
                matKind: 'orig',
                origMaterial: mat,
                castShadow: true,
              });
            }
            if (split.rear) {
              split.rear.translate(0, 0, 0.35);
              mainParts.push({
                name: 'Ural_RearMarkerHousings',
                geometry: split.rear,
                matKind: 'orig',
                origMaterial: mat,
                castShadow: true,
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

        const template: UralGlbTemplate = {
          mainParts,
          leftDoorParts,
          rightDoorParts,
          wheels,
          paintBodySourceMat,
          paintBumpSourceMat,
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

export function buildUral44202FromGlb(
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
  variant: 'tractor' | 'tipper' = 'tractor',
): AdditionalVehicleRig {
  const isTipper = variant === 'tipper';
  const root = new THREE.Group();
  root.name = isTipper ? 'Ural_4320_Tipper_GLB' : 'Ural_44202_GLB';

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = 'Ural_GLB_Root';
  modelRoot.scale.setScalar(MODEL_SCALE);
  modelRoot.position.set(0, MODEL_OFFSET_Y, MODEL_OFFSET_Z);
  tiltGroup.add(modelRoot);

  // Synchronous 6-wheel & 2-door pivots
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

  const midWheelL = new THREE.Group();
  midWheelL.position.copy(WHEEL_CENTERS.ml);
  modelRoot.add(midWheelL);

  const midWheelR = new THREE.Group();
  midWheelR.position.copy(WHEEL_CENTERS.mr);
  modelRoot.add(midWheelR);

  const rearWheelL = new THREE.Group();
  rearWheelL.position.copy(WHEEL_CENTERS.rl);
  modelRoot.add(rearWheelL);

  const rearWheelR = new THREE.Group();
  rearWheelR.position.copy(WHEEL_CENTERS.rr);
  modelRoot.add(rearWheelR);

  const wheelGroups: Record<WheelKey, THREE.Group> = {
    fl: frontWheelL,
    fr: frontWheelR,
    ml: midWheelL,
    mr: midWheelR,
    rl: rearWheelL,
    rr: rearWheelR,
  };

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'Ural_LeftDoorPivot';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  modelRoot.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'Ural_RightDoorPivot';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  modelRoot.add(rightDoorPivot);

  const wheels: THREE.Group[] = [
    frontWheelL,
    frontWheelR,
    midWheelL,
    midWheelR,
    rearWheelL,
    rearWheelR,
  ];
  const frontSteerPivots: THREE.Group[] = [frontPivotL, frontPivotR];

  let disposed = false;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const instanceDisposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    instanceDisposables.push(d);
    return d;
  };

  // Per-instance paintable materials (Paint_body & Paint_bump stay synced via onBeforeRender)
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.56,
      metalness: 0.16,
      clearcoat: 0.18,
      clearcoatRoughness: 0.35,
      side: THREE.DoubleSide,
    }),
  );

  const paintBumpMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.62,
      metalness: 0.22,
      side: THREE.DoubleSide,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16222c,
      transparent: true,
      opacity: 0.52,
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

  const roofMarkerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xffa600,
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
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  // Detailed steel Fifth-Wheel Saddle ("Сідло") on bare 6x6 rear frame at z = -2.52
  const darkSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.62, metalness: 0.55 }),
  );
  const saddleGreaseMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.34, metalness: 0.78 }),
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.2, metalness: 0.9 }),
  );
  const handleRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }),
  );

  const fwZ = -2.52;
  const fwGroup = new THREE.Group();
  fwGroup.name = 'Ural_FifthWheel_Saddle';
  const addFw = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    fwGroup.add(m);
    return m;
  };
  addFw(new THREE.BoxGeometry(1.06, 0.08, 1.24), darkSteelMat, 0, 1.04, fwZ);
  for (const side of [-1, 1]) {
    addFw(new THREE.BoxGeometry(0.14, 0.16, 0.34), darkSteelMat, side * 0.38, 1.12, fwZ);
    // Lead-in ramps
    addFw(new THREE.BoxGeometry(0.14, 0.08, 0.65), darkSteelMat, side * 0.42, 0.98, fwZ - 0.85, -0.2);
  }
  const fwShape = new THREE.Shape();
  fwShape.absarc(0, 0, 0.54, -Math.PI * 0.28, Math.PI * 1.28, false);
  fwShape.lineTo(-0.34, -0.44);
  fwShape.lineTo(-0.1, -0.06);
  fwShape.absarc(0, 0, 0.09, Math.PI * 1.1, -Math.PI * 0.1, true);
  fwShape.lineTo(0.34, -0.44);
  fwShape.closePath();
  const fwGeo = new THREE.ExtrudeGeometry(fwShape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  fwGeo.rotateX(Math.PI / 2);
  addFw(fwGeo, saddleGreaseMat, 0, 1.24, fwZ);
  // Release handle
  addFw(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8).rotateZ(Math.PI / 2), chromeMat, 0.56, 1.16, fwZ + 0.04);
  addFw(new THREE.BoxGeometry(0.04, 0.04, 0.14), handleRedMat, 0.8, 1.16, fwZ + 0.04);
  tiltGroup.add(fwGroup);

  // Solid top mudguards/fenders + outer rolled side lips bridging the front flap (-0.899)
  // to the rear angled fender (-2.977) over both tandem axles, plus dark-steel frame brackets.
  for (const side of [-1, 1]) {
    const suffix = side > 0 ? 'L' : 'R';

    const fenderTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.56, 0.036, 2.18)),
      paintBumpMat,
    );
    fenderTop.name = `Ural_RearFenderTop_${suffix}`;
    fenderTop.position.set(side * 0.925, 1.292, -1.938);
    fenderTop.castShadow = true;
    fenderTop.receiveShadow = true;
    fenderTop.onBeforeRender = () => {
      paintBumpMat.color.copy(paintMaterial.color);
    };
    modelRoot.add(fenderTop);

    const fenderSide = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.026, 0.11, 2.18)),
      paintBumpMat,
    );
    fenderSide.name = `Ural_RearFenderSide_${suffix}`;
    fenderSide.position.set(side * 1.192, 1.255, -1.938);
    fenderSide.castShadow = true;
    fenderSide.receiveShadow = true;
    fenderSide.onBeforeRender = () => {
      paintBumpMat.color.copy(paintMaterial.color);
    };
    modelRoot.add(fenderSide);

    for (const bz of [-1.7, -2.85]) {
      const bracket = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.72, 0.05, 0.055)),
        darkSteelMat,
      );
      bracket.name = `Ural_RearFenderBracket_${suffix}_${bz === -1.7 ? 'Mid' : 'Rear'}`;
      bracket.position.set(side * 0.78, 1.24, bz);
      bracket.castShadow = true;
      bracket.receiveShadow = true;
      modelRoot.add(bracket);
    }
  }

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff5d6, 0, 42, Math.PI / 5, 0.44);
      spot.position.set(side * 0.86, 1.02, 3.25);
      const target = new THREE.Object3D();
      target.position.set(side * 0.78, 0.08, 18.0);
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
    roofMarkerMat.color.setHex(headlightsOn ? 0xffb703 : 0x996515);
    roofMarkerMat.emissiveIntensity = headlightsOn ? 2.0 : 0.05;
    turnMat.color.setHex(blinkOn ? 0xffb703 : headlightsOn ? 0xc27b12 : 0x7c5310);
    turnMat.emissiveIntensity = blinkOn ? 2.6 : headlightsOn ? 0.35 : 0.04;
    if (headlightSpots) {
      const intensity = headlightsOn ? 4.0 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  const resolveMaterial = (part: MeshPart): THREE.Material => {
    switch (part.matKind) {
      case 'paintBody':
        return paintMaterial;
      case 'paintBump':
        return paintBumpMat;
      case 'glass':
        return glassMat;
      case 'headlight':
        return headlightMat;
      case 'taillight':
        return taillightMat;
      case 'roofMarker':
        return roofMarkerMat;
      case 'turn':
        return turnMat;
      default:
        return part.origMaterial ?? darkSteelMat;
    }
  };

  const attachTemplate = (tpl: UralGlbTemplate) => {
    if (disposed) return;

    // Bind greyscale weathered maps from the GLB so paintMaterial.color tints cleanly
    if (tpl.paintBodySourceMat) {
      if (tpl.paintBodySourceMat.map) paintMaterial.map = tpl.paintBodySourceMat.map;
      if (tpl.paintBodySourceMat.roughnessMap) {
        paintMaterial.roughnessMap = tpl.paintBodySourceMat.roughnessMap;
      }
      if (tpl.paintBodySourceMat.metalnessMap) {
        paintMaterial.metalnessMap = tpl.paintBodySourceMat.metalnessMap;
      }
      paintMaterial.needsUpdate = true;
    }
    if (tpl.paintBumpSourceMat) {
      if (tpl.paintBumpSourceMat.map) paintBumpMat.map = tpl.paintBumpSourceMat.map;
      if (tpl.paintBumpSourceMat.roughnessMap) {
        paintBumpMat.roughnessMap = tpl.paintBumpSourceMat.roughnessMap;
      }
      if (tpl.paintBumpSourceMat.metalnessMap) {
        paintBumpMat.metalnessMap = tpl.paintBumpSourceMat.metalnessMap;
      }
      paintBumpMat.needsUpdate = true;
    }

    const addPart = (parent: THREE.Object3D, part: MeshPart) => {
      const mesh = new THREE.Mesh(part.geometry, resolveMaterial(part));
      mesh.name = part.name;
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      if (part.matKind === 'paintBump') {
        mesh.onBeforeRender = () => {
          paintBumpMat.color.copy(paintMaterial.color);
        };
      }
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

  // Optional heavy steel dump bed for Ural-4320 Tipper (strictly non-overlapping)
  let setCargo: ((cargo: CargoType) => void) | undefined;
  if (isTipper) {
    const bedW = 2.34;
    const bedLen = 3.92;
    const bedZ = -1.58;
    const bedH = 0.86;
    const floorTopY = 1.28;
    const addBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      tiltGroup.add(m);
      return m;
    };
    const bedDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.65, metalness: 0.45 }));
    const bedRedMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xff1e08, emissiveIntensity: 0.8 }));
    const bedAmberMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xff9d00, emissiveIntensity: 0.6 }));
    // Subframe rails
    for (const side of [-1, 1] as const) {
      addBox(0.10, 0.14, bedLen - 0.12, bedDarkMat, side * 0.52, 1.12, bedZ);
    }
    // Inset steel floor (y ∈ [1.16, 1.28])
    addBox(bedW - 0.04, 0.12, bedLen - 0.04, bedDarkMat, 0, floorTopY - 0.06, bedZ);
    // Side walls (start cleanly at y = 1.28)
    for (const side of [-1, 1] as const) {
      addBox(0.08, bedH, bedLen, paintMaterial, side * (bedW * 0.5 - 0.04), floorTopY + bedH * 0.5, bedZ);
      for (const rz of [-0.05, -1.07, -2.09, -3.11]) {
        addBox(0.036, bedH - 0.02, 0.07, bedDarkMat, side * (bedW * 0.5 + 0.018), floorTopY + bedH * 0.5, rz);
      }
    }
    // Inset front & rear walls
    addBox(bedW - 0.165, bedH, 0.09, paintMaterial, 0, floorTopY + bedH * 0.5, bedZ + bedLen * 0.5 - 0.045);
    addBox(bedW - 0.165, bedH, 0.09, paintMaterial, 0, floorTopY + bedH * 0.5, bedZ - bedLen * 0.5 + 0.045);
    // Cab-guard canopy overhang
    addBox(bedW - 0.02, 0.08, 0.62, paintMaterial, 0, floorTopY + bedH + 0.045, 0.52);
    // Rear bumper + taillights
    addBox(2.24, 0.14, 0.12, bedDarkMat, 0, 0.90, -3.58);
    for (const side of [-1, 1] as const) {
      addBox(0.14, 0.075, 0.02, bedRedMat, side * 0.84, 0.90, -3.65);
      addBox(0.085, 0.075, 0.02, bedAmberMat, side * 0.96, 0.90, -3.65);
    }

    // Visible cargo meshes
    const grainMat = track(new THREE.MeshStandardMaterial({ color: 0xe2c35a, roughness: 0.92 }));
    const sunMat = track(new THREE.MeshStandardMaterial({ color: 0x26231d, roughness: 0.88 }));
    const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 }));
    const grainMesh = new THREE.Mesh(track(new THREE.BoxGeometry(bedW - 0.22, 0.44, bedLen - 0.24)), grainMat);
    grainMesh.position.set(0, 1.54, bedZ);
    grainMesh.visible = false;
    tiltGroup.add(grainMesh);
    const sunMesh = new THREE.Mesh(track(new THREE.BoxGeometry(bedW - 0.22, 0.44, bedLen - 0.24)), sunMat);
    sunMesh.position.set(0, 1.54, bedZ);
    sunMesh.visible = false;
    tiltGroup.add(sunMesh);
    const hayGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const bale = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.42, 0.42, 0.96, 12)).rotateZ(Math.PI / 2),
        grainMat,
      );
      bale.position.set(i % 2 === 0 ? -0.50 : 0.50, 1.62, bedZ + (i < 2 ? 0.82 : -0.82));
      hayGroup.add(bale);
    }
    hayGroup.visible = false;
    tiltGroup.add(hayGroup);
    const timberGroup = new THREE.Group();
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const log = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.20, 0.20, bedLen - 0.24, 10)).rotateX(Math.PI / 2),
          timberMat,
        );
        log.position.set(col * 0.48, 1.50 + row * 0.36, bedZ);
        timberGroup.add(log);
      }
    }
    timberGroup.visible = false;
    tiltGroup.add(timberGroup);

    setCargo = (cargo: CargoType) => {
      grainMesh.visible = cargo === 'grain';
      sunMesh.visible = cargo === 'sunflower';
      hayGroup.visible = cargo === 'hay';
      timberGroup.visible = cargo === 'timber';
    };
  }

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadUralTemplate().then(attachTemplate).catch((err) => {
      console.error('Failed to load Ural_44202_Optimized.glb:', err);
    });
  }

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    setCargo,
    wheelRadius: 0.56,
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
export function preloadUral44202Glb(): Promise<unknown> {
  return loadUralTemplate().catch(() => {});
}
