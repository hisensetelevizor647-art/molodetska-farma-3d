import * as THREE from 'three';
import { getPaintPreset, type PaintPresetId } from './config';
import type { NivaTextures } from './textures';

export interface NivaMaterials {
  bodyPaint: THREE.MeshPhysicalMaterial;
  bodyPaintMatteInner: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  brushedAluminum: THREE.MeshStandardMaterial;
  steelRim: THREE.MeshStandardMaterial;
  matteBlackPlastic: THREE.MeshStandardMaterial;
  rubberTrim: THREE.MeshStandardMaterial;
  tireTreadRubber: THREE.MeshStandardMaterial;
  tireSidewallRubber: THREE.MeshStandardMaterial;
  chassisSteel: THREE.MeshStandardMaterial;
  suspensionSpring: THREE.MeshStandardMaterial;
  shockYellow: THREE.MeshStandardMaterial;
  exhaustMetal: THREE.MeshStandardMaterial;
  engineBlock: THREE.MeshStandardMaterial;
  engineBlueFilter: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  headlightGlass: THREE.MeshPhysicalMaterial;
  headlightReflector: THREE.MeshStandardMaterial;
  headlightBulb: THREE.MeshStandardMaterial;
  turnSignalAmber: THREE.MeshStandardMaterial;
  positionLampWhite: THREE.MeshStandardMaterial;
  taillightRed: THREE.MeshStandardMaterial;
  taillightAmber: THREE.MeshStandardMaterial;
  taillightReverse: THREE.MeshStandardMaterial;
  emblemMat: THREE.MeshStandardMaterial;
  frontPlateMat: THREE.MeshStandardMaterial;
  rearPlateMat: THREE.MeshStandardMaterial;
  rearBadgeMat: THREE.MeshStandardMaterial;
  interiorDash: THREE.MeshStandardMaterial;
  interiorCarpet: THREE.MeshStandardMaterial;
  interiorHeadliner: THREE.MeshStandardMaterial;
  seatMaterial: THREE.MeshStandardMaterial;
  dashClusterMat: THREE.MeshStandardMaterial;
  bumperMatteBlack: THREE.MeshStandardMaterial;
  exhaustManifoldIron: THREE.MeshStandardMaterial;
  radiatorCore: THREE.MeshStandardMaterial;
  fanBladeOrange: THREE.MeshStandardMaterial;
  copperWire: THREE.MeshStandardMaterial;
  batteryRed: THREE.MeshStandardMaterial;
  nivaLedBar: THREE.MeshStandardMaterial;
  zilCabPaint: THREE.MeshPhysicalMaterial;
  zilCabInner: THREE.MeshStandardMaterial;
  zilMaskWhite: THREE.MeshPhysicalMaterial;
  zilBedGreen: THREE.MeshStandardMaterial;
  zilBedTrim: THREE.MeshStandardMaterial;
  zilRimSilver: THREE.MeshStandardMaterial;
  zilPlateMat: THREE.MeshStandardMaterial;
  zilHeadlightReflector: THREE.MeshStandardMaterial;
  zilHeadlightBulb: THREE.MeshStandardMaterial;
  zilTurnAmber: THREE.MeshStandardMaterial;
  zilTaillightRed: THREE.MeshStandardMaterial;
  zilV8Blue: THREE.MeshStandardMaterial;
  grainGold: THREE.MeshStandardMaterial;
  setPaint: (paintId: PaintPresetId) => void;
  setZilPaint: (hex: string) => void;
  setLightingState: (opts: {
    headlightsOn: boolean;
    blinkOn: boolean;
    nightMode: boolean;
  }) => void;
  setZilLightingState: (opts: {
    headlightsOn: boolean;
    blinkOn: boolean;
  }) => void;
  createCarPaintMaterial: (paintId: PaintPresetId) => THREE.MeshPhysicalMaterial;
  createZilCabMaterial: (hex: string) => { cab: THREE.MeshPhysicalMaterial; inner: THREE.MeshStandardMaterial };
  dispose: () => void;
}

export function createNivaMaterials(
  textures: NivaTextures,
  isSoftwareGl: boolean,
): NivaMaterials {
  const initialPaint = getPaintPreset('cherry');

  const bodyPaint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialPaint.hex),
    metalness: initialPaint.metalness,
    roughness: initialPaint.roughness,
    clearcoat: initialPaint.clearcoat,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  const bodyPaintMatteInner = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPaint.hex).multiplyScalar(0.85),
    metalness: 0.08,
    roughness: 0.48,
  });

  const chrome = new THREE.MeshStandardMaterial({
    color: 0xe8ecf0,
    metalness: 0.96,
    roughness: 0.14,
    envMapIntensity: 1.35,
  });

  const brushedAluminum = new THREE.MeshStandardMaterial({
    color: 0xc9cdd3,
    metalness: 0.88,
    roughness: 0.28,
    envMapIntensity: 1.15,
  });

  const steelRim = new THREE.MeshStandardMaterial({
    color: 0xd8d5c9,
    metalness: 0.72,
    roughness: 0.3,
    envMapIntensity: 1.2,
    side: THREE.DoubleSide,
  });

  const matteBlackPlastic = new THREE.MeshStandardMaterial({
    color: 0x17181b,
    metalness: 0.04,
    roughness: 0.78,
  });

  const rubberTrim = new THREE.MeshStandardMaterial({
    color: 0x141518,
    metalness: 0.02,
    roughness: 0.9,
  });

  const tireTreadRubber = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tireTreadAlbedo,
    metalness: 0.02,
    roughness: 0.86,
    bumpMap: textures.tireTreadBump,
    bumpScale: 0.022,
  });

  const tireSidewallRubber = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tireSidewallAlbedo,
    metalness: 0.02,
    roughness: 0.82,
    bumpMap: textures.tireSidewallBump,
    bumpScale: 0.01,
  });

  const chassisSteel = new THREE.MeshStandardMaterial({
    color: 0x1c1e22,
    metalness: 0.55,
    roughness: 0.62,
  });

  const suspensionSpring = new THREE.MeshStandardMaterial({
    color: 0x22252a,
    metalness: 0.65,
    roughness: 0.38,
  });

  const shockYellow = new THREE.MeshStandardMaterial({
    color: 0xc28e1e,
    metalness: 0.3,
    roughness: 0.42,
  });

  const exhaustMetal = new THREE.MeshStandardMaterial({
    color: 0x85898e,
    metalness: 0.78,
    roughness: 0.46,
  });

  const engineBlock = new THREE.MeshStandardMaterial({
    color: 0x767b82,
    metalness: 0.7,
    roughness: 0.45,
  });

  const engineBlueFilter = new THREE.MeshStandardMaterial({
    color: 0x1e4c7a,
    metalness: 0.25,
    roughness: 0.38,
  });

  // Sleek dark-tinted exterior automotive glass (automatically turns crystal-clear when inside 1st-person cab!)
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x16222c,
    metalness: 0.16,
    roughness: 0.06,
    transmission: 0,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 0.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const headlightGlass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.05,
    roughness: 0.1,
    bumpMap: textures.headlightBump,
    bumpScale: 0.006,
    transmission: isSoftwareGl ? 0 : 0.88,
    transparent: true,
    opacity: isSoftwareGl ? 0.22 : 1.0,
    ior: 1.52,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const headlightReflector = new THREE.MeshStandardMaterial({
    color: 0xeaf0f6,
    metalness: 0.68,
    roughness: 0.24,
    envMapIntensity: 1.85,
    emissive: 0xffdf9e,
    emissiveIntensity: 0.05,
    side: THREE.DoubleSide,
  });

  const headlightBulb = new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    emissive: 0xffdf9e,
    emissiveIntensity: 0.1,
    roughness: 0.2,
    metalness: 0.1,
  });

  const turnSignalAmber = new THREE.MeshStandardMaterial({
    color: 0xd96814,
    emissive: 0xff7b00,
    emissiveIntensity: 0.08,
    roughness: 0.24,
    metalness: 0.05,
  });

  const positionLampWhite = new THREE.MeshStandardMaterial({
    color: 0xeef2f6,
    emissive: 0xfff5dc,
    emissiveIntensity: 0.05,
    roughness: 0.24,
    metalness: 0.05,
  });

  const taillightRed = new THREE.MeshStandardMaterial({
    color: 0xa61515,
    emissive: 0xff1e1e,
    emissiveIntensity: 0.06,
    roughness: 0.25,
    metalness: 0.05,
  });

  const taillightAmber = new THREE.MeshStandardMaterial({
    color: 0xd96b14,
    emissive: 0xff7b00,
    emissiveIntensity: 0.05,
    roughness: 0.25,
    metalness: 0.05,
  });

  const taillightReverse = new THREE.MeshStandardMaterial({
    color: 0xe8ecf0,
    emissive: 0xffffff,
    emissiveIntensity: 0.02,
    roughness: 0.22,
    metalness: 0.05,
  });

  const emblemMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.ladaEmblem,
    roughness: 0.3,
    metalness: 0.25,
  });

  const frontPlateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.frontPlate,
    roughness: 0.42,
    metalness: 0.15,
  });

  const rearPlateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rearPlate,
    roughness: 0.42,
    metalness: 0.15,
  });

  const rearBadgeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.nivaRearBadge,
    roughness: 0.35,
    metalness: 0.3,
  });

  const interiorDash = new THREE.MeshStandardMaterial({
    color: 0x23252a,
    metalness: 0.04,
    roughness: 0.76,
  });

  const interiorCarpet = new THREE.MeshStandardMaterial({
    color: 0x191a1d,
    metalness: 0.02,
    roughness: 0.94,
  });

  const interiorHeadliner = new THREE.MeshStandardMaterial({
    color: 0x3b3d42,
    metalness: 0.02,
    roughness: 0.9,
  });

  const bumperMatteBlack = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    metalness: 0.08,
    roughness: 0.64,
  });

  const exhaustManifoldIron = new THREE.MeshStandardMaterial({
    color: 0x4b3d37,
    metalness: 0.7,
    roughness: 0.65,
  });

  const radiatorCore = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    metalness: 0.78,
    roughness: 0.42,
  });

  const fanBladeOrange = new THREE.MeshStandardMaterial({
    color: 0xc95a18,
    metalness: 0.05,
    roughness: 0.48,
  });

  const copperWire = new THREE.MeshStandardMaterial({
    color: 0xa85525,
    metalness: 0.85,
    roughness: 0.3,
  });

  const batteryRed = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    metalness: 0.1,
    roughness: 0.45,
  });

  const seatMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.seatFabric,
    bumpMap: textures.seatFabricBump,
    bumpScale: 0.008,
    roughness: 0.85,
    metalness: 0.02,
  });

  const dashClusterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.dashCluster,
    emissive: 0xffaa55,
    emissiveMap: textures.dashCluster,
    emissiveIntensity: 0.15,
    roughness: 0.35,
  });

  const nivaLedBar = new THREE.MeshStandardMaterial({
    color: 0xe8f1f8,
    emissive: 0xeef6ff,
    emissiveIntensity: 0.18,
    roughness: 0.18,
    metalness: 0.1,
  });

  const zilCabPaint = new THREE.MeshPhysicalMaterial({
    color: 0x2a899d,
    metalness: 0.12,
    roughness: 0.25,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.2,
  });

  const zilCabInner = new THREE.MeshStandardMaterial({
    color: 0x216b7a,
    metalness: 0.08,
    roughness: 0.5,
  });

  const zilMaskWhite = new THREE.MeshPhysicalMaterial({
    color: 0xe6e4da,
    metalness: 0.05,
    roughness: 0.26,
    clearcoat: 0.75,
    clearcoatRoughness: 0.14,
  });

  const zilBedGreen = new THREE.MeshStandardMaterial({
    color: 0x2d7242,
    metalness: 0.06,
    roughness: 0.58,
  });

  const zilBedTrim = new THREE.MeshStandardMaterial({
    color: 0x1e502d,
    metalness: 0.12,
    roughness: 0.48,
  });

  const zilRimSilver = new THREE.MeshStandardMaterial({
    color: 0xcdd1d6,
    metalness: 0.68,
    roughness: 0.34,
    envMapIntensity: 1.15,
    side: THREE.DoubleSide,
  });

  const zilPlateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.zilPlate,
    roughness: 0.42,
    metalness: 0.1,
  });

  const zilHeadlightReflector = new THREE.MeshStandardMaterial({
    color: 0xeaf0f6,
    metalness: 0.68,
    roughness: 0.24,
    envMapIntensity: 1.85,
    emissive: 0xffdf9e,
    emissiveIntensity: 0.05,
    side: THREE.DoubleSide,
  });

  const zilHeadlightBulb = new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    emissive: 0xffdf9e,
    emissiveIntensity: 0.1,
    roughness: 0.2,
    metalness: 0.1,
  });

  const zilTurnAmber = new THREE.MeshStandardMaterial({
    color: 0xe07414,
    emissive: 0xff7b00,
    emissiveIntensity: 0.12,
    roughness: 0.24,
    metalness: 0.05,
  });

  const zilTaillightRed = new THREE.MeshStandardMaterial({
    color: 0xa61515,
    emissive: 0xff1e1e,
    emissiveIntensity: 0.06,
    roughness: 0.25,
    metalness: 0.05,
  });

  const zilV8Blue = new THREE.MeshStandardMaterial({
    color: 0x2f5f7a,
    metalness: 0.35,
    roughness: 0.45,
  });

  const grainGold = new THREE.MeshStandardMaterial({
    color: 0xd9a738,
    roughness: 0.92,
    metalness: 0.02,
  });

  const allMaterials = [
    bodyPaint,
    bodyPaintMatteInner,
    chrome,
    brushedAluminum,
    steelRim,
    matteBlackPlastic,
    rubberTrim,
    tireTreadRubber,
    tireSidewallRubber,
    chassisSteel,
    suspensionSpring,
    shockYellow,
    exhaustMetal,
    engineBlock,
    engineBlueFilter,
    glass,
    headlightGlass,
    headlightReflector,
    headlightBulb,
    turnSignalAmber,
    positionLampWhite,
    taillightRed,
    taillightAmber,
    taillightReverse,
    emblemMat,
    frontPlateMat,
    rearPlateMat,
    rearBadgeMat,
    interiorDash,
    interiorCarpet,
    interiorHeadliner,
    bumperMatteBlack,
    exhaustManifoldIron,
    radiatorCore,
    fanBladeOrange,
    copperWire,
    batteryRed,
    seatMaterial,
    dashClusterMat,
    nivaLedBar,
    zilCabPaint,
    zilCabInner,
    zilMaskWhite,
    zilBedGreen,
    zilBedTrim,
    zilRimSilver,
    zilPlateMat,
    zilHeadlightReflector,
    zilHeadlightBulb,
    zilTurnAmber,
    zilTaillightRed,
    zilV8Blue,
    grainGold,
  ];

  return {
    bodyPaint,
    bodyPaintMatteInner,
    chrome,
    brushedAluminum,
    steelRim,
    matteBlackPlastic,
    rubberTrim,
    tireTreadRubber,
    tireSidewallRubber,
    chassisSteel,
    suspensionSpring,
    shockYellow,
    exhaustMetal,
    engineBlock,
    engineBlueFilter,
    glass,
    headlightGlass,
    headlightReflector,
    headlightBulb,
    turnSignalAmber,
    positionLampWhite,
    taillightRed,
    taillightAmber,
    taillightReverse,
    emblemMat,
    frontPlateMat,
    rearPlateMat,
    rearBadgeMat,
    interiorDash,
    interiorCarpet,
    interiorHeadliner,
    bumperMatteBlack,
    exhaustManifoldIron,
    radiatorCore,
    fanBladeOrange,
    copperWire,
    batteryRed,
    seatMaterial,
    dashClusterMat,
    nivaLedBar,
    zilCabPaint,
    zilCabInner,
    zilMaskWhite,
    zilBedGreen,
    zilBedTrim,
    zilRimSilver,
    zilPlateMat,
    zilHeadlightReflector,
    zilHeadlightBulb,
    zilTurnAmber,
    zilTaillightRed,
    zilV8Blue,
    grainGold,
    setPaint: (paintId: PaintPresetId) => {
      const preset = getPaintPreset(paintId);
      bodyPaint.color.set(preset.hex);
      bodyPaint.metalness = preset.metalness;
      bodyPaint.roughness = preset.roughness;
      bodyPaint.clearcoat = preset.clearcoat;
      bodyPaintMatteInner.color.set(preset.hex).multiplyScalar(0.85);
    },
    setZilPaint: (hex: string) => {
      zilCabPaint.color.set(hex);
      zilCabInner.color.set(hex).multiplyScalar(0.82);
    },
    setLightingState: ({ headlightsOn, blinkOn, nightMode }) => {
      headlightBulb.emissiveIntensity = headlightsOn ? 5.0 : 0.1;
      headlightReflector.emissiveIntensity = headlightsOn ? 1.6 : 0.05;
      nivaLedBar.emissiveIntensity = headlightsOn ? 3.8 : 0.18;
      positionLampWhite.emissiveIntensity = headlightsOn ? 2.6 : 0.05;
      taillightRed.emissiveIntensity = headlightsOn ? 2.8 : 0.06;
      dashClusterMat.emissiveIntensity = headlightsOn || nightMode ? 1.5 : 0.15;

      const amberVal = blinkOn ? 3.4 : 0.06;
      turnSignalAmber.emissiveIntensity = amberVal;
      taillightAmber.emissiveIntensity = amberVal;
    },
    setZilLightingState: ({ headlightsOn, blinkOn }) => {
      zilHeadlightBulb.emissiveIntensity = headlightsOn ? 5.0 : 0.1;
      zilHeadlightReflector.emissiveIntensity = headlightsOn ? 1.6 : 0.05;
      zilTaillightRed.emissiveIntensity = headlightsOn ? 2.8 : 0.06;
      zilTurnAmber.emissiveIntensity = blinkOn ? 3.4 : headlightsOn ? 0.45 : 0.12;
    },
    createCarPaintMaterial: (paintId: PaintPresetId) => {
      const preset = getPaintPreset(paintId);
      const m = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(preset.hex),
        metalness: preset.metalness,
        roughness: preset.roughness,
        clearcoat: preset.clearcoat,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.25,
      });
      allMaterials.push(m);
      return m;
    },
    createZilCabMaterial: (hex: string) => {
      const cab = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        metalness: 0.12,
        roughness: 0.25,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.2,
      });
      const inner = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex).multiplyScalar(0.82),
        metalness: 0.08,
        roughness: 0.5,
      });
      allMaterials.push(cab, inner);
      return { cab, inner };
    },
    dispose: () => {
      for (const m of allMaterials) m.dispose();
    },
  };
}
