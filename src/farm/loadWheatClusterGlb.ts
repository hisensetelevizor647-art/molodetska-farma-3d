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
                : new THREE.MeshStandardMaterial({ color: 0xe6c35a, roughness: 0.84, metalness: 0 });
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
        m.metalness = 0;
        m.envMapIntensity = 0.2;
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

/**
 * Dynamic per-field 3-tier LOD updater:
 * - Tier 1 (Near): Real 3D wheat stalks (`Realistic_Wheat_Cluster.glb`) for
 *   distEdge < 42m (mobile) / 78m (desktop). On mobile (`lowEndGl`), instance
 *   count is scaled to ~55% of `userData.fullCount` to preserve FPS while
 *   keeping 3D stalks visible up close.
 * - Tier 2 (Mid): 3-plane golden wheat sheaf (`cardGeo` + `cardMat`) at 100%
 *   count for 42..380m (mobile) / 78..560m (desktop).
 * - Tier 3 (Far): Hidden beyond 380m (mobile) / 560m (desktop).
 */
export function createWheatFieldLodUpdater(
  fields: WheatFieldLodEntry[],
): (camX: number, camZ: number, lowEndGl: boolean) => void {
  let loadedTpl: WheatClusterTemplate | null = cachedTemplate;
  let lastCamX = 0;
  let lastCamZ = 0;
  let lastLowEnd = false;
  let hasCameraPos = false;

  for (const f of fields) {
    if (typeof f.inst.userData.fullCount !== 'number') {
      f.inst.userData.fullCount = f.inst.count;
    }
    f.inst.castShadow = false;
    f.inst.receiveShadow = false;
    f.inst.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  }

  const applyLod = (camX: number, camZ: number, lowEndGl: boolean) => {
    lastCamX = camX;
    lastCamZ = camZ;
    lastLowEnd = lowEndGl;
    hasCameraPos = true;

    const farDist = lowEndGl ? 380 : 560;
    const nearDist = lowEndGl ? 42 : 78;

    for (const f of fields) {
      const distEdge = Math.max(0, Math.hypot(camX - f.x, camZ - f.z) - f.radius);
      if (distEdge > farDist) {
        f.inst.visible = false;
        continue;
      }
      f.inst.visible = true;
      const fullCount =
        typeof f.inst.userData.fullCount === 'number'
          ? (f.inst.userData.fullCount as number)
          : f.inst.count;

      if (loadedTpl && distEdge < nearDist) {
        if (f.inst.geometry !== loadedTpl.geometry) {
          f.inst.geometry = loadedTpl.geometry;
          f.inst.material = loadedTpl.material;
          f.inst.castShadow = false;
          f.inst.receiveShadow = false;
          f.inst.computeBoundingSphere();
        }
        const targetCount = lowEndGl ? Math.max(1, Math.round(fullCount * 0.55)) : fullCount;
        if (f.inst.count !== targetCount) {
          f.inst.count = targetCount;
        }
      } else {
        if (f.inst.geometry !== f.cardGeo) {
          f.inst.geometry = f.cardGeo;
          f.inst.material = f.cardMat;
          f.inst.castShadow = false;
          f.inst.receiveShadow = false;
          f.inst.computeBoundingSphere();
        }
        if (f.inst.count !== fullCount) {
          f.inst.count = fullCount;
        }
      }
    }
  };

  if (fields.length > 0 && !loadedTpl) {
    void loadWheatClusterTemplate()
      .then((tpl) => {
        loadedTpl = tpl;
        if (hasCameraPos) {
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
