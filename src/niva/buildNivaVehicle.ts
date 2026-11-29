import * as THREE from 'three';
import { buildNivaBody, type NivaBodyParts } from './buildBodyShell';
import {
  buildChassisGroup,
  createNivaWheel,
  type WheelAssembly,
} from './buildWheelAndChassis';
import { NIVA_SPECS, type PaintPresetId } from './config';
import type { NivaMaterials } from './materials';
import type { NivaTextures } from './textures';

export interface NivaVehicleRig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  body: NivaBodyParts;
  wheels: WheelAssembly[];
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  paintMat: THREE.MeshPhysicalMaterial;
  setCargoVisual: (active: boolean) => void;
}

/**
 * Assembles a complete Lada Niva 2121 vehicle with independent paint material,
 * contact shadow disc, and optional real SpotLights (disabled for AI traffic).
 */
export function buildNivaVehicle(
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
  const scopedMats: NivaMaterials = {
    ...mats,
    bodyPaint: paintMat,
  };

  const root = new THREE.Group();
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

  const chassisGroup = buildChassisGroup(scopedMats);
  const body = buildNivaBody(scopedMats);
  tiltGroup.add(
    chassisGroup,
    body.bodyShellGroup,
    body.hoodPivot,
    body.tailgatePivot,
    body.doorLeftPivot,
    body.doorRightPivot,
    body.frontBumperGroup,
    body.rearBumperGroup,
    body.grilleGroup,
    body.interiorGroup,
    body.engineGroup,
  );

  const halfTrack = NIVA_SPECS.trackWidth / 2;
  const { frontAxleZ, rearAxleZ, wheelRadius } = NIVA_SPECS;
  const wheelFL = createNivaWheel(scopedMats, true, true);
  wheelFL.steerPivot.position.set(halfTrack, wheelRadius, frontAxleZ);
  const wheelFR = createNivaWheel(scopedMats, true, false);
  wheelFR.steerPivot.position.set(-halfTrack, wheelRadius, frontAxleZ);
  const wheelRL = createNivaWheel(scopedMats, false, true);
  wheelRL.steerPivot.position.set(halfTrack, wheelRadius, rearAxleZ);
  const wheelRR = createNivaWheel(scopedMats, false, false);
  wheelRR.steerPivot.position.set(-halfTrack, wheelRadius, rearAxleZ);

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

  const useSpots = opts?.includeHeadlightSpots ?? true;
  const makeSpot = (xOffset: number) => {
    const spot = new THREE.SpotLight(0xffe8ba, 0, 30, Math.PI / 4.6, 0.52, 1.5);
    spot.position.set(xOffset, 0.725, 1.85);
    spot.target.position.set(xOffset * 1.1, 0.04, 13.0);
    tiltGroup.add(spot);
    tiltGroup.add(spot.target);
    return spot;
  };
  let headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null = useSpots
    ? [makeSpot(0.535), makeSpot(-0.535)]
    : null;

  const ensureHeadlightSpots = (): [THREE.SpotLight, THREE.SpotLight] => {
    if (!headlightSpots) {
      headlightSpots = [makeSpot(0.535), makeSpot(-0.535)];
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
