import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KAMAZ_DEFAULT_COLORS, SHOP_CATALOG, ZIL_DEFAULT_COLORS } from '../game/config';
import { localizeEntityName, TRANSLATIONS, type LanguageId } from '../game/i18n';
import { IconClose, IconFire } from './GameIcons';
import type { HijackedAssetSummary, HudSnapshot, ShopCatalogItem } from '../game/types';
import { buildKamaz } from '../kamaz/buildKamaz';
import { buildNivaVehicle } from '../niva/buildNivaVehicle';
import { getPaintPreset, PAINT_PRESETS, type PaintPresetId } from '../niva/config';
import { createNivaMaterials } from '../niva/materials';
import { createNivaTextures } from '../niva/textures';
import {
  buildSeederSz36,
  buildTractorT25,
  buildTrailer2Pts4,
} from '../tractor/buildTractorAndImplements';
import { buildTillageImplement } from '../tractor/buildTillageImplements';
import { buildZil130 } from '../zil/buildZil130';
import { buildAdditionalVehicle } from '../vehicles/buildAdditionalVehicles';
import { buildSemiTrailerGrain } from '../vehicles/buildSemiTrailer';
import {
  buildCombineHeader,
  buildLivestockTrailer,
  buildRoundSilageBaler,
  buildSquareWheatBaler,
  buildTankerTrailer,
} from '../vehicles/buildNewImplements';
import {
  buildAmazoneSeeder6m,
  buildLowloaderSemiTrailer,
  buildRoundBaleCollector,
  buildSquareBaleCollector,
  buildTimberSemiTrailer,
  buildWideCultivator8m,
} from '../vehicles/buildSpecialtyImplements';

interface ShopModalProps {
  hud: HudSnapshot;
  language: LanguageId;
  onClose: () => void;
  onClaimVehicle: (catalogId: string, paintId: PaintPresetId, mode: 'buy' | 'rent') => boolean;
  onSellHijackedAsset: (id: string, category: 'vehicle' | 'implement') => boolean;
}

function getEffectiveSwatchHex(item: ShopCatalogItem, paintId: PaintPresetId): string {
  if ((item.kind === 'zil130' || item.kind === 'zil130_tanker') && paintId === 'cobalt') return ZIL_DEFAULT_COLORS.cabBlue;
  if (item.kind === 'kamaz' && paintId === 'ochre') return KAMAZ_DEFAULT_COLORS.cabOrange;
  if (item.kind === 'kamaz_tractor' && paintId === 'cherry') return '#c93822';
  if (item.kind === 't25' && paintId === 'cherry') return '#D1421F';
  if (item.kind === 'mtz82' && paintId === 'cobalt') return '#0095da';
  if (item.kind === 'uaz452' && paintId === 'taiga') return '#455f47';
  if (item.kind === 'bogdan_a092' && paintId === 'ochre') return '#f4be16';
  if (item.kind === 'laz_695' && paintId === 'alpine') return '#eef0f2';
  if (item.kind === 'paz_3205' && paintId === 'alpine') return '#f3f5f7';
  if (item.kind === 'vaz_2103' && paintId === 'cobalt') return '#254C78';
  if (item.kind === 'kraz_255' && paintId === 'taiga') return '#46583b';
  if (item.kind === 'gaz_66' && paintId === 'taiga') return '#4c5f41';
  if (item.kind === 'gaz_66_kung' && paintId === 'cobalt') return '#2c5c8a';
  if (item.kind === 'gaz_66_open' && paintId === 'cobalt') return '#2563a8';
  if (item.kind === 'gaz_52' && paintId === 'cobalt') return '#2d82c4';
  if (item.kind === 'ural_tractor' && paintId === 'taiga') return '#4a5d3f';
  if (item.kind === 'ural_tipper' && paintId === 'taiga') return '#4a5d3f';
  if (item.kind === 'zil131_tractor' && paintId === 'taiga') return '#45593c';
  if (item.kind === 'zil131_tanker' && paintId === 'ochre') return '#ea580c';
  if (item.kind === 'maz_500' && paintId === 'cobalt') return '#3674a8';
  if (item.kind === 'maz_503' && paintId === 'safari') return '#c8b482';
  if (item.kind === 'maz_504' && paintId === 'taiga') return '#4e6346';
  if (item.kind === 'luaz_969' && paintId === 'taiga') return '#556b45';
  if (item.kind === 't150k' && paintId === 'cobalt') return '#1c6ab5';
  if (item.kind === 'k700' && paintId === 'ochre') return '#e5a41e';
  if (item.kind === 'johnDeere' && paintId === 'taiga') return '#217629';
  if (item.kind === 'fendt942' && paintId === 'taiga') return '#4ea72e';
  if (item.kind === 'case380' && paintId === 'cherry') return '#c41e1a';
  if (item.kind === 'combine' && paintId === 'taiga') return '#237c2c';
  if (item.kind === 'combine_claas' && paintId === 'taiga') return '#6cb326';
  if (item.kind === 'combine_nh' && paintId === 'ochre') return '#eab308';
  if (item.kind === 'forestry_harvester' && paintId === 'taiga') return '#217629';
  if (item.kind === 'forestry_forwarder' && paintId === 'alpine') return '#e2e8f0';
  if (item.kind === 'man' && paintId === 'taiga') return '#1e6e58';
  if (item.kind === 'plow_5furrow' && paintId === 'cherry') return '#dd3b14';
  if (item.kind === 'cultivator_kps4' && paintId === 'cherry') return '#cf261e';
  if (item.kind === 'cultivator_wide_8m' && paintId === 'cherry') return '#c41e1a';
  if (item.kind === 'seeder_amazone_6m' && paintId === 'taiga') return '#3c9c26';
  if (item.kind === 'bale_collector_square' && paintId === 'cherry') return '#c81e1e';
  if (item.kind === 'bale_collector_round' && paintId === 'ochre') return '#d97706';
  if (item.kind === 'semi_trailer_timber' && paintId === 'cherry') return '#b91c1c';
  if (item.kind === 'semi_trailer_lowloader' && paintId === 'ochre') return '#d97706';
  if (item.kind === 'baler_square_wheat' && paintId === 'taiga') return '#6db32b';
  if (item.kind === 'baler_round_silage' && paintId === 'ochre') return '#ebd483';
  if (item.kind === 'header_grain_7m' && paintId === 'taiga') return '#237c2c';
  if (item.kind === 'header_corn_8row' && paintId === 'ochre') return '#eab308';
  if (item.kind === 'tanker_water' && paintId === 'cobalt') return '#1d4ed8';
  if (item.kind === 'tanker_manure' && paintId === 'taiga') return '#2f6f44';
  if (item.kind === 'tanker_milk' && paintId === 'alpine') return '#f8fafc';
  return getPaintPreset(paintId).hex;
}

function detectSoftwareGlQuick(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ShopModal({ hud, language, onClose, onClaimVehicle, onSellHijackedAsset }: ShopModalProps) {
  const t = TRANSLATIONS[language];
  const [selectedId, setSelectedId] = useState<string>(SHOP_CATALOG[0].id);
  const [selectedPaint, setSelectedPaint] = useState<PaintPresetId>(SHOP_CATALOG[0].defaultPaintId);
  const [selectedGroup, setSelectedGroup] = useState<string>('усе');
  const [selectedHijackedId, setSelectedHijackedId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);

  const isHijackedTab = selectedGroup === 'угнані';
  const hijackedAssets = hud.hijackedAssets ?? [];
  const activeHijacked: HijackedAssetSummary | null = isHijackedTab
    ? hijackedAssets.find((h) => h.id === selectedHijackedId) ?? hijackedAssets[0] ?? null
    : null;
  const hijackedCatalogMatch = activeHijacked
    ? SHOP_CATALOG.find((c) => c.kind === activeHijacked.kind) ?? SHOP_CATALOG[0]
    : null;

  const selectedItem =
    isHijackedTab && hijackedCatalogMatch
      ? hijackedCatalogMatch
      : SHOP_CATALOG.find((c) => c.id === selectedId) ?? SHOP_CATALOG[0];
  const previewPaint: PaintPresetId =
    isHijackedTab && activeHijacked ? activeHijacked.paintId : selectedPaint;

  const handleSelectItem = (item: ShopCatalogItem) => {
    setSelectedId(item.id);
    setSelectedPaint(item.defaultPaintId);
    setStatusError(null);
    setStatusNotice(null);
  };

  const handleSellHijacked = (asset: HijackedAssetSummary) => {
    const ok = onSellHijackedAsset(asset.id, asset.category);
    if (ok) {
      setStatusError(null);
      setStatusNotice(`${t.hijackedSoldPrefix} «${localizeEntityName(asset.name, language)}» (+${asset.sellPrice} ₴)!`);
      if (selectedHijackedId === asset.id) {
        setSelectedHijackedId(null);
      }
    }
  };

  // Single shared rotating 3D showroom preview canvas
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const isMobile = /Android|iPhone|iPad|Mobile|MolodetskaFarmaApp/i.test(navigator.userAgent);
    const isSwGl = isMobile ? false : detectSoftwareGlQuick();
    const width = Math.max(container.clientWidth, 260);
    const height = Math.max(container.clientHeight, 200);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSwGl && !isMobile,
        alpha: false,
        stencil: !isMobile,
        preserveDrawingBuffer: isSwGl,
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSwGl ? 1 : isMobile ? Math.min(window.devicePixelRatio || 1, 1.2) : Math.min(window.devicePixelRatio, 2),
    );
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14171d);

    let envRT: THREE.WebGLRenderTarget | null = null;
    if (!isMobile) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    const textures = createNivaTextures(1);
    const mats = createNivaMaterials(textures, isSwGl);

    // Pedestal turntable
    const pedGeo = new THREE.CylinderGeometry(3.8, 4.1, 0.24, 36);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x262932,
      roughness: 0.45,
      metalness: 0.45,
    });
    const pedMesh = new THREE.Mesh(pedGeo, pedMat);
    pedMesh.position.y = -0.12;
    scene.add(pedMesh);

    const ringGeo = new THREE.RingGeometry(3.55, 3.74, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, side: THREE.DoubleSide });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.005;
    scene.add(ringMesh);

    const hemi = isMobile
      ? new THREE.HemisphereLight(0xdbeafe, 0x3b352c, 1.4)
      : new THREE.HemisphereLight(0xdbeafe, 0x3f3a34, 1.0);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(isMobile ? 0xfff4e0 : 0xfff5e6, 2.2);
    key.position.set(6, 9, 7);
    scene.add(key);

    const turntable = new THREE.Group();
    scene.add(turntable);

    const hex = getEffectiveSwatchHex(selectedItem, previewPaint);
    let extraDispose: (() => void) | null = null;
    let camRadius = 6.2;
    let camY = 2.4;
    let lookY = 0.9;

    if (selectedItem.kind === 'niva') {
      const rig = buildNivaVehicle(mats, textures, {
        paintId: previewPaint,
        includeHeadlightSpots: false,
      });
      turntable.add(rig.root);
      camRadius = 5.2;
      camY = 2.1;
      lookY = 0.78;
    } else if (selectedItem.kind === 'zil130' || selectedItem.kind === 'zil130_tanker') {
      const rig = buildZil130(mats, {
        cabHex: hex,
        includeHeadlightSpots: false,
        variant: selectedItem.kind === 'zil130_tanker' ? 'tanker' : 'tipper',
      });
      turntable.add(rig.root);
      extraDispose = rig.dispose ?? null;
      camRadius = 7.6;
      camY = 2.9;
      lookY = 1.2;
    } else if (selectedItem.kind === 'kamaz') {
      const rig = buildKamaz(mats, { cabHex: hex, includeHeadlightSpots: false });
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 8.4;
      camY = 3.2;
      lookY = 1.25;
    } else if (selectedItem.kind === 't25') {
      const rig = buildTractorT25(mats, { paintHex: hex, includeHeadlightSpots: false });
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 5.0;
      camY = 2.2;
      lookY = 0.98;
    } else if (
      [
        'uaz452',
        'mtz82',
        'yumz6',
        't150k',
        'k700',
        'johnDeere',
        'fendt942',
        'case380',
        'man',
        'combine',
        'combine_claas',
        'combine_nh',
        'forestry_harvester',
        'forestry_forwarder',
        'bogdan_a092',
          'laz_695',
        'paz_3205',
        'vaz_2101',
        'vaz_2103',
        'vaz_2104',
        'vaz_2105',
        'vaz_2106',
        'vaz_2107',
        'vis_2345',
        'luaz_969',
        'kraz_255',
        'gaz_66',
        'gaz_66_kung',
        'gaz_66_open',
        'gaz_52',
        'ural_tractor',
        'ural_tipper',
        'zil131_tractor',
        'zil131_tanker',
        'kamaz_tractor',
        'maz_500',
        'maz_503',
        'maz_504',
      ].includes(selectedItem.kind)
    ) {
      const rig = buildAdditionalVehicle(selectedItem.kind as Parameters<typeof buildAdditionalVehicle>[0], hex, { includeHeadlightSpots: false });
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      const isComb =
        selectedItem.kind === 'combine' ||
        selectedItem.kind === 'combine_claas' ||
        selectedItem.kind === 'combine_nh' ||
        selectedItem.kind === 'forestry_harvester' ||
        selectedItem.kind === 'forestry_forwarder';
      const isBus =
        selectedItem.kind === 'bogdan_a092' ||
          selectedItem.kind === 'laz_695' ||
        selectedItem.kind === 'paz_3205';
      const isHeavyTruck =
        selectedItem.kind === 'man' ||
        selectedItem.kind === 'kraz_255' ||
        selectedItem.kind === 'ural_tractor' ||
        selectedItem.kind === 'ural_tipper' ||
        selectedItem.kind === 'zil131_tractor' ||
        selectedItem.kind === 'zil131_tanker' ||
        selectedItem.kind === 'kamaz_tractor' ||
        selectedItem.kind === 'maz_500' ||
        selectedItem.kind === 'maz_503' ||
        selectedItem.kind === 'maz_504';
      const isCompact =
        selectedItem.kind === 'uaz452' ||
        selectedItem.kind === 'vaz_2101' ||
        selectedItem.kind === 'vaz_2103' ||
        selectedItem.kind === 'vaz_2104' ||
        selectedItem.kind === 'vaz_2105' ||
        selectedItem.kind === 'vaz_2106' ||
        selectedItem.kind === 'vaz_2107' ||
        selectedItem.kind === 'vis_2345' ||
        selectedItem.kind === 'luaz_969';
      camRadius = isComb
        ? 9.8
        : selectedItem.kind === 'laz_695'
          ? 9.6
          : isBus || isHeavyTruck
            ? 8.8
            : isCompact
              ? 5.6
              : 7.4;
      camY = isComb ? 3.8 : isBus || isHeavyTruck ? 3.4 : isCompact ? 2.3 : 3.0;
      lookY = isCompact ? 0.95 : 1.4;
    } else if (selectedItem.kind === 'cultivator_wide_8m') {
      const rig = buildWideCultivator8m(hex);
      rig.root.position.set(0, 0, 2.8);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 8.4;
      camY = 3.2;
      lookY = 1.4;
    } else if (selectedItem.kind === 'seeder_amazone_6m') {
      const rig = buildAmazoneSeeder6m(hex);
      rig.root.position.set(0, 0, 3.2);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 9.6;
      camY = 3.6;
      lookY = 1.3;
    } else if (selectedItem.kind === 'semi_trailer_timber') {
      const rig = buildTimberSemiTrailer(hex);
      rig.root.position.set(0, 0, 4.2);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 11.8;
      camY = 4.4;
      lookY = 1.75;
    } else if (selectedItem.kind === 'semi_trailer_lowloader') {
      const rig = buildLowloaderSemiTrailer(hex);
      rig.root.position.set(0, 0, 4.5);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 11.8;
      camY = 4.2;
      lookY = 1.35;
    } else if (selectedItem.kind === 'bale_collector_square') {
      const rig = buildSquareBaleCollector(hex);
      rig.root.position.set(0, 0, 3.6);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 9.4;
      camY = 3.6;
      lookY = 1.5;
    } else if (selectedItem.kind === 'bale_collector_round') {
      const rig = buildRoundBaleCollector(hex);
      rig.root.position.set(0, 0, 3.8);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 9.4;
      camY = 3.5;
      lookY = 1.4;
    } else if (selectedItem.kind === 'header_grain_7m' || selectedItem.kind === 'header_corn_8row') {
      const rig = buildCombineHeader(selectedItem.kind, hex);
      rig.root.position.set(0, 0.35, 0);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 8.4;
      camY = 3.1;
      lookY = 0.8;
    } else if (
      selectedItem.kind === 'tanker_water' ||
      selectedItem.kind === 'tanker_manure' ||
      selectedItem.kind === 'tanker_milk'
    ) {
      const rig = buildTankerTrailer(selectedItem.kind, hex);
      rig.root.position.set(0, 0, 2.7);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 7.4;
      camY = 2.8;
      lookY = 1.2;
    } else if (selectedItem.kind === 'semi_trailer_grain') {
      const rig = buildSemiTrailerGrain(hex);
      rig.root.position.set(0, 0, 3.8); // center 9.8m semi-trailer cleanly on turntable
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 11.4;
      camY = 4.2;
      lookY = 1.65;
    } else if (selectedItem.kind === 'baler_square_wheat') {
      const rig = buildSquareWheatBaler(hex);
      rig.root.position.set(0, 0, 2.8);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 7.2;
      camY = 2.7;
      lookY = 1.15;
    } else if (selectedItem.kind === 'baler_round_silage') {
      const rig = buildRoundSilageBaler(hex);
      rig.root.position.set(0, 0, 2.7);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 7.0;
      camY = 2.8;
      lookY = 1.25;
    } else if (selectedItem.kind === 'livestock_trailer') {
      const rig = buildLivestockTrailer(hex);
      rig.setCargo('livestock_cows');
      rig.root.position.set(0, 0, 3.2);
      turntable.add(rig.root);
      extraDispose = rig.dispose ?? null;
      camRadius = 7.6;
      camY = 3.0;
      lookY = 1.35;
    } else if (selectedItem.kind === 'trailer_2pts4') {
      const rig = buildTrailer2Pts4(mats, { paintHex: hex });
      rig.root.position.set(0, 0, 2.1); // center bed on turntable
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 5.8;
      camY = 2.2;
      lookY = 0.72;
    } else if (selectedItem.kind === 'plow_5furrow' || selectedItem.kind === 'cultivator_kps4') {
      const rig = buildTillageImplement(selectedItem.kind, hex);
      rig.root.position.set(selectedItem.kind === 'plow_5furrow' ? 0.6 : 0, 0, 2.1);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 6.6;
      camY = 2.8;
      lookY = 0.75;
    } else {
      const rig = buildSeederSz36(mats, { paintHex: hex });
      rig.root.position.set(0, 0, 1.3);
      turntable.add(rig.root);
      extraDispose = rig.dispose;
      camRadius = 5.2;
      camY = 2.1;
      lookY = 0.68;
    }

    camera.position.set(camRadius * 0.85, camY, camRadius * 0.85);
    camera.lookAt(0, lookY, 0);

    let rafId = 0;
    let alive = true;
    let angle = 0.65;
    let lastT = performance.now();

    const tick = () => {
      if (!alive) return;
      const now = performance.now();
      const dt = Math.min((now - lastT) / 1000, 0.1);
      lastT = now;
      angle += dt * 0.65;
      turntable.rotation.y = angle;
      renderer.render(scene, camera);

      if (isSwGl) {
        rafId = window.setTimeout(() => requestAnimationFrame(tick), 70);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      extraDispose?.();
      pedGeo.dispose();
      pedMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      mats.dispose();
      textures.dispose();
      envRT?.dispose();
      renderer.forceContextLoss();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [selectedItem, previewPaint]);

  const tryClaim = (mode: 'buy' | 'rent') => {
    const ok = onClaimVehicle(selectedItem.id, selectedPaint, mode);
    if (ok) {
      onClose();
    } else {
      const need = mode === 'rent' ? selectedItem.rentPrice : selectedItem.price;
      setStatusError(`Недостатньо коштів! Потрібно ${need} ₴ (у вас ${hud.money} ₴).`);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-3 md:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-title"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-[#151311] text-stone-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-3.5">
          <div>
            <h2
              id="shop-title"
              className="font-display text-lg font-extrabold tracking-wide text-white md:text-xl"
            >
              МАГАЗИН СІЛЬГОСПТЕХНІКИ «МОЛОДЕЦЬКА ФЕРМА»
            </h2>
            <p className="mt-0.5 text-xs text-stone-300">
              Оберіть модель, колір та придбайте або орендуйте. Після замовлення техніка чекатиме на{' '}
              <span className="font-semibold text-cyan-300">Майданчику магазину (ПдЗ)</span>.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-950/50 px-3 py-1.5 text-right">
              <div className="text-[10px] uppercase tracking-wider text-stone-400">Ваш баланс</div>
              <div className="font-mono-num text-base font-extrabold text-emerald-400">
                {hud.money} ₴
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Закрити магазин"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
              className="shrink-0 whitespace-nowrap cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-stone-200 transition hover:bg-white/20"
            >
              <IconClose className="mr-1 h-3.5 w-3.5" /> Закрити [Esc]
            </button>
          </div>
        </div>

        {/* Body: Left Catalog List + Right Interactive 3D Rotating Preview & Buy/Rent */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          {/* Catalog Cards & Hijacked Tab */}
          <div className="lg:col-span-6">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {['усе', 'позашляховики', 'автобуси', 'вантажівки', 'трактори', 'комбайни', 'лісозаготівля', 'агрегати', 'угнані'].map((group) => {
                const count =
                  group === 'усе'
                    ? SHOP_CATALOG.length
                    : group === 'угнані'
                      ? hijackedAssets.length
                      : SHOP_CATALOG.filter((item) => item.shopGroup === group).length;
                const isHijackedBtn = group === 'угнані';
                return (
                  <button
                    key={group}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSelectedGroup(group);
                      setStatusError(null);
                      setStatusNotice(null);
                      if (isHijackedBtn) {
                        setSelectedHijackedId(hijackedAssets[0]?.id ?? null);
                      } else {
                        const first =
                          group === 'усе'
                            ? SHOP_CATALOG[0]
                            : SHOP_CATALOG.find((item) => item.shopGroup === group);
                        if (first) handleSelectItem(first);
                      }
                    }}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold capitalize transition ${
                      selectedGroup === group
                        ? isHijackedBtn
                          ? 'bg-amber-400 text-stone-950 shadow'
                          : 'bg-cyan-400 text-stone-950 shadow'
                        : isHijackedBtn
                          ? 'border border-amber-400/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                          : 'bg-white/10 text-stone-300 hover:bg-white/20'
                    }`}
                  >
                    {isHijackedBtn
                      ? `${t.hijackedTabLabel} (${count})`
                      : `${t.shopGroupLabels[group] ?? group} (${count})`}
                  </button>
                );
              })}
            </div>

            {isHijackedTab ? (
              <div className="space-y-3">
                {/* Summary bar with counts of hijacked vehicles & implements */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold text-amber-200">
                      Техніка: {hijackedAssets.filter((h) => h.category === 'vehicle').length}
                    </span>
                    <span className="font-bold text-cyan-200">
                      Агрегати: {hijackedAssets.filter((h) => h.category === 'implement').length}
                    </span>
                    <span className="font-extrabold text-white">
                      Всього: {hijackedAssets.length}
                    </span>
                  </div>
                  <div className="font-mono-num font-extrabold text-emerald-300">
                    Загалом: {hijackedAssets.reduce((sum, h) => sum + h.sellPrice, 0)} ₴
                  </div>
                </div>

                {hijackedAssets.length === 0 ? (
                  <div className="rounded-lg border border-white/10 bg-black/30 p-6 text-center text-xs text-stone-400">
                    <div className="text-sm font-bold text-stone-200">Угнаної техніки поки немає</div>
                    <p className="mt-1.5 leading-relaxed">
                      Підійдіть до чужого трактора на полі або авто на трасі й натисніть{' '}
                      <span className="font-bold text-amber-300">[E]</span>, щоб перехопити його разом із агрегатом.
                      Після цього вони з’являться тут, і ви зможете їх продати!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {hijackedAssets.map((asset) => {
                      const active = activeHijacked?.id === asset.id;
                      const catMatch = SHOP_CATALOG.find((c) => c.kind === asset.kind);
                      const swatchHex = catMatch
                        ? getEffectiveSwatchHex(catMatch, asset.paintId)
                        : getPaintPreset(asset.paintId).hex;
                      return (
                        <div
                          key={asset.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setSelectedHijackedId(asset.id);
                            setStatusError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedHijackedId(asset.id);
                            }
                          }}
                          className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3 text-left transition ${
                            active
                              ? 'border-amber-400 bg-amber-950/35 shadow-lg'
                              : 'border-white/12 bg-black/35 hover:border-white/30'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-white/50"
                                  style={{ backgroundColor: swatchHex }}
                                />
                                <h3 className="truncate text-sm font-bold text-white">
                                  {localizeEntityName(asset.name, language)}
                                </h3>
                              </div>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  asset.category === 'implement'
                                    ? 'bg-cyan-500/20 text-cyan-200'
                                    : 'bg-amber-500/20 text-amber-200'
                                }`}
                              >
                                {asset.category === 'implement' ? t.hijackedTypeImplement : t.hijackedTypeVehicle}
                              </span>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                            <span className="font-mono-num text-xs font-extrabold text-emerald-300">
                              +{asset.sellPrice} ₴
                            </span>
                            <button
                              type="button"
                              tabIndex={-1}
                              onClick={(e) => {
                                e.stopPropagation();
                                e.currentTarget.blur();
                                handleSellHijacked(asset);
                              }}
                              className="cursor-pointer rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-stone-950 transition hover:bg-emerald-400"
                            >
                              {t.hijackedSellBtn}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SHOP_CATALOG.filter((item) => selectedGroup === 'усе' || item.shopGroup === selectedGroup).map((item) => {
              const active = item.id === selectedItem.id;
              const swatchHex = getEffectiveSwatchHex(
                item,
                active ? selectedPaint : item.defaultPaintId,
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => handleSelectItem(item)}
                  className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3 text-left transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-950/35 shadow-lg'
                      : 'border-white/12 bg-black/35 hover:border-white/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-white/50"
                          style={{ backgroundColor: swatchHex }}
                        />
                        <h3 className="truncate text-sm font-bold text-white">
                      {localizeEntityName(item.name, language)}
                    </h3>
                      </div>
                      <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-stone-300">
                        {item.category === 'implement' ? 'Причіпне' : 'Транспорт'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-stone-300">{item.subtitle}</p>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px]">
                    <span className="font-mono-num font-bold text-amber-300">
                      Купити: {item.price} ₴
                    </span>
                    <span className="font-mono-num font-semibold text-cyan-300">
                      Оренда: {item.rentPrice} ₴
                    </span>
                  </div>
                </button>
              );
            })}
            </div>
            )}
          </div>

          {/* Live Rotating 3D Preview + Color Swatches + Buy / Rent or Sell Hijacked Actions */}
          <div className="flex flex-col justify-between rounded-xl border border-white/15 bg-[#101216] p-3.5 lg:sticky lg:top-0 lg:col-span-6 lg:self-start">
            <div>
              <div className="relative h-56 w-full overflow-hidden rounded-lg border border-white/10 bg-[#14171d] sm:h-64">
                <div ref={stageRef} data-testid="shop-3d-preview" className="h-full w-full" />
                <div className="pointer-events-none absolute left-2.5 top-2.5 rounded bg-black/70 px-2 py-1 text-[11px] font-bold text-cyan-300">
                  {isHijackedTab && activeHijacked ? <><IconFire className="mr-1 h-3.5 w-3.5 text-orange-400" /> Угнана техніка · 3D-огляд</> : '3D-огляд · Обертається'}
                </div>
                <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded bg-black/70 px-2 py-1 font-mono-num text-[11px] text-stone-200">
                  {selectedItem.cargoNote}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    {isHijackedTab && activeHijacked ? activeHijacked.name : selectedItem.name}
                  </h3>
                  <div className="text-xs text-stone-400">
                    {isHijackedTab && activeHijacked
                      ? activeHijacked.category === 'implement'
                        ? 'Угнаний агрегат · Готовий до продажу'
                        : 'Угнаний транспорт · Готовий до продажу'
                      : `Макс. швидкість: ${selectedItem.maxSpeedKmh} км/год`}
                  </div>
                </div>
                <div className="text-right">
                  {isHijackedTab && activeHijacked ? (
                    <>
                      <div className="font-mono-num text-lg font-black text-emerald-400">
                        +{activeHijacked.sellPrice} ₴
                      </div>
                      <div className="text-xs font-semibold text-amber-300">Ціна скупки</div>
                    </>
                  ) : (
                    <>
                      <div className="font-mono-num text-lg font-black text-amber-400">
                        {selectedItem.price} ₴
                      </div>
                      <div className="font-mono-num text-xs font-semibold text-cyan-300">
                        Або оренда: {selectedItem.rentPrice} ₴
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Paint Color Picker (for shop catalog purchases) */}
              {!isHijackedTab && (
              <div className="mt-3 border-t border-white/10 pt-3">
                <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Колір фарбування: {getPaintPreset(selectedPaint).label}
                </div>
                <div className="flex flex-wrap gap-2">
                  {PAINT_PRESETS.map((p) => {
                    const hex = getEffectiveSwatchHex(selectedItem, p.id);
                    const isPicked = selectedPaint === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        tabIndex={-1}
                        title={p.label}
                        aria-label={`Обрати колір ${p.label}`}
                        onClick={() => {
                          setSelectedPaint(p.id);
                          setStatusError(null);
                        }}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          isPicked
                            ? 'border-cyan-400 bg-cyan-950/60 text-white'
                            : 'border-white/15 bg-white/5 text-stone-300 hover:border-white/35'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/50"
                          style={{ backgroundColor: hex }}
                        />
                        {p.label.split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
              )}
            </div>

            {statusError && (
              <div className="mt-2 rounded-lg border border-red-400/50 bg-red-950/60 px-3 py-1.5 text-xs font-bold text-red-200">
                {statusError}
              </div>
            )}
            {statusNotice && (
              <div className="mt-2 rounded-lg border border-emerald-400/50 bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-200">
                {statusNotice}
              </div>
            )}

            {/* Sell Hijacked vs Buy/Rent Buttons */}
            {isHijackedTab ? (
              <div className="mt-4">
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!activeHijacked}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (activeHijacked) handleSellHijacked(activeHijacked);
                  }}
                  className="w-full cursor-pointer rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-stone-950 shadow-lg transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {activeHijacked
                    ? `Продати «${activeHijacked.name}» за +${activeHijacked.sellPrice} ₴`
                    : 'Немає угнаної техніки для продажу'}
                </button>
              </div>
            ) : (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  tryClaim('buy');
                }}
                className="cursor-pointer rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-stone-950 shadow-lg transition hover:bg-amber-400"
              >
                Купити за {selectedItem.price} ₴
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  tryClaim('rent');
                }}
                className="cursor-pointer rounded-lg border border-cyan-400/60 bg-cyan-600/25 px-4 py-2.5 text-sm font-extrabold text-cyan-200 transition hover:bg-cyan-500/35"
              >
                Оренда за {selectedItem.rentPrice} ₴
              </button>
            </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
