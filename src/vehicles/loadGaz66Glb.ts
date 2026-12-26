import * as THREE from 'three';
import { createSharedGltfLoader } from './sharedGltfLoader';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/Gaz_66_Optimized.glb`;

// Uniform scale 0.28 + rotateY(+PI/2) + translate(-1.625, +1.16, -3.11):
// GLB -X (front) -> +Z (forward), GLB +Z (left) -> +X (left),
// length 5.80m, width 2.35m, height 2.48m, 4 tires flush on y=0 (r=0.54m).
const GAME_TRANSFORM = new THREE.Matrix4()
  .makeScale(0.28, 0.28, 0.28)
  .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))
  .multiply(new THREE.Matrix4().makeTranslation(-1.625, 1.16, -3.11));

const LEFT_DOOR_HINGE = new THREE.Vector3(1.02, 0, 2.40);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-1.02, 0, 2.40);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';

const WHEEL_NODE_MAP: Record<string, WheelKey> = {
  object21: 'fl',
  object23: 'fr',
  object19: 'rl',
  object17: 'rr',
};

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface Gaz66Template {
  chassisParts: MeshPart[];
  cabParts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  glassParts: MeshPart[];
  tentFullParts: MeshPart[];
  openBedParts: MeshPart[];
  wheels: Record<WheelKey, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
  paintGreyMap: THREE.Texture | null;
}

let cachedTemplate: Gaz66Template | null = null;
let templatePromise: Promise<Gaz66Template> | null = null;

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
    let maxLum = 0;
    for (let i = 0; i < px.length; i += 16) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (lum > maxLum) maxLum = lum;
    }
    if (maxLum < 20) return null;
    const gain = Math.min(2.4, 238 / Math.max(40, maxLum));
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = Math.max(115, Math.min(255, Math.round(lum * gain)));
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
      px[i + 3] = 255;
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

function buildSubsetGeometry(
  src: THREE.BufferGeometry,
  triIndices: number[],
): THREE.BufferGeometry | null {
  if (triIndices.length === 0) return null;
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
  }
}

function loadGaz66Template(): Promise<Gaz66Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
  templatePromise = new Promise<Gaz66Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const tmpMat = new THREE.Matrix4();
          const chassisParts: MeshPart[] = [];
          const cabParts: MeshPart[] = [];
          const leftDoorParts: MeshPart[] = [];
          const rightDoorParts: MeshPart[] = [];
          const glassParts: MeshPart[] = [];
          const tentFullParts: MeshPart[] = [];
          const openBedParts: MeshPart[] = [];
          const rawWheels: Record<WheelKey, { geo: THREE.BufferGeometry; mat: THREE.Material }[]> = {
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

          let paintGreyMap: THREE.Texture | null = null;

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const nameNorm = normName(obj.name);
            const origMat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            const matNorm = normName(origMat?.name);

            if (origMat) {
              origMat.side = THREE.DoubleSide;
              if (origMat instanceof THREE.MeshStandardMaterial) {
                if (matNorm === '1mtl') {
                  // Fix GLB alpha-BLEND sorting on opaque GAZ-66 panels
                  origMat.transparent = false;
                  origMat.alphaTest = 0.35;
                  origMat.depthWrite = true;
                  if (!paintGreyMap && origMat.map) {
                    paintGreyMap = makeNeutralGreyscaleTexture(origMat.map);
                  }
                  origMat.needsUpdate = true;
                }
              }
            }

            tmpMat.multiplyMatrices(GAME_TRANSFORM, obj.matrixWorld);
            const worldGeo = obj.geometry.clone();
            worldGeo.applyMatrix4(tmpMat);
            if (tmpMat.determinant() < 0) flipTriangleWinding(worldGeo);
            worldGeo.computeBoundingBox();

            // 1. Wheels
            const wk = WHEEL_NODE_MAP[nameNorm];
            if (wk && worldGeo.boundingBox) {
              wheelBoxes[wk].union(worldGeo.boundingBox);
              rawWheels[wk].push({
                geo: worldGeo,
                mat: origMat ?? new THREE.MeshStandardMaterial({ color: 0x26292e }),
              });
              return;
            }

            // 2. Windshield glass (Object_5 / 2Mtl)
            if (nameNorm === 'object5' || matNorm === '2mtl') {
              glassParts.push({
                name: obj.name,
                geometry: worldGeo,
                origMaterial: origMat,
                castShadow: false,
              });
              return;
            }

            // 3. Cab + opening left/right doors (Object_27)
            if (nameNorm === 'object27') {
              const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
              const idx = worldGeo.getIndex();
              const triCount = idx ? idx.count / 3 : pos.count / 3;
              const getIdx = (k: number) => (idx ? idx.getX(k) : k);
              const bTris: number[] = [];
              const lTris: number[] = [];
              const rTris: number[] = [];
              const inDoor = (vi: number, sign: 1 | -1) => {
                const vx = pos.getX(vi);
                const vy = pos.getY(vi);
                const vz = pos.getZ(vi);
                return (
                  (sign > 0 ? vx > 0.85 : vx < -0.85) &&
                  vy > 0.95 &&
                  vy < 2.28 &&
                  vz > 1.15 &&
                  vz < 2.40
                );
              };
              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                if (inDoor(i0, 1) && inDoor(i1, 1) && inDoor(i2, 1)) lTris.push(i0, i1, i2);
                else if (inDoor(i0, -1) && inDoor(i1, -1) && inDoor(i2, -1)) rTris.push(i0, i1, i2);
                else bTris.push(i0, i1, i2);
              }

              const cabGeo = buildSubsetGeometry(worldGeo, bTris);
              if (cabGeo) {
                cabParts.push({
                  name: 'Gaz66_Cab',
                  geometry: cabGeo,
                  origMaterial: origMat,
                  castShadow: true,
                });
              }
              const lGeo = buildSubsetGeometry(worldGeo, lTris);
              if (lGeo) {
                lGeo.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
                lGeo.computeBoundingBox();
                lGeo.computeBoundingSphere();
                leftDoorParts.push({
                  name: 'Gaz66_LeftDoor',
                  geometry: lGeo,
                  origMaterial: origMat,
                  castShadow: true,
                });
              }
              const rGeo = buildSubsetGeometry(worldGeo, rTris);
              if (rGeo) {
                rGeo.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
                rGeo.computeBoundingBox();
                rGeo.computeBoundingSphere();
                rightDoorParts.push({
                  name: 'Gaz66_RightDoor',
                  geometry: rGeo,
                  origMaterial: origMat,
                  castShadow: true,
                });
              }
              worldGeo.dispose();
              return;
            }

            // 4. Cargo bed + tent (Object_25) -> full for 'tent', lower bed walls only for 'open', omitted for 'kung'
            if (nameNorm === 'object25') {
              tentFullParts.push({
                name: 'Gaz66_TentBed',
                geometry: worldGeo,
                origMaterial: origMat,
                castShadow: true,
              });
              const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
              const idx = worldGeo.getIndex();
              const triCount = idx ? idx.count / 3 : pos.count / 3;
              const getIdx = (k: number) => (idx ? idx.getX(k) : k);
              const lowTris: number[] = [];
              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
                if (cy <= 1.65) lowTris.push(i0, i1, i2);
              }
              const openGeo = buildSubsetGeometry(worldGeo, lowTris);
              if (openGeo) {
                openBedParts.push({
                  name: 'Gaz66_OpenBed',
                  geometry: openGeo,
                  origMaterial: origMat,
                  castShadow: true,
                });
              }
              return;
            }

            // 5. Static chassis/bumpers/axles/frame
            chassisParts.push({
              name: obj.name,
              geometry: worldGeo,
              origMaterial: origMat,
              castShadow: true,
            });
          });

          const wheelCenters: Record<WheelKey, THREE.Vector3> = {
            fl: new THREE.Vector3(0.79, 0.54, 1.86),
            fr: new THREE.Vector3(-0.86, 0.54, 1.83),
            rl: new THREE.Vector3(0.86, 0.54, -1.52),
            rr: new THREE.Vector3(-0.79, 0.54, -1.55),
          };
          let wheelRadius = 0.54;
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const box = wheelBoxes[wk];
            if (!box.isEmpty()) {
              box.getCenter(wheelCenters[wk]);
              const r = (box.max.y - box.min.y) * 0.5;
              if (r > wheelRadius * 0.8) wheelRadius = r;
            }
          }
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            wheelCenters[wk].y = wheelRadius;
          }

          const wheels = {} as Gaz66Template['wheels'];
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const wc = wheelCenters[wk];
            wheels[wk] = rawWheels[wk].map((rw) => {
              rw.geo.translate(-wc.x, -wc.y, -wc.z);
              rw.geo.computeBoundingBox();
              rw.geo.computeBoundingSphere();
              return { geometry: rw.geo, material: rw.mat };
            });
          }

          const tpl: Gaz66Template = {
            chassisParts,
            cabParts,
            leftDoorParts,
            rightDoorParts,
            glassParts,
            tentFullParts,
            openBedParts,
            wheels,
            wheelCenters,
            wheelRadius,
            paintGreyMap,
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

export function buildGaz66FromGlb(
  variant: 'tent' | 'kung' | 'open',
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const root = new THREE.Group();
  root.name = `Vehicle_gaz_66_${variant}`;

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelHolder = new THREE.Group();
  tiltGroup.add(modelHolder);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'Gaz66_LeftDoorPivot';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'Gaz66_RightDoorPivot';
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  tiltGroup.add(rightDoorPivot);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    disposables.push(v);
    return v;
  };

  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.56,
      metalness: 0.08,
      clearcoat: 0.16,
      clearcoatRoughness: 0.34,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      side: THREE.DoubleSide,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ec5d8),
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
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
  const woodBedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7c5a38,
      roughness: 0.88,
    }),
  );

  // Flush emissive lights (DoubleSide + toneMapped: false)
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8fc,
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

  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Front headlights, front amber blinkers & rear taillight/turn clusters
  for (const side of [-1, 1] as const) {
    add(tiltGroup, new THREE.CircleGeometry(0.095, 18), headLensMat, side > 0 ? 0.72 : -0.82, 1.13, 2.675);
    add(tiltGroup, new THREE.CircleGeometry(0.045, 12), amberMat, side > 0 ? 0.74 : -0.84, 1.36, 2.668);
    add(tiltGroup, new THREE.BoxGeometry(0.28, 0.11, 0.06), matteBlack, side * 0.82, 1.02, -2.89);
    add(tiltGroup, new THREE.BoxGeometry(0.14, 0.075, 0.02), tailRedMat, side * 0.78, 1.02, -2.92);
    add(tiltGroup, new THREE.BoxGeometry(0.09, 0.075, 0.02), amberMat, side * 0.90, 1.02, -2.92);
  }

  // Variant-specific superstructures
  if (variant === 'open') {
    // Clean, solid, non-overlapping GAZ-66 flatbed cargo box (zero GLB tent/budka remnants)
    const bedW = 2.22;
    const bedLen = 3.46;
    const bedZ = -1.15;
    const bedH = 0.64;
    const floorTopY = 1.20;

    // Subframe longitudinal beams
    for (const side of [-1, 1] as const) {
      add(tiltGroup, new THREE.BoxGeometry(0.10, 0.12, 3.36), darkMetal, side * 0.52, 1.04, bedZ);
    }
    // Wooden plank floor (y ∈ [1.10, 1.20], inset to avoid floor/wall z-fighting)
    add(tiltGroup, new THREE.BoxGeometry(bedW - 0.04, 0.10, bedLen - 0.04), woodBedMat, 0, floorTopY - 0.05, bedZ);
    // Left & right side boards (start cleanly at y = 1.20)
    for (const side of [-1, 1] as const) {
      add(tiltGroup, new THREE.BoxGeometry(0.08, bedH, bedLen), paintMaterial, side * (bedW * 0.5 - 0.04), floorTopY + bedH * 0.5, bedZ);
      // 4 vertical steel ribs strictly outside side boards
      for (const rz of [0.22, -0.68, -1.58, -2.48]) {
        add(tiltGroup, new THREE.BoxGeometry(0.036, bedH - 0.02, 0.06), darkMetal, side * (bedW * 0.5 + 0.018), floorTopY + bedH * 0.5, rz);
      }
    }
    // Front headboard (slightly taller with cab-protection top bar)
    add(tiltGroup, new THREE.BoxGeometry(bedW - 0.165, bedH + 0.10, 0.09), paintMaterial, 0, floorTopY + (bedH + 0.10) * 0.5, bedZ + bedLen * 0.5 - 0.045);
    add(tiltGroup, new THREE.BoxGeometry(bedW - 0.18, 0.04, 0.04), darkMetal, 0, floorTopY + bedH + 0.14, bedZ + bedLen * 0.5 - 0.045);
    // Rear tailgate + corner latch brackets
    add(tiltGroup, new THREE.BoxGeometry(bedW - 0.165, bedH, 0.09), paintMaterial, 0, floorTopY + bedH * 0.5, bedZ - bedLen * 0.5 + 0.045);
    for (const side of [-1, 1] as const) {
      add(tiltGroup, new THREE.BoxGeometry(0.06, 0.22, 0.04), darkMetal, side * 0.98, floorTopY + bedH * 0.5, bedZ - bedLen * 0.5 - 0.02);
    }
  } else if (variant === 'kung') {
    // Insulated rounded-roof steel КУНГ box van
    add(tiltGroup, new THREE.BoxGeometry(2.24, 1.54, 3.46), paintMaterial, 0, 1.88, -1.16);
    add(tiltGroup, new THREE.BoxGeometry(1.98, 0.20, 3.40), paintMaterial, 0, 2.74, -1.16);
    add(tiltGroup, new THREE.CylinderGeometry(0.20, 0.22, 0.22, 12), darkMetal, 0, 2.92, -0.52);
    for (const side of [-1, 1] as const) {
      for (const wz of [-0.12, -1.16, -2.20]) {
        add(tiltGroup, new THREE.BoxGeometry(0.05, 0.46, 0.62), matteBlack, side * 1.12, 2.12, wz);
        const w = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.36, 0.52)), glassMat);
        w.position.set(side * 1.13, 2.12, wz);
        tiltGroup.add(w);
      }
    }
    add(tiltGroup, new THREE.BoxGeometry(1.10, 1.36, 0.06), matteBlack, 0, 1.86, -2.90);
    for (const side of [-1, 1] as const) {
      const dw = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.36, 0.07)), glassMat);
      dw.position.set(side * 0.26, 2.12, -2.91);
      tiltGroup.add(dw);
    }
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 48, Math.PI / 5.2, 0.52, 1.35);
      spot.position.set(side * 0.78, 1.14, 2.74);
      const target = new THREE.Object3D();
      target.position.set(side * 0.80, 0.1, 18.0);
      tiltGroup.add(spot, target);
      spot.target = target;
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
      const intensity = headlightsOn ? 5.8 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  let disposed = false;

  const attachTemplate = (tpl: Gaz66Template) => {
    if (disposed) return;
    if (rigRef) rigRef.wheelRadius = tpl.wheelRadius;

    if (tpl.paintGreyMap) {
      paintMaterial.map = tpl.paintGreyMap;
      paintMaterial.needsUpdate = true;
    }

    for (const p of tpl.chassisParts) {
      const m = new THREE.Mesh(p.geometry, p.origMaterial ?? darkMetal);
      m.name = p.name;
      m.castShadow = p.castShadow;
      m.receiveShadow = true;
      modelHolder.add(m);
    }
    for (const p of tpl.cabParts) {
      const m = new THREE.Mesh(p.geometry, paintMaterial);
      m.name = p.name;
      m.castShadow = true;
      m.receiveShadow = true;
      modelHolder.add(m);
    }
    for (const p of tpl.leftDoorParts) {
      const m = new THREE.Mesh(p.geometry, paintMaterial);
      m.name = p.name;
      m.castShadow = true;
      m.receiveShadow = true;
      leftDoorPivot.add(m);
    }
    for (const p of tpl.rightDoorParts) {
      const m = new THREE.Mesh(p.geometry, paintMaterial);
      m.name = p.name;
      m.castShadow = true;
      m.receiveShadow = true;
      rightDoorPivot.add(m);
    }
    for (const p of tpl.glassParts) {
      const m = new THREE.Mesh(p.geometry, glassMat);
      m.name = p.name;
      m.castShadow = false;
      m.receiveShadow = false;
      modelHolder.add(m);
    }
    if (variant === 'tent') {
      for (const p of tpl.tentFullParts) {
        const m = new THREE.Mesh(p.geometry, p.origMaterial ?? darkMetal);
        m.name = p.name;
        m.castShadow = true;
        m.receiveShadow = true;
        modelHolder.add(m);
      }
    }

    for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
      const wc = tpl.wheelCenters[wk];
      const pivot = new THREE.Group();
      pivot.position.copy(wc);
      const wheelGroup = new THREE.Group();
      for (const wp of tpl.wheels[wk]) {
        const m = new THREE.Mesh(wp.geometry, wp.material);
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
    void loadGaz66Template()
      .then(attachTemplate)
      .catch((err) => {
        console.error(`[loadGaz66Glb] Failed to load ${GLB_URL}:`, err);
      });
  }

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.54,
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
  rigRef = rig;
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadGaz66Glb(): Promise<unknown> {
  return loadGaz66Template().catch(() => {});
}
