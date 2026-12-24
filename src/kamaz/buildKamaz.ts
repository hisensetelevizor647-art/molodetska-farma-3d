import * as THREE from 'three';
import type { CargoType } from '../game/types';
import type { NivaMaterials } from '../niva/materials';
import { buildKamazFromGlb } from './loadKamazGlb';

export interface KamazWheelAssembly {
  steerPivot: THREE.Group;
  spinGroup: THREE.Group;
  isFront: boolean;
}

export interface KamazRig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  cabTiltPivot: THREE.Group;
  doorLeftPivot: THREE.Group;
  doorRightPivot: THREE.Group;
  bedPivot: THREE.Group;
  tailgatePivot: THREE.Group;
  wheels: KamazWheelAssembly[];
  cargoGrainMesh: THREE.Mesh;
  cargoHayGroup: THREE.Group;
  cargoSunflowerGroup: THREE.Group;
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  cabPaintMat: THREE.MeshPhysicalMaterial;
  cabInnerMat: THREE.MeshStandardMaterial;
  bedPaintMat: THREE.MeshStandardMaterial;
  setCargo: (cargo: CargoType) => void;
  setLightingState: (headlightsOn: boolean, blinkOn: boolean) => void;
  dispose: () => void;
}

/**
 * Delegates to the crane-stripped KAMAZ GLB builder so all KAMAZ-53215 dump trucks
 * across the map, shop preview, and AI traffic share a single cached template.
 */
export function buildKamaz(
  mats: NivaMaterials,
  opts?: { cabHex?: string; includeHeadlightSpots?: boolean },
): KamazRig {
  return buildKamazFromGlb(mats, opts);
}
