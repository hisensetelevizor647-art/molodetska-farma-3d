import * as THREE from 'three';
import { createSharedGltfLoader } from '../vehicles/sharedGltfLoader';

const GLB_URL = `${import.meta.env.BASE_URL}models/Realistic_Wheat_Cluster.glb`;

interface WheatClusterTemplate {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

export interface WheatFieldLodEntry {
  inst: THREE.InstancedMesh;
  x: number;
  z: number;
  radius: number;
  cardGeo: THREE.BufferGeometry;
  cardMat: THREE.Material;
}

let cachedTemplate: WheatClusterTemplate | null = null;
let templatePromise: Promise<WheatClusterTemplate> | null = null;

function loadWheatClusterTemplate(): Promise<WheatClusterTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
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

/**
 * Dynamic per-field LOD updater:
 * - Mobile (`lowEndGl === true`): ALL visible crop fields within 480m render the lush,
 *   full-coverage 3-plane golden wheat sheaf (`cardGeo` + `cardMat` with GPU wind sway &
 *   512px mipmapped golden grain texture -> 100% visible, crisp, dense, ~60K tris/field, 120 FPS!).
 * - Desktop (`lowEndGl === false`): Near fields (<145m) use intact full Realistic_Wheat_Cluster.glb,
 *   mid fields (145..650m) use the lush 3-plane golden sheaf, far fields (>650m) hide.
 */
export function createWheatFieldLodUpdater(
  fields: WheatFieldLodEntry[],
): (camX: number, camZ: number, lowEndGl: boolean) => void {
  let loadedTpl: WheatClusterTemplate | null = cachedTemplate;
  let lastCamX = 0;
  let lastCamZ = 0;
  let lastLowEnd = false;
  let hasCameraPos = false;

  const applyLod = (camX: number, camZ: number, lowEndGl: boolean) => {
    lastCamX = camX;
    lastCamZ = camZ;
    lastLowEnd = lowEndGl;
    hasCameraPos = true;

    const farDist = lowEndGl ? 480 : 650;

    for (const f of fields) {
      const distEdge = Math.max(0, Math.hypot(camX - f.x, camZ - f.z) - f.radius);
      if (distEdge > farDist) {
        f.inst.visible = false;
        continue;
      }
      f.inst.visible = true;

      if (!lowEndGl && loadedTpl && distEdge < 145) {
        if (f.inst.geometry !== loadedTpl.geometry) {
          f.inst.geometry = loadedTpl.geometry;
          f.inst.material = loadedTpl.material;
          f.inst.computeBoundingSphere();
        }
      } else if (f.inst.geometry !== f.cardGeo) {
        f.inst.geometry = f.cardGeo;
        f.inst.material = f.cardMat;
        f.inst.computeBoundingSphere();
      }
    }
  };

  if (fields.length > 0 && !loadedTpl) {
    void loadWheatClusterTemplate()
      .then((tpl) => {
        loadedTpl = tpl;
        if (hasCameraPos && !lastLowEnd) {
          applyLod(lastCamX, lastCamZ, lastLowEnd);
        }
      })
      .catch((err) => {
        console.warn('[RealisticWheat] Failed to load Realistic_Wheat_Cluster.glb:', err);
      });
  }

  return applyLod;
}

/** Pre-warm the GLB template cache so crops spawn complete instead of half-built. */
export function preloadWheatClusterGlb(): Promise<unknown> {
  return loadWheatClusterTemplate().catch(() => {});
}
