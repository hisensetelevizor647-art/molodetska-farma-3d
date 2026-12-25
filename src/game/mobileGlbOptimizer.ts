import * as THREE from 'three';

const MAX_MOBILE_TEX_DIM = 512;
const downscaledTextures = new WeakSet<THREE.Texture>();

let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;

function downscaleTextureInPlace(tex: THREE.Texture | null | undefined): void {
  if (!tex || downscaledTextures.has(tex)) return;
  downscaledTextures.add(tex);
  tex.anisotropy = 1;

  const img = tex.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { width?: number; height?: number }
    | undefined;
  if (!img || typeof document === 'undefined') return;

  const w = Number(img.width || 0);
  const h = Number(img.height || 0);
  if (w <= MAX_MOBILE_TEX_DIM && h <= MAX_MOBILE_TEX_DIM) return;
  if (w <= 0 || h <= 0) return;

  const scale = MAX_MOBILE_TEX_DIM / Math.max(w, h);
  const nw = Math.max(16, Math.round(w * scale));
  const nh = Math.max(16, Math.round(h * scale));

  try {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = nw;
    outCanvas.height = nh;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(img as CanvasImageSource, 0, 0, nw, nh);
    tex.image = outCanvas;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
  } catch {
    // Non-drawable image (e.g. compressed DataTexture) — keep as-is
  }
}

function optimizeMaterialForMobile(mat: THREE.Material): void {
  if (mat.userData.__mobMatOpt) return;
  mat.userData.__mobMatOpt = true;

  if (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial ||
    mat instanceof THREE.MeshLambertMaterial ||
    mat instanceof THREE.MeshPhongMaterial
  ) {
    downscaleTextureInPlace(mat.map);
    downscaleTextureInPlace(mat.emissiveMap);

    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
      // Strip heavy secondary PBR maps on mobile GPUs to save hundreds of MB of VRAM & ALU
      if (mat.normalMap) {
        mat.normalMap = null;
      }
      if (mat.roughnessMap) {
        mat.roughnessMap = null;
      }
      if (mat.metalnessMap) {
        mat.metalnessMap = null;
      }
      if (mat.aoMap) {
        mat.aoMap = null;
      }
      if (mat.bumpMap) {
        mat.bumpMap = null;
      }
      mat.envMapIntensity = 0.65;
      mat.needsUpdate = true;
    }
  }
}

/**
 * Incrementally optimizes newly attached 3D meshes & textures for mobile OpenGL ES 2.0/3.0 GPUs:
 * - Disables expensive real-time shadows on mobile meshes
 * - Downscales 2K/4K GLB textures to <=512px (16x-64x VRAM reduction)
 * - Strips heavy secondary PBR maps (normal/roughness/metalness/ao)
 * Safe to call periodically — skips already-processed objects in O(1).
 */
export function optimizeSceneForMobileGpu(root: THREE.Object3D): void {
  if (!sharedCanvas && typeof document !== 'undefined') {
    sharedCanvas = document.createElement('canvas');
    sharedCtx = sharedCanvas.getContext('2d');
    void sharedCtx;
  }

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.__mobOpt) return;
    obj.userData.__mobOpt = true;

    obj.castShadow = false;
    obj.receiveShadow = false;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m) optimizeMaterialForMobile(m);
    }
  });
}
