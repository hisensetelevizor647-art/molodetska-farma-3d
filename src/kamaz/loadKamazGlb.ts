import * as THREE from 'three';
import { createSharedGltfLoader } from '../vehicles/sharedGltfLoader';
import { KAMAZ_DEFAULT_COLORS } from '../game/config';
import type { CargoType } from '../game/types';
import type { NivaMaterials } from '../niva/materials';
import type { AdditionalVehicleRig } from '../vehicles/buildAdditionalVehicles';
import type { KamazRig, KamazWheelAssembly } from './buildKamaz';

const GLB_URL = `${import.meta.env.BASE_URL}models/Kamaz_53215_Optimized.glb`;

// Uniform scale 0.80 + Y+0.20 + Z+0.50 -> 6 wheels flush on y=0 (r=0.484m), front bumper ~+3.89m, cab rear ~+2.02m, rear ~-4.08m
const MODEL_SCALE = 0.80;
const MODEL_OFFSET_Y = 0.20;
const MODEL_OFFSET_Z = 0.50;

const GAME_TRANSFORM = new THREE.Matrix4()
  .makeScale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE)
  .multiply(new THREE.Matrix4().makeTranslation(0, MODEL_OFFSET_Y, MODEL_OFFSET_Z));

// Hinges in grounded game space
const CAB_TILT_HINGE = new THREE.Vector3(0, 1.0, 3.66);
const LEFT_DOOR_HINGE = new THREE.Vector3(1.12, 0, 3.56);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-1.12, 0, 3.56);

type WheelKey = 'fl' | 'fr' | 'ml' | 'mr' | 'rl' | 'rr';
type MatKind = 'paint' | 'glass' | 'headlight' | 'taillight' | 'turn' | 'beacon' | 'orig';

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  matKind: MatKind;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface KamazTemplate {
  chassisParts: MeshPart[];
  cabParts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  wheels: Record<WheelKey, { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
  paintMap: THREE.Texture | null;
}

let cachedTemplate: KamazTemplate | null = null;
let templatePromise: Promise<KamazTemplate> | null = null;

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
    let maxLum = 1;
    for (let i = 0; i < px.length; i += 16) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (lum > maxLum) maxLum = lum;
    }
    const gain = Math.min(2.2, 240 / Math.max(40, maxLum));
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = Math.max(0, Math.min(255, Math.round(lum * gain)));
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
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

const WHEEL_NODE_MAP: Record<string, WheelKey> = {
  group002144: 'fl',
  group001141: 'fr',
  group004152: 'ml',
  group003148: 'mr',
  group006160: 'rl',
  group005156: 'rr',
};

const CAB_NODES = new Set([
  'kabina189',
  'kabina297',
  'obl87',
  'kamaz92',
  'chrom75',
  'chrom1115',
  'defaultpart180',
  'zerper130',
  '2dvorleft93',
  '2dvorleft194',
  '2dvorleft295',
  '2dvorleft396',
  'stekla001173',
  'salon00177',
  'rul108',
  'rul1117',
  'rul2107',
  'fuel122',
  'fuel1123',
  'fuel2124',
  'fuel3125',
  'fuel4126',
  'rpm127',
  'speed128',
  'blanket174',
  'pillow1175',
  'pillow2176',
  'navigator177',
  'phone178',
  'phonebinding179',
  'object01111',
  'svet85',
  'svet1109',
  'svet16167',
  'svet2168',
  'ogni166',
  'ogni1165',
  'katafotr90',
  'katafotl91',
]);

const HEADLIGHT_NODES = new Set([
  '0244',
  '02146',
  '02247',
  '02348',
  'fara157',
  'fara1258',
  'fara2159',
  'svet1109',
]);

const TURN_NODES = new Set([
  'fonari1161',
  'fonari2162',
  'fonari3163',
  'svet16167',
  'svet2168',
  'ogni166',
  'ogni1165',
]);

const BEACON_NODES = new Set(['svet85']);
const TAILLIGHT_NODES = new Set(['leftrearlight137', 'rightrearlight171', '111112222249']);
const PAINT_NODES = new Set(['kabina189', 'kabina297', 'obl87', 'leftdoor88', 'rightdoor86']);

function findAncestorInSet(obj: THREE.Object3D, set: Set<string>): string | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const n = normName(cur.name);
    if (set.has(n)) return n;
    cur = cur.parent;
  }
  return null;
}

function findWheelKey(obj: THREE.Object3D): WheelKey | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const wk = WHEEL_NODE_MAP[normName(cur.name)];
    if (wk) return wk;
    cur = cur.parent;
  }
  return null;
}

function loadKamazTemplate(): Promise<KamazTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
  templatePromise = new Promise<KamazTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const chassisParts: MeshPart[] = [];
          const cabParts: MeshPart[] = [];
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

          let paintMap: THREE.Texture | null = null;
          const tmpMat = new THREE.Matrix4();
          const tmpBox = new THREE.Box3();
          const leftDoorSet = new Set(['leftdoor88']);
          const rightDoorSet = new Set(['rightdoor86']);

          const SKIP_MESH_NAMES = new Set([
            'object60', // crane hydraulic box poking up through dump bed floor
            'object77', // floating red warning triangle
            'object79', // floating red warning triangle
            'object81', // floating red warning triangle
            'object83', // floating red warning triangle
            'object249', // bare mudflap hanger rod
            'object251', // bare mudflap hanger rod
          ]);

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            if (SKIP_MESH_NAMES.has(normName(obj.name))) return;
            const origMat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            const matNorm = normName(origMat?.name);

            if (origMat) {
              origMat.side = THREE.DoubleSide;
              if (origMat instanceof THREE.MeshStandardMaterial) {
                if ((matNorm === 'material115' || matNorm === 'door' || matNorm === 'door001') && !paintMap && origMat.map) {
                  paintMap = makeNeutralGreyscaleTexture(origMat.map);
                }
                origMat.needsUpdate = true;
              }
            }

            tmpMat.multiplyMatrices(GAME_TRANSFORM, obj.matrixWorld);
            const geo = obj.geometry.clone();
            geo.applyMatrix4(tmpMat);
            geo.computeBoundingBox();
            if (!geo.boundingBox) {
              geo.dispose();
              return;
            }
            tmpBox.copy(geo.boundingBox);

            // 1. Wheels
            const wk = findWheelKey(obj);
            if (wk) {
              rawWheels[wk].push({
                name: obj.name,
                geo,
                mat: origMat ?? new THREE.MeshStandardMaterial({ color: 0x333333 }),
              });
              wheelBoxes[wk].union(tmpBox);
              return;
            }

            // Classify material
            const isGlass = matNorm === 'stekla001' || matNorm === 'windows' || matNorm === 'windows001' || matNorm === 'material97' || matNorm === 'material44';
            let matKind: MatKind = 'orig';
            if (isGlass) {
              matKind = 'glass';
            } else if (findAncestorInSet(obj, HEADLIGHT_NODES)) {
              matKind = 'headlight';
            } else if (findAncestorInSet(obj, BEACON_NODES)) {
              matKind = 'beacon';
            } else if (findAncestorInSet(obj, TURN_NODES)) {
              matKind = 'turn';
            } else if (findAncestorInSet(obj, TAILLIGHT_NODES)) {
              matKind = 'taillight';
            } else if (
              findAncestorInSet(obj, PAINT_NODES) &&
              (matNorm === 'material115' || matNorm === 'door' || matNorm === 'door001')
            ) {
              matKind = 'paint';
            }

            const part: MeshPart = {
              name: obj.name,
              geometry: geo,
              matKind,
              origMaterial: origMat,
              castShadow: matKind !== 'glass',
            };

            // 2. Doors (bake relative to door hinge inside cabTiltPivot)
            if (findAncestorInSet(obj, leftDoorSet)) {
              geo.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
              leftDoorParts.push(part);
              return;
            }
            if (findAncestorInSet(obj, rightDoorSet)) {
              geo.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
              rightDoorParts.push(part);
              return;
            }

            // 3. Forward-tilting cab (bake relative to CAB_TILT_HINGE)
            if (findAncestorInSet(obj, CAB_NODES)) {
              geo.translate(-CAB_TILT_HINGE.x, -CAB_TILT_HINGE.y, -CAB_TILT_HINGE.z);
              cabParts.push(part);
              return;
            }

            // 4. Chassis
            chassisParts.push(part);
          });

          const wheelCenters = {} as Record<WheelKey, THREE.Vector3>;
          let maxR = 0;
          for (const wk of ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'] as WheelKey[]) {
            const c = new THREE.Vector3();
            wheelBoxes[wk].getCenter(c);
            const r = (wheelBoxes[wk].max.y - wheelBoxes[wk].min.y) * 0.5;
            if (r > maxR) maxR = r;
            wheelCenters[wk] = c;
          }
          for (const wk of ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'] as WheelKey[]) {
            wheelCenters[wk].y = maxR;
          }

          const wheels = {} as KamazTemplate['wheels'];
          for (const wk of ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'] as WheelKey[]) {
            const wc = wheelCenters[wk];
            wheels[wk] = rawWheels[wk].map((rw) => {
              rw.geo.translate(-wc.x, -wc.y, -wc.z);
              rw.geo.computeBoundingBox();
              rw.geo.computeBoundingSphere();
              return { name: rw.name, geometry: rw.geo, material: rw.mat };
            });
          }

          const tpl: KamazTemplate = {
            chassisParts,
            cabParts,
            leftDoorParts,
            rightDoorParts,
            wheels,
            wheelCenters,
            wheelRadius: maxR,
            paintMap,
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

function createSharedKamazMaterials(
  paintHex: string,
  track: <T extends { dispose: () => void }>(v: T) => T,
) {
  const cabPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.36,
      metalness: 0.16,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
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
  const headBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef4fa,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.1,
      roughness: 0.18,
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
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const roofBeaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xffb703,
      emissiveIntensity: 0.12,
      roughness: 0.2,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const resolve = (part: MeshPart): THREE.Material => {
    switch (part.matKind) {
      case 'paint':
        return cabPaintMat;
      case 'glass':
        return glassMat;
      case 'headlight':
        return headBulbMat;
      case 'taillight':
        return tailRedMat;
      case 'turn':
        return turnMat;
      case 'beacon':
        return roofBeaconMat;
      default:
        return part.origMaterial ?? cabPaintMat;
    }
  };

  return { cabPaintMat, glassMat, headBulbMat, tailRedMat, turnMat, roofBeaconMat, resolve };
}

/**
 * KAMAZ-53215 Dump Truck / Grain Carrier built from the crane-stripped GLB + animated tipping bed.
 */
export function buildKamazFromGlb(
  mats: NivaMaterials,
  opts?: { cabHex?: string; includeHeadlightSpots?: boolean },
): KamazRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  let disposed = false;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const cabHex = opts?.cabHex ?? KAMAZ_DEFAULT_COLORS.cabOrange;
  const sm = createSharedKamazMaterials(cabHex, track);
  const cabInnerMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(cabHex).multiplyScalar(0.8),
      roughness: 0.6,
      metalness: 0.1,
    }),
  );
  const bedPaintMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(cabHex).multiplyScalar(0.94),
      roughness: 0.44,
      metalness: 0.16,
    }),
  );
  const woodExtMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcfb182, roughness: 0.88, metalness: 0.02 }),
  );
  const frameDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.72, metalness: 0.42 }),
  );

  const root = new THREE.Group();
  root.name = 'Kamaz_53215_GLB';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'Kamaz_Chassis';
  tiltGroup.add(chassisGroup);

  const cabTiltPivot = new THREE.Group();
  cabTiltPivot.position.copy(CAB_TILT_HINGE);
  tiltGroup.add(cabTiltPivot);

  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(
    LEFT_DOOR_HINGE.x - CAB_TILT_HINGE.x,
    LEFT_DOOR_HINGE.y - CAB_TILT_HINGE.y,
    LEFT_DOOR_HINGE.z - CAB_TILT_HINGE.z,
  );
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(
    RIGHT_DOOR_HINGE.x - CAB_TILT_HINGE.x,
    RIGHT_DOOR_HINGE.y - CAB_TILT_HINGE.y,
    RIGHT_DOOR_HINGE.z - CAB_TILT_HINGE.z,
  );
  cabTiltPivot.add(doorLeftPivot, doorRightPivot);

  // Build 6 wheel assemblies
  const wheelKeys: WheelKey[] = ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'];
  const wheelMap = {} as Record<WheelKey, KamazWheelAssembly>;
  const wheels: KamazWheelAssembly[] = [];
  for (const wk of wheelKeys) {
    const steerPivot = new THREE.Group();
    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);
    tiltGroup.add(steerPivot);
    const wa: KamazWheelAssembly = {
      steerPivot,
      spinGroup,
      isFront: wk === 'fl' || wk === 'fr',
    };
    wheelMap[wk] = wa;
    wheels.push(wa);
  }

  // Animated Tipping Grain Dump Bed (sits cleanly behind GLB sleeper cab z=+2.02 -> gap 0.22m!)
  const bedLen = 5.68;
  const bedW = 2.24;
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 1.20, -3.76);
  tiltGroup.add(bedPivot);

  const bedLocal = new THREE.Group();
  bedLocal.position.set(0, 0, bedLen * 0.5 - 0.12);
  bedPivot.add(bedLocal);

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Floor subframe & steel floor
  addBox(bedLocal, bedW - 0.12, 0.14, bedLen - 0.12, frameDarkMat, 0, -0.02, 0);
  addBox(bedLocal, bedW, 0.12, bedLen, bedPaintMat, 0, 0.08, 0);
  // Front bulkhead (narrowed to sit cleanly between side walls with zero Z-fighting) + headboard guard
  addBox(bedLocal, bedW - 0.10, 1.14, 0.10, bedPaintMat, 0, 0.68, bedLen * 0.5 - 0.05);
  addBox(bedLocal, bedW, 0.24, 0.08, woodExtMat, 0, 1.36, bedLen * 0.5 - 0.05);

  // Ribbed metal side walls + wooden extension top boards (butt cleanly behind headboard)
  for (const side of [-1, 1]) {
    addBox(bedLocal, 0.09, 1.0, bedLen, bedPaintMat, side * (bedW * 0.5 - 0.045), 0.62, 0);
    for (let r = -2; r <= 2; r++) {
      addBox(bedLocal, 0.11, 1.02, 0.12, bedPaintMat, side * (bedW * 0.5 - 0.01), 0.62, r * 1.06);
    }
    addBox(bedLocal, 0.075, 0.22, bedLen - 0.09, woodExtMat, side * (bedW * 0.5 - 0.045), 1.22, -0.045);
  }

  // Solid dark-steel rear bumper crossbeam + frame brackets anchoring rear taillights & mudflaps
  addBox(tiltGroup, 2.08, 0.14, 0.14, frameDarkMat, 0, 0.88, -4.15);
  for (const side of [-1, 1]) {
    addBox(tiltGroup, 0.12, 0.14, 0.36, frameDarkMat, side * 0.42, 0.88, -4.02);
  }

  // Swinging rear tailgate
  const tailgatePivot = new THREE.Group();
  tailgatePivot.position.set(0, 1.30, -bedLen * 0.5 + 0.05);
  bedLocal.add(tailgatePivot);
  addBox(tailgatePivot, bedW - 0.12, 1.12, 0.08, bedPaintMat, 0, -0.57, 0);
  addBox(tailgatePivot, bedW - 0.14, 0.20, 0.06, woodExtMat, 0, 0.06, 0);

  // Dynamic cargo meshes
  const cargoGrainMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(bedW - 0.22, 0.68, bedLen - 0.24)),
    mats.grainGold,
  );
  cargoGrainMesh.position.set(0, 0.48, 0);
  cargoGrainMesh.visible = false;
  bedLocal.add(cargoGrainMesh);

  const cargoHayGroup = new THREE.Group();
  cargoHayGroup.visible = false;
  const hayMat = track(new THREE.MeshStandardMaterial({ color: 0xd9ad3c, roughness: 0.94 }));
  const baleGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 0.88, 14));
  baleGeo.rotateZ(Math.PI / 2);
  for (const [bx, by, bz] of [
    [-0.5, 0.58, 1.6],
    [0.5, 0.58, 1.6],
    [-0.5, 0.58, 0.0],
    [0.5, 0.58, 0.0],
    [-0.5, 0.58, -1.6],
    [0.5, 0.58, -1.6],
  ]) {
    const bale = new THREE.Mesh(baleGeo, hayMat);
    bale.position.set(bx, by, bz);
    bale.castShadow = true;
    cargoHayGroup.add(bale);
  }
  bedLocal.add(cargoHayGroup);

  const cargoSunflowerGroup = new THREE.Group();
  cargoSunflowerGroup.visible = false;
  const sfMat = track(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.92 }));
  const sfMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(bedW - 0.22, 0.70, bedLen - 0.24)),
    sfMat,
  );
  sfMesh.position.set(0, 0.49, 0);
  cargoSunflowerGroup.add(sfMesh);
  bedLocal.add(cargoSunflowerGroup);

  // Solid dark-steel rear bumper crossbeam + frame brackets anchoring rear taillights & mudflaps
  const trRearBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.08, 0.14, 0.14)),
    track(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.62, metalness: 0.55 })),
  );
  trRearBeam.position.set(0, 0.88, -4.15);
  trRearBeam.castShadow = true;
  trRearBeam.receiveShadow = true;
  tiltGroup.add(trRearBeam);
  for (const side of [-1, 1]) {
    const brk = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.12, 0.14, 0.36)),
      trRearBeam.material,
    );
    brk.position.set(side * 0.42, 0.88, -4.02);
    brk.castShadow = true;
    brk.receiveShadow = true;
    tiltGroup.add(brk);
  }

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff1d6, 0, 44, Math.PI / 5, 0.45, 1.2);
      spot.position.set(side * 0.72, 0.84, 3.92);
      const target = new THREE.Object3D();
      target.position.set(side * 0.62, 0.1, 16.0);
      tiltGroup.add(spot, target);
      spot.target = target;
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    return headlightSpots;
  };
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  const setCargo = (cargo: CargoType) => {
    cargoGrainMesh.visible = cargo === 'grain';
    cargoHayGroup.visible = cargo === 'hay';
    cargoSunflowerGroup.visible = cargo === 'sunflower';
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    lastHeadlightsOn = headlightsOn;
    lastBlinkOn = blinkOn;
    sm.headBulbMat.color.setHex(headlightsOn ? 0xffffff : 0xdce5ee);
    sm.headBulbMat.emissiveIntensity = headlightsOn ? 3.2 : 0.1;
    sm.tailRedMat.color.setHex(headlightsOn ? 0xff2b14 : 0x8f1d1d);
    sm.tailRedMat.emissiveIntensity = headlightsOn ? 2.6 : 0.08;
    sm.turnMat.color.setHex(blinkOn ? 0xffb703 : headlightsOn ? 0xc27b12 : 0x7c5310);
    sm.turnMat.emissiveIntensity = blinkOn ? 3.0 : headlightsOn ? 0.35 : 0.06;
    sm.roofBeaconMat.emissiveIntensity = blinkOn || headlightsOn ? 2.2 : 0.12;
    if (headlightSpots) {
      const intensity = headlightsOn ? 4.2 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  const attachTemplate = (tpl: KamazTemplate) => {
    if (disposed) return;
    if (tpl.paintMap) {
      sm.cabPaintMat.map = tpl.paintMap;
      sm.cabPaintMat.needsUpdate = true;
    }

    const addPart = (parent: THREE.Object3D, part: MeshPart) => {
      const m = new THREE.Mesh(part.geometry, sm.resolve(part));
      m.name = part.name;
      m.castShadow = part.castShadow;
      m.receiveShadow = true;
      parent.add(m);
    };

    for (const p of tpl.chassisParts) addPart(chassisGroup, p);
    for (const p of tpl.cabParts) addPart(cabTiltPivot, p);
    for (const p of tpl.leftDoorParts) addPart(doorLeftPivot, p);
    for (const p of tpl.rightDoorParts) addPart(doorRightPivot, p);

    for (const wk of wheelKeys) {
      const wa = wheelMap[wk];
      wa.steerPivot.position.copy(tpl.wheelCenters[wk]);
      for (const wp of tpl.wheels[wk]) {
        const wm = new THREE.Mesh(wp.geometry, wp.material);
        wm.name = wp.name;
        wm.castShadow = true;
        wm.receiveShadow = true;
        wa.spinGroup.add(wm);
      }
    }

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadKamazTemplate()
      .then(attachTemplate)
      .catch((err) => console.error('Failed to load Kamaz_53215_Optimized.glb:', err));
  }

  return {
    root,
    tiltGroup,
    cabTiltPivot,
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
    cabPaintMat: sm.cabPaintMat,
    cabInnerMat,
    bedPaintMat,
    setCargo,
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * KAMAZ-5410 6x4 Semi-Tractor built from the EXACT same cached GLB template + steel fifth-wheel saddle.
 */
export function buildKamazTractorFromGlb(
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  let disposed = false;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const sm = createSharedKamazMaterials(paintHex, track);
  const root = new THREE.Group();
  root.name = 'Vehicle_kamaz_tractor';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const chassisGroup = new THREE.Group();
  tiltGroup.add(chassisGroup);

  const cabGroup = new THREE.Group();
  cabGroup.position.copy(CAB_TILT_HINGE);
  tiltGroup.add(cabGroup);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(
    LEFT_DOOR_HINGE.x - CAB_TILT_HINGE.x,
    LEFT_DOOR_HINGE.y - CAB_TILT_HINGE.y,
    LEFT_DOOR_HINGE.z - CAB_TILT_HINGE.z,
  );
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(
    RIGHT_DOOR_HINGE.x - CAB_TILT_HINGE.x,
    RIGHT_DOOR_HINGE.y - CAB_TILT_HINGE.y,
    RIGHT_DOOR_HINGE.z - CAB_TILT_HINGE.z,
  );
  cabGroup.add(leftDoorPivot, rightDoorPivot);

  // Heavy steel fifth-wheel saddle ("Сідло") & catwalk over rear tandem bogie at z=-1.96
  const saddleMat = track(
    new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.58, metalness: 0.65 }),
  );
  const catwalkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.72, metalness: 0.55 }),
  );
  const catwalk = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.08, 1.45)), catwalkMat);
  catwalk.position.set(0, 1.12, 0.65);
  catwalk.castShadow = true;
  catwalk.receiveShadow = true;
  tiltGroup.add(catwalk);

  const saddleBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.14, 1.38)), saddleMat);
  saddleBase.position.set(0, 1.12, -1.96);
  saddleBase.castShadow = true;
  tiltGroup.add(saddleBase);

  const saddlePlate = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.54, 0.58, 0.12, 20)),
    saddleMat,
  );
  saddlePlate.position.set(0, 1.24, -1.96);
  saddlePlate.castShadow = true;
  tiltGroup.add(saddlePlate);

  // Rear tandem-axle steel mudguards, exhaust stack, air-line tower, receiver tanks, spare tire & rear bumper
  const rubberMat = track(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.90 }));
  for (const side of [-1, 1] as const) {
    const mg = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.06, 2.40)), saddleMat);
    mg.position.set(side * 1.02, 1.16, -1.96);
    mg.castShadow = true;
    tiltGroup.add(mg);
    const flap = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.42, 0.04)), rubberMat);
    flap.position.set(side * 1.02, 0.94, -3.16);
    tiltGroup.add(flap);
  }
  const exhaustStack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 1.65, 10)), rubberMat);
  exhaustStack.position.set(-0.88, 1.92, 1.22);
  exhaustStack.castShadow = true;
  tiltGroup.add(exhaustStack);

  const airTower = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.92, 0.18)), saddleMat);
  airTower.position.set(0.32, 1.62, 1.22);
  tiltGroup.add(airTower);

  for (const tz of [0.65, 0.32]) {
    const tank = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.14, 0.14, 0.92, 12)).rotateZ(Math.PI / 2),
      saddleMat,
    );
    tank.position.set(0, 0.96, tz);
    tiltGroup.add(tank);
  }
  const spareTire = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.44, 0.44, 0.28, 16)).rotateZ(Math.PI / 2),
    rubberMat,
  );
  spareTire.position.set(0.48, 1.52, 0.92);
  spareTire.castShadow = true;
  tiltGroup.add(spareTire);

  const rearBumper = new THREE.Mesh(track(new THREE.BoxGeometry(2.16, 0.14, 0.12)), saddleMat);
  rearBumper.position.set(0, 0.86, -3.22);
  rearBumper.castShadow = true;
  tiltGroup.add(rearBumper);

  // Wheels: frontSteerPivots for FL & FR; spin groups for all 6
  const frontPivotL = new THREE.Group();
  const frontPivotR = new THREE.Group();
  const wheelFL = new THREE.Group();
  const wheelFR = new THREE.Group();
  const wheelML = new THREE.Group();
  const wheelMR = new THREE.Group();
  const wheelRL = new THREE.Group();
  const wheelRR = new THREE.Group();
  frontPivotL.add(wheelFL);
  frontPivotR.add(wheelFR);
  tiltGroup.add(frontPivotL, frontPivotR, wheelML, wheelMR, wheelRL, wheelRR);

  const wheelGroups: Record<WheelKey, THREE.Group> = {
    fl: wheelFL,
    fr: wheelFR,
    ml: wheelML,
    mr: wheelMR,
    rl: wheelRL,
    rr: wheelRR,
  };
  const wheels: THREE.Group[] = [wheelFL, wheelFR, wheelML, wheelMR, wheelRL, wheelRR];
  const frontSteerPivots: THREE.Group[] = [frontPivotL, frontPivotR];

  // Solid dark-steel rear bumper crossbeam + frame brackets anchoring rear taillights & mudflaps
  const trRearBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.08, 0.14, 0.14)),
    track(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.62, metalness: 0.55 })),
  );
  trRearBeam.position.set(0, 0.88, -4.15);
  trRearBeam.castShadow = true;
  trRearBeam.receiveShadow = true;
  tiltGroup.add(trRearBeam);
  for (const side of [-1, 1]) {
    const brk = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.12, 0.14, 0.36)),
      trRearBeam.material,
    );
    brk.position.set(side * 0.42, 0.88, -4.02);
    brk.castShadow = true;
    brk.receiveShadow = true;
    tiltGroup.add(brk);
  }

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff1d6, 0, 44, Math.PI / 5, 0.45, 1.2);
      spot.position.set(side * 0.72, 0.84, 3.92);
      const target = new THREE.Object3D();
      target.position.set(side * 0.62, 0.1, 16.0);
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
    sm.headBulbMat.color.setHex(headlightsOn ? 0xffffff : 0xdce5ee);
    sm.headBulbMat.emissiveIntensity = headlightsOn ? 3.2 : 0.1;
    sm.tailRedMat.color.setHex(headlightsOn ? 0xff2b14 : 0x8f1d1d);
    sm.tailRedMat.emissiveIntensity = headlightsOn ? 2.6 : 0.08;
    sm.turnMat.color.setHex(blinkOn ? 0xffb703 : headlightsOn ? 0xc27b12 : 0x7c5310);
    sm.turnMat.emissiveIntensity = blinkOn ? 3.0 : headlightsOn ? 0.35 : 0.06;
    sm.roofBeaconMat.emissiveIntensity = blinkOn || headlightsOn ? 2.2 : 0.12;
    if (headlightSpots) {
      const intensity = headlightsOn ? 4.2 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  const attachTemplate = (tpl: KamazTemplate) => {
    if (disposed) return;
    if (tpl.paintMap) {
      sm.cabPaintMat.map = tpl.paintMap;
      sm.cabPaintMat.needsUpdate = true;
    }

    const addPart = (parent: THREE.Object3D, part: MeshPart) => {
      const m = new THREE.Mesh(part.geometry, sm.resolve(part));
      m.name = part.name;
      m.castShadow = part.castShadow;
      m.receiveShadow = true;
      parent.add(m);
    };

    for (const p of tpl.chassisParts) addPart(chassisGroup, p);
    for (const p of tpl.cabParts) addPart(cabGroup, p);
    for (const p of tpl.leftDoorParts) addPart(leftDoorPivot, p);
    for (const p of tpl.rightDoorParts) addPart(rightDoorPivot, p);

    frontPivotL.position.copy(tpl.wheelCenters.fl);
    frontPivotR.position.copy(tpl.wheelCenters.fr);
    wheelFL.position.set(0, 0, 0);
    wheelFR.position.set(0, 0, 0);
    wheelML.position.copy(tpl.wheelCenters.ml);
    wheelMR.position.copy(tpl.wheelCenters.mr);
    wheelRL.position.copy(tpl.wheelCenters.rl);
    wheelRR.position.copy(tpl.wheelCenters.rr);

    for (const wk of ['fl', 'fr', 'ml', 'mr', 'rl', 'rr'] as WheelKey[]) {
      const parent = wheelGroups[wk];
      for (const wp of tpl.wheels[wk]) {
        const wm = new THREE.Mesh(wp.geometry, wp.material);
        wm.name = wp.name;
        wm.castShadow = true;
        wm.receiveShadow = true;
        parent.add(wm);
      }
    }

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadKamazTemplate()
      .then(attachTemplate)
      .catch((err) => console.error('Failed to load Kamaz_53215_Optimized.glb:', err));
  }

  return {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.484,
    paintMaterial: sm.cabPaintMat,
    glassMat: sm.glassMat,
    headlightSpots,
    ensureHeadlightSpots,
    setLightingState,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadKamazGlb(): Promise<unknown> {
  return loadKamazTemplate().catch(() => {});
}
