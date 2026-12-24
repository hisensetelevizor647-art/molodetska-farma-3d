import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/PAZ_3205_New.glb`;

const SCALE = 0.88;
const Y_OFFSET = 1.70 * SCALE;
const WHEEL_RADIUS = 0.53 * SCALE;

interface PazTemplate {
  scene: THREE.Group;
}

let cachedTemplate: PazTemplate | null = null;
let templatePromise: Promise<PazTemplate> | null = null;

function loadPazTemplate(): Promise<PazTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<PazTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        cachedTemplate = { scene: gltf.scene };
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

export function buildPaz3205FromGlb(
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
      roughness: 0.36,
      metalness: 0.14,
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
      side: THREE.DoubleSide,
    }),
  );
  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8dce2,
      roughness: 0.32,
      metalness: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      roughness: 0.90,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x20242a,
      roughness: 0.72,
      metalness: 0.25,
      side: THREE.DoubleSide,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x88bdd6),
      transparent: true,
      opacity: 0.30,
      roughness: 0.08,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const headLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6f9fc,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.12,
      roughness: 0.14,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const amberFrontMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 0.1,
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
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff1e08,
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const modelHolder = new THREE.Group();
  modelHolder.scale.setScalar(SCALE);
  modelHolder.rotation.y = Math.PI;
  modelHolder.position.set(0, Y_OFFSET, 0);
  tiltGroup.add(modelHolder);

  // Simple PAZ-3205 interior salon visible through glass & first-person view
  const seatBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x264b7a, roughness: 0.82 }));
  const railYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.3 }));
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
    parent.add(m);
    return m;
  };
  addBox(tiltGroup, 1.98, 0.06, 6.8, darkTrimMat, 0, 0.86, -0.15);
  addBox(tiltGroup, 1.96, 0.38, 0.48, darkTrimMat, 0, 1.24, 3.25);
  const wheelRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.022, 8, 16)), darkTrimMat);
  wheelRim.position.set(0.62, 1.56, 3.05);
  wheelRim.rotation.x = Math.PI * 0.32;
  tiltGroup.add(wheelRim);
  addBox(tiltGroup, 0.44, 0.48, 0.42, seatBlueMat, 0.62, 1.15, 2.68);
  for (let row = 0; row < 5; row++) {
    const rz = 1.6 - row * 0.96;
    for (const side of [-1, 1] as const) {
      addBox(tiltGroup, 0.46, 0.44, 0.40, seatBlueMat, side * 0.68, 1.12, rz);
      addBox(tiltGroup, 0.46, 0.46, 0.08, seatBlueMat, side * 0.68, 1.48, rz - 0.16);
    }
  }
  addBox(tiltGroup, 1.90, 0.46, 0.44, seatBlueMat, 0, 1.14, -3.35);
  for (const side of [-1, 1] as const) {
    addBox(tiltGroup, 0.03, 0.03, 5.2, railYellowMat, side * 0.42, 2.22, -0.35);
  }

  // Opening driver & passenger door pivots
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(1.18, 1.35, 3.20);
  tiltGroup.add(doorLeftPivot);
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(-1.18, 1.35, 3.20);
  tiltGroup.add(doorRightPivot);

  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 48, Math.PI / 5.4, 0.55, 1.35);
      spot.position.set(side * 0.88, 0.76, 3.45);
      spot.target.position.set(side * 0.92, 0.1, 20);
      tiltGroup.add(spot);
      tiltGroup.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    rig.headlightSpots = headlightSpots;
    return headlightSpots;
  };

  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headLensMat.emissiveIntensity = headlightsOn ? 2.5 : 0.12;
    tailRedMat.emissiveIntensity = headlightsOn ? 1.85 : 0.1;
    amberMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.3 : 0.1;
    amberFrontMat.emissiveIntensity = amberMat.emissiveIntensity;
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 5.6 : 0;
    }
  };

  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  let disposed = false;

  void loadPazTemplate()
    .then(({ scene }) => {
      if (disposed) return;
      const cloned = scene.clone(true);
      const rearAxleMeshes: THREE.Mesh[] = [];
      const frontAxleMeshes: THREE.Mesh[] = [];

      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const nm = (obj.name || '').toLowerCase();
        const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const matName = (origMat?.name || '').toLowerCase();

        obj.castShadow = matName !== '.001';
        obj.receiveShadow = true;

        if (nm === 'object_17' || nm === 'object_18' || nm === 'object_19') {
          frontAxleMeshes.push(obj);
        } else if (nm === 'object_21' || nm === 'object_22' || nm === 'object_23') {
          rearAxleMeshes.push(obj);
        }

        if (matName === 'material') {
          obj.material = nm === 'object_17' || nm === 'object_21' ? rimMat : paintMaterial;
        } else if (matName === '.001') {
          obj.material = glassMat;
        } else if (matName === '.005') {
          obj.material = headLensMat;
        } else if (matName === '.006') {
          obj.material = amberFrontMat;
        } else if (matName === '.007') {
          obj.material = amberMat;
        } else if (matName === '.008') {
          obj.material = tailRedMat;
        } else if (matName === '.013') {
          obj.material = rubberMat;
        } else if (matName === '.002' || matName === '.004' || matName === '.009' || matName === '.011' || matName === '.012') {
          obj.material = darkTrimMat;
        }
      });

      modelHolder.add(cloned);
      tiltGroup.updateMatrixWorld(true);

      // Rear axle spinning wheel group centered at exact rear axle position
      const rearPivot = new THREE.Group();
      rearPivot.position.set(0, 0.466, -1.690);
      tiltGroup.add(rearPivot);
      rearPivot.updateMatrixWorld(true);
      for (const rm of rearAxleMeshes) rearPivot.attach(rm);
      wheels.push(rearPivot);

      // Front axle spinning wheel group centered at exact front axle position
      const frontPivot = new THREE.Group();
      frontPivot.position.set(0, 0.502, 2.367);
      tiltGroup.add(frontPivot);
      frontPivot.updateMatrixWorld(true);
      for (const fm of frontAxleMeshes) frontPivot.attach(fm);
      wheels.push(frontPivot);
    })
    .catch((err) => {
      console.warn('[PAZ-3205] Failed to load PAZ_3205_New.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots,
    wheelRadius: WHEEL_RADIUS,
    paintMaterial,
    glassMat,
    leftDoorPivot: doorLeftPivot,
    rightDoorPivot: doorRightPivot,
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
export function preloadPaz3205Glb(): Promise<unknown> {
  return loadPazTemplate().catch(() => {});
}
