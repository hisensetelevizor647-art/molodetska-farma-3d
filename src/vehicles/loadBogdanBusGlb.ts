import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/Bohdan_Bus_Optimized.glb`;

const FRONT_AXLE_Z = 2.464;
const REAR_AXLE_Z = -1.183;
const WHEEL_RADIUS = 0.447;
const LEFT_DOOR_HINGE = new THREE.Vector3(1.34, 0, 2.65);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-1.34, 0, 2.65);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';

interface BogdanTemplate {
  bodyGeo: THREE.BufferGeometry | null;
  glassGeo: THREE.BufferGeometry | null;
  leftDoorGeo: THREE.BufferGeometry | null;
  rightDoorGeo: THREE.BufferGeometry | null;
  wheels: Record<WheelKey, THREE.BufferGeometry | null>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
  origTex: THREE.Texture | null;
  greyTex: THREE.Texture | null;
}

let cachedTemplate: BogdanTemplate | null = null;
let templatePromise: Promise<BogdanTemplate> | null = null;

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
    const gain = Math.min(1.6, 245 / Math.max(80, maxLum));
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

function loadBogdanTemplate(): Promise<BogdanTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<BogdanTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        let bodyGeo: THREE.BufferGeometry | null = null;
        let glassGeo: THREE.BufferGeometry | null = null;
        let leftDoorGeo: THREE.BufferGeometry | null = null;
        let rightDoorGeo: THREE.BufferGeometry | null = null;
        const wheels: BogdanTemplate['wheels'] = { fl: null, fr: null, rl: null, rr: null };
        const wheelCenters: BogdanTemplate['wheelCenters'] = {
          fl: new THREE.Vector3(0.95, WHEEL_RADIUS, FRONT_AXLE_Z),
          fr: new THREE.Vector3(-0.95, WHEEL_RADIUS, FRONT_AXLE_Z),
          rl: new THREE.Vector3(0.95, WHEEL_RADIUS, REAR_AXLE_Z),
          rr: new THREE.Vector3(-0.95, WHEEL_RADIUS, REAR_AXLE_Z),
        };
        let wheelRadius = WHEEL_RADIUS;
        let origTex: THREE.Texture | null = null;
        let greyTex: THREE.Texture | null = null;

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat instanceof THREE.MeshStandardMaterial && mat.map && !origTex) {
            origTex = mat.map;
            greyTex = makeNeutralGreyscaleTexture(mat.map);
          }

          const geo = obj.geometry;
          const pos = geo.getAttribute('position') as THREE.BufferAttribute;
          const idx = geo.getIndex();
          const triCount = idx ? idx.count / 3 : pos.count / 3;
          const getIdx = (k: number) => (idx ? idx.getX(k) : k);

          const isVertInWheel = (vi: number, zc: number, xMin: number, sign: 1 | -1) => {
            const vx = pos.getX(vi);
            const vy = pos.getY(vi);
            const vz = pos.getZ(vi);
            return (
              Math.hypot(vz - zc, vy - WHEEL_RADIUS) < 0.455 &&
              Math.abs(vx) < 1.08 &&
              (sign > 0 ? vx > xMin : vx < -xMin)
            );
          };

          const buckets: Record<WheelKey | 'body' | 'glass' | 'leftDoor' | 'rightDoor', number[]> = {
            fl: [],
            fr: [],
            rl: [],
            rr: [],
            body: [],
            glass: [],
            leftDoor: [],
            rightDoor: [],
          };

          for (let t = 0; t < triCount; t++) {
            const i0 = getIdx(t * 3);
            const i1 = getIdx(t * 3 + 1);
            const i2 = getIdx(t * 3 + 2);

            if (isVertInWheel(i0, FRONT_AXLE_Z, 0.62, 1) && isVertInWheel(i1, FRONT_AXLE_Z, 0.62, 1) && isVertInWheel(i2, FRONT_AXLE_Z, 0.62, 1)) {
              buckets.fl.push(i0, i1, i2);
            } else if (isVertInWheel(i0, FRONT_AXLE_Z, 0.62, -1) && isVertInWheel(i1, FRONT_AXLE_Z, 0.62, -1) && isVertInWheel(i2, FRONT_AXLE_Z, 0.62, -1)) {
              buckets.fr.push(i0, i1, i2);
            } else if (isVertInWheel(i0, REAR_AXLE_Z, 0.55, 1) && isVertInWheel(i1, REAR_AXLE_Z, 0.55, 1) && isVertInWheel(i2, REAR_AXLE_Z, 0.55, 1)) {
              buckets.rl.push(i0, i1, i2);
            } else if (isVertInWheel(i0, REAR_AXLE_Z, 0.55, -1) && isVertInWheel(i1, REAR_AXLE_Z, 0.55, -1) && isVertInWheel(i2, REAR_AXLE_Z, 0.55, -1)) {
              buckets.rr.push(i0, i1, i2);
            } else {
              const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
              const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
              const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
              if (cx > 1.15 && cy > 0.35 && cy < 2.25 && cz > 1.65 && cz < 2.65) {
                buckets.leftDoor.push(i0, i1, i2);
              } else if (cx < -1.15 && cy > 0.25 && cy < 2.25 && cz > 1.55 && cz < 2.65) {
                buckets.rightDoor.push(i0, i1, i2);
              } else {
                // Skip stray inner wheel-arch ribbon triangles so only clean wheels + our arch liners remain
                const rFront = Math.hypot(cz - FRONT_AXLE_Z, cy - WHEEL_RADIUS);
                const rRear = Math.hypot(cz - REAR_AXLE_Z, cy - WHEEL_RADIUS);
                if (
                  Math.abs(cx) > 0.55 &&
                  Math.abs(cx) < 1.08 &&
                  ((rFront >= 0.45 && rFront < 0.51) || (rRear >= 0.45 && rRear < 0.51))
                ) {
                  continue;
                }
                const abx = pos.getX(i1) - pos.getX(i0);
                const aby = pos.getY(i1) - pos.getY(i0);
                const abz = pos.getZ(i1) - pos.getZ(i0);
                const acx = pos.getX(i2) - pos.getX(i0);
                const acy = pos.getY(i2) - pos.getY(i0);
                const acz = pos.getZ(i2) - pos.getZ(i0);
                const nx = aby * acz - abz * acy;
                const ny = abz * acx - abx * acz;
                const nz = abx * acy - aby * acx;
                const nl = Math.hypot(nx, ny, nz) || 1;
                const anx = Math.abs(nx / nl);
                const anz = Math.abs(nz / nl);
                const isFrontGlass = cz > 3.1 && cy > 1.32 && cy < 2.38 && Math.abs(cx) < 1.02 && anz > 0.7;
                const isSideGlass = anx > 0.85 && Math.abs(cx) > 1.02 && cy > 1.32 && cy < 2.26 && cz > -3.3 && cz < 3.0;
                const isRearGlass = anz > 0.85 && cz < -3.45 && cy > 1.38 && cy < 2.24 && Math.abs(cx) < 0.90;
                if (isFrontGlass || isSideGlass || isRearGlass) {
                  buckets.glass.push(i0, i1, i2);
                } else {
                  buckets.body.push(i0, i1, i2);
                }
              }
            }
          }

          let maxR = 0;
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const g = buildSubsetGeometry(geo, buckets[wk]);
            if (g && g.boundingBox) {
              const r = (g.boundingBox.max.y - g.boundingBox.min.y) * 0.5;
              if (r > maxR) maxR = r;
              g.boundingBox.getCenter(wheelCenters[wk]);
              wheels[wk] = g;
            }
          }
          if (maxR > 0.2) wheelRadius = maxR;
          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const g = wheels[wk];
            if (!g) continue;
            wheelCenters[wk].y = wheelRadius;
            g.translate(-wheelCenters[wk].x, -wheelCenters[wk].y, -wheelCenters[wk].z);
            g.computeBoundingBox();
            g.computeBoundingSphere();
          }

          bodyGeo = buildSubsetGeometry(geo, buckets.body);
          glassGeo = buildSubsetGeometry(geo, buckets.glass);
          leftDoorGeo = buildSubsetGeometry(geo, buckets.leftDoor);
          if (leftDoorGeo) {
            leftDoorGeo.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
            leftDoorGeo.computeBoundingBox();
            leftDoorGeo.computeBoundingSphere();
          }
          rightDoorGeo = buildSubsetGeometry(geo, buckets.rightDoor);
          if (rightDoorGeo) {
            rightDoorGeo.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
            rightDoorGeo.computeBoundingBox();
            rightDoorGeo.computeBoundingSphere();
          }
        });

        cachedTemplate = {
          bodyGeo,
          glassGeo,
          leftDoorGeo,
          rightDoorGeo,
          wheels,
          wheelCenters,
          wheelRadius,
          origTex,
          greyTex,
        };
        resolve(cachedTemplate);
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

export function buildBogdanBusFromGlb(
  paintHex: string,
  includeHeadlightSpots = true,
): AdditionalVehicleRig {
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(v: T): T => {
    disposables.push(v);
    return v;
  };

  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.42,
      metalness: 0.12,
      clearcoat: 0.32,
      clearcoatRoughness: 0.28,
      side: THREE.FrontSide,
    }),
  );
  const wheelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.15,
      side: THREE.DoubleSide,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8ec2d8),
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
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

  // Opening door pivots
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot, rightDoorPivot);

  // Full Bogdan A092 Interior & Passenger Salon (authentic Ukrainian marshrutka!)
  const floorMat = track(new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.9, metalness: 0.05 }));
  const trimMat = track(new THREE.MeshStandardMaterial({ color: 0xb8b2a2, roughness: 0.8, metalness: 0.04 }));
  const dashMat = track(new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.72, metalness: 0.12 }));
  const seatBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x254b7a, roughness: 0.82, metalness: 0.06 }));
  const railYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.32 }));
  const domeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e1,
      emissive: 0xffe8a3,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      toneMapped: false,
    }),
  );
  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    tiltGroup.add(m);
    return m;
  };
  // Floor (narrowed between wheel wells so it never cuts into the tires!), ceiling, raised side trim & rear bulkhead
  addBox(1.44, 0.05, 6.40, floorMat, 0, 0.68, -0.05);
  addBox(2.02, 0.04, 6.30, trimMat, 0, 2.38, -0.05);
  addBox(0.04, 0.30, 6.20, trimMat, 1.00, 1.11, -0.05);
  addBox(0.04, 0.30, 6.20, trimMat, -1.00, 1.11, -0.05);
  addBox(2.04, 0.66, 0.05, trimMat, 0, 1.01, -3.38);

  // Crisp vertical dark window pillars along both side windows
  for (const side of [-1, 1] as const) {
    for (const pz of [2.25, 1.25, 0.25, -0.75, -1.75, -2.75]) {
      addBox(0.04, 1.02, 0.07, dashMat, side * 1.08, 1.80, pz);
    }
  }

  // Driver cockpit (aligned with 1st-person seat at 0.68, 1.44, 2.56)
  addBox(2.02, 0.34, 0.52, dashMat, 0, 1.18, 3.06);
  addBox(0.42, 0.14, 0.04, domeLightMat, 0.66, 1.39, 2.94);
  const sCol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.036, 0.54, 10)), dashMat);
  sCol.position.set(0.66, 1.32, 2.92);
  sCol.rotation.x = 0.52;
  tiltGroup.add(sCol);
  const sWheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.23, 0.022, 8, 20)), dashMat);
  sWheel.position.set(0.66, 1.54, 2.78);
  sWheel.rotation.x = 0.52 + Math.PI / 2;
  tiltGroup.add(sWheel);
  const shifter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.50, 8)), dashMat);
  shifter.position.set(0.26, 1.16, 2.82);
  tiltGroup.add(shifter);
  const shiftKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.035, 10, 8)), dashMat);
  shiftKnob.position.set(0.26, 1.42, 2.82);
  tiltGroup.add(shiftKnob);
  // Driver seat pedestal, cushion, backrest & partition bar (seated flush with driver!)
  addBox(0.26, 0.50, 0.26, dashMat, 0.66, 0.93, 2.48);
  addBox(0.48, 0.12, 0.48, seatBlueMat, 0.66, 1.22, 2.50);
  addBox(0.46, 0.60, 0.10, seatBlueMat, 0.66, 1.54, 2.30, -0.08);
  addBox(0.72, 0.05, 0.05, railYellowMat, 0.58, 1.35, 2.02);

  // Dark underbelly skirt closing underside between axles
  addBox(1.44, 0.22, 6.10, dashMat, 0, 0.56, -0.05);

  // Sealed dark inner wheelhouse liners + live-colored yellow fender arches (надколісники)
  const archLinerMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.9, side: THREE.DoubleSide }),
  );
  const archLinerGeo = track(new THREE.CylinderGeometry(0.49, 0.49, 0.44, 18, 1, true, 0, Math.PI));
  archLinerGeo.rotateZ(Math.PI / 2);
  const archFlareGeo = track(new THREE.TorusGeometry(0.50, 0.045, 8, 20, Math.PI));
  archFlareGeo.rotateY(Math.PI / 2);
  for (const zc of [FRONT_AXLE_Z, REAR_AXLE_Z]) {
    for (const side of [-1, 1] as const) {
      const liner = new THREE.Mesh(archLinerGeo, archLinerMat);
      liner.position.set(side * 0.94, 0.45, zc);
      tiltGroup.add(liner);
      addBox(0.04, 0.62, 1.02, dashMat, side * 0.72, 0.64, zc);
      const flare = new THREE.Mesh(archFlareGeo, paintMaterial);
      flare.position.set(side * 1.14, 0.45, zc);
      tiltGroup.add(flare);
    }
  }

  // Passenger rows (6 rows: double left, single right where door steps are clear) + rear bench
  for (const rz of [1.40, 0.65, -0.10, -0.85, -1.60, -2.35]) {
    for (const sx of [0.72, 0.28]) {
      addBox(0.38, 0.08, 0.40, seatBlueMat, sx, 1.00, rz);
      addBox(0.38, 0.46, 0.08, seatBlueMat, sx, 1.24, rz - 0.18);
    }
    if (rz <= 0.65) {
      addBox(0.38, 0.08, 0.40, seatBlueMat, -0.72, 1.00, rz);
      addBox(0.38, 0.46, 0.08, seatBlueMat, -0.72, 1.24, rz - 0.18);
    }
  }
  // 4-seat rear bench
  addBox(1.86, 0.09, 0.42, seatBlueMat, 0, 1.02, -3.08);
  addBox(1.86, 0.48, 0.09, seatBlueMat, 0, 1.28, -3.28);

  // Yellow marshrutka handrails (2 overhead horizontal bars + 8 vertical stanchion poles)
  for (const rx of [-0.28, 0.28]) {
    const hRail = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.02, 0.02, 4.3, 8)).rotateX(Math.PI / 2),
      railYellowMat,
    );
    hRail.position.set(rx, 2.18, -0.45);
    tiltGroup.add(hRail);
    for (const pz of [1.55, 0.0, -1.55, -2.65]) {
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 1.50, 8)), railYellowMat);
      pole.position.set(rx, 1.43, pz);
      tiltGroup.add(pole);
    }
  }
  // 2 ceiling dome lights
  for (const lz of [0.85, -1.35]) {
    addBox(0.46, 0.03, 0.18, domeLightMat, 0, 2.34, lz);
  }

  // Flush light emitters
  const addEmitter = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    tiltGroup.add(m);
    return m;
  };
  for (const side of [-1, 1] as const) {
    // Front bumper dual round headlights + small round amber turn signal (flush inside modeled recesses)
    addEmitter(new THREE.CircleGeometry(0.068, 16), headLensMat, side * 0.66, 0.67, 3.532);
    addEmitter(new THREE.CircleGeometry(0.062, 16), headLensMat, side * 0.83, 0.67, 3.532);
    addEmitter(new THREE.CircleGeometry(0.042, 14), amberMat, side * 0.96, 0.67, 3.526);
    // Rear vertical red brake/tail light + amber turn signal (flush on modeled rear lamp columns)
    const rearRed = addEmitter(new THREE.PlaneGeometry(0.082, 0.17), tailRedMat, side * 0.96, 1.14, -3.524);
    rearRed.rotation.y = Math.PI;
    const rearAmber = addEmitter(new THREE.PlaneGeometry(0.082, 0.11), amberMat, side * 0.96, 0.99, -3.524);
    rearAmber.rotation.y = Math.PI;
    // Rear red roof clearance markers
    addEmitter(new THREE.SphereGeometry(0.032, 10, 8), tailRedMat, side * 0.96, 2.48, -3.49);
  }
  // Front roof amber clearance markers
  for (const rx of [-0.36, 0, 0.36]) {
    addEmitter(new THREE.SphereGeometry(0.032, 10, 8), amberMat, rx, 2.52, 3.16);
  }

  // Wheel steering & spinning groups
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelKeys: WheelKey[] = ['fl', 'fr', 'rl', 'rr'];
  const defaultCenters: Record<WheelKey, THREE.Vector3> = {
    fl: new THREE.Vector3(0.95, WHEEL_RADIUS, FRONT_AXLE_Z),
    fr: new THREE.Vector3(-0.95, WHEEL_RADIUS, FRONT_AXLE_Z),
    rl: new THREE.Vector3(0.95, WHEEL_RADIUS, REAR_AXLE_Z),
    rr: new THREE.Vector3(-0.95, WHEEL_RADIUS, REAR_AXLE_Z),
  };
  const steerMap = {} as Record<WheelKey, THREE.Group>;
  const spinMap = {} as Record<WheelKey, THREE.Group>;
  for (const wk of wheelKeys) {
    const steerPivot = new THREE.Group();
    steerPivot.position.copy(defaultCenters[wk]);
    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);
    tiltGroup.add(steerPivot);
    steerMap[wk] = steerPivot;
    spinMap[wk] = spinGroup;
    wheels.push(spinGroup);
    if (wk === 'fl' || wk === 'fr') frontSteerPivots.push(steerPivot);
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 52, Math.PI / 5.4, 0.56, 1.35);
      spot.position.set(side * 0.75, 0.67, 3.58);
      spot.target.position.set(side * 0.96, 0.1, 20);
      tiltGroup.add(spot);
      tiltGroup.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    rig.headlightSpots = headlightSpots;
    return headlightSpots;
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headLensMat.emissiveIntensity = headlightsOn ? 2.5 : 0.1;
    tailRedMat.emissiveIntensity = headlightsOn ? 1.85 : 0.08;
    amberMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.3 : 0.08;
    domeLightMat.emissiveIntensity = headlightsOn ? 1.4 : 0.35;
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 6.0 : 0;
    }
  };

  let disposed = false;
  void loadBogdanTemplate()
    .then((tpl) => {
      if (disposed) return;

      // Keep paintMaterial as a clean pure color (no greyTex/origTex map that can turn dark/black)
      if (tpl.origTex) {
        wheelMat.map = tpl.origTex;
        wheelMat.needsUpdate = true;
      }

      if (tpl.bodyGeo) {
        const m = new THREE.Mesh(tpl.bodyGeo, paintMaterial);
        m.name = 'Bohdan_Body';
        m.castShadow = true;
        m.receiveShadow = true;
        tiltGroup.add(m);
      }
      if (tpl.glassGeo) {
        const gm = new THREE.Mesh(tpl.glassGeo, glassMat);
        gm.name = 'Bohdan_Glass';
        tiltGroup.add(gm);
      }
      if (tpl.leftDoorGeo) {
        const m = new THREE.Mesh(tpl.leftDoorGeo, paintMaterial);
        m.name = 'Bohdan_LeftDoor';
        m.castShadow = true;
        m.receiveShadow = true;
        leftDoorPivot.add(m);
      }
      if (tpl.rightDoorGeo) {
        const m = new THREE.Mesh(tpl.rightDoorGeo, paintMaterial);
        m.name = 'Bohdan_RightDoor';
        m.castShadow = true;
        m.receiveShadow = true;
        rightDoorPivot.add(m);
      }
      for (const wk of wheelKeys) {
        const wg = tpl.wheels[wk];
        if (!wg) continue;
        steerMap[wk].position.copy(tpl.wheelCenters[wk]);
        const m = new THREE.Mesh(wg, wheelMat);
        m.name = `Bohdan_Wheel_${wk}`;
        m.castShadow = true;
        m.receiveShadow = true;
        spinMap[wk].add(m);
      }
      rig.wheelRadius = tpl.wheelRadius;
    })
    .catch((err) => {
      console.warn('[BohdanBus] Failed to load Bohdan_Bus_Optimized.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    wheelRadius: WHEEL_RADIUS,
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

  if (includeHeadlightSpots) {
    ensureHeadlightSpots();
  }

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadBogdanBusGlb(): Promise<unknown> {
  return loadBogdanTemplate().catch(() => {});
}
