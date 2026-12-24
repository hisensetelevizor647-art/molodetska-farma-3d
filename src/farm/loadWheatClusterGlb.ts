import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const GLB_URL = `${import.meta.env.BASE_URL}models/Realistic_Wheat_Cluster.glb`;

interface WheatClusterTemplate {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

let cachedTemplate: WheatClusterTemplate | null = null;
let templatePromise: Promise<WheatClusterTemplate> | null = null;

function loadWheatClusterTemplate(): Promise<WheatClusterTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<WheatClusterTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        let geometry: THREE.BufferGeometry | null = null;
        let material: THREE.MeshStandardMaterial | null = null;

        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry && !geometry) {
            geometry = obj.geometry;
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            material =
              mat instanceof THREE.MeshStandardMaterial
                ? mat
                : new THREE.MeshStandardMaterial({ color: 0xe6c35a, roughness: 0.84, metalness: 0.02 });
          }
        });

        if (!geometry || !material) {
          templatePromise = null;
          reject(new Error('Realistic_Wheat_Cluster.glb missing mesh'));
          return;
        }

        const m: THREE.MeshStandardMaterial = material;
        m.side = THREE.DoubleSide;
        m.roughness = 0.84;
        m.metalness = 0.02;
        m.color.setHex(0xffffff);
        m.needsUpdate = true;

        cachedTemplate = { geometry, material: m };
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

export function applyRealisticWheatToInstancedMeshes(meshes: THREE.InstancedMesh[]): void {
  if (meshes.length === 0) return;
  void loadWheatClusterTemplate()
    .then((tpl) => {
      for (const inst of meshes) {
        inst.geometry = tpl.geometry;
        inst.material = tpl.material;
        inst.computeBoundingSphere();
      }
    })
    .catch((err) => {
      console.warn('[RealisticWheat] Failed to load Realistic_Wheat_Cluster.glb:', err);
    });
}

/** Pre-warm the GLB template cache so crops spawn complete instead of half-built. */
export function preloadWheatClusterGlb(): Promise<unknown> {
  return loadWheatClusterTemplate().catch(() => {});
}
