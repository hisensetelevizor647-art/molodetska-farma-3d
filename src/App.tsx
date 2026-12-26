import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { FarmHud } from './components/FarmHud';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  ELEVATORS,
  FIRST_CAPITAL_TARGET,
  INITIAL_FARM_STORAGE,
  INITIAL_FARMER_POSE,
  INITIAL_STARTING_MONEY,
  INITIAL_VEHICLE_APPEARANCE,
  INITIAL_VEHICLE_POSES,
  rollDynamicElevatorPrices,
} from './game/config';
import {
  loadSavedLanguage,
  saveLanguage,
  TRANSLATIONS,
  type LanguageId,
} from './game/i18n';
import { MAP_FIELDS } from './game/mapLayout';
import { RAIL_NETWORK_STATIONS } from './game/railNetwork';
import { FarmSceneManager } from './game/FarmSceneManager';
import { multiplayerClient, useMultiplayer } from './game/multiplayer';
import type { HudSnapshot } from './game/types';

// Lazy-load heavy modals for fast initial bundle startup!
const ShopModal = lazy(() => import('./components/ShopModal').then((m) => ({ default: m.ShopModal })));
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const ElevatorsModal = lazy(() =>
  import('./components/ElevatorsModal').then((m) => ({ default: m.ElevatorsModal })),
);
const ZooShopModal = lazy(() =>
  import('./components/ZooShopModal').then((m) => ({ default: m.ZooShopModal })),
);
const MultiplayerModal = lazy(() =>
  import('./components/MultiplayerModal').then((m) => ({ default: m.MultiplayerModal })),
);

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  playerMode: 'driving',
  activeVehicleId: 'combine_starter',
  activeVehicleKind: 'combine',
  activeVehicleName: 'Комбайн John Deere S780',
  activeVehicleRented: false,
  cameraMode: 'thirdPerson',
  timeOfDay: 'day',
  gameTimeHours: 9.5,
  timeScale: 1,
  speedKmh: 0,
  money: INITIAL_STARTING_MONEY,
  firstCapitalTarget: FIRST_CAPITAL_TARGET,
  balesMadeCount: 0,
  ownedAnimals: { cows: 5, sheep: 5, pigs: 5 },
  completedMissions: 0,
  missionIndex: 0,
  missionStage: 'pickup',
  cargo: 'none',
  farmStorage: { ...INITIAL_FARM_STORAGE },
  nearStorageSilo: false,
  nearCarWash: false,
  nearFuelStation: false,
  nearZooShop: false,
  nearBaleDepot: false,
  nearDairyStation: false,
  nearManureStation: false,
  nearWaterStation: false,
  nearLivestockFeed: null,
  canPlantTreeHere: false,
  nearPlantedTree: null,
  seederCrop: 'grain',
  elevatorPrices: rollDynamicElevatorPrices(101),
  livestockCare: {
    cowsMilkReady: 2,
    sheepMilkReady: 2,
    manureReady: 2,
    waterLevel: 70,
    feedLevel: 70,
  },
  drivingTrain: false,
  nearTrain: false,
  trainCargo: 0,
  trainSpeedKmh: 0,
  trainAtStation: {
    id: RAIL_NETWORK_STATIONS[0].id,
    label: RAIL_NETWORK_STATIONS[0].shortLabel,
    elevatorId: RAIL_NETWORK_STATIONS[0].elevatorId,
  },
  trainSwitchPref: 'straight',
  trainTrackIndex: 1,
  trainNextJunction: null,
  playerTrainPos: {
    x: RAIL_NETWORK_STATIONS[0].x,
    z: RAIL_NETWORK_STATIONS[0].z,
    yaw: RAIL_NETWORK_STATIONS[0].yaw,
  },
  activeVehicleFuel: 100,
  activeVehicleDirt: 0,
  attachedImplementId: null,
  attachedImplementKind: null,
  attachedImplementName: null,
  canHitchImplementName: null,
  trailerDumping: false,
  seederLowered: false,
  seederLidOpen: false,
  combineHeaderActive: false,
  combineTankFill: 0,
  combineAugerOpen: false,
  combineTransferring: false,
  cargoFillPct: 0,
  combineTargetTrailerName: null,
  combineTargetTrailerFill: 0,
  selectedElevatorId: ELEVATORS[2].id,
  gpsEnabled: false,
  navRoutePoints: [],
  navRouteDistM: 0,
  activeVehicleHasWorker: false,
  activeWorkersCount: 0,
  nearZoneLabel: null,
  nearZoneId: null,
  nearShop: false,
  nearVehicleId: 'niva_starter',
  nearVehicleName: 'Lada Niva 2121',
  nearVehicleIsMoving: false,
  farmerPos: {
    x: INITIAL_FARMER_POSE.x,
    z: INITIAL_FARMER_POSE.z,
    yaw: INITIAL_FARMER_POSE.yaw,
  },
  hijackedAssets: [],
  ownedVehicles: [
    {
      id: 'niva_starter',
      kind: 'niva',
      name: 'Lada Niva 2121',
      paintId: 'cherry',
      x: INITIAL_VEHICLE_POSES.niva.x,
      z: INITIAL_VEHICLE_POSES.niva.z,
      yaw: INITIAL_VEHICLE_POSES.niva.yaw,
      atDealership: false,
    },
    {
      id: 't25_starter',
      kind: 't25',
      name: 'Трактор Т-25А',
      paintId: 'cherry',
      x: INITIAL_VEHICLE_POSES.t25.x,
      z: INITIAL_VEHICLE_POSES.t25.z,
      yaw: INITIAL_VEHICLE_POSES.t25.yaw,
      atDealership: false,
    },
    {
      id: 't150k_starter',
      kind: 't150k',
      name: 'Трактор ХТЗ Т-150К',
      paintId: 'cobalt',
      x: INITIAL_VEHICLE_POSES.t150k.x,
      z: INITIAL_VEHICLE_POSES.t150k.z,
      yaw: INITIAL_VEHICLE_POSES.t150k.yaw,
      atDealership: false,
    },
    {
      id: 'combine_starter',
      kind: 'combine',
      name: 'Комбайн John Deere S780',
      paintId: 'taiga',
      x: INITIAL_VEHICLE_POSES.combine.x,
      z: INITIAL_VEHICLE_POSES.combine.z,
      yaw: INITIAL_VEHICLE_POSES.combine.yaw,
      atDealership: false,
    },
  ],
  ownedFieldIds: MAP_FIELDS.filter((f) => f.starterOwned).map((f) => f.id),
  nearUnownedField: null,
  npcWorkerDots: [],
  trafficDots: [],
  activeVehicleAppearance: { ...INITIAL_VEHICLE_APPEARANCE.niva },
  pendingDeliveryZonePos: null,
  lastEventBanner: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const managerRef = useRef<FarmSceneManager | null>(null);
  const { snapshot: mpSnapshot } = useMultiplayer(multiplayerClient);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  const lockedVehicleRef = useRef<string | null>(null);

  useEffect(() => {
    const manager = managerRef.current;
    if (!manager) return;
    manager.setMultiplayerMode(Boolean(mpSnapshot.room));
    manager.applyLocalPlayerSkin(mpSnapshot.localSkin);
    if (hud.phase === 'playing' && mpSnapshot.room) {
      const isHost = Boolean(mpSnapshot.user && mpSnapshot.room.hostUid === mpSnapshot.user.uid);
      manager.syncRemotePlayers(mpSnapshot.players, mpSnapshot.user?.uid ?? null);
      manager.syncRemoteVehicles(mpSnapshot.vehicles, mpSnapshot.user?.uid ?? null);
      manager.syncRemoteNpcs(mpSnapshot.npcWorld, !isHost);
    } else {
      manager.syncRemotePlayers([], null);
      manager.syncRemoteVehicles({}, null);
      manager.syncRemoteNpcs(null, false);
    }
  }, [
    hud.phase,
    mpSnapshot.room,
    mpSnapshot.players,
    mpSnapshot.vehicles,
    mpSnapshot.npcWorld,
    mpSnapshot.localSkin,
    mpSnapshot.user?.uid,
  ]);

  useEffect(() => {
    if (hud.phase !== 'playing' || !mpSnapshot.room || !mpSnapshot.user) {
      if (lockedVehicleRef.current) {
        void multiplayerClient.releaseVehicleLock(lockedVehicleRef.current);
        lockedVehicleRef.current = null;
      }
      return;
    }
    const desiredVehicleId = hud.playerMode === 'driving' ? hud.activeVehicleId : null;
    if (desiredVehicleId !== lockedVehicleRef.current) {
      const prevId = lockedVehicleRef.current;
      lockedVehicleRef.current = desiredVehicleId;
      if (prevId) {
        void multiplayerClient.releaseVehicleLock(prevId);
      }
      if (desiredVehicleId) {
        void multiplayerClient.tryAcquireVehicleLock(desiredVehicleId);
      }
    }
  }, [hud.phase, hud.playerMode, hud.activeVehicleId, mpSnapshot.room?.code, mpSnapshot.user?.uid]);

  useEffect(() => {
    if (hud.phase !== 'playing' || !mpSnapshot.room || !mpSnapshot.user) return;
    const interval = window.setInterval(() => {
      const manager = managerRef.current;
      if (!manager) return;
      const localState = manager.getLocalPlayerState();
      void multiplayerClient.updatePlayerState(localState);
      if (localState.vehicleId) {
        void multiplayerClient.updateVehicleState({
          vehicleId: localState.vehicleId,
          vehicleKind: localState.vehicleKind,
          vehiclePaintId: localState.vehiclePaintId,
          vehicleName: localState.vehicleName,
          x: localState.x,
          y: localState.y,
          z: localState.z,
          yaw: localState.yaw,
          speed: hud.speedKmh / 3.6,
          cargo: localState.cargo,
          cargoFill: localState.cargoFill,
          combineTankFill: localState.combineTankFill,
          combineHeaderActive: localState.combineHeaderActive,
          combineAugerOpen: localState.combineAugerOpen,
          attachedImplementId: localState.attachedImplementId,
          attachedImplementCargo: localState.attachedImplementCargo,
          attachedImplementCargoFill: localState.attachedImplementCargoFill,
          attachedImplementDumped: localState.attachedImplementDumped,
          attachedImplementDropped: localState.attachedImplementDropped,
        });
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [hud.phase, hud.speedKmh, mpSnapshot.room?.code, mpSnapshot.user?.uid]);

  useEffect(() => {
    const isHost = Boolean(
      hud.phase === 'playing' &&
        mpSnapshot.room &&
        mpSnapshot.user &&
        mpSnapshot.room.hostUid === mpSnapshot.user.uid,
    );
    if (!isHost) return;
    const npcTimer = window.setInterval(() => {
      const manager = managerRef.current;
      if (!manager) return;
      const snap = manager.getNpcWorldSnapshot();
      void multiplayerClient.updateNpcWorldState(snap.traffic, snap.workers);
    }, 450);
    return () => window.clearInterval(npcTimer);
  }, [hud.phase, mpSnapshot.room?.code, mpSnapshot.room?.hostUid, mpSnapshot.user?.uid]);
  const [dockCollapsed, setDockCollapsed] = useState(
    () =>
      typeof window !== 'undefined' &&
      (window.location.search.includes('mobile=1') || window.innerWidth <= 900),
  );
  const [shopOpen, setShopOpen] = useState(false);
  const [zooOpen, setZooOpen] = useState(false);
  const [elevatorsOpen, setElevatorsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [titleMultiplayerOpen, setTitleMultiplayerOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [language, setLanguage] = useState<LanguageId>(() => loadSavedLanguage());
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);

  const handleSelectLanguage = (lang: LanguageId) => {
    setLanguage(lang);
    saveLanguage(lang);
    document.documentElement.lang = lang;
    const t = TRANSLATIONS[lang];
    document.title = `${t.titleLine1} ${t.titleLine2} · 3D`;
  };

  useEffect(() => {
    document.documentElement.lang = language;
    const t = TRANSLATIONS[language];
    document.title = `${t.titleLine1} ${t.titleLine2} · 3D`;
  }, [language]);

  // Enforce horizontal landscape play on phones (show Rotate-to-Landscape prompt in portrait mode!)
  useEffect(() => {
    const checkOrientation = () => {
      if (navigator.userAgent.includes('MolodetskaFarmaApp')) {
        setIsPortraitMobile(false);
        return;
      }
      const touchLike =
        (window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0;
      const portraitPhone = touchLike && window.innerWidth <= 900 && window.innerHeight > window.innerWidth;
      setIsPortraitMobile(portraitPhone);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const requestLandscapeFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // ignore
    }
    try {
      const ori = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
      await ori.lock?.('landscape');
    } catch {
      // ignore browsers that disallow orientation.lock without PWA install
    }
  };

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const autostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';

    let manager: FarmSceneManager | null = null;
    let cancelled = false;
    let retryTimer: number | null = null;
    const retryDelays = [400, 900, 1600];

    const mountManager = (attempt: number) => {
      if (cancelled) return;
      try {
        manager = new FarmSceneManager(mount, {
          autostart,
          onHudUpdate: (snapshot) => setHud(snapshot),
          onMutedChange: (m) => setMuted(m),
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
        });
        managerRef.current = manager;
        setInitError(null);
        setContextLost(false);
        document.getElementById('boot-splash')?.remove();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Не вдалося ініціалізувати 3D-рендер WebGL.';
        const isWebGlError = /webgl|context/i.test(msg);
        if (isWebGlError && attempt < retryDelays.length) {
          retryTimer = window.setTimeout(() => mountManager(attempt + 1), retryDelays[attempt]);
          return;
        }
        setInitError(msg);
        document.getElementById('boot-splash')?.remove();
      }
    };

    mountManager(0);

    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      manager?.dispose();
      managerRef.current = null;
    };
  }, [retryNonce]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (!e.repeat && e.code === 'KeyH') {
        setDockCollapsed((v) => !v);
      } else if (!e.repeat && e.code === 'KeyB' && hud.phase === 'playing') {
        setElevatorsOpen(false);
        setSettingsOpen(false);
        setZooOpen(false);
        setShopOpen((v) => !v);
      } else if (!e.repeat && e.code === 'KeyZ' && hud.phase === 'playing') {
        setElevatorsOpen(false);
        setSettingsOpen(false);
        setShopOpen(false);
        setZooOpen((v) => !v);
      } else if (!e.repeat && e.code === 'Tab' && hud.phase === 'playing') {
        e.preventDefault();
        setShopOpen(false);
        setSettingsOpen(false);
        setZooOpen(false);
        setElevatorsOpen((v) => !v);
      } else if (e.code === 'Escape' && (shopOpen || elevatorsOpen || settingsOpen || zooOpen)) {
        e.stopImmediatePropagation();
        setShopOpen(false);
        setElevatorsOpen(false);
        setSettingsOpen(false);
        setZooOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hud.phase, shopOpen, elevatorsOpen, settingsOpen, zooOpen]);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-stone-950 select-none"
      data-phase={hud.phase}
      data-mode={hud.playerMode}
      data-vehicle={hud.activeVehicleKind}
      data-time={hud.timeOfDay}
    >
      <div
        ref={canvasMountRef}
        data-testid="farm-canvas-container"
        className="h-full w-full"
      />

      {(contextLost || initError) && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/85 p-6 text-center text-sm text-white">
          <p className="max-w-sm">
            {initError
              ? `${TRANSLATIONS[language].webglErrorPrefix} ${initError}`
              : TRANSLATIONS[language].webglContextLost}
          </p>
          <button
            type="button"
            onClick={() => {
              if (retryNonce === 0) {
                setInitError(null);
                setContextLost(false);
                setRetryNonce((n) => n + 1);
              } else {
                window.location.reload();
              }
            }}
            className="cursor-pointer rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-extrabold text-stone-950 shadow-lg active:scale-95"
          >
            {TRANSLATIONS[language].reloadGame}
          </button>
        </div>
      )}

      {hud.phase === 'title' && (
        <TitleOverlay
          language={language}
          onSelectLanguage={handleSelectLanguage}
          onStart={(loc) => managerRef.current?.startGame(loc)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenMultiplayer={() => setTitleMultiplayerOpen(true)}
        />
      )}

      {hud.phase === 'playing' && (
        <FarmHud
          hud={hud}
          language={language}
          collapsed={dockCollapsed}
          muted={muted}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          onPause={() => managerRef.current?.setPhase('paused')}
          onOpenSettings={() => {
            setShopOpen(false);
            setElevatorsOpen(false);
            setZooOpen(false);
            setSettingsOpen(true);
          }}
          onToggleMute={() => managerRef.current?.toggleMute()}
          onResetVehicles={() => managerRef.current?.resetVehicles()}
          onCraneInput={(patch) => managerRef.current?.setCraneInput(patch)}
          onEnterExitVehicle={() => managerRef.current?.toggleEnterExitVehicle()}
          onCycleVehicle={() => managerRef.current?.cycleToNextVehicle()}
          onTeleportToShop={() => managerRef.current?.teleportToShop()}
          onOpenShop={() => {
            setElevatorsOpen(false);
            setSettingsOpen(false);
            setZooOpen(false);
            setShopOpen(true);
          }}
          onOpenZooShop={() => {
            setElevatorsOpen(false);
            setSettingsOpen(false);
            setShopOpen(false);
            setZooOpen(true);
          }}
          onOpenElevators={() => {
            setShopOpen(false);
            setSettingsOpen(false);
            setZooOpen(false);
            setElevatorsOpen(true);
          }}
          onToggleDriveTrain={() => managerRef.current?.toggleDriveTrain()}
          onCycleCityJob={() => managerRef.current?.cycleCityJob()}
          onPlantTree={() => managerRef.current?.plantTreeAtFarmer()}
          onWaterTree={() => managerRef.current?.waterNearestPlantedTree()}
          onFertilizeTree={() => managerRef.current?.fertilizeNearestPlantedTree()}
          onHarvestTree={() => managerRef.current?.harvestNearestPlantedTree()}
          onTrainStationAction={() => managerRef.current?.handleTrainStationAction()}
          onCycleTrainSwitch={(pref) => managerRef.current?.cycleTrainSwitchPref(pref)}
          onSetTrainTrack={(idx) => managerRef.current?.setTrainTrackIndex(idx)}
          onDeliverSpecialStation={() => managerRef.current?.deliverToSpecialStation()}
          onSelectSeederCrop={(crop) => managerRef.current?.setSeederCrop(crop)}
          onSetCameraMode={(mode) => managerRef.current?.setCameraMode(mode)}
          onToggleLights={() => managerRef.current?.toggleLights()}
          onToggleHazards={() => managerRef.current?.toggleHazards()}
          onToggleBodyPart={(part) => managerRef.current?.toggleBodyPart(part)}
          onHorn={() => managerRef.current?.triggerHorn()}
          onToggleHitch={() => managerRef.current?.toggleHitchImplement()}
          onToggleDump={() => managerRef.current?.toggleTrailerDump()}
          onToggleSeederDrop={() => managerRef.current?.toggleSeederDrop()}
          onToggleSeederLid={() => managerRef.current?.toggleSeederLid()}
          onToggleCombineAuger={() => managerRef.current?.toggleCombineAuger()}
          onToggleCombineTransfer={() => managerRef.current?.toggleCombineTransfer()}
          onToggleGps={() => managerRef.current?.toggleGpsNavigator()}
          onToggleHiredWorker={() => managerRef.current?.toggleHiredWorker()}
          onWashVehicle={() => managerRef.current?.washActiveVehicle()}
          onRefuelVehicle={() => managerRef.current?.refuelActiveVehicle()}
          onStoreCargo={() => managerRef.current?.storeCargoInOwnSilo()}
          onWithdrawCargo={(crop) => managerRef.current?.withdrawCargoFromOwnSilo(crop)}
          onDeliverLivestockFeed={() => managerRef.current?.deliverFeedToLivestock()}
          onDeliverBalesDepot={() => managerRef.current?.deliverBalesToDepot()}
          onBuyField={(fieldId) => managerRef.current?.buyField(fieldId)}
          onTouchInput={(patch) => managerRef.current?.setTouchInput(patch)}
          onRemoteTimeOfDayChange={(tod) => managerRef.current?.setTimeOfDay(tod)}
        />
      )}

      <Suspense fallback={null}>
        {hud.phase === 'playing' && zooOpen && (
          <ZooShopModal
            hud={hud}
            language={language}
            onClose={() => setZooOpen(false)}
            onBuyAnimal={(animalId, loadToTrailer) =>
              managerRef.current?.buyAnimal(animalId, loadToTrailer) ?? false
            }
            onSellAnimal={(animalId) => managerRef.current?.sellAnimal(animalId) ?? false}
            onTeleportToZoo={() => managerRef.current?.teleportToZooShop()}
          />
        )}

        {hud.phase === 'title' && titleMultiplayerOpen && (
          <MultiplayerModal
            open={titleMultiplayerOpen}
            language={language}
            onClose={() => setTitleMultiplayerOpen(false)}
            currentTimeOfDay={hud.timeOfDay}
            onRemoteTimeOfDayChange={(tod) => managerRef.current?.setTimeOfDay(tod)}
            onEnterSharedMap={(mode, _roomCode) => {
              managerRef.current?.resetForSharedMultiplayerWorld(mode === 'join');
              setTitleMultiplayerOpen(false);
              managerRef.current?.startGame('farm');
            }}
          />
        )}

        {(hud.phase === 'playing' || hud.phase === 'title') && settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            language={language}
            inTitleScreen={hud.phase === 'title'}
            gameTimeHours={hud.gameTimeHours}
            timeScale={hud.timeScale}
            activeVehicleName={hud.activeVehicleName}
            activePaintId={hud.activeVehicleAppearance.paintId}
            activeCargo={hud.cargo}
            cameraMode={hud.cameraMode}
            elevatorPrices={hud.elevatorPrices}
            selectedElevatorId={hud.selectedElevatorId}
            gpsEnabled={hud.gpsEnabled}
            navRouteDistM={hud.navRouteDistM}
            muted={muted}
            onClose={() => setSettingsOpen(false)}
            onSelectLanguage={handleSelectLanguage}
            onSetGameTimeHours={(hours) => {
              managerRef.current?.setGameTimeHours(hours);
              if (mpSnapshot.room) {
                const tod = hours >= 6.5 && hours < 17.5 ? 'day' : hours >= 17.5 && hours < 20.5 ? 'sunset' : 'night';
                void multiplayerClient.syncTimeOfDay(tod);
              }
            }}
            onSetTimeScale={(scale) => managerRef.current?.setTimeScale(scale)}
            onSelectPaint={(id) => managerRef.current?.setPaint(id)}
            onSetCameraMode={(mode) => managerRef.current?.setCameraMode(mode)}
            onToggleMute={() => managerRef.current?.toggleMute()}
            onRefreshPrices={() => managerRef.current?.refreshElevatorPrices()}
            onSelectNavElevator={(elevatorId) => managerRef.current?.selectNavElevator(elevatorId)}
            onToggleGps={() => managerRef.current?.toggleGpsNavigator()}
            onSaveGame={() => managerRef.current?.saveGameState(true)}
            onResetSave={() => managerRef.current?.resetSavedGame()}
            onResetVehicles={() => managerRef.current?.resetVehicles()}
            onOpenElevators={() => {
              setShopOpen(false);
              setZooOpen(false);
              setSettingsOpen(false);
              setElevatorsOpen(true);
            }}
          />
        )}

        {hud.phase === 'playing' && shopOpen && (
          <ShopModal
            hud={hud}
            language={language}
            onClose={() => setShopOpen(false)}
            onClaimVehicle={(catalogId, paintId, mode) =>
              managerRef.current?.claimShopVehicle(catalogId, paintId, mode) ?? false
            }
            onSellHijackedAsset={(id, category) =>
              managerRef.current?.sellHijackedAsset(id, category) ?? false
            }
          />
        )}

        {hud.phase === 'playing' && elevatorsOpen && (
          <ElevatorsModal
            hud={hud}
            onClose={() => setElevatorsOpen(false)}
            onStoreCargo={() => managerRef.current?.storeCargoInOwnSilo()}
            onWithdrawCargo={(crop) => managerRef.current?.withdrawCargoFromOwnSilo(crop)}
            onSelectSeederCrop={(crop) => managerRef.current?.setSeederCrop(crop)}
            onRefreshPrices={() => managerRef.current?.refreshElevatorPrices()}
          />
        )}
      </Suspense>

      {hud.phase === 'paused' && (
        <PauseModal
          hud={hud}
          language={language}
          onResume={() => managerRef.current?.setPhase('playing')}
          onSaveGame={() => managerRef.current?.saveGameState(true)}
          onExitToTitle={() => managerRef.current?.setPhase('title')}
        />
      )}

      {/* MOBILE LANDSCAPE ORIENTATION GUARD (shown only when a phone is held vertically!) */}
      {isPortraitMobile && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0f1116]/98 p-6 text-center text-white">
          <svg
            viewBox="0 0 64 64"
            className="mb-5 h-20 w-20 animate-pulse text-amber-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
          >
            <rect x="18" y="8" width="28" height="48" rx="5" />
            <circle cx="32" cy="49" r="2" fill="currentColor" />
            <path d="M50 22 A18 18 0 0 1 52 42" strokeLinecap="round" />
            <path d="M47 40 L52 43 L55 38" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h2 className="font-display text-xl font-extrabold text-amber-400">
            {TRANSLATIONS[language].rotateTitle}
          </h2>
          <p className="mt-2 max-w-xs text-sm text-stone-300">
            {TRANSLATIONS[language].rotateDesc}
          </p>
          <button
            type="button"
            onClick={requestLandscapeFullscreen}
            className="mt-5 cursor-pointer rounded-xl bg-amber-500 px-5 py-3 text-sm font-extrabold text-stone-950 shadow-lg active:scale-95"
          >
            {TRANSLATIONS[language].rotateButton}
          </button>
        </div>
      )}
    </main>
  );
}
