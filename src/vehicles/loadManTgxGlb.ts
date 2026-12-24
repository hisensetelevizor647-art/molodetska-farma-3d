import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/MAN_TGX_Optimized.glb`;

// GLB world space -> Game space alignment
// Body X bounds: [-7.75, +8.12] (center X = +0.185)
// Rear axle (Object_3): Y=3.122, Z=-11.983, bottom Y=-0.422
// Front wheels (Object_3.001 / .002): Z=+11.268, r=3.60 (set pivot Y=3.18 so bottom Y=-0.42 flush with rear!)
const MODEL_SCALE = 0.155;
const BODY_CENTER_X = 0.185;
const MODEL_OFFSET_X = -BODY_CENTER_X * MODEL_SCALE; // ~-0.029 m
const MODEL_OFFSET_Y = 0.422 * MODEL_SCALE; // ~+0.065 m
const MODEL_OFFSET_Z = 0.04; // places rear axle at -11.983 * 0.155 + 0.04 = -1.82 m (fifth-wheel saddle)

const WHEEL_LOCAL_SCALE = 6.620013;
const REAR_AXLE_POS = new THREE.Vector3(0, 3.122, -11.983);
const FRONT_PIVOT_L_POS = new THREE.Vector3(7.185, 3.18, 11.268);
const FRONT_PIVOT_R_POS = new THREE.Vector3(-6.815, 3.18, 11.268);

// Front A-pillar door hinges in GLB world space
const LEFT_DOOR_HINGE = new THREE.Vector3(7.75, 0, 18.95);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-7.38, 0, 18.95);

// Rear hub centering shifts in local unrotated wheel space (units before WHEEL_LOCAL_SCALE)
const REAR_WHEEL_CENTER_X = -(-2.1877 + 0.348) * 0.5; // +0.91985
const FRONT_L_CENTER_X = -(-0.2848 + 0.0267) * 0.5; // +0.12905
const FRONT_R_CENTER_X = -(-0.0267 + 0.2848) * 0.5; // -0.12905

type MatKind =
  | 'paint'
  | 'glass'
  | 'lampCover'
  | 'whiteLight'
  | 'redLight'
  | 'yellowLight'
  | 'dark'
  | 'orig';

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface WheelPart {
  name: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

interface ManGlbTemplate {
  mainParts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  rearWheelParts: WheelPart[];
  frontWheelLParts: WheelPart[];
  frontWheelRParts: WheelPart[];
}

let cachedTemplate: ManGlbTemplate | null = null;
let templatePromise: Promise<ManGlbTemplate> | null = null;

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

function splitByTriangleCentroid(
  worldGeo: THREE.BufferGeometry,
  isLeft: (cx: number, cy: number, cz: number) => boolean,
  isRight: (cx: number, cy: number, cz: number) => boolean,
): {
  main: THREE.BufferGeometry | null;
  left: THREE.BufferGeometry | null;
  right: THREE.BufferGeometry | null;
} {
  const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
  const index = worldGeo.getIndex();
  const triCount = index ? index.count / 3 : pos.count / 3;
  const getIdx = (k: number) => (index ? index.getX(k) : k);

  const mainTris: number[] = [];
  const leftTris: number[] = [];
  const rightTris: number[] = [];

  for (let t = 0; t < triCount; t++) {
    const i0 = getIdx(t * 3);
    const i1 = getIdx(t * 3 + 1);
    const i2 = getIdx(t * 3 + 2);
    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;

    if (isLeft(cx, cy, cz)) leftTris.push(i0, i1, i2);
    else if (isRight(cx, cy, cz)) rightTris.push(i0, i1, i2);
    else mainTris.push(i0, i1, i2);
  }

  let left: THREE.BufferGeometry | null = null;
  if (leftTris.length > 0) {
    left = buildSubsetGeometry(worldGeo, leftTris);
    left.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
  }

  let right: THREE.BufferGeometry | null = null;
  if (rightTris.length > 0) {
    right = buildSubsetGeometry(worldGeo, rightTris);
    right.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
  }

  const main = mainTris.length > 0 ? buildSubsetGeometry(worldGeo, mainTris) : null;
  return { main, left, right };
}

function mirrorGeometryAcrossBodyCenter(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setX(i, 2 * BODY_CENTER_X - x);
  }
  pos.needsUpdate = true;

  const norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      norm.setX(i, -norm.getX(i));
    }
    norm.needsUpdate = true;
  }

  const idx = geo.getIndex();
  if (idx) {
    for (let t = 0; t < idx.count; t += 3) {
      const b = idx.getX(t + 1);
      const c = idx.getX(t + 2);
      idx.setX(t + 1, c);
      idx.setX(t + 2, b);
    }
    idx.needsUpdate = true;
  }
  // Nudge mirrored rear taillight/blinker rearward to prevent Z-fighting against Cube_Darker Most_0
  geo.translate(0, 0, -0.06);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function bakeStraightWheelGeo(
  src: THREE.BufferGeometry,
  centerOffsetX: number,
): THREE.BufferGeometry {
  const geo = src.clone();
  geo.translate(centerOffsetX, 0, 0);
  geo.scale(WHEEL_LOCAL_SCALE, WHEEL_LOCAL_SCALE, WHEEL_LOCAL_SCALE);
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function getMatKind(matName: string): MatKind {
  if (matName === 'Grey') return 'paint';
  if (matName === 'Glass') return 'lampCover';
  if (matName === 'White_Light') return 'whiteLight';
  if (matName === 'Red_Light_Back') return 'redLight';
  if (matName === 'Yellow_Loght_Black') return 'yellowLight';
  return 'orig';
}

function loadManTemplate(): Promise<ManGlbTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  templatePromise = new Promise<ManGlbTemplate>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      GLB_URL,
      (gltf) => {
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);

        const mainParts: MeshPart[] = [];
        const leftDoorParts: MeshPart[] = [];
        const rightDoorParts: MeshPart[] = [];
        const rearWheelParts: WheelPart[] = [];
        const frontWheelLParts: WheelPart[] = [];
        const frontWheelRParts: WheelPart[] = [];

        const norm = (s: string) => s.replace(/[\s._-]/g, '').toLowerCase();

        const doorFrameMeshNames = new Set(
          [
            'd75ac7d3-ea99-4386-8004-2b8b4d77a8ed.001_Grey_0',
            'd75ac7d3-ea99-4386-8004-2b8b4d77a8ed.001_Darker Most_0',
            'd75ac7d3-ea99-4386-8004-2b8b4d77a8ed.004_dark_0',
            'd75ac7d3-ea99-4386-8004-2b8b4d77a8ed.005__0',
          ].map(norm),
        );
        const cabWindowName = norm('d75ac7d3-ea99-4386-8004-2b8b4d77a8ed.003_Material_0');
        const tailRedName = norm('Cube_Red Light Back_0');
        const tailYellowName = norm('Cube_Yellow Loght Black_0');

        const isDoorLeft = (cx: number, cy: number, cz: number) =>
          cx > 6.8 && cy > 8.6 && cy < 19.3 && cz > 12.1 && cz < 19.0;
        const isDoorRight = (cx: number, cy: number, cz: number) =>
          cx < -6.4 && cy > 8.6 && cy < 19.3 && cz > 12.1 && cz < 19.0;

        scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const name = obj.name;
          const nName = norm(name);
          const mat = obj.material as THREE.MeshStandardMaterial;
          const matName = mat?.name || '';

          // Wheel groups: bake straight-ahead local transform (strips 45-deg pre-steer on front wheels)
          if (nName.startsWith('object3001')) {
            frontWheelLParts.push({
              name,
              geometry: bakeStraightWheelGeo(obj.geometry, FRONT_L_CENTER_X),
              material: mat,
            });
            return;
          }
          if (nName.startsWith('object3002')) {
            frontWheelRParts.push({
              name,
              geometry: bakeStraightWheelGeo(obj.geometry, FRONT_R_CENTER_X),
              material: mat,
            });
            return;
          }
          if (nName.startsWith('object3')) {
            rearWheelParts.push({
              name,
              geometry: bakeStraightWheelGeo(obj.geometry, REAR_WHEEL_CENTER_X),
              material: mat,
            });
            return;
          }

          // Non-wheel meshes: bake world transform into geometry so everything shares uniform GLB coords
          const worldGeo = obj.geometry.clone();
          worldGeo.applyMatrix4(obj.matrixWorld);
          worldGeo.computeBoundingBox();
          worldGeo.computeBoundingSphere();

          const matKind = getMatKind(matName);
          const castShadow =
            matKind !== 'glass' &&
            matKind !== 'lampCover' &&
            matKind !== 'whiteLight' &&
            matKind !== 'redLight' &&
            matKind !== 'yellowLight';

          // Split cab window/roof-liner mesh into opaque liner + transparent cab glass + door windows
          if (nName === cabWindowName) {
            const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
            const index = worldGeo.getIndex();
            const triCount = index ? index.count / 3 : pos.count / 3;
            const getIdx = (k: number) => (index ? index.getX(k) : k);

            const linerTris: number[] = [];
            const glassMainTris: number[] = [];
            const glassLTris: number[] = [];
            const glassRTris: number[] = [];

            for (let t = 0; t < triCount; t++) {
              const i0 = getIdx(t * 3);
              const i1 = getIdx(t * 3 + 1);
              const i2 = getIdx(t * 3 + 2);
              const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
              const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
              const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;

              if (cy > 19.15 && cz < 18.4) {
                linerTris.push(i0, i1, i2);
              } else if (cx > 7.1 && cy > 13.5 && cy < 19.0 && cz > 12.2 && cz < 19.1) {
                glassLTris.push(i0, i1, i2);
              } else if (cx < -6.7 && cy > 13.5 && cy < 19.0 && cz > 12.2 && cz < 19.1) {
                glassRTris.push(i0, i1, i2);
              } else {
                glassMainTris.push(i0, i1, i2);
              }
            }

            if (linerTris.length > 0) {
              mainParts.push({
                name: 'Cab_Roof_Liner',
                geometry: buildSubsetGeometry(worldGeo, linerTris),
                matKind: 'dark',
                origMaterial: null,
                castShadow: true,
              });
            }
            if (glassMainTris.length > 0) {
              mainParts.push({
                name: 'Cab_Glass_Main',
                geometry: buildSubsetGeometry(worldGeo, glassMainTris),
                matKind: 'glass',
                origMaterial: null,
                castShadow: false,
              });
            }
            if (glassLTris.length > 0) {
              const gL = buildSubsetGeometry(worldGeo, glassLTris);
              gL.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
              leftDoorParts.push({
                name: 'Cab_Glass_Door_L',
                geometry: gL,
                matKind: 'glass',
                origMaterial: null,
                castShadow: false,
              });
            }
            if (glassRTris.length > 0) {
              const gR = buildSubsetGeometry(worldGeo, glassRTris);
              gR.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
              rightDoorParts.push({
                name: 'Cab_Glass_Door_R',
                geometry: gR,
                matKind: 'glass',
                origMaterial: null,
                castShadow: false,
              });
            }
            worldGeo.dispose();
            return;
          }

          // Split symmetrical painted door skins, dark trims/handles, and side mirrors
          if (doorFrameMeshNames.has(nName)) {
            const split = splitByTriangleCentroid(worldGeo, isDoorLeft, isDoorRight);
            if (split.main) {
              mainParts.push({
                name,
                geometry: split.main,
                matKind,
                origMaterial: mat,
                castShadow,
              });
            }
            if (split.left) {
              leftDoorParts.push({
                name: `${name}_DoorL`,
                geometry: split.left,
                matKind,
                origMaterial: mat,
                castShadow,
              });
            }
            if (split.right) {
              rightDoorParts.push({
                name: `${name}_DoorR`,
                geometry: split.right,
                matKind,
                origMaterial: mat,
                castShadow,
              });
            }
            worldGeo.dispose();
            return;
          }

          // Mirror single-sided rear taillight & rear blinker meshes symmetrically to -X
          if (nName === tailRedName || nName === tailYellowName) {
            mainParts.push({
              name,
              geometry: worldGeo,
              matKind,
              origMaterial: mat,
              castShadow: false,
            });
            mainParts.push({
              name: `${name}_Mirrored`,
              geometry: mirrorGeometryAcrossBodyCenter(worldGeo),
              matKind,
              origMaterial: mat,
              castShadow: false,
            });
            return;
          }

          mainParts.push({
            name,
            geometry: worldGeo,
            matKind,
            origMaterial: mat,
            castShadow,
          });
        });

        const template: ManGlbTemplate = {
          mainParts,
          leftDoorParts,
          rightDoorParts,
          rearWheelParts,
          frontWheelLParts,
          frontWheelRParts,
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

export function buildManTgxFromGlb(
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const root = new THREE.Group();
  root.name = 'MAN_TGX_GLB';

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelRoot = new THREE.Group();
  modelRoot.name = 'MAN_GLB_Root';
  modelRoot.scale.setScalar(MODEL_SCALE);
  modelRoot.position.set(MODEL_OFFSET_X, MODEL_OFFSET_Y, MODEL_OFFSET_Z);
  tiltGroup.add(modelRoot);

  // Synchronous wheel & door pivots
  const frontPivotL = new THREE.Group();
  frontPivotL.position.copy(FRONT_PIVOT_L_POS);
  const frontWheelL = new THREE.Group();
  frontPivotL.add(frontWheelL);
  modelRoot.add(frontPivotL);

  const frontPivotR = new THREE.Group();
  frontPivotR.position.copy(FRONT_PIVOT_R_POS);
  const frontWheelR = new THREE.Group();
  frontPivotR.add(frontWheelR);
  modelRoot.add(frontPivotR);

  const rearWheelAxle = new THREE.Group();
  rearWheelAxle.position.copy(REAR_AXLE_POS);
  modelRoot.add(rearWheelAxle);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'MAN_LeftDoorPivot';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  modelRoot.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'MAN_RightDoorPivot';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  modelRoot.add(rightDoorPivot);

  const wheels: THREE.Group[] = [frontWheelL, frontWheelR, rearWheelAxle];
  const frontSteerPivots: THREE.Group[] = [frontPivotL, frontPivotR];

  let disposed = false;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const instanceDisposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    instanceDisposables.push(d);
    return d;
  };

  // Per-instance materials
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.24,
      metalness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );

  const glassMat = track(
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

  // Crystal-clear plastic headlight/taillight covers (never dark-tinted like cab glass!)
  const lampCoverMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const darkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1e24,
      roughness: 0.72,
      metalness: 0.15,
    }),
  );

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a2f36,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );

  const gaugeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    }),
  );

  const whiteLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: 0xfff6dc,
      emissiveIntensity: 0.08,
      roughness: 0.12,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const redLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xff1e08,
      emissiveIntensity: 0.08,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const yellowLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xffa200,
      emissiveIntensity: 0.06,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  // Clean procedural cab interior (visible through transparent windshield & open doors)
  const interior = new THREE.Group();
  interior.name = 'MAN_Cab_Interior';
  const addInt = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    interior.add(m);
    return m;
  };
  // Floor pan & rear sleeper bulkhead wall
  addInt(new THREE.BoxGeometry(2.14, 0.08, 1.85), darkMat, 0, 1.66, 1.92);
  addInt(new THREE.BoxGeometry(2.14, 1.55, 0.1), darkMat, 0, 2.44, 1.15);
  // Curved dashboard + glowing instrument cluster
  addInt(new THREE.BoxGeometry(2.08, 0.36, 0.52), darkMat, 0, 2.26, 2.66);
  addInt(new THREE.BoxGeometry(0.46, 0.16, 0.04), gaugeMat, 0.58, 2.34, 2.41, -0.2);
  // Driver steering column & wheel
  addInt(new THREE.CylinderGeometry(0.032, 0.038, 0.42, 10), darkMat, 0.58, 2.34, 2.52, -0.7);
  addInt(new THREE.TorusGeometry(0.21, 0.022, 8, 22), darkMat, 0.58, 2.42, 2.44, -0.62);
  // Air-suspension driver & passenger seats
  for (const sx of [0.58, -0.58]) {
    addInt(new THREE.BoxGeometry(0.28, 0.24, 0.28), darkMat, sx, 1.8, 2.02);
    addInt(new THREE.BoxGeometry(0.5, 0.12, 0.5), seatMat, sx, 1.98, 2.02);
    addInt(new THREE.BoxGeometry(0.48, 0.68, 0.12), seatMat, sx, 2.34, 1.8, -0.1);
    addInt(new THREE.BoxGeometry(0.26, 0.2, 0.1), seatMat, sx, 2.75, 1.77, -0.1);
  }
  tiltGroup.add(interior);

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff5d6, 0, 44, Math.PI / 5, 0.42);
      spot.position.set(side * 0.98, 1.07, 3.02);
      const target = new THREE.Object3D();
      target.position.set(side * 0.85, 0.1, 18.0);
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
    whiteLightMat.color.setHex(headlightsOn ? 0xffffff : 0xdbe4ee);
    whiteLightMat.emissiveIntensity = headlightsOn ? 2.4 : 0.06;
    redLightMat.color.setHex(headlightsOn ? 0xff2b14 : 0x8f1d1d);
    redLightMat.emissiveIntensity = headlightsOn ? 2.2 : 0.05;
    yellowLightMat.color.setHex(blinkOn ? 0xffb703 : headlightsOn ? 0xc27b12 : 0x7c5310);
    yellowLightMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.35 : 0.04;
    gaugeMat.emissiveIntensity = headlightsOn ? 1.4 : 0.35;
    if (headlightSpots) {
      const intensity = headlightsOn ? 4.2 : 0;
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
      case 'lampCover':
        return lampCoverMat;
      case 'whiteLight':
        return whiteLightMat;
      case 'redLight':
        return redLightMat;
      case 'yellowLight':
        return yellowLightMat;
      case 'dark':
        return darkMat;
      default:
        return part.origMaterial ?? darkMat;
    }
  };

  const attachTemplate = (tpl: ManGlbTemplate) => {
    if (disposed) return;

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

    const addWheelPart = (parent: THREE.Object3D, wp: WheelPart) => {
      const mesh = new THREE.Mesh(wp.geometry, wp.material);
      mesh.name = wp.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    };

    for (const wp of tpl.rearWheelParts) addWheelPart(rearWheelAxle, wp);
    for (const wp of tpl.frontWheelLParts) addWheelPart(frontWheelL, wp);
    for (const wp of tpl.frontWheelRParts) addWheelPart(frontWheelR, wp);

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadManTemplate().then(attachTemplate).catch((err) => {
      console.error('Failed to load MAN_TGX_Optimized.glb:', err);
    });
  }

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.549,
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
export function preloadManTgxGlb(): Promise<unknown> {
  return loadManTemplate().catch(() => {});
}
