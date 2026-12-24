import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/MTZ_1221_Optimized.glb`;

// Uniform scale 0.88 + Y+0.24: already +Z forward, +X left.
// Rear tires r=0.85m flush on y=0, front tires r=0.605m flush on y=0, wheelbase=2.51m.
const GAME_TRANSFORM = new THREE.Matrix4()
  .makeScale(0.88, 0.88, 0.88)
  .multiply(new THREE.Matrix4().makeTranslation(0, 0.24, 0));

// Rear-hinged Belarus MTZ-1221 cab doors (matches FarmSceneManager doorSwing = +0.8)
const LEFT_DOOR_HINGE = new THREE.Vector3(0.62, 0, -0.82);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.62, 0, -0.82);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  isPaint: boolean;
  isRoofWhite?: boolean;
  isCabBlack?: boolean;
  isGlass: boolean;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface Mtz1221Template {
  bodyParts: MeshPart[];
  leftDoorParts: MeshPart[];
  rightDoorParts: MeshPart[];
  wheels: Record<WheelKey, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
  paintGreyMap: THREE.Texture | null;
}

let cachedTemplate: Mtz1221Template | null = null;
let templatePromise: Promise<Mtz1221Template> | null = null;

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
    const gain = Math.min(2.4, 238 / Math.max(40, maxLum));
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      // Boost mid-tone painted body panels so light-blue (#38a8f0) reads bright & vivid
      // while keeping deep black chassis/engine/exhaust dark
      let v: number;
      if (lum < 38) {
        v = Math.round(lum * 1.4);
      } else {
        const t = Math.min(1, (lum - 38) / Math.max(40, maxLum - 38));
        v = Math.round(185 + t * 65);
      }
      v = Math.max(0, Math.min(255, v));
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

function loadMtz1221Template(): Promise<Mtz1221Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<Mtz1221Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const tmpMat = new THREE.Matrix4();
          const bodyParts: MeshPart[] = [];
          const leftDoorParts: MeshPart[] = [];
          const rightDoorParts: MeshPart[] = [];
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
                if (matNorm === 'mtz9202' && !paintGreyMap && origMat.map) {
                  paintGreyMap = makeNeutralGreyscaleTexture(origMat.map);
                }
                origMat.needsUpdate = true;
              }
            }

            tmpMat.multiplyMatrices(GAME_TRANSFORM, obj.matrixWorld);
            const worldGeo = obj.geometry.clone();
            worldGeo.applyMatrix4(tmpMat);
            if (tmpMat.determinant() < 0) flipTriangleWinding(worldGeo);
            worldGeo.computeBoundingBox();

            const pos = worldGeo.getAttribute('position') as THREE.BufferAttribute;
            const idx = worldGeo.getIndex();
            const triCount = idx ? idx.count / 3 : pos.count / 3;
            const getIdx = (k: number) => (idx ? idx.getX(k) : k);

            // 1. Split tires (Object_4 / gumi) and rims (Object_5 / felni) into 4 wheels
            if (matNorm === 'gumi' || matNorm === 'felni' || nameNorm === 'object4' || nameNorm === 'object5') {
              const buckets: Record<WheelKey, number[]> = { fl: [], fr: [], rl: [], rr: [] };
              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
                const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
                const wk: WheelKey = cz >= 0 ? (cx >= 0 ? 'fl' : 'fr') : cx >= 0 ? 'rl' : 'rr';
                buckets[wk].push(i0, i1, i2);
              }
              const fallbackMat = origMat ?? new THREE.MeshStandardMaterial({ color: 0x22262c });
              for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
                const wg = buildSubsetGeometry(worldGeo, buckets[wk]);
                if (wg && wg.boundingBox) {
                  wheelBoxes[wk].union(wg.boundingBox);
                  rawWheels[wk].push({ geo: wg, mat: fallbackMat });
                }
              }
              worldGeo.dispose();
              return;
            }

            const isPaint = matNorm === 'mtz9202' || nameNorm === 'object6';
            const isGlass = matNorm === 'fendtwindowdiffuse' || nameNorm === 'object8';

            // 2. Split rear-hinged cab doors from Object_6 (paint) and Object_8 (glass)
            if (isPaint || isGlass) {
              const bTris: number[] = [];
              const lTris: number[] = [];
              const rTris: number[] = [];
              const inDoor = (vi: number, sign: 1 | -1) => {
                const vx = pos.getX(vi);
                const vy = pos.getY(vi);
                const vz = pos.getZ(vi);
                return (
                  (sign > 0 ? vx > 0.52 : vx < -0.52) &&
                  vy > 1.15 &&
                  vy < 2.84 &&
                  vz > -0.84 &&
                  vz < 0.08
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
              if (lTris.length > 0 || rTris.length > 0) {
                if (isPaint) {
                  // Split Object_6 body into 3 authentic Belarus zones:
                  //   white cab roof, light-blue hood + fenders, black cab/engine/exhaust/steps
                  const roofTris: number[] = [];
                  const blueTris: number[] = [];
                  const blackTris: number[] = [];
                  for (let i = 0; i < bTris.length; i += 3) {
                    const i0 = bTris[i];
                    const i1 = bTris[i + 1];
                    const i2 = bTris[i + 2];
                    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
                    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
                    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
                    const ax = Math.abs(cx);
                    const isRoof = cy > 2.66 && cz > -1.42 && cz < 0.18 && ax < 0.68;
                    const isHood =
                      cz >= 0.18 && cz <= 1.70 && cy >= 1.25 && cy <= 2.08 && ax < 0.295 && !(cy > 1.88 && ax > 0.20);
                    const isFrontFender = cz >= 0.65 && cz <= 1.85 && cy >= 0.85 && cy <= 1.48 && ax > 0.48;
                    const isRearFender = cz >= -1.85 && cz <= 0.22 && cy >= 1.15 && cy <= 1.92 && ax > 0.50;
                    if (isRoof) roofTris.push(i0, i1, i2);
                    else if (isHood || isRearFender) blueTris.push(i0, i1, i2);
                    else blackTris.push(i0, i1, i2);
                  }
                  const roofGeo = buildSubsetGeometry(worldGeo, roofTris);
                  if (roofGeo) {
                    bodyParts.push({
                      name: `${obj.name}_RoofWhite`,
                      geometry: roofGeo,
                      isPaint: false,
                      isRoofWhite: true,
                      isGlass: false,
                      origMaterial: origMat,
                      castShadow: true,
                    });
                  }
                  const blueGeo = buildSubsetGeometry(worldGeo, blueTris);
                  if (blueGeo) {
                    bodyParts.push({
                      name: `${obj.name}_BlueHoodFenders`,
                      geometry: blueGeo,
                      isPaint: true,
                      isGlass: false,
                      origMaterial: origMat,
                      castShadow: true,
                    });
                  }
                  const blackGeo = buildSubsetGeometry(worldGeo, blackTris);
                  if (blackGeo) {
                    bodyParts.push({
                      name: `${obj.name}_CabBlack`,
                      geometry: blackGeo,
                      isPaint: false,
                      isCabBlack: true,
                      isGlass: false,
                      origMaterial: origMat,
                      castShadow: true,
                    });
                  }
                } else {
                  const bGeo = buildSubsetGeometry(worldGeo, bTris);
                  if (bGeo) {
                    bodyParts.push({
                      name: obj.name,
                      geometry: bGeo,
                      isPaint,
                      isGlass,
                      origMaterial: origMat,
                      castShadow: !isGlass,
                    });
                  }
                }
                const lGeo = buildSubsetGeometry(worldGeo, lTris);
                if (lGeo) {
                  lGeo.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
                  lGeo.computeBoundingBox();
                  lGeo.computeBoundingSphere();
                  leftDoorParts.push({
                    name: `${obj.name}_LeftDoor`,
                    geometry: lGeo,
                    isPaint: false,
                    isCabBlack: !isGlass,
                    isGlass,
                    origMaterial: origMat,
                    castShadow: !isGlass,
                  });
                }
                const rGeo = buildSubsetGeometry(worldGeo, rTris);
                if (rGeo) {
                  rGeo.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
                  rGeo.computeBoundingBox();
                  rGeo.computeBoundingSphere();
                  rightDoorParts.push({
                    name: `${obj.name}_RightDoor`,
                    geometry: rGeo,
                    isPaint: false,
                    isCabBlack: !isGlass,
                    isGlass,
                    origMaterial: origMat,
                    castShadow: !isGlass,
                  });
                }
                worldGeo.dispose();
                return;
              }
            }

            bodyParts.push({
              name: obj.name,
              geometry: worldGeo,
              isPaint,
              isGlass,
              origMaterial: origMat,
              castShadow: !isGlass,
            });
          });

          const wheelCenters: Record<WheelKey, THREE.Vector3> = {
            fl: new THREE.Vector3(0.82, 0.61, 1.38),
            fr: new THREE.Vector3(-0.82, 0.61, 1.38),
            rl: new THREE.Vector3(0.72, 0.85, -1.13),
            rr: new THREE.Vector3(-0.72, 0.85, -1.13),
          };
          let rearRadius = 0.85;
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const box = wheelBoxes[wk];
            if (!box.isEmpty()) {
              box.getCenter(wheelCenters[wk]);
              const r = (box.max.y - box.min.y) * 0.5;
              if ((wk === 'rl' || wk === 'rr') && r > 0.4) rearRadius = r;
            }
          }

          const wheels = {} as Mtz1221Template['wheels'];
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const wc = wheelCenters[wk];
            wheels[wk] = rawWheels[wk].map((rw) => {
              rw.geo.translate(-wc.x, -wc.y, -wc.z);
              rw.geo.computeBoundingBox();
              rw.geo.computeBoundingSphere();
              return { geometry: rw.geo, material: rw.mat };
            });
          }

          const tpl: Mtz1221Template = {
            bodyParts,
            leftDoorParts,
            rightDoorParts,
            wheels,
            wheelCenters,
            wheelRadius: rearRadius,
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

export function buildMtz1221FromGlb(
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
): AdditionalVehicleRig {
  const root = new THREE.Group();
  root.name = 'Tractor_MTZ_1221_GLB';

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelHolder = new THREE.Group();
  tiltGroup.add(modelHolder);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'MTZ1221_LeftDoorPivot';
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.name = 'MTZ1221_RightDoorPivot';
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
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const roofWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f3f5,
      roughness: 0.42,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  const cabBlackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2228,
      roughness: 0.58,
      metalness: 0.25,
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

  // Flush emissive lights (DoubleSide + toneMapped: false)
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8fc,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.12,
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

  for (const side of [-1, 1] as const) {
    // Front grille twin headlights (flush inside recessed grille mask, NOT floating on front weights!)
    add(tiltGroup, new THREE.BoxGeometry(0.165, 0.145, 0.035), headLensMat, side * 0.135, 1.31, 1.695);
    // Front cab roof visor work lights inside black recessed housings (flush on white visor y=2.82, z=0.155)
    for (const rx of [0.20, 0.43]) {
      add(tiltGroup, new THREE.BoxGeometry(0.16, 0.095, 0.04), matteBlack, side * rx, 2.82, 0.155);
      add(tiltGroup, new THREE.BoxGeometry(0.125, 0.068, 0.015), headLensMat, side * rx, 2.82, 0.176);
    }
    // Side cab A-pillar white work lights
    add(tiltGroup, new THREE.BoxGeometry(0.085, 0.085, 0.035), headLensMat, side * 0.64, 1.88, 0.01);
    // Rear upper round white work lights (centered cleanly inside black bezels, facing backward -Z)
    add(tiltGroup, new THREE.CircleGeometry(0.062, 16).rotateY(Math.PI), headLensMat, side * 0.685, 2.60, -1.538);
    // Rear taillight + amber turn cluster (mounted on rear fender top edge)
    add(tiltGroup, new THREE.BoxGeometry(0.24, 0.10, 0.05), matteBlack, side * 0.74, 1.76, -1.49);
    add(tiltGroup, new THREE.BoxGeometry(0.12, 0.07, 0.02), tailRedMat, side * 0.70, 1.76, -1.52);
    add(tiltGroup, new THREE.BoxGeometry(0.08, 0.07, 0.02), amberMat, side * 0.81, 1.76, -1.52);
  }

  // Matte-black front radiator grille flush strictly inside hood nose bounds (x=[-0.268,0.264], y=[1.154,1.856], maxZ=1.690)
  const grilleSlatMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.65, metalness: 0.25 }),
  );
  add(tiltGroup, new THREE.BoxGeometry(0.46, 0.62, 0.024), matteBlack, 0, 1.50, 1.682);
  for (const gy of [1.44, 1.495, 1.55, 1.605, 1.66, 1.715, 1.77]) {
    add(tiltGroup, new THREE.BoxGeometry(0.42, 0.014, 0.030), grilleSlatMat, 0, gy, 1.686);
  }
  // Black horizontal mounting bar holding the 4 front roof work lights
  add(tiltGroup, new THREE.BoxGeometry(1.06, 0.036, 0.036), matteBlack, 0, 2.82, 0.152);

  // Crisp YELLOW "БЕЛАРУС 82.1" hood lettering badges on both sides
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 512;
  badgeCanvas.height = 96;
  const bCtx = badgeCanvas.getContext('2d');
  if (bCtx) {
    bCtx.clearRect(0, 0, 512, 96);
    bCtx.font = '900 58px Arial, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillStyle = '#fde047';
    bCtx.strokeStyle = '#1e293b';
    bCtx.lineWidth = 5;
    bCtx.strokeText('БЕЛАРУС 82.1', 256, 50);
    bCtx.fillText('БЕЛАРУС 82.1', 256, 50);
  }
  const badgeTex = track(new THREE.CanvasTexture(badgeCanvas));
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  badgeTex.needsUpdate = true;
  const badgeMat = track(
    new THREE.MeshStandardMaterial({
      map: badgeTex,
      transparent: true,
      alphaTest: 0.1,
      roughness: 0.35,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
  );
  for (const side of [-1, 1] as const) {
    const bm = new THREE.Mesh(track(new THREE.PlaneGeometry(0.92, 0.16)), badgeMat);
    bm.position.set(side * 0.295, 1.74, 1.12);
    bm.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(bm);
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 46, Math.PI / 5.0, 0.52, 1.35);
      spot.position.set(side * 0.14, 1.31, 1.72);
      const target = new THREE.Object3D();
      target.position.set(side * 0.24, 0.1, 18.0);
      tiltGroup.add(spot, target);
      spot.target = target;
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    if (rigRef) rigRef.headlightSpots = headlightSpots;
    return headlightSpots;
  };
  if (opts?.includeHeadlightSpots) ensureHeadlightSpots();

  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  let rigRef: AdditionalVehicleRig | null = null;
  let lastHeadlightsOn = false;
  let lastBlinkOn = false;

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    lastHeadlightsOn = headlightsOn;
    lastBlinkOn = blinkOn;
    headLensMat.emissiveIntensity = headlightsOn ? 2.8 : 0.12;
    tailRedMat.emissiveIntensity = headlightsOn ? 2.0 : 0.08;
    amberMat.emissiveIntensity = blinkOn ? 2.6 : headlightsOn ? 0.35 : 0.08;
    if (headlightSpots) {
      const intensity = headlightsOn ? 6.0 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  let disposed = false;

  const attachTemplate = (tpl: Mtz1221Template) => {
    if (disposed) return;
    if (rigRef) rigRef.wheelRadius = tpl.wheelRadius;

    const resolveMat = (p: MeshPart) =>
      p.isGlass
        ? glassMat
        : p.isRoofWhite
          ? roofWhiteMat
          : p.isCabBlack
            ? cabBlackMat
            : p.isPaint
              ? paintMaterial
              : p.origMaterial ?? darkMetal;

    for (const p of tpl.bodyParts) {
      const m = new THREE.Mesh(p.geometry, resolveMat(p));
      m.name = p.name;
      m.castShadow = p.castShadow;
      m.receiveShadow = true;
      modelHolder.add(m);
    }
    for (const p of tpl.leftDoorParts) {
      const m = new THREE.Mesh(p.geometry, resolveMat(p));
      m.name = p.name;
      m.castShadow = p.castShadow;
      m.receiveShadow = true;
      leftDoorPivot.add(m);
    }
    for (const p of tpl.rightDoorParts) {
      const m = new THREE.Mesh(p.geometry, resolveMat(p));
      m.name = p.name;
      m.castShadow = p.castShadow;
      m.receiveShadow = true;
      rightDoorPivot.add(m);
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
    void loadMtz1221Template()
      .then(attachTemplate)
      .catch((err) => {
        console.error(`[loadMtz1221Glb] Failed to load ${GLB_URL}:`, err);
      });
  }

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: 0.85,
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

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadMtz1221Glb(): Promise<unknown> {
  return loadMtz1221Template().catch(() => {});
}
