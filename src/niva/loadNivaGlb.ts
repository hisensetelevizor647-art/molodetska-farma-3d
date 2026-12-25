import * as THREE from 'three';
import { createSharedGltfLoader } from '../vehicles/sharedGltfLoader';
import { buildRoundedBlackBumper, type NivaBodyParts } from './buildBodyShell';
import { createNivaWheel } from './buildWheelAndChassis';
import { NIVA_SPECS, type PaintPresetId } from './config';
import type { NivaMaterials } from './materials';
import type { NivaTextures } from './textures';
import type { NivaVehicleRig } from './buildNivaVehicle';

const GLB_URL = `${import.meta.env.BASE_URL}models/Lada_Niva_Optimized.glb`;

// Exact centered game-space wheel positions matching Lada_Niva_Optimized.glb wheel wells
const NIVA_GLB_TRACK_HALF_X = 0.7125;
const NIVA_GLB_FRONT_AXLE_Z = 1.15;
const NIVA_GLB_REAR_AXLE_Z = -1.15;
const NIVA_GLB_WHEEL_R = NIVA_SPECS.wheelRadius;

const LEFT_DOOR_HINGE = new THREE.Vector3(0.78, 0, 0.62);
const RIGHT_DOOR_HINGE = new THREE.Vector3(-0.78, 0, 0.62);

interface NivaPart {
  name: string;
  geometry: THREE.BufferGeometry;
  matName: string;
  origMaterial: THREE.Material | null;
  side: 'body' | 'leftDoor' | 'rightDoor';
}

function buildSubsetGeo(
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

function splitDoorGeo(
  src: THREE.BufferGeometry,
): { body: THREE.BufferGeometry | null; leftDoor: THREE.BufferGeometry | null; rightDoor: THREE.BufferGeometry | null } {
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const idx = src.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const getIdx = (k: number) => (idx ? idx.getX(k) : k);

  const bodyTris: number[] = [];
  const leftTris: number[] = [];
  const rightTris: number[] = [];

  const inZone = (vi: number, sign: 1 | -1) => {
    const vx = pos.getX(vi);
    const vy = pos.getY(vi);
    const vz = pos.getZ(vi);
    return (
      (sign > 0 ? vx > 0.54 : vx < -0.54) &&
      vy > 0.30 &&
      vy < 1.56 &&
      vz > -0.58 &&
      vz < 0.64
    );
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = getIdx(t * 3);
    const i1 = getIdx(t * 3 + 1);
    const i2 = getIdx(t * 3 + 2);
    if (inZone(i0, 1) && inZone(i1, 1) && inZone(i2, 1)) {
      leftTris.push(i0, i1, i2);
    } else if (inZone(i0, -1) && inZone(i1, -1) && inZone(i2, -1)) {
      rightTris.push(i0, i1, i2);
    } else {
      bodyTris.push(i0, i1, i2);
    }
  }

  const leftDoor = buildSubsetGeo(src, leftTris);
  if (leftDoor) {
    leftDoor.translate(-LEFT_DOOR_HINGE.x, -LEFT_DOOR_HINGE.y, -LEFT_DOOR_HINGE.z);
    leftDoor.computeBoundingBox();
    leftDoor.computeBoundingSphere();
  }
  const rightDoor = buildSubsetGeo(src, rightTris);
  if (rightDoor) {
    rightDoor.translate(-RIGHT_DOOR_HINGE.x, -RIGHT_DOOR_HINGE.y, -RIGHT_DOOR_HINGE.z);
    rightDoor.computeBoundingBox();
    rightDoor.computeBoundingSphere();
  }

  return {
    body: bodyTris.length === triCount ? src : buildSubsetGeo(src, bodyTris),
    leftDoor,
    rightDoor,
  };
}

let cachedParts: NivaPart[] | null = null;
let loadPromise: Promise<NivaPart[]> | null = null;

function loadNivaParts(): Promise<NivaPart[]> {
  if (cachedParts) return Promise.resolve(cachedParts);
  if (loadPromise) return loadPromise;

  const loader = createSharedGltfLoader();
  loadPromise = new Promise<NivaPart[]>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        try {
          const parts: NivaPart[] = [];
          gltf.scene.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
            const mat = Array.isArray(obj.material)
              ? obj.material[0] ?? null
              : obj.material ?? null;
            const matName = (mat?.name || obj.name || '').toLowerCase();
            const geo = obj.geometry;
            if (!geo.boundingBox) geo.computeBoundingBox();
            if (!geo.boundingSphere) geo.computeBoundingSphere();
            const split = splitDoorGeo(geo);
            if (split.body) {
              parts.push({
                name: obj.name || matName,
                geometry: split.body,
                matName,
                origMaterial: mat,
                side: 'body',
              });
            }
            if (split.leftDoor) {
              parts.push({
                name: `${obj.name || matName}_LeftDoor`,
                geometry: split.leftDoor,
                matName,
                origMaterial: mat,
                side: 'leftDoor',
              });
            }
            if (split.rightDoor) {
              parts.push({
                name: `${obj.name || matName}_RightDoor`,
                geometry: split.rightDoor,
                matName,
                origMaterial: mat,
                side: 'rightDoor',
              });
            }
          });
          cachedParts = parts;
          resolve(parts);
        } catch (err) {
          loadPromise = null;
          reject(err);
        }
      },
      undefined,
      (err) => {
        loadPromise = null;
        reject(err);
      },
    );
  });

  return loadPromise;
}

function makeEmptyBodyParts(): NivaBodyParts {
  return {
    bodyShellGroup: new THREE.Group(),
    hoodPivot: new THREE.Group(),
    tailgatePivot: new THREE.Group(),
    doorLeftPivot: new THREE.Group(),
    doorRightPivot: new THREE.Group(),
    frontBumperGroup: new THREE.Group(),
    rearBumperGroup: new THREE.Group(),
    grilleGroup: new THREE.Group(),
    interiorGroup: new THREE.Group(),
    engineGroup: new THREE.Group(),
  };
}

/**
 * Builds a complete Lada Niva 2121 from the optimized GLB with dynamic paint recoloring
 * across all 6 presets, working headlights/brow blinkers/taillights, gleaming chrome,
 * transparent cab glass, and 4 spinning/front-steering Niva wheels.
 */
export function buildNivaFromGlb(
  mats: NivaMaterials,
  textures: NivaTextures,
  opts?: {
    paintId?: PaintPresetId;
    includeHeadlightSpots?: boolean;
  },
): NivaVehicleRig {
  const paintMat = opts?.paintId
    ? mats.createCarPaintMaterial(opts.paintId)
    : mats.bodyPaint;
  paintMat.side = THREE.DoubleSide;

  const scopedMats: NivaMaterials = {
    ...mats,
    bodyPaint: paintMat,
  };

  // Translucent tinted cab glass so the detailed interior & seated farmer are clearly visible
  const cabGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x9ec5d8),
    transparent: true,
    opacity: 0.34,
    roughness: 0.08,
    metalness: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Ensure shared lamp/trim materials render cleanly double-sided on GLB faces
  mats.headlightGlass.side = THREE.DoubleSide;
  mats.headlightGlass.depthWrite = false;
  mats.headlightBulb.side = THREE.DoubleSide;
  mats.headlightBulb.toneMapped = false;
  mats.turnSignalAmber.side = THREE.DoubleSide;
  mats.turnSignalAmber.toneMapped = false;
  mats.positionLampWhite.side = THREE.DoubleSide;
  mats.positionLampWhite.toneMapped = false;
  mats.taillightRed.side = THREE.DoubleSide;
  mats.taillightRed.toneMapped = false;
  mats.taillightAmber.side = THREE.DoubleSide;
  mats.taillightAmber.toneMapped = false;
  mats.chrome.side = THREE.DoubleSide;
  mats.brushedAluminum.side = THREE.DoubleSide;
  mats.chassisSteel.side = THREE.DoubleSide;
  mats.matteBlackPlastic.side = THREE.DoubleSide;
  mats.rubberTrim.side = THREE.DoubleSide;
  mats.seatMaterial.side = THREE.DoubleSide;
  mats.interiorHeadliner.side = THREE.DoubleSide;

  const root = new THREE.Group();
  root.name = 'Vehicle_niva_GLB';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const nivaShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 4.4),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  nivaShadow.rotation.x = -Math.PI / 2;
  nivaShadow.position.y = 0.015;
  root.add(nivaShadow);

  const body = makeEmptyBodyParts();
  body.doorLeftPivot.position.copy(LEFT_DOOR_HINGE);
  body.doorRightPivot.position.copy(RIGHT_DOOR_HINGE);
  body.bodyShellGroup.add(body.doorLeftPivot, body.doorRightPivot);

  // Heavy-duty rounded matte-black front off-road bumper + bullbar ("кенгурятник")
  const frontBumper = buildRoundedBlackBumper(true, scopedMats);
  frontBumper.position.set(0, 0.04, -0.09);
  frontBumper.scale.set(0.97, 1.0, 1.0);
  body.frontBumperGroup.add(frontBumper);
  body.bodyShellGroup.add(body.frontBumperGroup);

  tiltGroup.add(body.bodyShellGroup);

  // Subtle round glowing headlight emitter discs seated cleanly inside the round bezels
  const bulbDiscGeo = new THREE.CircleGeometry(0.072, 20);
  for (const side of [-1, 1]) {
    const disc = new THREE.Mesh(bulbDiscGeo, mats.headlightBulb);
    disc.position.set(side * 0.565, 0.692, 1.662);
    body.bodyShellGroup.add(disc);
  }

  // 4 spinning & front-steering Niva wheels centered cleanly inside the GLB wheel arches
  const wheelFL = createNivaWheel(scopedMats, true, true);
  wheelFL.steerPivot.position.set(NIVA_GLB_TRACK_HALF_X, NIVA_GLB_WHEEL_R, NIVA_GLB_FRONT_AXLE_Z);
  const wheelFR = createNivaWheel(scopedMats, true, false);
  wheelFR.steerPivot.position.set(-NIVA_GLB_TRACK_HALF_X, NIVA_GLB_WHEEL_R, NIVA_GLB_FRONT_AXLE_Z);
  const wheelRL = createNivaWheel(scopedMats, false, true);
  wheelRL.steerPivot.position.set(NIVA_GLB_TRACK_HALF_X, NIVA_GLB_WHEEL_R, NIVA_GLB_REAR_AXLE_Z);
  const wheelRR = createNivaWheel(scopedMats, false, false);
  wheelRR.steerPivot.position.set(-NIVA_GLB_TRACK_HALF_X, NIVA_GLB_WHEEL_R, NIVA_GLB_REAR_AXLE_Z);

  const wheels = [wheelFL, wheelFR, wheelRL, wheelRR];
  for (const w of wheels) {
    tiltGroup.add(w.steerPivot);
  }

  // Visible trunk sample sack/crate when Niva carries farm goods
  const sampleCrate = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.34, 0.46),
    mats.grainGold,
  );
  sampleCrate.position.set(0, 0.62, -1.18);
  sampleCrate.visible = false;
  tiltGroup.add(sampleCrate);

  const resolveMaterial = (part: NivaPart): { mat: THREE.Material; castShadow: boolean } => {
    const n = part.matName;
    if (n === 'vray_carpaint_olive') return { mat: paintMat, castShadow: true };
    if (n === 'vray_carglass_clear' || n === 'vray_carglass_clear_rear') {
      return { mat: cabGlassMat, castShadow: false };
    }
    if (n === 'vray_lens_glass') return { mat: mats.headlightGlass, castShadow: false };
    if (n === 'vray_swap_light') return { mat: mats.headlightBulb, castShadow: false };
    if (n === 'vray_material__634' || n === 'vray_carglass_orangeblinker') {
      return { mat: mats.turnSignalAmber, castShadow: false };
    }
    if (n === 'vray_material__635') return { mat: mats.positionLampWhite, castShadow: false };
    if (n === 'vray_carglass_redbrake' || n === 'vray_catafot') {
      return { mat: mats.taillightRed, castShadow: false };
    }
    if (n === 'vray_material__662') return { mat: mats.taillightAmber, castShadow: false };
    if (n === 'vray_chrom100' || n === 'vray_chrome_inside' || n === 'vray_mirro') {
      return { mat: mats.chrome, castShadow: true };
    }
    if (n === 'vray_alumin' || n === 'vray_alumin_bolt' || n === 'vray_silencer') {
      return { mat: mats.brushedAluminum, castShadow: true };
    }
    if (n === 'vray_metall' || n === 'vray_metello') {
      return { mat: mats.chassisSteel, castShadow: true };
    }
    if (
      n === 'vray_plastic_black_matte' ||
      n === 'vray_plastic_black_stipple' ||
      n === 'vray_black' ||
      n === 'vray_black_bottom' ||
      n === 'vray_handle'
    ) {
      return { mat: mats.matteBlackPlastic, castShadow: true };
    }
    if (n === 'vray_rubber') return { mat: mats.rubberTrim, castShadow: true };
    if (n === 'vray_seating' || n === 'vray_leather') {
      return { mat: mats.seatMaterial, castShadow: false };
    }
    if (n === 'vray_potolok') return { mat: mats.interiorHeadliner, castShadow: false };
    if (n === 'vray_glass') return { mat: mats.headlightGlass, castShadow: false };
    if (n === 'vray_light_interior') return { mat: mats.interiorHeadliner, castShadow: false };

    if (part.origMaterial) {
      part.origMaterial.side = THREE.DoubleSide;
      if (part.origMaterial instanceof THREE.MeshStandardMaterial) {
        if (part.origMaterial.color.r + part.origMaterial.color.g + part.origMaterial.color.b < 0.08) {
          part.origMaterial.color.setHex(0x2a2f36);
        }
        part.origMaterial.needsUpdate = true;
      }
      return { mat: part.origMaterial, castShadow: !part.origMaterial.transparent };
    }
    return { mat: mats.matteBlackPlastic, castShadow: true };
  };

  const attachParts = (parts: NivaPart[]) => {
    for (const part of parts) {
      const { mat, castShadow } = resolveMaterial(part);
      const mesh = new THREE.Mesh(part.geometry, mat);
      mesh.name = part.name;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      if (part.side === 'leftDoor') {
        body.doorLeftPivot.add(mesh);
      } else if (part.side === 'rightDoor') {
        body.doorRightPivot.add(mesh);
      } else {
        body.bodyShellGroup.add(mesh);
      }
    }
  };

  if (cachedParts) {
    attachParts(cachedParts);
  } else {
    void loadNivaParts()
      .then(attachParts)
      .catch((err) => {
        console.error('Failed to load Lada_Niva_Optimized.glb:', err);
      });
  }

  const useSpots = opts?.includeHeadlightSpots ?? true;
  const makeSpot = (xOffset: number) => {
    const spot = new THREE.SpotLight(0xffe8ba, 0, 32, Math.PI / 4.6, 0.52, 1.5);
    spot.position.set(xOffset, 0.69, 1.72);
    spot.target.position.set(xOffset * 1.1, 0.04, 14.0);
    tiltGroup.add(spot);
    tiltGroup.add(spot.target);
    return spot;
  };
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = useSpots
    ? [makeSpot(0.56), makeSpot(-0.56)]
    : null;

  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (!headlightSpots) {
      headlightSpots = [makeSpot(0.56), makeSpot(-0.56)];
    }
    return headlightSpots;
  };

  return {
    root,
    tiltGroup,
    body,
    wheels,
    get headlightSpots() {
      return headlightSpots;
    },
    ensureHeadlightSpots,
    paintMat,
    setCargoVisual: (active: boolean) => {
      sampleCrate.visible = active;
    },
  };
}

/** Pre-warm the GLB parts cache so vehicles spawn complete instead of half-built. */
export function preloadNivaGlb(): Promise<unknown> {
  return loadNivaParts().catch(() => {});
}
