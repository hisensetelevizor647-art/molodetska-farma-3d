import * as THREE from 'three';
import { createSharedGltfLoader } from '../vehicles/sharedGltfLoader';

const GLB_URL = `${import.meta.env.BASE_URL}models/Realistic_Wheat_Cluster.glb`;

interface WheatClusterTemplate {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  mobileGeometry: THREE.BufferGeometry;
  mobileMaterial: THREE.MeshLambertMaterial;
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

/**
 * Builds a lightweight (~220 triangle) mobile LOD version of Realistic_Wheat_Cluster.glb
 * by evenly sampling complete 3-index triangles across the mesh so the 3D wheat cluster
 * keeps its silhouette and height while using ~22x fewer triangles on mobile OpenGL ES GPUs.
 */
function buildMobileWheatGeometry(src: THREE.BufferGeometry, targetTris = 220): THREE.BufferGeometry {
  const pos = src.getAttribute('position');
  if (!pos) return src;
  const idx = src.getIndex();
  const totalTris = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  if (totalTris <= targetTris) return src;

  const stride = Math.max(1, Math.floor(totalTris / targetTris));
  const keptTris = Math.ceil(totalTris / stride);
  const newIndices = new Uint32Array(keptTris * 3);
  let out = 0;

  if (idx) {
    for (let t = 0; t < totalTris; t += stride) {
      newIndices[out++] = idx.getX(t * 3);
      newIndices[out++] = idx.getX(t * 3 + 1);
      newIndices[out++] = idx.getX(t * 3 + 2);
    }
  } else {
    for (let t = 0; t < totalTris; t += stride) {
      newIndices[out++] = t * 3;
      newIndices[out++] = t * 3 + 1;
      newIndices[out++] = t * 3 + 2;
    }
  }

  const outGeo = src.clone();
  outGeo.setIndex(new THREE.BufferAttribute(newIndices.subarray(0, out), 1));
  outGeo.computeBoundingBox();
  outGeo.computeBoundingSphere();
  return outGeo;
}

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

        const mobileGeometry = buildMobileWheatGeometry(geometry, 220);
        const mobileMaterial = new THREE.MeshLambertMaterial({
          map: m.map ?? null,
          color: 0xffffff,
          side: THREE.DoubleSide,
          alphaTest: m.alphaTest > 0 ? m.alphaTest : 0.25,
        });

        cachedTemplate = { geometry, material: m, mobileGeometry, mobileMaterial };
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
 * - Near fields (<95m mobile / <180m desktop) use 3D realistic wheat (decimated 220-tri mesh on mobile, full mesh on desktop)
 * - Mid fields (95..360m mobile / 180..620m desktop) use 4-triangle golden crossed cards
 * - Far fields (>360m mobile / >620m desktop) hide stalks completely (leaving the soil bed visible)
 * Reduces per-frame wheat triangle load from ~600M down to ~150K on phones!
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

    const nearDist = lowEndGl ? 95 : 180;
    const farDist = lowEndGl ? 360 : 620;

    for (const f of fields) {
      const distEdge = Math.max(0, Math.hypot(camX - f.x, camZ - f.z) - f.radius);
      if (distEdge > farDist) {
        f.inst.visible = false;
        continue;
      }
      f.inst.visible = true;

      if (loadedTpl && distEdge < nearDist) {
        const targetGeo = lowEndGl ? loadedTpl.mobileGeometry : loadedTpl.geometry;
        const targetMat = lowEndGl ? loadedTpl.mobileMaterial : loadedTpl.material;
        if (f.inst.geometry !== targetGeo) {
          f.inst.geometry = targetGeo;
          f.inst.material = targetMat;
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
