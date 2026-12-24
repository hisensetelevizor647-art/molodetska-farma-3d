import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/JohnDeere_CTS_Combine.glb`;

// Uniform scale 0.40 centering raw Maya coordinates (X_center=15.10, Y_min=3.23, Z_center=-21.00):
// height=3.84m, front drive tires r≈1.00m at z≈+1.25m, rear steering tires r≈0.63m at z≈-2.02m,
// cab z∈[1.33, 2.96], rear engine hood z=-4.99m, feeder house chute z≤3.20m.
const MODEL_SCALE = 0.40;
const RAW_OFFSET_X = -15.10;
const RAW_OFFSET_Y = -3.33; // Slightly lowered so all 4 tire treads press firmly into the ground
const RAW_OFFSET_Z = 21.00;

const AUGER_HINGE = new THREE.Vector3(0.91, 2.98, 0.46);

const GAME_TRANSFORM = new THREE.Matrix4()
  .makeScale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE)
  .multiply(new THREE.Matrix4().makeTranslation(RAW_OFFSET_X, RAW_OFFSET_Y, RAW_OFFSET_Z));

// Raw GLB Z cutoffs to strip the built-in corn header while keeping boarding ladder & feeder house
const LADDER_MAX_GAME_Z = (-13.5 + RAW_OFFSET_Z) * MODEL_SCALE; // 3.00m
const FEEDER_MAX_GAME_Z = (-13.0 + RAW_OFFSET_Z) * MODEL_SCALE; // 3.20m

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';

interface MeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  origMaterial: THREE.Material | null;
  castShadow: boolean;
}

interface JdCombineTemplate {
  bodyParts: MeshPart[];
  augerPart: MeshPart | null;
  wheels: Record<WheelKey, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
}

let cachedTemplate: JdCombineTemplate | null = null;
let templatePromise: Promise<JdCombineTemplate> | null = null;

function normName(s: string | undefined | null): string {
  return (s || '').replace(/[\s._-]/g, '').toLowerCase();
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

function loadJdCombineTemplate(): Promise<JdCombineTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<JdCombineTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const rootObj = gltf.scene;
          rootObj.updateMatrixWorld(true);

          const tmpMat = new THREE.Matrix4();
          const bodyParts: MeshPart[] = [];
          let augerPart: MeshPart | null = null;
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

          rootObj.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const nameNorm = normName(obj.name);
            const mat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            if (mat) {
              mat.side = THREE.DoubleSide;
              mat.needsUpdate = true;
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

            // 1. Strip corn header triangles from Header_and_Ladder1 (keep boarding ladder)
            if (nameNorm.includes('headerandladder')) {
              const kept: number[] = [];
              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
                if (cz <= LADDER_MAX_GAME_Z) {
                  kept.push(i0, i1, i2);
                }
              }
              const sub = buildSubsetGeometry(worldGeo, kept);
              worldGeo.dispose();
              if (sub) {
                bodyParts.push({
                  name: 'JD_CTS_Ladder',
                  geometry: sub,
                  origMaterial: mat,
                  castShadow: true,
                });
              }
              return;
            }

            // 2. Strip corn header intake auger from Feeder_House1 (keep feeder house chute)
            if (nameNorm.includes('feederhouse')) {
              const kept: number[] = [];
              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
                if (cz <= FEEDER_MAX_GAME_Z) {
                  kept.push(i0, i1, i2);
                }
              }
              const sub = buildSubsetGeometry(worldGeo, kept);
              worldGeo.dispose();
              if (sub) {
                bodyParts.push({
                  name: 'JD_CTS_FeederHouse',
                  geometry: sub,
                  origMaterial: mat,
                  castShadow: true,
                });
              }
              return;
            }

            // 2b. Split GLB's own green unloading auger pipe from Engine1 so it swings on augerPivot
            if (nameNorm.includes('engine1')) {
              const hullTris: number[] = [];
              const augerTris: number[] = [];
              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
                const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
                if (cx > 0.72 && cy > 2.60) {
                  augerTris.push(i0, i1, i2);
                } else {
                  hullTris.push(i0, i1, i2);
                }
              }
              const hullGeo = buildSubsetGeometry(worldGeo, hullTris);
              const augerGeo = buildSubsetGeometry(worldGeo, augerTris);
              worldGeo.dispose();
              if (hullGeo) {
                bodyParts.push({
                  name: 'JD_CTS_EngineHull',
                  geometry: hullGeo,
                  origMaterial: mat,
                  castShadow: true,
                });
              }
              if (augerGeo) {
                augerGeo.translate(-AUGER_HINGE.x, -AUGER_HINGE.y, -AUGER_HINGE.z);
                augerGeo.computeBoundingBox();
                augerGeo.computeBoundingSphere();
                augerPart = {
                  name: 'JD_CTS_UnloadingAuger',
                  geometry: augerGeo,
                  origMaterial: mat,
                  castShadow: true,
                };
              }
              return;
            }

            // 3. Split 4 spinning wheels from Wheels2 (keep axles/railings static in bodyParts)
            if (nameNorm.includes('wheels2')) {
              const b: Record<WheelKey | 'rest', number[]> = {
                fl: [],
                fr: [],
                rl: [],
                rr: [],
                rest: [],
              };
              const inFrontWheel = (vi: number, sign: 1 | -1) => {
                const vx = pos.getX(vi);
                const vy = pos.getY(vi);
                const vz = pos.getZ(vi);
                return (
                  (sign > 0 ? vx > 1.20 : vx < -1.20) &&
                  vz > 0.45 &&
                  vz < 2.45 &&
                  vy < 1.95
                );
              };
              const inRearWheel = (vi: number, sign: 1 | -1) => {
                const vx = pos.getX(vi);
                const vy = pos.getY(vi);
                const vz = pos.getZ(vi);
                return (
                  (sign > 0 ? vx > 0.98 : vx < -0.98) &&
                  vz > -2.80 &&
                  vz < -1.05 &&
                  vy < 1.28
                );
              };

              for (let t = 0; t < triCount; t++) {
                const i0 = getIdx(t * 3);
                const i1 = getIdx(t * 3 + 1);
                const i2 = getIdx(t * 3 + 2);
                if (inFrontWheel(i0, 1) && inFrontWheel(i1, 1) && inFrontWheel(i2, 1)) {
                  b.fl.push(i0, i1, i2);
                } else if (inFrontWheel(i0, -1) && inFrontWheel(i1, -1) && inFrontWheel(i2, -1)) {
                  b.fr.push(i0, i1, i2);
                } else if (inRearWheel(i0, 1) && inRearWheel(i1, 1) && inRearWheel(i2, 1)) {
                  b.rl.push(i0, i1, i2);
                } else if (inRearWheel(i0, -1) && inRearWheel(i1, -1) && inRearWheel(i2, -1)) {
                  b.rr.push(i0, i1, i2);
                } else {
                  b.rest.push(i0, i1, i2);
                }
              }

              const fallbackMat = mat ?? new THREE.MeshStandardMaterial({ color: 0x22262b });
              for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
                const wg = buildSubsetGeometry(worldGeo, b[wk]);
                if (wg && wg.boundingBox) {
                  wheelBoxes[wk].union(wg.boundingBox);
                  rawWheels[wk].push({ geo: wg, mat: fallbackMat });
                }
              }
              const restGeo = buildSubsetGeometry(worldGeo, b.rest);
              worldGeo.dispose();
              if (restGeo) {
                bodyParts.push({
                  name: 'JD_CTS_AxlesAndTrim',
                  geometry: restGeo,
                  origMaterial: mat,
                  castShadow: true,
                });
              }
              return;
            }

            bodyParts.push({
              name: obj.name,
              geometry: worldGeo,
              origMaterial: mat,
              castShadow: true,
            });
          });

          const wheelCenters: Record<WheelKey, THREE.Vector3> = {
            fl: new THREE.Vector3(1.575, 0.734, 1.461),
            fr: new THREE.Vector3(-1.578, 0.734, 1.461),
            rl: new THREE.Vector3(1.204, 0.545, -1.912),
            rr: new THREE.Vector3(-1.207, 0.545, -1.912),
          };
          let frontRadius = 0.76;
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const box = wheelBoxes[wk];
            if (!box.isEmpty()) {
              box.getCenter(wheelCenters[wk]);
              const r = (box.max.y - box.min.y) * 0.5;
              if ((wk === 'fl' || wk === 'fr') && r > 0.4) frontRadius = r;
            }
          }

          const wheels = {} as JdCombineTemplate['wheels'];
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const wc = wheelCenters[wk];
            wheels[wk] = rawWheels[wk].map((rw) => {
              rw.geo.translate(-wc.x, -wc.y, -wc.z);
              rw.geo.computeBoundingBox();
              rw.geo.computeBoundingSphere();
              return { geometry: rw.geo, material: rw.mat };
            });
          }

          const tpl: JdCombineTemplate = {
            bodyParts,
            augerPart,
            wheels,
            wheelCenters,
            wheelRadius: frontRadius,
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

export type CombineBrand = 'jd' | 'claas' | 'newholland';

function makeCombineBrandDecal(
  text: string,
  bgHex: string,
  fgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, c.width, 12);
  ctx.fillRect(0, c.height - 12, c.width, 12);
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

export function buildJohnDeereCombineFromGlb(
  paintHex: string,
  opts?: { includeHeadlightSpots?: boolean },
  brand: CombineBrand = 'jd',
): AdditionalVehicleRig {
  const isClaas = brand === 'claas';
  const isNH = brand === 'newholland';
  const hasBuiltInHeader = brand === 'jd';
  const root = new THREE.Group();
  root.name = isClaas ? 'Combine_Claas_Lexion' : isNH ? 'Combine_NewHolland_CR' : 'Combine_JohnDeere_CTS';

  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const modelHolder = new THREE.Group();
  tiltGroup.add(modelHolder);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    disposables.push(v);
    return v;
  };

  // Soft ground contact shadow anchoring combine firmly to terrain
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0b100b,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(track(new THREE.CircleGeometry(1, 24)), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(2.6, 4.4, 1);
  contactShadow.position.set(0, 0.025, -0.4);
  root.add(contactShadow);

  // Authentic John Deere green + yellow materials matching the GLB combine hull
  const lowerHex = paintHex.toLowerCase();
  const jdGreenHex =
    lowerHex === '#3d523a' || lowerHex === '#256c2c' ? '#1d8a32' : paintHex;
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(jdGreenHex),
      roughness: 0.52,
      metalness: 0.02,
      clearcoat: 0.15,
      clearcoatRoughness: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  // Dedicated bright John Deere green so FarmSceneManager's `taiga` (#3d523a) overwrite never darkens the header
  const headerGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1fa338,
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const jdYellow = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.38,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
  );
  const darkMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262c,
      roughness: 0.62,
      metalness: 0.56,
      side: THREE.DoubleSide,
    }),
  );
  const matteBlack = track(
    new THREE.MeshStandardMaterial({
      color: 0x15181c,
      roughness: 0.78,
      metalness: 0.28,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x9ec5d8,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Flush emissive lighting materials
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.25,
      roughness: 0.16,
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
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 0.12,
      roughness: 0.2,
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
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 1. 6.2m JOHN DEERE WHEAT / GRAIN HEADER ("Пшенична жатка") + SPINNING REEL
  // =========================================================================
  const headerW = 6.2;
  const headerGroup = new THREE.Group();
  headerGroup.name = 'JD_CTS_WheatHeader';
  headerGroup.position.set(0, 0.48, 3.48);
  tiltGroup.add(headerGroup);

  // Dark steel platform floor + intake throat bridging directly into GLB feeder house
  add(headerGroup, new THREE.BoxGeometry(headerW, 0.12, 1.18), darkMetal, 0, 0, 0);
  add(headerGroup, new THREE.BoxGeometry(1.48, 0.62, 0.72), darkMetal, 0, 0.34, -0.78);
  // Green rear baffle wall & upper guard rail
  add(headerGroup, new THREE.BoxGeometry(headerW, 0.78, 0.14), headerGreenMat, 0, 0.42, -0.54);
  add(headerGroup, new THREE.BoxGeometry(headerW, 0.12, 0.18), jdYellow, 0, 0.84, -0.52);

  // Front sickle cutterbar & grain guard fingers ("ріжучий апарат") along front lip
  add(headerGroup, new THREE.BoxGeometry(headerW + 0.08, 0.055, 0.14), matteBlack, 0, 0.03, 0.61);
  for (let gx = -headerW * 0.48; gx <= headerW * 0.48 + 0.001; gx += 0.28) {
    add(
      headerGroup,
      new THREE.ConeGeometry(0.022, 0.20, 4).rotateX(Math.PI / 2),
      darkMetal,
      gx,
      0.03,
      0.74,
    );
  }

  // Yellow horizontal intake auger ("шнек жатки") with spiral flights
  add(
    headerGroup,
    new THREE.CylinderGeometry(0.22, 0.22, headerW - 0.26, 16).rotateZ(Math.PI / 2),
    jdYellow,
    0,
    0.34,
    -0.18,
  );
  for (let fx = -headerW * 0.42; fx <= headerW * 0.42 + 0.001; fx += 0.38) {
    if (Math.abs(fx) < 0.45) continue;
    add(
      headerGroup,
      new THREE.CylinderGeometry(0.30, 0.30, 0.035, 12).rotateZ(Math.PI / 2),
      jdYellow,
      fx,
      0.34,
      -0.18,
      0,
      0,
      0.16,
    );
  }

  // Side walls, pointed wheat crop dividers & yellow divider tips + reel lift arms
  for (const side of [-1, 1] as const) {
    const sx = side * (headerW * 0.5);
    add(headerGroup, new THREE.BoxGeometry(0.14, 0.80, 1.28), headerGreenMat, sx, 0.40, 0.02);
    // Long pointed grain divider torpedo cone
    add(
      headerGroup,
      new THREE.ConeGeometry(0.13, 0.96, 8).rotateX(Math.PI / 2),
      headerGreenMat,
      sx,
      0.16,
      1.04,
    );
    add(
      headerGroup,
      new THREE.ConeGeometry(0.055, 0.24, 8).rotateX(Math.PI / 2),
      jdYellow,
      sx,
      0.14,
      1.54,
    );
    // Support arm lifting the spinning reel
    add(headerGroup, new THREE.BoxGeometry(0.10, 0.10, 1.12), matteBlack, side * (headerW * 0.48), 0.90, 0.08);
  }

  // Spinning 6-bar Wheat Pickup Reel ("мотовило з пальцями")
  const reelGroup = new THREE.Group();
  reelGroup.name = 'JD_CTS_WheatReel';
  reelGroup.position.set(0, 0.88, 0.38);
  headerGroup.add(reelGroup);
  add(
    reelGroup,
    new THREE.CylinderGeometry(0.08, 0.08, headerW - 0.16, 12).rotateZ(Math.PI / 2),
    matteBlack,
  );
  // Yellow spoked end rings + center support rings
  for (const rx of [-headerW * 0.46, -headerW * 0.16, headerW * 0.16, headerW * 0.46]) {
    const ringGeo = track(new THREE.TorusGeometry(0.46, 0.026, 6, 14));
    ringGeo.rotateY(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, jdYellow);
    ring.position.set(rx, 0, 0);
    ring.castShadow = true;
    reelGroup.add(ring);
    // 6 radial spokes per ring
    for (let s = 0; s < 3; s++) {
      add(
        reelGroup,
        new THREE.BoxGeometry(0.025, 0.90, 0.03),
        jdYellow,
        rx,
        0,
        0,
        (s / 3) * Math.PI,
      );
    }
  }
  // 6 horizontal reel tine bars with downward wheat pickup fingers
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    const by = Math.cos(a) * 0.46;
    const bz = Math.sin(a) * 0.46;
    add(
      reelGroup,
      new THREE.CylinderGeometry(0.025, 0.025, headerW - 0.20, 6).rotateZ(Math.PI / 2),
      matteBlack,
      0,
      by,
      bz,
    );
    for (let tx = -headerW * 0.44; tx <= headerW * 0.44 + 0.001; tx += 0.48) {
      add(
        reelGroup,
        new THREE.BoxGeometry(0.012, 0.13, 0.012),
        matteBlack,
        tx,
        by - Math.cos(a) * 0.06,
        bz - Math.sin(a) * 0.06,
        a,
      );
    }
  }

  // =========================================================================
  // 2. RISING HOPPER GRAIN + SWINGING UNLOADING AUGER ("Шнек пересипу")
  // =========================================================================
  const grainFillMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe6bc47, roughness: 0.92 }),
  );
  // 8-sided tapered frustum sized strictly INSIDE the green hopper bowl (no poking out near auger)
  const hopperGrainGeo = new THREE.CylinderGeometry(0.96, 0.52, 0.62, 8);
  hopperGrainGeo.rotateY(Math.PI / 8);
  hopperGrainGeo.scale(1.02, 1.0, 0.84);
  hopperGrainGeo.translate(0, -0.10, 0);
  const hopperGrainMesh = add(
    tiltGroup,
    hopperGrainGeo,
    grainFillMat,
    0,
    3.24,
    0.50,
  );
  hopperGrainMesh.visible = false;

  // Single authentic GLB green unloading auger pipe (hinged on AUGER_HINGE)
  const augerPivot = new THREE.Group();
  augerPivot.name = 'JD_CTS_AugerPivot';
  augerPivot.position.copy(AUGER_HINGE);
  tiltGroup.add(augerPivot);
  const streamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4cc54,
      emissive: 0x7c580a,
      emissiveIntensity: 0.35,
      roughness: 0.75,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const grainStreamMesh = add(
    augerPivot,
    new THREE.CylinderGeometry(0.10, 0.18, 1.42, 12),
    streamMat,
    0.0,
    -1.02,
    -5.25,
  );
  grainStreamMesh.visible = false;

  // =========================================================================
  // 2b. CAB GLASS, OPERATOR SEAT, STEERING CONSOLE & OPENING LEFT CAB DOOR
  // =========================================================================
  const seatMat = track(
    new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.85, metalness: 0.08 }),
  );
  // Tinted panoramic cab windows (tucked cleanly behind A-pillars — zero gaps)
  const frontGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.50, 1.24, 0.03)), glassMat);
  frontGlass.position.set(0, 2.56, 2.86);
  frontGlass.rotation.x = 0.12;
  tiltGroup.add(frontGlass);
  const rightGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 1.18, 1.48)), glassMat);
  rightGlass.position.set(-0.73, 2.56, 2.12);
  tiltGroup.add(rightGlass);
  const rearGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.48, 1.12, 0.03)), glassMat);
  rearGlass.position.set(0, 2.56, 1.38);
  tiltGroup.add(rearGlass);

  // Cab floor pad + operator seat + armrests + steering column & joystick console
  add(tiltGroup, new THREE.BoxGeometry(1.32, 0.06, 1.44), matteBlack, 0, 1.74, 2.10);
  add(tiltGroup, new THREE.CylinderGeometry(0.12, 0.15, 0.20, 12), matteBlack, 0, 1.84, 1.88);
  add(tiltGroup, new THREE.BoxGeometry(0.52, 0.12, 0.48), seatMat, 0, 1.96, 1.88);
  add(tiltGroup, new THREE.BoxGeometry(0.50, 0.56, 0.10), seatMat, 0, 2.28, 1.66);
  for (const side of [-1, 1] as const) {
    add(tiltGroup, new THREE.BoxGeometry(0.08, 0.07, 0.34), seatMat, side * 0.28, 2.14, 1.88);
  }
  add(tiltGroup, new THREE.CylinderGeometry(0.04, 0.05, 0.56, 10), matteBlack, 0, 2.14, 2.48, -0.35);
  add(tiltGroup, new THREE.TorusGeometry(0.16, 0.024, 8, 18), matteBlack, 0, 2.38, 2.40, 1.15);
  add(tiltGroup, new THREE.BoxGeometry(0.24, 0.18, 0.38), matteBlack, -0.38, 2.08, 2.08);

  // Opening Left Cab Door (hinged on front A-pillar)
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.name = 'JD_CTS_LeftDoorPivot';
  leftDoorPivot.position.set(0.73, 0, 2.74);
  tiltGroup.add(leftDoorPivot);
  add(leftDoorPivot, new THREE.BoxGeometry(0.045, 1.36, 0.06), matteBlack, 0, 2.48, -0.03);
  add(leftDoorPivot, new THREE.BoxGeometry(0.045, 1.36, 0.06), matteBlack, 0, 2.48, -1.15);
  add(leftDoorPivot, new THREE.BoxGeometry(0.045, 0.06, 1.18), matteBlack, 0, 3.13, -0.59);
  add(leftDoorPivot, new THREE.BoxGeometry(0.034, 0.34, 1.06), headerGreenMat, 0, 1.97, -0.59);
  const doorGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.96, 1.08)), glassMat);
  doorGlass.position.set(0, 2.62, -0.59);
  leftDoorPivot.add(doorGlass);
  add(leftDoorPivot, new THREE.BoxGeometry(0.05, 0.05, 0.16), matteBlack, 0.04, 2.06, -0.96);
  add(leftDoorPivot, new THREE.BoxGeometry(0.24, 0.03, 0.03), matteBlack, 0.12, 2.94, -0.14);
  add(leftDoorPivot, new THREE.BoxGeometry(0.06, 0.24, 0.12), matteBlack, 0.24, 2.86, -0.14);

  // =========================================================================
  // 3. CAB ROOF LED WORK LIGHTS, AMBER BEACON & FLUSH REAR TAILLIGHTS
  // =========================================================================
  for (const lx of [-0.54, -0.18, 0.18, 0.54]) {
    add(tiltGroup, new THREE.BoxGeometry(0.19, 0.085, 0.055), headLensMat, lx, 3.24, 2.97);
  }
  add(tiltGroup, new THREE.CylinderGeometry(0.065, 0.075, 0.15, 12), amberMat, 0, 3.40, 2.40);
  for (const side of [-1, 1] as const) {
    add(tiltGroup, new THREE.BoxGeometry(0.26, 0.11, 0.055), matteBlack, side * 0.72, 1.62, -3.50);
    add(tiltGroup, new THREE.BoxGeometry(0.13, 0.075, 0.02), tailRedMat, side * 0.68, 1.62, -3.53);
    add(tiltGroup, new THREE.BoxGeometry(0.085, 0.075, 0.02), amberMat, side * 0.79, 1.62, -3.53);
  }

  // Side brand decals for Claas Lexion & New Holland CR
  if (isClaas || isNH) {
    const decalTex = track(
      isClaas
        ? makeCombineBrandDecal('CLAAS LEXION 8900', '#eef0eb', '#1c2419', '#c81e1e')
        : makeCombineBrandDecal('NEW HOLLAND CR10.90', '#f5b818', '#142038', '#163c78'),
    );
    const decalMat = track(
      new THREE.MeshStandardMaterial({
        map: decalTex,
        roughness: 0.42,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    for (const side of [-1, 1] as const) {
      const decal = new THREE.Mesh(track(new THREE.PlaneGeometry(2.35, 0.34)), decalMat);
      decal.position.set(side * 1.44, 2.62, -0.85);
      decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      tiltGroup.add(decal);
    }
  }

  const brandOffWhiteMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xeef0eb),
      roughness: 0.42,
      metalness: 0.08,
      clearcoat: 0.25,
      side: THREE.DoubleSide,
    }),
  );
  const brandDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262a30,
      roughness: 0.58,
      metalness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const brandHubMat = track(
    new THREE.MeshStandardMaterial({
      color: isClaas ? 0xc81e1e : 0x163c78,
      roughness: 0.4,
      metalness: 0.32,
    }),
  );

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff5dc, 0, 48, Math.PI / 4.8, 0.48, 1.35);
      spot.position.set(side * 0.72, 3.20, 2.96);
      const target = new THREE.Object3D();
      target.position.set(side * 0.68, 0.1, 18.0);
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
    headLensMat.emissiveIntensity = headlightsOn ? 3.8 : 0.25;
    tailRedMat.emissiveIntensity = headlightsOn ? 2.4 : 0.08;
    amberMat.emissiveIntensity = blinkOn ? 3.2 : headlightsOn ? 0.55 : 0.12;
    if (headlightSpots) {
      const intensity = headlightsOn ? 48 : 0;
      headlightSpots[0].intensity = intensity;
      headlightSpots[1].intensity = intensity;
    }
  };

  let disposed = false;

  const attachTemplate = (tpl: JdCombineTemplate) => {
    if (disposed) return;
    if (rigRef) rigRef.wheelRadius = tpl.wheelRadius;

    for (const p of tpl.bodyParts) {
      const mn = ((p.origMaterial?.name || p.name) || '').toLowerCase();
      let mat: THREE.Material = p.origMaterial ?? darkMetal;
      if (isClaas) {
        if (mn.includes('hopper') || mn.includes('cab')) mat = brandOffWhiteMat;
        else if (mn.includes('feeder') || mn.includes('ladder')) mat = brandDarkMat;
        else if (mn.includes('body') || mn.includes('panel') || mn.includes('engine')) mat = paintMaterial;
      } else if (isNH) {
        if (mn.includes('cab') || mn.includes('feeder') || mn.includes('ladder')) mat = brandDarkMat;
        else if (mn.includes('body') || mn.includes('panel') || mn.includes('engine') || mn.includes('hopper')) mat = paintMaterial;
      }
      const m = new THREE.Mesh(p.geometry, mat);
      m.name = p.name;
      m.castShadow = p.castShadow;
      m.receiveShadow = true;
      modelHolder.add(m);
    }

    if (tpl.augerPart) {
      const am = new THREE.Mesh(
        tpl.augerPart.geometry,
        isClaas || isNH ? paintMaterial : (tpl.augerPart.origMaterial ?? paintMaterial),
      );
      am.name = tpl.augerPart.name;
      am.castShadow = true;
      am.receiveShadow = true;
      augerPivot.add(am);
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
      if (isClaas || isNH) {
        const side = wk === 'fl' || wk === 'rl' ? 1 : -1;
        const hubCap = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.18, 0.20, 0.14, 14)).rotateZ(Math.PI / 2),
          brandHubMat,
        );
        hubCap.position.set(side * 0.34, 0, 0);
        wheelGroup.add(hubCap);
      }
      pivot.add(wheelGroup);
      tiltGroup.add(pivot);
      wheels.push(wheelGroup);
      // Combines steer with the rear wheels (FarmSceneManager applies steerSign = -1)
      if (wk === 'rl' || wk === 'rr') frontSteerPivots.push(pivot);
    }

    if (!hasBuiltInHeader) {
      headerGroup.visible = false;
    }

    setLightingState(lastHeadlightsOn, lastBlinkOn);
  };

  if (cachedTemplate) {
    attachTemplate(cachedTemplate);
  } else {
    void loadJdCombineTemplate()
      .then(attachTemplate)
      .catch((err) => {
        console.error(`[loadJohnDeereCombineGlb] Failed to load ${GLB_URL}:`, err);
      });
  }

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    headerGroup: hasBuiltInHeader ? headerGroup : undefined,
    reelGroup: hasBuiltInHeader ? reelGroup : undefined,
    augerPivot,
    grainStreamMesh,
    hopperGrainMesh,
    wheelRadius: 0.76,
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
export function preloadJohnDeereCombineGlb(): Promise<unknown> {
  return loadJdCombineTemplate().catch(() => {});
}
