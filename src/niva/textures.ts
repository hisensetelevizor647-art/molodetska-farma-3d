import * as THREE from 'three';

export interface NivaTextures {
  ladaEmblem: THREE.CanvasTexture;
  frontPlate: THREE.CanvasTexture;
  rearPlate: THREE.CanvasTexture;
  zilPlate: THREE.CanvasTexture;
  nivaRearBadge: THREE.CanvasTexture;
  headlightBump: THREE.CanvasTexture;
  tireTreadAlbedo: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  tireSidewallAlbedo: THREE.CanvasTexture;
  tireSidewallBump: THREE.CanvasTexture;
  dashCluster: THREE.CanvasTexture;
  seatFabric: THREE.CanvasTexture;
  seatFabricBump: THREE.CanvasTexture;
  grassAlbedo: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  concreteAlbedo: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  dirtRoadAlbedo: THREE.CanvasTexture;
  brickAlbedo: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  asphaltAlbedo: THREE.CanvasTexture;
  highway6LaneAlbedo: THREE.CanvasTexture;
  plowedSoilAlbedo: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createNivaTextures(maxAnisotropy: number): NivaTextures {
  const aniso = Math.max(1, maxAnisotropy);
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Classic VAZ-2121 LADA Grille Emblem (rectangular shield with stylized Viking boat "В")
  const [emblemCanvas, eCtx] = makeCanvas(256, 320);
  eCtx.fillStyle = '#111214';
  eCtx.fillRect(0, 0, 256, 320);
  // Chrome outer frame
  eCtx.strokeStyle = '#E5E7EB';
  eCtx.lineWidth = 14;
  eCtx.strokeRect(10, 10, 236, 300);
  // Crimson inner field
  const grad = eCtx.createLinearGradient(0, 24, 0, 296);
  grad.addColorStop(0, '#A82018');
  grad.addColorStop(1, '#6E110C');
  eCtx.fillStyle = grad;
  eCtx.fillRect(24, 24, 208, 272);
  // Silver stylized Viking boat sail ("В")
  eCtx.fillStyle = '#F3F4F6';
  eCtx.beginPath();
  eCtx.moveTo(64, 224);
  eCtx.lineTo(192, 224);
  eCtx.lineTo(174, 256);
  eCtx.lineTo(82, 256);
  eCtx.closePath();
  eCtx.fill();
  // Mast & curved sail
  eCtx.beginPath();
  eCtx.moveTo(106, 60);
  eCtx.lineTo(126, 60);
  eCtx.quadraticCurveTo(186, 118, 174, 210);
  eCtx.lineTo(94, 210);
  eCtx.quadraticCurveTo(116, 145, 106, 60);
  eCtx.closePath();
  eCtx.fill();
  // Cutout inside sail
  eCtx.fillStyle = '#891812';
  eCtx.beginPath();
  eCtx.moveTo(122, 92);
  eCtx.quadraticCurveTo(154, 130, 148, 186);
  eCtx.lineTo(118, 186);
  eCtx.closePath();
  eCtx.fill();
  const ladaEmblem = track(finalizeTexture(emblemCanvas, true, aniso));

  // 2. Front License Plate ("LADA") matching the reference photo
  const [fpCanvas, fpCtx] = makeCanvas(512, 128);
  fpCtx.fillStyle = '#121316';
  fpCtx.fillRect(0, 0, 512, 128);
  fpCtx.strokeStyle = '#D4D7DC';
  fpCtx.lineWidth = 6;
  fpCtx.strokeRect(8, 8, 496, 112);
  fpCtx.fillStyle = '#F8FAFC';
  fpCtx.font = 'italic 700 72px "Outfit", sans-serif';
  fpCtx.textAlign = 'center';
  fpCtx.textBaseline = 'middle';
  fpCtx.fillText('LADA', 256, 66);
  const frontPlate = track(finalizeTexture(fpCanvas, true, aniso));

  // 3. Rear License Plate ("NIVA")
  const [rpCanvas, rpCtx] = makeCanvas(512, 128);
  rpCtx.fillStyle = '#121316';
  rpCtx.fillRect(0, 0, 512, 128);
  rpCtx.strokeStyle = '#D4D7DC';
  rpCtx.lineWidth = 6;
  rpCtx.strokeRect(8, 8, 496, 112);
  rpCtx.fillStyle = '#F8FAFC';
  rpCtx.font = '700 64px "Outfit", sans-serif';
  rpCtx.textAlign = 'center';
  rpCtx.textBaseline = 'middle';
  rpCtx.fillText('NIVA', 256, 66);
  const rearPlate = track(finalizeTexture(rpCanvas, true, aniso));

  // 4. Rear tailgate badge ("LADA")
  const [nbCanvas, nbCtx] = makeCanvas(512, 96);
  nbCtx.fillStyle = '#181A1E';
  nbCtx.fillRect(0, 0, 512, 96);
  nbCtx.strokeStyle = '#C8CDD4';
  nbCtx.lineWidth = 5;
  nbCtx.strokeRect(6, 6, 500, 84);
  nbCtx.fillStyle = '#E5E7EB';
  nbCtx.font = '600 46px "Outfit", sans-serif';
  nbCtx.textAlign = 'center';
  nbCtx.textBaseline = 'middle';
  nbCtx.fillText('LADA', 256, 49);
  const nivaRearBadge = track(finalizeTexture(nbCanvas, true, aniso));

  // 5. Headlight fluted glass lens bump map
  const [hlCanvas, hlCtx] = makeCanvas(256, 256);
  hlCtx.fillStyle = '#808080';
  hlCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 10) {
    hlCtx.fillStyle = x % 20 === 0 ? '#B5B5B5' : '#585858';
    hlCtx.fillRect(x, 0, 4, 256);
  }
  hlCtx.strokeStyle = '#D0D0D0';
  hlCtx.lineWidth = 3;
  for (let r = 28; r < 120; r += 22) {
    hlCtx.beginPath();
    hlCtx.arc(128, 128, r, 0, Math.PI * 2);
    hlCtx.stroke();
  }
  const headlightBump = track(finalizeTexture(hlCanvas, false, aniso));

  // 6. VLi-5 Off-Road Tire Tread Albedo & Bump Map (Crisp sculpted blocks, zero aliasing)
  const [trAlbCanvas, trAlbCtx] = makeCanvas(512, 256);
  trAlbCtx.fillStyle = '#15171A';
  trAlbCtx.fillRect(0, 0, 512, 256);

  const [trCanvas, trCtx] = makeCanvas(512, 256);
  trCtx.fillStyle = '#202020';
  trCtx.fillRect(0, 0, 512, 256);

  const drawTreadLug = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    skew: number,
    fill: string,
  ) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + skew);
    ctx.lineTo(x + w, y + h + skew);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
  };

  const rows = 20;
  const stepX = 512 / rows;
  for (let i = 0; i < rows; i++) {
    const x = i * stepX;
    // Outer chunky shoulder lugs (left & right shoulders)
    drawTreadLug(trAlbCtx, x + 2, 4, stepX * 0.66, 58, 5, '#2A2D33');
    drawTreadLug(trAlbCtx, x + stepX * 0.32, 194, stepX * 0.66, 58, -5, '#2A2D33');
    drawTreadLug(trCtx, x + 2, 4, stepX * 0.66, 58, 5, '#EAEAEA');
    drawTreadLug(trCtx, x + stepX * 0.32, 194, stepX * 0.66, 58, -5, '#EAEAEA');

    // Center staggered chevron blocks
    drawTreadLug(trAlbCtx, x + 3, 74, stepX * 0.58, 46, 8, '#2D3036');
    drawTreadLug(trAlbCtx, x + stepX * 0.38, 134, stepX * 0.58, 46, -8, '#2D3036');
    drawTreadLug(trCtx, x + 3, 74, stepX * 0.58, 46, 8, '#E0E0E0');
    drawTreadLug(trCtx, x + stepX * 0.38, 134, stepX * 0.58, 46, -8, '#E0E0E0');
  }
  const tireTreadAlbedo = track(finalizeTexture(trAlbCanvas, true, aniso, [3, 1]));
  const tireTreadBump = track(finalizeTexture(trCanvas, false, aniso, [3, 1]));

  // 7. Tire Sidewall Albedo & Ribbing Bump Map (Clean realistic off-road sidewall rings)
  const [swAlbCanvas, swAlbCtx] = makeCanvas(512, 512);
  const swGrad = swAlbCtx.createRadialGradient(256, 256, 110, 256, 256, 256);
  swGrad.addColorStop(0, '#1B1D21');
  swGrad.addColorStop(0.62, '#22252A');
  swGrad.addColorStop(0.84, '#191B1F');
  swGrad.addColorStop(1, '#26292F');
  swAlbCtx.fillStyle = swGrad;
  swAlbCtx.fillRect(0, 0, 512, 512);
  swAlbCtx.strokeStyle = '#30343C';
  swAlbCtx.lineWidth = 4;
  swAlbCtx.beginPath();
  swAlbCtx.arc(256, 256, 196, 0, Math.PI * 2);
  swAlbCtx.stroke();
  swAlbCtx.strokeStyle = '#141619';
  swAlbCtx.lineWidth = 3;
  swAlbCtx.beginPath();
  swAlbCtx.arc(256, 256, 174, 0, Math.PI * 2);
  swAlbCtx.stroke();
  for (let a = 0; a < 40; a++) {
    const rad = (a / 40) * Math.PI * 2;
    swAlbCtx.strokeStyle = a % 2 === 0 ? '#2D3038' : '#14161A';
    swAlbCtx.lineWidth = 5;
    swAlbCtx.beginPath();
    swAlbCtx.moveTo(256 + Math.cos(rad) * 214, 256 + Math.sin(rad) * 214);
    swAlbCtx.lineTo(256 + Math.cos(rad) * 252, 256 + Math.sin(rad) * 252);
    swAlbCtx.stroke();
  }
  const tireSidewallAlbedo = track(finalizeTexture(swAlbCanvas, true, aniso));

  const [swCanvas, swCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#707070';
  swCtx.fillRect(0, 0, 512, 512);
  swCtx.strokeStyle = '#A8A8A8';
  swCtx.lineWidth = 4;
  swCtx.beginPath();
  swCtx.arc(256, 256, 196, 0, Math.PI * 2);
  swCtx.stroke();
  swCtx.strokeStyle = '#4A4A4A';
  swCtx.lineWidth = 3;
  swCtx.beginPath();
  swCtx.arc(256, 256, 174, 0, Math.PI * 2);
  swCtx.stroke();
  for (let a = 0; a < 40; a++) {
    const rad = (a / 40) * Math.PI * 2;
    swCtx.strokeStyle = a % 2 === 0 ? '#C0C0C0' : '#404040';
    swCtx.lineWidth = 5;
    swCtx.beginPath();
    swCtx.moveTo(256 + Math.cos(rad) * 214, 256 + Math.sin(rad) * 214);
    swCtx.lineTo(256 + Math.cos(rad) * 252, 256 + Math.sin(rad) * 252);
    swCtx.stroke();
  }
  const tireSidewallBump = track(finalizeTexture(swCanvas, false, aniso));

  // 8. Dashboard Instrument Cluster (Speedometer + Tachometer + Gauges)
  const [dcCanvas, dcCtx] = makeCanvas(512, 160);
  dcCtx.fillStyle = '#141518';
  dcCtx.fillRect(0, 0, 512, 160);
  const drawDial = (cx: number, cy: number, r: number, needleAngle: number) => {
    dcCtx.fillStyle = '#0B0C0E';
    dcCtx.beginPath();
    dcCtx.arc(cx, cy, r, 0, Math.PI * 2);
    dcCtx.fill();
    dcCtx.strokeStyle = '#9CA3AF';
    dcCtx.lineWidth = 4;
    dcCtx.stroke();
    for (let t = 0; t <= 10; t++) {
      const a = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
      dcCtx.strokeStyle = t >= 8 ? '#EF4444' : '#E5E7EB';
      dcCtx.lineWidth = 2.5;
      dcCtx.beginPath();
      dcCtx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      dcCtx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      dcCtx.stroke();
    }
    dcCtx.strokeStyle = '#F97316';
    dcCtx.lineWidth = 3;
    dcCtx.beginPath();
    dcCtx.moveTo(cx, cy);
    dcCtx.lineTo(cx + Math.cos(needleAngle) * (r - 14), cy + Math.sin(needleAngle) * (r - 14));
    dcCtx.stroke();
  };
  drawDial(105, 80, 56, Math.PI * 0.85);
  drawDial(407, 80, 56, Math.PI * 0.9);
  drawDial(215, 58, 28, Math.PI * 1.3);
  drawDial(297, 58, 28, Math.PI * 1.6);
  // Indicator warning lights
  dcCtx.fillStyle = '#22C55E';
  dcCtx.fillRect(236, 114, 12, 8);
  dcCtx.fillStyle = '#EF4444';
  dcCtx.fillRect(256, 114, 12, 8);
  dcCtx.fillStyle = '#F59E0B';
  dcCtx.fillRect(276, 114, 12, 8);
  const dashCluster = track(finalizeTexture(dcCanvas, true, aniso));

  // 9. Seat Fabric Pleated Vinyl/Cloth
  const [sfCanvas, sfCtx] = makeCanvas(256, 256);
  sfCtx.fillStyle = '#282A2F';
  sfCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    sfCtx.fillStyle = '#202226';
    sfCtx.fillRect(x, 0, 4, 256);
    sfCtx.fillStyle = '#31343B';
    sfCtx.fillRect(x + 4, 0, 24, 256);
  }
  const seatFabric = track(finalizeTexture(sfCanvas, true, aniso, [2, 2]));

  const [sfbCanvas, sfbCtx] = makeCanvas(256, 256);
  sfbCtx.fillStyle = '#808080';
  sfbCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    sfbCtx.fillStyle = '#383838';
    sfbCtx.fillRect(x, 0, 4, 256);
    sfbCtx.fillStyle = '#A8A8A8';
    sfbCtx.fillRect(x + 6, 0, 20, 256);
  }
  const seatFabricBump = track(finalizeTexture(sfbCanvas, false, aniso, [2, 2]));

  // 10. Grassy Hillside Albedo & Micro-Bump (1024x1024 smooth organic meadow blades)
  const [grCanvas, grCtx] = makeCanvas(1024, 1024);
  const bgGrad = grCtx.createLinearGradient(0, 0, 1024, 1024);
  bgGrad.addColorStop(0, '#515E33');
  bgGrad.addColorStop(0.5, '#4A572E');
  bgGrad.addColorStop(1, '#586439');
  grCtx.fillStyle = bgGrad;
  grCtx.fillRect(0, 0, 1024, 1024);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Fast deterministic pixel-buffer grain helper (~50x faster than thousands of ctx.fillRect calls at startup!)
  const applyPixelGrain = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    amplitude: number,
    speckleChance = 0,
  ) => {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    let s = seed | 1;
    for (let i = 0; i < d.length; i += 4) {
      s = (s * 1664525 + 1013904223) | 0;
      const n = ((s >>> 24) / 255 - 0.5) * amplitude;
      let extra = 0;
      if (speckleChance > 0 && ((s >>> 16) & 255) < speckleChance) {
        extra = ((s & 1) === 0 ? 1 : -1) * amplitude * 0.65;
      }
      const delta = n + extra;
      d[i] = Math.max(0, Math.min(255, d[i] + delta));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + delta));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + delta * 0.9));
    }
    seed = Math.abs(s) % 2147483646 || 1337;
    ctx.putImageData(img, 0, 0);
  };

  // Soft organic soil/moss blotches
  for (let i = 0; i < 160; i++) {
    const bx = rand() * 1024;
    const by = rand() * 1024;
    const br = 22 + rand() * 54;
    const g = grCtx.createRadialGradient(bx, by, 2, bx, by, br);
    const col = rand() > 0.4 ? 'rgba(98, 108, 58, 0.20)' : 'rgba(58, 69, 32, 0.22)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    grCtx.fillStyle = g;
    grCtx.beginPath();
    grCtx.arc(bx, by, br, 0, Math.PI * 2);
    grCtx.fill();
  }
  applyPixelGrain(grCtx, 1024, 1024, 24, 20);
  // Crisp overlapping grass blades (10x fewer stroke calls -> fast boot + sharper blades)
  const bladeColors = ['#3D4B26', '#5E6C3B', '#6E7943', '#49562D', '#767D4B', '#545B35'];
  for (let i = 0; i < 1800; i++) {
    const gx = rand() * 1024;
    const gy = rand() * 1024;
    const len = 6 + rand() * 11;
    const ang = (rand() - 0.5) * 0.7;
    grCtx.strokeStyle = bladeColors[Math.floor(rand() * bladeColors.length)];
    grCtx.lineWidth = 1.4 + rand() * 1.4;
    grCtx.beginPath();
    grCtx.moveTo(gx, gy);
    grCtx.lineTo(gx + Math.sin(ang) * len, gy - Math.cos(ang) * len);
    grCtx.stroke();
  }
  const grassAlbedo = track(finalizeTexture(grCanvas, true, aniso, [44, 44]));

  const [gbCanvas, gbCtx] = makeCanvas(512, 512);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 512, 512);
  applyPixelGrain(gbCtx, 512, 512, 52, 24);
  const grassBump = track(finalizeTexture(gbCanvas, false, aniso, [44, 44]));

  // 11. Soft Radial Contact Shadow Texture
  const [csCanvas, csCtx] = makeCanvas(256, 256);
  const csGrad = csCtx.createRadialGradient(128, 128, 18, 128, 128, 126);
  csGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  csGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.5)');
  csGrad.addColorStop(0.85, 'rgba(0, 0, 0, 0.14)');
  csGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadow = track(finalizeTexture(csCanvas, true, aniso));

  // 12. ZIL-130 License Plate
  const [zpCanvas, zpCtx] = makeCanvas(512, 128);
  zpCtx.fillStyle = '#F3F4F6';
  zpCtx.fillRect(0, 0, 512, 128);
  zpCtx.strokeStyle = '#1F2937';
  zpCtx.lineWidth = 8;
  zpCtx.strokeRect(8, 8, 496, 112);
  zpCtx.fillStyle = '#111827';
  zpCtx.font = '700 62px "Outfit", sans-serif';
  zpCtx.textAlign = 'center';
  zpCtx.textBaseline = 'middle';
  zpCtx.fillText('ЗІЛ', 256, 66);
  const zilPlate = track(finalizeTexture(zpCanvas, true, aniso));

  // 13. Concrete Farmyard Slabs Albedo & Bump
  const [coCanvas, coCtx] = makeCanvas(512, 512);
  coCtx.fillStyle = '#8F8E86';
  coCtx.fillRect(0, 0, 512, 512);
  applyPixelGrain(coCtx, 512, 512, 22, 16);
  coCtx.strokeStyle = 'rgba(55, 55, 50, 0.55)';
  coCtx.lineWidth = 4;
  for (let g = 0; g <= 512; g += 128) {
    coCtx.beginPath();
    coCtx.moveTo(g, 0);
    coCtx.lineTo(g, 512);
    coCtx.stroke();
    coCtx.beginPath();
    coCtx.moveTo(0, g);
    coCtx.lineTo(512, g);
    coCtx.stroke();
  }
  const concreteAlbedo = track(finalizeTexture(coCanvas, true, aniso, [6, 6]));

  const [cobCanvas, cobCtx] = makeCanvas(256, 256);
  cobCtx.fillStyle = '#808080';
  cobCtx.fillRect(0, 0, 256, 256);
  cobCtx.strokeStyle = '#383838';
  cobCtx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 64) {
    cobCtx.beginPath();
    cobCtx.moveTo(g, 0);
    cobCtx.lineTo(g, 256);
    cobCtx.stroke();
    cobCtx.beginPath();
    cobCtx.moveTo(0, g);
    cobCtx.lineTo(256, g);
    cobCtx.stroke();
  }
  const concreteBump = track(finalizeTexture(cobCanvas, false, aniso, [6, 6]));

  // 14. Packed Dirt Farm Road Albedo
  const [drCanvas, drCtx] = makeCanvas(512, 512);
  drCtx.fillStyle = '#6E5A42';
  drCtx.fillRect(0, 0, 512, 512);
  applyPixelGrain(drCtx, 512, 512, 32, 28);
  const dirtRoadAlbedo = track(finalizeTexture(drCanvas, true, aniso, [1, 16]));

  // 15. Farm Barn Terracotta Brick Albedo
  const [brCanvas, brCtx] = makeCanvas(512, 512);
  brCtx.fillStyle = '#9D968B';
  brCtx.fillRect(0, 0, 512, 512);
  const bw = 64;
  const bh = 32;
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < 9; col++) {
      const shade = Math.floor(rand() * 24 - 12);
      brCtx.fillStyle = `rgb(${144 + shade}, ${66 + Math.floor(shade * 0.5)}, ${48 + Math.floor(shade * 0.4)})`;
      brCtx.fillRect(col * bw + offset + 3, row * bh + 3, bw - 6, bh - 6);
    }
  }
  const brickAlbedo = track(finalizeTexture(brCanvas, true, aniso, [4, 2]));

  // 16. Weathered Wood Plank Texture
  const [wdCanvas, wdCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#755336';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    const tint = Math.floor(rand() * 20 - 10);
    wdCtx.fillStyle = `rgb(${115 + tint}, ${82 + tint}, ${52 + tint})`;
    wdCtx.fillRect(0, y + 1, 256, 30);
    wdCtx.fillStyle = 'rgba(40,26,15,0.45)';
    wdCtx.fillRect(0, y, 256, 2);
  }
  const woodAlbedo = track(finalizeTexture(wdCanvas, true, aniso, [2, 2]));

  // 17. Paved Asphalt Country Highway with Dashed Center & White Edge Lines
  const [asCanvas, asCtx] = makeCanvas(512, 512);
  asCtx.fillStyle = '#33363B';
  asCtx.fillRect(0, 0, 512, 512);
  applyPixelGrain(asCtx, 512, 512, 26, 20);
  asCtx.fillStyle = '#E5E7EB';
  asCtx.fillRect(18, 0, 10, 512);
  asCtx.fillRect(484, 0, 10, 512);
  asCtx.fillStyle = '#FACC15';
  for (let y = 16; y < 512; y += 128) {
    asCtx.fillRect(251, y, 10, 68);
  }
  const asphaltAlbedo = track(finalizeTexture(asCanvas, true, aniso, [1, 10]));

  // 17b. 6-Lane Main Expressway Asphalt (3 Southbound + Double Yellow Median + 3 Northbound)
  const [h6Canvas, h6Ctx] = makeCanvas(512, 512);
  h6Ctx.fillStyle = '#2E3136';
  h6Ctx.fillRect(0, 0, 512, 512);
  applyPixelGrain(h6Ctx, 512, 512, 24, 18);
  // Outer solid white shoulder lines
  h6Ctx.fillStyle = '#F3F4F6';
  h6Ctx.fillRect(10, 0, 7, 512);
  h6Ctx.fillRect(495, 0, 7, 512);
  // Double solid yellow center median
  h6Ctx.fillStyle = '#FACC15';
  h6Ctx.fillRect(247, 0, 6, 512);
  h6Ctx.fillRect(259, 0, 6, 512);
  // 4 dashed white lane lines -> 3 lanes left + 3 lanes right = 6 lanes
  h6Ctx.fillStyle = '#E5E7EB';
  for (const lx of [92, 170, 342, 420]) {
    for (let y = 18; y < 512; y += 128) {
      h6Ctx.fillRect(lx - 3, y, 6, 68);
    }
  }
  const highway6LaneAlbedo = track(finalizeTexture(h6Canvas, true, aniso, [1, 45]));

  // 18. Plowed Rich Chernozem Soil Furrows (crisp high-detail ridges & organic soil texture)
  const [psCanvas, psCtx] = makeCanvas(512, 512);
  psCtx.fillStyle = '#36271C';
  psCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    psCtx.fillStyle = '#231710';
    psCtx.fillRect(x, 0, 9, 512);
    psCtx.fillStyle = '#4B3626';
    psCtx.fillRect(x + 10, 0, 15, 512);
    psCtx.fillStyle = '#3E2C1E';
    psCtx.fillRect(x + 25, 0, 7, 512);
  }
  applyPixelGrain(psCtx, 512, 512, 26, 22);
  const plowedSoilAlbedo = track(finalizeTexture(psCanvas, true, aniso, [10, 10]));

  // 19. Shimmering River & Pond Water Ripple Bump Map
  const [wbCanvas, wbCtx] = makeCanvas(256, 256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 360; i++) {
    const wx = rand() * 256;
    const wy = rand() * 256;
    const rx = 10 + rand() * 22;
    const ry = 3 + rand() * 6;
    wbCtx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.22)' : 'rgba(50,50,50,0.22)';
    wbCtx.beginPath();
    wbCtx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
    wbCtx.fill();
  }
  const waterBump = track(finalizeTexture(wbCanvas, false, aniso, [14, 14]));

  return {
    ladaEmblem,
    frontPlate,
    rearPlate,
    zilPlate,
    nivaRearBadge,
    headlightBump,
    tireTreadAlbedo,
    tireTreadBump,
    tireSidewallAlbedo,
    tireSidewallBump,
    dashCluster,
    seatFabric,
    seatFabricBump,
    grassAlbedo,
    grassBump,
    concreteAlbedo,
    concreteBump,
    dirtRoadAlbedo,
    brickAlbedo,
    woodAlbedo,
    asphaltAlbedo,
    highway6LaneAlbedo,
    plowedSoilAlbedo,
    waterBump,
    contactShadow,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
