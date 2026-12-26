import * as THREE from 'three';
import { createSharedGltfLoader } from '../vehicles/sharedGltfLoader';

const GLB_URL = `${import.meta.env.BASE_URL}models/Maple_Tree_Optimized.glb`;

export interface MapleTreePlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  tintHex: number;
}

interface MapleTreeTemplate {
  barkGeo: THREE.BufferGeometry;
  barkMat: THREE.MeshStandardMaterial;
  leafGeo: THREE.BufferGeometry;
  leafMat: THREE.MeshStandardMaterial;
}

let cachedTemplate: MapleTreeTemplate | null = null;
let templatePromise: Promise<MapleTreeTemplate> | null = null;

function loadMapleTreeTemplate(): Promise<MapleTreeTemplate> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (templatePromise) return templatePromise;

  const loader = createSharedGltfLoader();
  templatePromise = new Promise<MapleTreeTemplate>((resolve, reject) => {
    loader.load(
      GLB_URL,
      (gltf) => {
        let barkGeo: THREE.BufferGeometry | null = null;
        let barkMat: THREE.MeshStandardMaterial | null = null;
        let leafGeo: THREE.BufferGeometry | null = null;
        let leafMat: THREE.MeshStandardMaterial | null = null;

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
          const nm = obj.name.toLowerCase();
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (nm.includes('bark')) {
            barkGeo = obj.geometry;
            barkMat =
              mat instanceof THREE.MeshStandardMaterial
                ? mat
                : new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.92, metalness: 0.02 });
          } else if (nm.includes('leaf') || nm.includes('leaves')) {
            leafGeo = obj.geometry;
            leafMat =
              mat instanceof THREE.MeshStandardMaterial
                ? mat
                : new THREE.MeshStandardMaterial({ color: 0x4f8a36, roughness: 0.78, metalness: 0.02 });
          }
        });

        if (!barkGeo || !barkMat || !leafGeo || !leafMat) {
          templatePromise = null;
          reject(new Error('Maple_Tree_Optimized.glb is missing bark or leaf mesh'));
          return;
        }

        const bm: THREE.MeshStandardMaterial = barkMat;
        bm.roughness = 0.92;
        bm.metalness = 0.02;

        const lm: THREE.MeshStandardMaterial = leafMat;
        lm.side = THREE.DoubleSide;
        lm.roughness = 0.78;
        lm.metalness = 0.02;
        lm.emissiveIntensity = 0.08;

        cachedTemplate = { barkGeo, barkMat: bm, leafGeo, leafMat: lm };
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

export interface MapleTreeChunkEntry {
  bark: THREE.InstancedMesh;
  leaf: THREE.InstancedMesh;
  cx: number;
  cz: number;
}

export function attachMapleTreesInstanced(
  parent: THREE.Group,
  placements: MapleTreePlacement[],
  isSoftwareGl: boolean,
  _disposables: Array<{ dispose: () => void }>,
): void {
  if (placements.length === 0) return;

  const group = new THREE.Group();
  group.name = 'MapleTrees_World';
  parent.add(group);

  void loadMapleTreeTemplate()
    .then((tpl) => {
      const activePlacements = isSoftwareGl
        ? placements.filter((_, idx) => idx % 2 === 0)
        : placements;
      const cellSize = 160;
      const chunks = new Map<string, MapleTreePlacement[]>();
      for (const p of activePlacements) {
        const cx = Math.floor(p.x / cellSize);
        const cz = Math.floor(p.z / cellSize);
        const key = `${cx},${cz}`;
        let list = chunks.get(key);
        if (!list) {
          list = [];
          chunks.set(key, list);
        }
        list.push(p);
      }

      const barkMatToUse: THREE.Material = isSoftwareGl
        ? new THREE.MeshLambertMaterial({
            map: tpl.barkMat.map ?? null,
            color: tpl.barkMat.color.clone(),
          })
        : tpl.barkMat;
      const leafMatToUse: THREE.Material = isSoftwareGl
        ? new THREE.MeshLambertMaterial({
            map: tpl.leafMat.map ?? null,
            color: tpl.leafMat.color.clone(),
            side: THREE.DoubleSide,
            alphaTest: tpl.leafMat.alphaTest > 0 ? tpl.leafMat.alphaTest : 0.25,
          })
        : tpl.leafMat;
      if (isSoftwareGl) {
        _disposables.push(barkMatToUse, leafMatToUse);
      }

      const dummy = new THREE.Object3D();
      const cTmp = new THREE.Color();
      const chunkEntries: MapleTreeChunkEntry[] = [];

      for (const list of chunks.values()) {
        const barkInst = new THREE.InstancedMesh(tpl.barkGeo, barkMatToUse, list.length);
        const leafInst = new THREE.InstancedMesh(tpl.leafGeo, leafMatToUse, list.length);
        barkInst.castShadow = !isSoftwareGl;
        barkInst.receiveShadow = !isSoftwareGl;
        leafInst.castShadow = !isSoftwareGl;
        leafInst.receiveShadow = !isSoftwareGl;

        let sumX = 0;
        let sumZ = 0;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          sumX += p.x;
          sumZ += p.z;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.set(p.scale, p.scale, p.scale);
          dummy.updateMatrix();
          barkInst.setMatrixAt(i, dummy.matrix);
          leafInst.setMatrixAt(i, dummy.matrix);
          cTmp.setHex(p.tintHex);
          leafInst.setColorAt(i, cTmp);
        }

        barkInst.instanceMatrix.setUsage(THREE.StaticDrawUsage);
        leafInst.instanceMatrix.setUsage(THREE.StaticDrawUsage);
        barkInst.instanceMatrix.needsUpdate = true;
        leafInst.instanceMatrix.needsUpdate = true;
        barkInst.matrixAutoUpdate = false;
        barkInst.updateMatrix();
        leafInst.matrixAutoUpdate = false;
        leafInst.updateMatrix();
        if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
        barkInst.computeBoundingSphere();
        leafInst.computeBoundingSphere();
        group.add(barkInst, leafInst);
        chunkEntries.push({
          bark: barkInst,
          leaf: leafInst,
          cx: sumX / list.length,
          cz: sumZ / list.length,
        });
      }

      parent.userData.mapleTreeChunks = chunkEntries;
    })
    .catch((err) => {
      console.warn('[MapleTrees] Failed to load Maple_Tree_Optimized.glb:', err);
    });
}

export function attachSingleMapleTree(targetGroup: THREE.Group, scale = 1.0): void {
  void loadMapleTreeTemplate()
    .then((tpl) => {
      const bark = new THREE.Mesh(tpl.barkGeo, tpl.barkMat);
      bark.castShadow = true;
      bark.receiveShadow = true;
      const leaves = new THREE.Mesh(tpl.leafGeo, tpl.leafMat);
      leaves.castShadow = true;
      leaves.receiveShadow = true;
      const holder = new THREE.Group();
      holder.scale.setScalar(scale);
      holder.add(bark, leaves);
      targetGroup.add(holder);
    })
    .catch((err) => {
      console.warn('[MapleTree] Failed to load single tree:', err);
    });
}

/** Pre-warm the GLB template cache so trees/vehicles spawn complete instead of half-built. */
export function preloadMapleTreeGlb(): Promise<unknown> {
  return loadMapleTreeTemplate().catch(() => {});
}
