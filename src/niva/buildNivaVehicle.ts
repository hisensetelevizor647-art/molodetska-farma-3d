import * as THREE from 'three';
import type { NivaBodyParts } from './buildBodyShell';
import type { WheelAssembly } from './buildWheelAndChassis';
import type { PaintPresetId } from './config';
import type { NivaMaterials } from './materials';
import type { NivaTextures } from './textures';
import { buildNivaFromGlb } from './loadNivaGlb';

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
  return buildNivaFromGlb(mats, textures, opts);
}
