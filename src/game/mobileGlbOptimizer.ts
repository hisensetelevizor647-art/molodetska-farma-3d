import * as THREE from 'three';

const optimizedMaterials = new WeakSet<THREE.Material>();

/**
 * Lightweight zero-stall GPU optimizer for mobile OpenGL ES 2.0/3.0:
 * - All 26 GLB models are already offline-compressed to crisp 512/768px WebP,
 *   so we NEVER stall the main thread redrawing canvases at runtime.
 * - Enables crisp 4x hardware anisotropic filtering on color textures so
 *   roads, decals, and vehicle details look sharp at every driving angle.
 * - Disables expensive dynamic shadow casting/receiving on mobile meshes.
 */
export function optimizeSceneForMobileGpu(root: THREE.Object3D, lowEnd = true): void {
  const aniso = 4;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.__mobOpt) return;
    obj.userData.__mobOpt = true;

    if (lowEnd) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat || optimizedMaterials.has(mat)) continue;
      optimizedMaterials.add(mat);

      if (
        mat instanceof THREE.MeshStandardMaterial ||
        mat instanceof THREE.MeshPhysicalMaterial ||
        mat instanceof THREE.MeshLambertMaterial ||
        mat instanceof THREE.MeshPhongMaterial
      ) {
        if (mat.map) {
          mat.map.anisotropy = aniso;
          mat.map.generateMipmaps = true;
          mat.map.minFilter = THREE.LinearMipmapLinearFilter;
          mat.map.needsUpdate = true;
        }
        if (mat.emissiveMap) {
          mat.emissiveMap.anisotropy = aniso;
        }
      }
    }
  });
}
