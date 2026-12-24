import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CargoType } from '../game/types';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/Maz_500.glb`;

// Proper rotation (det=+1): gx = z*0.80, gy = (y-0.19)*0.80, gz = -(x+2.0)*0.80
const GAME_TRANSFORM = new THREE.Matrix4()
  .makeScale(0.80, 0.80, 0.80)
  .multiply(new THREE.Matrix4().makeTranslation(0, -0.19, 0))
  .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))
  .multiply(new THREE.Matrix4().makeTranslation(2.0, 0, 0));

const FRONT_AXLE_Z = 1.53;
const REAR_AXLE_Z = -1.463;
const WHEEL_RADIUS = 0.54;
const LEFT_DOOR_HINGE = new THREE.Vector3(1.20, 0, 2.22);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-1.20, 0, 2.22);

type WheelKey = 'fl' | 'fr' | 'rl' | 'rr';

interface MazPart {
  geo: THREE.BufferGeometry;
  matName: string;
}

interface Maz500Template {
  parts: MazPart[];
  leftDoorParts: MazPart[];
  rightDoorParts: MazPart[];
  wheels: Record<WheelKey, MazPart[]>;
  wheelCenters: Record<WheelKey, THREE.Vector3>;
  wheelRadius: number;
}

let cachedTemplate: Maz500Template | null = null;
let templatePromise: Promise<Maz500Template> | null = null;

function buildSubsetGeometry(
  src: THREE.BufferGeometry,
  triIndices: number[],
): THREE.BufferGeometry | null {
  if (triIndices.length === 0) return null;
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
  geo.setIndex(outIdx);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function loadMaz500Template(): Promise<Maz500Template> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<Maz500Template>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const tmpMat = new THREE.Matrix4();
        const parts: MazPart[] = [];
        const leftDoorParts: MazPart[] = [];
        const rightDoorParts: MazPart[] = [];
        const wheels: Maz500Template['wheels'] = { fl: [], fr: [], rl: [], rr: [] };
        const wheelBoxes: Record<WheelKey, THREE.Box3> = {
          fl: new THREE.Box3(),
          fr: new THREE.Box3(),
          rl: new THREE.Box3(),
          rr: new THREE.Box3(),
        };
        const wheelCenters: Maz500Template['wheelCenters'] = {
          fl: new THREE.Vector3(1.00, WHEEL_RADIUS, FRONT_AXLE_Z),
          fr: new THREE.Vector3(-1.00, WHEEL_RADIUS, FRONT_AXLE_Z),
          rl: new THREE.Vector3(0.95, WHEEL_RADIUS, REAR_AXLE_Z),
          rr: new THREE.Vector3(-0.95, WHEEL_RADIUS, REAR_AXLE_Z),
        };

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const matName = (mat?.name || '').toLowerCase();

          tmpMat.multiplyMatrices(GAME_TRANSFORM, obj.matrixWorld);
          const geo = obj.geometry.clone();
          geo.applyMatrix4(tmpMat);

          const pos = geo.getAttribute('position') as THREE.BufferAttribute;
          const idx = geo.getIndex();
          const triCount = idx ? idx.count / 3 : pos.count / 3;
          const getIdx = (k: number) => (idx ? idx.getX(k) : k);

          const isWheelMat = matName === 'standard11' || matName === 'standard3' || matName === 'standard31';
          const isDoorMat = matName === 'standard1' || matName === 'standard2' || matName === 'standard211';
          const isGlass = matName === 'standard211';

          if (!isWheelMat && !isDoorMat) {
            geo.computeBoundingBox();
            geo.computeBoundingSphere();
            parts.push({ geo, matName });
            return;
          }

          const isVertInWheel = (vi: number, zc: number, xMin: number, sign: 1 | -1) => {
            const vx = pos.getX(vi), vy = pos.getY(vi), vz = pos.getZ(vi);
            return Math.hypot(vz - zc, vy - WHEEL_RADIUS) < 0.58 && (sign > 0 ? vx > xMin : vx < -xMin);
          };

          const b: Record<WheelKey | 'body' | 'dl' | 'dr', number[]> = {
            fl: [], fr: [], rl: [], rr: [], body: [], dl: [], dr: [],
          };

          for (let t = 0; t < triCount; t++) {
            const i0 = getIdx(t * 3), i1 = getIdx(t * 3 + 1), i2 = getIdx(t * 3 + 2);
            if (isWheelMat && isVertInWheel(i0, FRONT_AXLE_Z, 0.72, 1) && isVertInWheel(i1, FRONT_AXLE_Z, 0.72, 1) && isVertInWheel(i2, FRONT_AXLE_Z, 0.72, 1)) {
              b.fl.push(i0, i1, i2);
            } else if (isWheelMat && isVertInWheel(i0, FRONT_AXLE_Z, 0.72, -1) && isVertInWheel(i1, FRONT_AXLE_Z, 0.72, -1) && isVertInWheel(i2, FRONT_AXLE_Z, 0.72, -1)) {
              b.fr.push(i0, i1, i2);
            } else if (isWheelMat && isVertInWheel(i0, REAR_AXLE_Z, 0.62, 1) && isVertInWheel(i1, REAR_AXLE_Z, 0.62, 1) && isVertInWheel(i2, REAR_AXLE_Z, 0.62, 1)) {
              b.rl.push(i0, i1, i2);
            } else if (isWheelMat && isVertInWheel(i0, REAR_AXLE_Z, 0.62, -1) && isVertInWheel(i1, REAR_AXLE_Z, 0.62, -1) && isVertInWheel(i2, REAR_AXLE_Z, 0.62, -1)) {
              b.rr.push(i0, i1, i2);
            } else if (isDoorMat) {
              const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
              const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
              const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
              const xThr = isGlass ? 0.85 : 0.95;
              const yMin = isGlass ? 1.50 : 0.85;
              if (cx > xThr && cy > yMin && cy < 2.45 && cz > 0.82 && cz < 2.20) b.dl.push(i0, i1, i2);
              else if (cx < -xThr && cy > yMin && cy < 2.45 && cz > 0.82 && cz < 2.20) b.dr.push(i0, i1, i2);
              else b.body.push(i0, i1, i2);
            } else {
              b.body.push(i0, i1, i2);
            }
          }

          for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
            const g = buildSubsetGeometry(geo, b[wk]);
            if (g && g.boundingBox) {
              wheelBoxes[wk].union(g.boundingBox);
              wheels[wk].push({ geo: g, matName });
            }
          }
          const bg = buildSubsetGeometry(geo, b.body);
          if (bg) parts.push({ geo: bg, matName });
          const lg = buildSubsetGeometry(geo, b.dl);
          if (lg) {
            lg.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
            lg.computeBoundingBox(); lg.computeBoundingSphere();
            leftDoorParts.push({ geo: lg, matName });
          }
          const rg = buildSubsetGeometry(geo, b.dr);
          if (rg) {
            rg.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
            rg.computeBoundingBox(); rg.computeBoundingSphere();
            rightDoorParts.push({ geo: rg, matName });
          }
          geo.dispose();
        });

        let maxR = 0;
        for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
          if (!wheelBoxes[wk].isEmpty()) {
            const r = (wheelBoxes[wk].max.y - wheelBoxes[wk].min.y) * 0.5;
            if (r > maxR) maxR = r;
            wheelBoxes[wk].getCenter(wheelCenters[wk]);
          }
        }
        const wheelRadius = maxR > 0.25 ? maxR : WHEEL_RADIUS;
        for (const wk of ['fl', 'fr', 'rl', 'rr'] as WheelKey[]) {
          wheelCenters[wk].y = wheelRadius;
          for (const part of wheels[wk]) {
            part.geo.translate(-wheelCenters[wk].x, -wheelCenters[wk].y, -wheelCenters[wk].z);
            part.geo.computeBoundingBox();
            part.geo.computeBoundingSphere();
          }
        }

        cachedTemplate = { parts, leftDoorParts, rightDoorParts, wheels, wheelCenters, wheelRadius };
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

export function buildMaz500FromGlb(
  variant: 'flatbed' | 'tipper' | 'tractor',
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
      metalness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const creamWhite = track(
    new THREE.MeshStandardMaterial({ color: 0xf1efe6, roughness: 0.48, metalness: 0.08, side: THREE.DoubleSide }),
  );
  const darkMetal = track(
    new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.65, metalness: 0.5, side: THREE.DoubleSide }),
  );
  const greySteel = track(
    new THREE.MeshStandardMaterial({ color: 0x565c64, roughness: 0.58, metalness: 0.42, side: THREE.DoubleSide }),
  );
  const matteBlack = track(
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85, metalness: 0.15, side: THREE.DoubleSide }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ec5d8),
      transparent: true,
      opacity: 0.38,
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

  const pickMat = (matName: string): THREE.Material => {
    if (matName === 'standard1') return paintMaterial;
    if (matName === 'standard2') return creamWhite;
    if (matName === 'standard21' || matName === 'standard211') return glassMat;
    if (matName === 'standard') return headLensMat;
    if (matName === 'standard12') return amberMat;
    if (matName === 'standard311') return tailRedMat;
    if (matName === 'standard3') return greySteel;
    if (matName === 'standard11' || matName === 'standard31') return matteBlack;
    return darkMetal;
  };

  // Door pivots
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.copy(LEFT_DOOR_HINGE);
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.copy(RIGHT_DOOR_HINGE);
  tiltGroup.add(leftDoorPivot, rightDoorPivot);

  // Built-in GLB headlight lenses (matName === 'standard') already sit at exact (side * 0.795, 1.231, 2.517..2.564)
  // so no duplicate floating CircleGeometry discs are added here.

  // Distinct superstructures behind the cab (z < 0.55)
  const addBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    tiltGroup.add(m);
    return m;
  };

  let setCargo: ((cargo: CargoType) => void) | undefined;

  if (variant === 'flatbed' || variant === 'tipper') {
    const isTipper = variant === 'tipper';
    const bedW = isTipper ? 2.38 : 2.42;
    const bedH = isTipper ? 0.86 : 0.72;
    // Start strictly behind the vertical spare wheel (z ∈ [0.222, 0.629]) so bed front wall sits at z = +0.18
    const bedLen = isTipper ? 2.92 : 3.00;
    const bedZ = isTipper ? -1.28 : -1.32;
    const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x7c5837, roughness: 0.88 }));

    // Floor (y ∈ [1.00, 1.12], strictly inset so zero coplanar z-fighting with walls)
    addBox(bedW - 0.04, 0.12, bedLen - 0.04, isTipper ? darkMetal : woodMat, 0, 1.06, bedZ);
    // Side walls (start cleanly at y = 1.12)
    for (const side of [-1, 1] as const) {
      addBox(0.08, bedH, bedLen, paintMaterial, side * (bedW * 0.5 - 0.04), 1.12 + bedH * 0.5, bedZ);
      // Vertical ribs strictly outside side walls (zero z-fighting)
      for (const rz of [-0.30, -1.28, -2.26]) {
        addBox(0.036, bedH - 0.02, 0.07, darkMetal, side * (bedW * 0.5 + 0.018), 1.12 + bedH * 0.5, rz);
      }
    }
    // Front & rear walls (strictly inset between side walls — zero corner z-fighting)
    addBox(bedW - 0.165, bedH, 0.09, paintMaterial, 0, 1.12 + bedH * 0.5, bedZ + bedLen * 0.5 - 0.045);
    addBox(bedW - 0.165, bedH, 0.09, paintMaterial, 0, 1.12 + bedH * 0.5, bedZ - bedLen * 0.5 + 0.045);
    if (isTipper) {
      // Cab-guard canopy overhang cleanly above front wall
      addBox(bedW - 0.02, 0.08, 0.52, paintMaterial, 0, 1.12 + bedH + 0.045, bedZ + bedLen * 0.5 + 0.22);
    }

    // Visible cargo meshes
    const grainMat = track(new THREE.MeshStandardMaterial({ color: 0xe2c35a, roughness: 0.92 }));
    const sunMat = track(new THREE.MeshStandardMaterial({ color: 0x26231d, roughness: 0.88 }));
    const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 }));

    const grainMesh = new THREE.Mesh(track(new THREE.BoxGeometry(bedW - 0.22, 0.42, bedLen - 0.24)), grainMat);
    grainMesh.position.set(0, 1.46, bedZ);
    grainMesh.visible = false;
    tiltGroup.add(grainMesh);

    const sunMesh = new THREE.Mesh(track(new THREE.BoxGeometry(bedW - 0.22, 0.42, bedLen - 0.24)), sunMat);
    sunMesh.position.set(0, 1.46, bedZ);
    sunMesh.visible = false;
    tiltGroup.add(sunMesh);

    const hayGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const bale = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.42, 0.42, 0.96, 12)).rotateZ(Math.PI / 2),
        grainMat,
      );
      bale.position.set(i % 2 === 0 ? -0.50 : 0.50, 1.54, bedZ + (i < 2 ? 0.65 : -0.65));
      hayGroup.add(bale);
    }
    hayGroup.visible = false;
    tiltGroup.add(hayGroup);

    const timberGroup = new THREE.Group();
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const log = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.20, 0.20, bedLen - 0.2, 10)).rotateX(Math.PI / 2),
          timberMat,
        );
        log.position.set(col * 0.48, 1.42 + row * 0.36, bedZ);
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
  } else {
    // Semi-tractor (maz_504): steel catwalk, fifth-wheel coupling saddle & vertical spare wheel
    addBox(1.88, 0.08, 1.12, darkMetal, 0, 1.02, -0.05);
    const saddle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.50, 0.14, 18)), darkMetal);
    saddle.position.set(0, 1.16, -1.46);
    saddle.castShadow = true;
    tiltGroup.add(saddle);
    const spare = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 18)).rotateZ(Math.PI / 2), matteBlack);
    spare.position.set(0, 1.52, 0.24);
    spare.castShadow = true;
    tiltGroup.add(spare);
  }

  // Wheels
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelKeys: WheelKey[] = ['fl', 'fr', 'rl', 'rr'];
  const defaultCenters: Record<WheelKey, THREE.Vector3> = {
    fl: new THREE.Vector3(1.00, WHEEL_RADIUS, FRONT_AXLE_Z),
    fr: new THREE.Vector3(-1.00, WHEEL_RADIUS, FRONT_AXLE_Z),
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
      spot.position.set(side * 0.795, 1.231, 2.58);
      spot.target.position.set(side * 0.86, 0.1, 19);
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
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 6.0 : 0;
    }
  };

  let disposed = false;
  void loadMaz500Template()
    .then((tpl) => {
      if (disposed) return;
      for (const p of tpl.parts) {
        const m = new THREE.Mesh(p.geo, pickMat(p.matName));
        m.castShadow = p.matName !== 'standard21' && p.matName !== 'standard211';
        m.receiveShadow = true;
        tiltGroup.add(m);
      }
      for (const p of tpl.leftDoorParts) {
        const m = new THREE.Mesh(p.geo, pickMat(p.matName));
        m.castShadow = p.matName !== 'standard211';
        m.receiveShadow = true;
        leftDoorPivot.add(m);
      }
      for (const p of tpl.rightDoorParts) {
        const m = new THREE.Mesh(p.geo, pickMat(p.matName));
        m.castShadow = p.matName !== 'standard211';
        m.receiveShadow = true;
        rightDoorPivot.add(m);
      }
      for (const wk of wheelKeys) {
        steerMap[wk].position.copy(tpl.wheelCenters[wk]);
        for (const p of tpl.wheels[wk]) {
          const m = new THREE.Mesh(p.geo, pickMat(p.matName));
          m.castShadow = true;
          m.receiveShadow = true;
          spinMap[wk].add(m);
        }
      }
      rig.wheelRadius = tpl.wheelRadius;
    })
    .catch((err) => {
      console.warn('[MAZ-500] Failed to load Maz_500.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    leftDoorPivot,
    rightDoorPivot,
    setCargo,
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

  if (includeHeadlightSpots) ensureHeadlightSpots();

  return rig;
}

/** Pre-warm the GLB template cache so vehicles spawn complete instead of half-built. */
export function preloadMaz500Glb(): Promise<unknown> {
  return loadMaz500Template().catch(() => {});
}
