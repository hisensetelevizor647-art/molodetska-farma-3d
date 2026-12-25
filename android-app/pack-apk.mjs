import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [baseApkPath, dexPath, assetsRootDir, outApkPath] = process.argv.slice(2);

if (!baseApkPath || !dexPath || !assetsRootDir || !outApkPath) {
  console.error('Usage: node pack-apk.mjs <base.apk> <classes.dex> <assetsDir> <out.apk>');
  process.exit(1);
}

// Standard CRC-32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// 1. Read existing entries from aapt2's base.apk (AndroidManifest.xml, resources.arsc, res/*)
const baseBuf = fs.readFileSync(baseApkPath);
const entries = [];

// Find End of Central Directory (EOCD)
let eocdOffset = -1;
for (let i = baseBuf.length - 22; i >= 0; i--) {
  if (baseBuf.readUInt32LE(i) === 0x06054b50) {
    eocdOffset = i;
    break;
  }
}
if (eocdOffset === -1) {
  throw new Error('Invalid base.apk: EOCD not found');
}

const cdCount = baseBuf.readUInt16LE(eocdOffset + 10);
let cdPos = baseBuf.readUInt32LE(eocdOffset + 16);

for (let idx = 0; idx < cdCount; idx++) {
  if (baseBuf.readUInt32LE(cdPos) !== 0x02014b50) {
    throw new Error('Invalid Central Directory header in base.apk');
  }
  const compMethod = baseBuf.readUInt16LE(cdPos + 10);
  const csize = baseBuf.readUInt32LE(cdPos + 20);
  const usize = baseBuf.readUInt32LE(cdPos + 24);
  const nameLen = baseBuf.readUInt16LE(cdPos + 28);
  const extraLen = baseBuf.readUInt16LE(cdPos + 30);
  const commentLen = baseBuf.readUInt16LE(cdPos + 32);
  const lfhOffset = baseBuf.readUInt32LE(cdPos + 42);
  const rawName = baseBuf.slice(cdPos + 46, cdPos + 46 + nameLen).toString('utf8');
  const posixName = rawName.replace(/\\/g, '/');

  const lfhNameLen = baseBuf.readUInt16LE(lfhOffset + 26);
  const lfhExtraLen = baseBuf.readUInt16LE(lfhOffset + 28);
  const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
  const compData = baseBuf.slice(dataStart, dataStart + csize);
  const uncompData = compMethod === 0 ? compData : zlib.inflateRawSync(compData);

  entries.push({
    name: posixName,
    uncompData,
    compData,
    compMethod,
    crc: crc32(uncompData),
    usize,
  });

  cdPos += 46 + nameLen + extraLen + commentLen;
}

// 2. Add classes.dex (STORED / uncompressed, 4-byte aligned for direct ART mmap!)
const dexData = fs.readFileSync(dexPath);
entries.push({
  name: 'classes.dex',
  uncompData: dexData,
  compData: dexData,
  compMethod: 0, // STORED so Android ART & dexdump mmap it directly with zero issues!
  crc: crc32(dexData),
  usize: dexData.length,
});

// 3. Walk assets/www recursively and add every file with strictly POSIX forward slashes '/'
function walkAssets(dir, relPrefix) {
  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const item of list) {
    const fullPath = path.join(dir, item.name);
    const relPath = relPrefix ? `${relPrefix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      // Skip unused 5MB aistudio sample images folder
      if (item.name === 'aistudio') continue;
      walkAssets(fullPath, relPath);
    } else if (item.isFile()) {
      const raw = fs.readFileSync(fullPath);
      const zipName = `assets/${relPath.replace(/\\/g, '/')}`;
      const deflated = zlib.deflateRawSync(raw, { level: 9 });
      const useStored = deflated.length >= raw.length;
      entries.push({
        name: zipName,
        uncompData: raw,
        compData: useStored ? raw : deflated,
        compMethod: useStored ? 0 : 8,
        crc: crc32(raw),
        usize: raw.length,
      });
    }
  }
}

walkAssets(assetsRootDir, '');

// 4. Write clean ZIP with flag=0 (NO streaming Data Descriptors!) & 4-byte alignment on STORED entries
const localParts = [];
const cdParts = [];
let currentOffset = 0;

for (const e of entries) {
  const nameBuf = Buffer.from(e.name, 'utf8');
  // Calculate padding in extra field so STORED entries (resources.arsc, classes.dex) sit on 4-byte boundary
  let extraLen = 0;
  if (e.compMethod === 0) {
    const dataOffset = currentOffset + 30 + nameBuf.length;
    const rem = dataOffset % 4;
    if (rem !== 0) {
      extraLen = 4 - rem;
    }
  }

  const lfh = Buffer.alloc(30 + nameBuf.length + extraLen);
  lfh.writeUInt32LE(0x04034b50, 0); // LFH signature
  lfh.writeUInt16LE(20, 4); // Version needed to extract (2.0)
  lfh.writeUInt16LE(0, 6); // General purpose bit flag = 0 (NO bit 3 data descriptor!)
  lfh.writeUInt16LE(e.compMethod, 8);
  lfh.writeUInt16LE(0, 10); // mod time
  lfh.writeUInt16LE(0x21, 12); // mod date
  lfh.writeUInt32LE(e.crc, 14);
  lfh.writeUInt32LE(e.compData.length, 18);
  lfh.writeUInt32LE(e.usize, 22);
  lfh.writeUInt16LE(nameBuf.length, 26);
  lfh.writeUInt16LE(extraLen, 28);
  nameBuf.copy(lfh, 30);

  localParts.push(lfh, e.compData);

  const cdh = Buffer.alloc(46 + nameBuf.length);
  cdh.writeUInt32LE(0x02014b50, 0); // CDH signature
  cdh.writeUInt16LE(20, 4); // Version made by
  cdh.writeUInt16LE(20, 6); // Version needed
  cdh.writeUInt16LE(0, 8); // General purpose bit flag = 0
  cdh.writeUInt16LE(e.compMethod, 10);
  cdh.writeUInt16LE(0, 12);
  cdh.writeUInt16LE(0x21, 14);
  cdh.writeUInt32LE(e.crc, 16);
  cdh.writeUInt32LE(e.compData.length, 20);
  cdh.writeUInt32LE(e.usize, 24);
  cdh.writeUInt16LE(nameBuf.length, 28);
  cdh.writeUInt16LE(0, 30); // extra len
  cdh.writeUInt16LE(0, 32); // comment len
  cdh.writeUInt16LE(0, 34); // disk number
  cdh.writeUInt16LE(0, 36); // internal attrs
  cdh.writeUInt32LE(0, 38); // external attrs
  cdh.writeUInt32LE(currentOffset, 42); // LFH offset
  nameBuf.copy(cdh, 46);

  cdParts.push(cdh);
  currentOffset += lfh.length + e.compData.length;
}

const cdBuf = Buffer.concat(cdParts);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(0, 4);
eocd.writeUInt16LE(0, 6);
eocd.writeUInt16LE(entries.length, 8);
eocd.writeUInt16LE(entries.length, 10);
eocd.writeUInt32LE(cdBuf.length, 12);
eocd.writeUInt32LE(currentOffset, 16);
eocd.writeUInt16LE(0, 20);

const finalZip = Buffer.concat([...localParts, cdBuf, eocd]);
fs.writeFileSync(outApkPath, finalZip);
console.log(`Packed ${entries.length} entries into ${outApkPath} (${finalZip.length} bytes)`);
