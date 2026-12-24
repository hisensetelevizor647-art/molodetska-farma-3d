import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type { AdditionalVehicleRig } from './buildAdditionalVehicles';

const GLB_URL = `${import.meta.env.BASE_URL}models/JohnDeere_Harvester_New.glb`;
const DRACO_PATH = `${import.meta.env.BASE_URL}draco/`;

const SCALE = 0.85;
const WHEEL_RADIUS = 0.65;
const HINGE_Z = -1.19;

interface HarvesterTemplate {
  scene: THREE.Group;
}

let cachedTemplate: HarvesterTemplate | null = null;
let templatePromise: Promise<HarvesterTemplate> | null = null;

function loadHarvesterTemplate(): Promise<HarvesterTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_PATH);

  const loader = new GLTFLoader();
  loader.setDRACOLoader(dracoLoader);

  templatePromise = new Promise<HarvesterTemplate>((resolve, reject) => {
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

function makeDecalTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#f4c41c';
  ctx.fillRect(0, 14, c.width, 68);
  ctx.fillStyle = '#14171a';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildForestHarvesterFromGlb(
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

  // Paintable John Deere green material (recolored live by FarmSceneManager)
  const paintMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      roughness: 0.38,
      metalness: 0.14,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
      side: THREE.DoubleSide,
    }),
  );
  const jdYellow = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4c41c,
      roughness: 0.42,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
  );
  const darkMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262c,
      roughness: 0.68,
      metalness: 0.32,
      side: THREE.DoubleSide,
    }),
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x181a1e,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  const lampBackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.1,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8ec2d8),
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.08,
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
      side: THREE.FrontSide,
      toneMapped: false,
    }),
  );
  const amberFrontMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 0.08,
      roughness: 0.2,
      metalness: 0.05,
      side: THREE.FrontSide,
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
  const beaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xff9d00,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.08,
      toneMapped: false,
    }),
  );

  // Model holder rotated 180° around Y (+Z forward), scaled by 0.85, grounded at y=0
  const modelHolder = new THREE.Group();
  modelHolder.scale.setScalar(SCALE);
  modelHolder.rotation.y = Math.PI;
  modelHolder.position.set(0, -0.008, 1.15);
  tiltGroup.add(modelHolder);

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // Articulated center-pivot frames ("переломка" like T-150K)
  const frontFramePivot = new THREE.Group();
  frontFramePivot.position.set(0, 0, HINGE_Z);
  tiltGroup.add(frontFramePivot);
  const frontHalf = new THREE.Group();
  frontHalf.position.set(0, 0, -HINGE_Z);
  frontFramePivot.add(frontHalf);

  const rearFramePivot = new THREE.Group();
  rearFramePivot.position.set(0, 0, HINGE_Z);
  tiltGroup.add(rearFramePivot);
  const rearHalf = new THREE.Group();
  rearHalf.position.set(0, 0, -HINGE_Z);
  rearFramePivot.add(rearHalf);

  // Opening Left & Right Cab Door Pivots (matching cab outer edges in game space)
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(0.61, 1.70, 0.28);
  frontHalf.add(doorLeftPivot);
  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(-0.58, 1.70, 0.28);
  frontHalf.add(doorRightPivot);

  // Rotating amber roof beacon seated flush dead-center on actual roof panel (roof_cab_i_terior_0: y=3.448, z=-0.82)
  const beaconBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.09, 0.045, 14)), lampBackMat);
  beaconBase.position.set(0, 3.46, -0.82);
  frontHalf.add(beaconBase);
  const beaconMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.076, 0.16, 12)), beaconMat);
  beaconMesh.position.set(0, 3.55, -0.82);
  frontHalf.add(beaconMesh);

  // Articulated forestry crane manipulator pivots matching exact measured game-space joints:
  // turret pin (0, 1.38, 1.45) -> elbow (0, 2.85, 5.75) -> wrist (0, 0.62, 3.97)
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 1.38, 1.45);
  frontHalf.add(turretPivot);
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 0, 0);
  turretPivot.add(boomPivot);
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, 1.47, 4.30);
  boomPivot.add(stickPivot);
  const headPivot = new THREE.Group();
  headPivot.position.set(0, -2.23, -1.78);
  stickPivot.add(headPivot);

  const sawSparkMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  );
  const sawSpark = new THREE.Mesh(track(new THREE.RingGeometry(0.18, 0.42, 10)), sawSparkMat);
  sawSpark.rotation.x = Math.PI / 2;
  sawSpark.visible = false;
  headPivot.add(sawSpark);
  const setHeadAction = (active: boolean, elapsedSec: number) => {
    sawSpark.visible = active;
    if (active) {
      headPivot.rotation.z = Math.sin(elapsedSec * 28) * 0.08;
      const sc = 0.85 + Math.sin(elapsedSec * 36) * 0.25;
      sawSpark.scale.set(sc, sc, 1);
      sawSpark.rotation.z = elapsedSec * 14;
    } else {
      headPivot.rotation.z = 0;
    }
  };

  // Rear red/amber taillight clusters flush on rear engine hood
  for (const side of [-1, 1] as const) {
    addBox(rearHalf, 0.24, 0.09, 0.055, lampBackMat, side * 0.48, 1.48, -3.72);
    addBox(rearHalf, 0.12, 0.065, 0.014, tailRedMat, side * 0.44, 1.48, -3.752);
    addBox(rearHalf, 0.075, 0.065, 0.014, amberMat, side * 0.545, 1.48, -3.752);
  }

  // Crisp yellow "JOHN DEERE 1270G" side hood decals on both sides of rear engine hood
  const decalTex = track(makeDecalTexture('JOHN DEERE 1270G'));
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
    const decal = new THREE.Mesh(track(new THREE.PlaneGeometry(0.96, 0.17)), decalMat);
    decal.position.set(side * 0.505, 1.92, -2.17);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    rearHalf.add(decal);
  }

  // Headlight SpotLights
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = null;
  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (headlightSpots) return headlightSpots;
    const spots: THREE.SpotLight[] = [];
    for (const side of [-1, 1] as const) {
      const spot = new THREE.SpotLight(0xfff1cf, 0, 52, Math.PI / 5.2, 0.54, 1.35);
      spot.position.set(side * 0.46, 1.12, 2.02);
      spot.target.position.set(side * 0.58, 0.1, 20);
      frontHalf.add(spot);
      frontHalf.add(spot.target);
      spots.push(spot);
    }
    headlightSpots = [spots[0], spots[1]];
    rig.headlightSpots = headlightSpots;
    return headlightSpots;
  };

  const roofBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8fc,
      emissive: 0xfff3cf,
      emissiveIntensity: 0.15,
      roughness: 0.14,
      metalness: 0.08,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  const setLightingState = (headlightsOn: boolean, blinkOn: boolean) => {
    headLensMat.emissiveIntensity = headlightsOn ? 2.5 : 0.1;
    roofBulbMat.emissiveIntensity = headlightsOn ? 2.6 : 0.15;
    tailRedMat.emissiveIntensity = headlightsOn ? 1.85 : 0.08;
    amberMat.emissiveIntensity = blinkOn ? 2.4 : headlightsOn ? 0.3 : 0.08;
    amberFrontMat.emissiveIntensity = amberMat.emissiveIntensity;
    beaconMat.emissiveIntensity = blinkOn ? 2.4 : 0.45;
    if (headlightSpots) {
      for (const sp of headlightSpots) sp.intensity = headlightsOn ? 6.0 : 0;
    }
  };

  const wheels: THREE.Group[] = [];
  let disposed = false;
  void loadHarvesterTemplate()
    .then(({ scene }) => {
      if (disposed) return;
      const cloned = scene.clone(true);
      const boomMeshes: THREE.Mesh[] = [];
      const stickMeshes: THREE.Mesh[] = [];
      const headMeshes: THREE.Mesh[] = [];
      const frontTires: THREE.Mesh[] = [];
      const frontRims: THREE.Mesh[] = [];
      const rearTires: THREE.Mesh[] = [];
      const rearRims: THREE.Mesh[] = [];
      const frontBodyMeshes: THREE.Mesh[] = [];
      const rearBodyMeshes: THREE.Mesh[] = [];
      const otherMeshes: THREE.Mesh[] = [];

      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const nm = (obj.name || '').toLowerCase();
        const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const matName = (origMat?.name || '').toLowerCase();

        // Hide micro screw/bolt clutter to keep rendering fast
        if (nm.includes('screw') || nm.includes('bolt')) {
          obj.visible = false;
          return;
        }

        obj.castShadow = matName !== 'glasses';
        obj.receiveShadow = true;

        if (matName === 'glasses') {
          obj.material = glassMat;
          frontBodyMeshes.push(obj);
        } else if (matName === 'harvester_arm') {
          obj.material = jdYellow;
          headMeshes.push(obj);
        } else if (matName === 'front_arm_2') {
          obj.material = paintMaterial;
          boomMeshes.push(obj);
        } else if (matName === 'front_arm_1') {
          obj.material = paintMaterial;
          if (nm.includes('arm_part_big') || nm.includes('front_wire_2')) {
            stickMeshes.push(obj);
          } else {
            boomMeshes.push(obj);
          }
        } else if (matName === 'cab') {
          obj.material = paintMaterial;
          frontBodyMeshes.push(obj);
        } else if (matName === 'rear_hood') {
          obj.material = nm.includes('exhaust') || nm.includes('exhasut') || nm.includes('handle') ? darkMetal : paintMaterial;
          rearBodyMeshes.push(obj);
        } else if (matName === 'front_wheels') {
          const isRim = nm.includes('rim');
          obj.material = isRim ? jdYellow : rubberMat;
          if (isRim) frontRims.push(obj);
          else frontTires.push(obj);
        } else if (matName === 'rear_wheels') {
          const isRim = nm.includes('rim');
          obj.material = isRim ? jdYellow : rubberMat;
          if (isRim) rearRims.push(obj);
          else rearTires.push(obj);
        } else if (nm.includes('light_bulp') || nm.includes('lamp_inside')) {
          obj.material = roofBulbMat;
          frontBodyMeshes.push(obj);
        } else {
          obj.material = darkMetal;
          if (matName === 'cab_i_terior') frontBodyMeshes.push(obj);
          else otherMeshes.push(obj);
        }
      });

      modelHolder.add(cloned);
      tiltGroup.updateMatrixWorld(true);

      const tmpBox = new THREE.Box3();
      const tmpCenter = new THREE.Vector3();

      for (const m of frontBodyMeshes) frontHalf.attach(m);
      for (const m of rearBodyMeshes) rearHalf.attach(m);
      for (const m of otherMeshes) {
        tmpBox.setFromObject(m).getCenter(tmpCenter);
        if (tmpCenter.z < HINGE_Z) rearHalf.attach(m);
        else frontHalf.attach(m);
      }

      for (const bm of boomMeshes) boomPivot.attach(bm);
      for (const sm of stickMeshes) stickPivot.attach(sm);
      for (const hm of headMeshes) headPivot.attach(hm);

      const attachWheelSet = (tires: THREE.Mesh[], rims: THREE.Mesh[], parentHalf: THREE.Group) => {
        const rimEntries = rims.map((rim) => ({
          rim,
          center: new THREE.Box3().setFromObject(rim).getCenter(new THREE.Vector3()),
          used: false,
        }));
        for (const tire of tires) {
          const tc = new THREE.Box3().setFromObject(tire).getCenter(new THREE.Vector3());
          const wg = new THREE.Group();
          wg.position.copy(parentHalf.worldToLocal(tc.clone()));
          parentHalf.add(wg);
          wg.updateMatrixWorld(true);
          wg.attach(tire);
          for (const entry of rimEntries) {
            if (!entry.used && tc.distanceTo(entry.center) < 0.45) {
              wg.attach(entry.rim);
              entry.used = true;
            }
          }
          wheels.push(wg);
        }
      };

      attachWheelSet(frontTires, frontRims, frontHalf);
      attachWheelSet(rearTires, rearRims, rearHalf);
    })
    .catch((err) => {
      console.warn('[JD-1270G-New] Failed to load JohnDeere_Harvester_New.glb:', err);
    });

  const rig: AdditionalVehicleRig = {
    root,
    tiltGroup,
    wheels,
    frontSteerPivots: [],
    frontFramePivot,
    rearFramePivot,
    wheelRadius: WHEEL_RADIUS,
    paintMaterial,
    glassMat,
    leftDoorPivot: doorLeftPivot,
    rightDoorPivot: doorRightPivot,
    headlightSpots,
    ensureHeadlightSpots,
    craneRig: { turretPivot, boomPivot, stickPivot, headPivot, setHeadAction },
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
export function preloadForestHarvesterGlb(): Promise<unknown> {
  return loadHarvesterTemplate().catch(() => {});
}
