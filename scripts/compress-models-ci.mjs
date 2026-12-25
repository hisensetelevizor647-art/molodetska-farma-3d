import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, simplify, textureCompress, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const modelsDir = path.resolve(process.argv[2] || 'public/models');

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      if (idx) tris += Math.floor(idx.getCount() / 3);
      else if (pos) tris += Math.floor(pos.getCount() / 3);
    }
  }
  return tris;
}

async function main() {
  await MeshoptSimplifier.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const files = fs
    .readdirSync(modelsDir)
    .filter((f) => f.toLowerCase().endsWith('.glb'))
    .sort();

  let totalBefore = 0;
  let totalAfter = 0;

  for (const file of files) {
    const filePath = path.join(modelsDir, file);
    const origSize = fs.statSync(filePath).size;
    totalBefore += origSize;

    try {
      const doc = await io.read(filePath);
      const extras = doc.getRoot().getExtras() || {};
      if (extras.molodetskaCompressed === 1) {
        totalAfter += origSize;
        console.log(`[SKIP] ${file.padEnd(32)} ${(origSize / 1048576).toFixed(2)} MB (already compressed)`);
        continue;
      }

      const nodesBefore = doc.getRoot().listNodes().length;
      const meshesBefore = doc.getRoot().listMeshes().length;

      // 1. Strip unused heavy vertex attributes while preserving POSITION, NORMAL, TEXCOORD_0, COLOR_0
      for (const mesh of doc.getRoot().listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          for (const sem of ['TANGENT', 'TEXCOORD_1', 'TEXCOORD_2']) {
            const attr = prim.getAttribute(sem);
            if (attr) {
              prim.setAttribute(sem, null);
              if (attr.listParents().length <= 1) attr.dispose();
            }
          }
        }
      }

      // 2. Detach heavy secondary PBR textures (normal/occlusion/metallicRoughness/specular/clearcoat)
      // while keeping 100% of baseColorTexture, emissiveTexture, and numeric material factors.
      for (const mat of doc.getRoot().listMaterials()) {
        mat.setNormalTexture(null);
        mat.setOcclusionTexture(null);
        mat.setMetallicRoughnessTexture(null);
        for (const extProp of mat.listExtensions()) {
          if (typeof extProp.setSpecularTexture === 'function') extProp.setSpecularTexture(null);
          if (typeof extProp.setSpecularColorTexture === 'function') extProp.setSpecularColorTexture(null);
          if (typeof extProp.setClearcoatTexture === 'function') extProp.setClearcoatTexture(null);
          if (typeof extProp.setClearcoatRoughnessTexture === 'function') extProp.setClearcoatRoughnessTexture(null);
          if (typeof extProp.setClearcoatNormalTexture === 'function') extProp.setClearcoatNormalTexture(null);
        }
      }

      for (const tex of doc.getRoot().listTextures()) {
        const usedByMat = tex.listParents().some((p) => p.propertyType !== 'Root');
        if (!usedByMat) {
          tex.dispose();
        }
      }

      // 3. Compress remaining baseColor & emissive textures to crisp WebP (512px or 768px for single-atlas models)
      const remainingTextures = doc.getRoot().listTextures();
      if (remainingTextures.length > 0) {
        const maxDim = remainingTextures.length <= 2 ? 768 : 512;
        await doc.transform(
          textureCompress({
            encoder: sharp,
            targetFormat: 'webp',
            resize: [maxDim, maxDim],
            quality: 76,
          }),
        );
      }

      // 4. Weld duplicate triangle-soup vertices (never alters node/mesh/material names!)
      await doc.transform(weld());

      // 5. Gently simplify ultra-high-poly meshes (>80K tris) with border locking so doors/windows stay exact
      const tris = countTriangles(doc);
      if (tris > 80_000) {
        try {
          await doc.transform(
            simplify({
              simplifier: MeshoptSimplifier,
              ratio: 0.45,
              error: 0.003,
              lockBorder: true,
            }),
          );
        } catch (simpErr) {
          console.warn(`[WARN] Simplify skipped on ${file}:`, simpErr?.message || simpErr);
        }
      }

      // 6. Apply Draco mesh compression (14-bit position = ~0.6mm precision on 10m vehicles)
      await doc.transform(
        draco({
          method: 'edgebreaker',
          quantizePosition: 14,
          quantizeNormal: 9,
          quantizeTexcoord: 11,
          quantizeColor: 8,
          quantizeGeneric: 8,
        }),
      );

      doc.getRoot().setExtras({ ...extras, molodetskaCompressed: 1 });
      const outBuf = await io.writeBinary(doc);

      const nodesAfter = doc.getRoot().listNodes().length;
      const meshesAfter = doc.getRoot().listMeshes().length;

      if (outBuf.byteLength > 200 && outBuf.byteLength < origSize && nodesAfter === nodesBefore && meshesAfter === meshesBefore) {
        fs.writeFileSync(filePath, outBuf);
        totalAfter += outBuf.byteLength;
        const pct = ((1 - outBuf.byteLength / origSize) * 100).toFixed(1);
        console.log(
          `[OK]   ${file.padEnd(32)} ${(origSize / 1048576).toFixed(2).padStart(5)} MB -> ${(outBuf.byteLength / 1048576).toFixed(2).padStart(5)} MB (-${pct}%)`,
        );
      } else {
        totalAfter += origSize;
        console.log(
          `[KEEP] ${file.padEnd(32)} ${(origSize / 1048576).toFixed(2)} MB (nodes ${nodesBefore}->${nodesAfter}, meshes ${meshesBefore}->${meshesAfter})`,
        );
      }
    } catch (err) {
      totalAfter += origSize;
      console.error(`[FAIL] ${file}:`, err?.message || err);
    }
  }

  const savedPct = totalBefore > 0 ? ((1 - totalAfter / totalBefore) * 100).toFixed(1) : '0.0';
  console.log(
    `\n=== TOTAL MODELS: ${(totalBefore / 1048576).toFixed(2)} MB -> ${(totalAfter / 1048576).toFixed(2)} MB (-${savedPct}%) ===`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
