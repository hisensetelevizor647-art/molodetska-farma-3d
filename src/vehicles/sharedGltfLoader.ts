import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const DRACO_PATH = `${import.meta.env.BASE_URL}draco/`;
let sharedDraco: DRACOLoader | null = null;

/**
 * Returns a GLTFLoader wired to a single shared 2-worker DRACOLoader pool so
 * all 26 compressed GLB models decode quickly with minimal memory overhead.
 */
export function createSharedGltfLoader(): GLTFLoader {
  if (!sharedDraco) {
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath(DRACO_PATH);
    sharedDraco.setWorkerLimit(2);
  }
  const loader = new GLTFLoader();
  loader.setDRACOLoader(sharedDraco);
  return loader;
}
