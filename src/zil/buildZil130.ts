import * as THREE from 'three';
import type { CargoType } from '../game/types';
import type { NivaMaterials } from '../niva/materials';
import { buildZil130FromGlb } from './loadZil130Glb';

export interface ZilWheelAssembly {
  steerPivot: THREE.Group;
  spinGroup: THREE.Group;
  isFront: boolean;
}

export interface Zil130Rig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  hoodPivot: THREE.Group;
  doorLeftPivot: THREE.Group;
  doorRightPivot: THREE.Group;
  bedPivot: THREE.Group;
  tailgatePivot: THREE.Group;
  wheels: ZilWheelAssembly[];
  cargoGrainMesh: THREE.Mesh;
  cargoHayGroup: THREE.Group;
  cargoSunflowerGroup: THREE.Group;
  headlightSpots: [THREE.SpotLight, THREE.SpotLight] | null;
  ensureHeadlightSpots: () => [THREE.SpotLight, THREE.SpotLight];
  cabPaintMat: THREE.MeshPhysicalMaterial;
  cabInnerMat: THREE.MeshStandardMaterial;
  setCargo: (cargo: CargoType) => void;
  setLightingState?: (headlightsOn: boolean, blinkOn: boolean) => void;
  dispose?: () => void;
}

/**
 * ZIL-130 builder backed by GLB model.
 */
export function buildZil130(
  mats: NivaMaterials,
  opts?: { cabHex?: string; includeHeadlightSpots?: boolean; variant?: 'tipper' | 'tanker' },
): Zil130Rig {
  return buildZil130FromGlb(mats, opts);
}
