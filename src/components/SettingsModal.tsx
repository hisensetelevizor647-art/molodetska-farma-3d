import { CROP_CATALOG, ELEVATORS } from '../game/config';
import { LANGUAGE_OPTIONS, TRANSLATIONS, type LanguageId } from '../game/i18n';
import type { CameraMode, CargoType, StorageCropKey } from '../game/types';
import { PAINT_PRESETS, type PaintPresetId } from '../niva/config';
import { IconGlobe, IconRefresh, IconSave, IconStar, IconTractor } from './GameIcons';

export function formatGameClock(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function ElevatorLogoSvg({ elevatorId, accent }: { elevatorId: string; accent: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0">
      <circle cx="12" cy="12" r="11" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="1.6" />
      {elevatorId === 'elv_mill' ? (
        // Windmill Logo (Міський млин)
        <g stroke={accent} strokeWidth="1.7" strokeLinecap="round" fill="none">
          <path d="M9.5 18.5 L11 11 H13 L14.5 18.5 Z" fill={accent} stroke="none" />
          <line x1="6.5" y1="6.5" x2="17.5" y2="14.5" />
          <line x1="17.5" y1="6.5" x2="6.5" y2="14.5" />
          <circle cx="12" cy="10.5" r="1.4" fill="#FFFFFF" stroke="none" />
        </g>
      ) : elevatorId === 'elv_biogas' ? (
        // Biogas Flame Logo (Біогаз-Елеватор)
        <g fill={accent}>
          <path d="M12 5.2 C14.8 8.4 16.2 10.7 16.2 13.2 A4.2 4.2 0 1 1 7.8 13.2 C7.8 10.7 9.2 8.4 12 5.2 Z" />
          <path d="M12 10.2 C13.2 11.7 13.8 12.7 13.8 13.8 A1.8 1.8 0 1 1 10.2 13.8 C10.2 12.7 10.8 11.7 12 10.2 Z" fill="#FFF7ED" />
        </g>
      ) : elevatorId === 'elv_train' ? (
        // Locomotive / Rail Logo (Залізничний елеватор)
        <g fill="none" stroke={accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="6" width="10" height="9" rx="2" fill={accent} fillOpacity="0.35" />
          <circle cx="9.6" cy="12.6" r="1" fill="#FFFFFF" stroke="none" />
          <circle cx="14.4" cy="12.6" r="1" fill="#FFFFFF" stroke="none" />
          <line x1="8" y1="18.2" x2="10.5" y2="15.2" />
          <line x1="16" y1="18.2" x2="13.5" y2="15.2" />
          <line x1="7.5" y1="17.2" x2="16.5" y2="17.2" />
        </g>
      ) : (
        // Maritime Port Anchor Logo (Портовий елеватор)
        <g fill="none" stroke={accent} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="7" r="1.7" />
          <line x1="12" y1="8.7" x2="12" y2="17.8" />
          <line x1="9" y1="11.2" x2="15" y2="11.2" />
          <path d="M7.2 14.2 A5 5 0 0 0 16.8 14.2" />
        </g>
      )}
    </svg>
  );
}

interface SettingsModalProps {
  open: boolean;
  language: LanguageId;
  gameTimeHours: number;
  timeScale: number;
  activeVehicleName: string;
  activePaintId: PaintPresetId;
  activeCargo: CargoType;
  cameraMode: CameraMode;
  elevatorPrices: Record<string, Record<StorageCropKey, number>>;
  selectedElevatorId: string;
  gpsEnabled: boolean;
  navRouteDistM: number;
  muted: boolean;
  inTitleScreen?: boolean;
  onClose: () => void;
  onSelectLanguage: (lang: LanguageId) => void;
  onSetGameTimeHours: (hours: number) => void;
  onSetTimeScale: (scale: number) => void;
  onSelectPaint: (paintId: PaintPresetId) => void;
  onSetCameraMode: (mode: CameraMode) => void;
  onToggleMute: () => void;
  onRefreshPrices: () => void;
  onSelectNavElevator: (elevatorId: string) => void;
  onToggleGps: () => void;
  onOpenElevators?: () => void;
  onSaveGame?: () => void;
  onResetSave?: () => void;
  onResetVehicles?: () => void;
}

function getBestElevatorForCrop(
  crop: StorageCropKey,
  elevatorPrices: Record<string, Record<StorageCropKey, number>>,
) {
  let bestElv = ELEVATORS[0];
  let bestNet = -1;
  for (const elv of ELEVATORS) {
    const gross = elevatorPrices[elv.id]?.[crop] ?? elv.grainPrice;
    const net = Math.round(gross * (1 - elv.feePercent / 100));
    if (net > bestNet) {
      bestNet = net;
      bestElv = elv;
    }
  }
  return { elevator: bestElv, netPrice: bestNet };
}

export function SettingsModal({
  open,
  language,
  gameTimeHours,
  timeScale,
  activeVehicleName,
  activePaintId,
  activeCargo,
  cameraMode,
  elevatorPrices,
  selectedElevatorId,
  gpsEnabled,
  navRouteDistM,
  muted,
  inTitleScreen = false,
  onClose,
  onSelectLanguage,
  onSetGameTimeHours,
  onSetTimeScale,
  onSelectPaint,
  onSetCameraMode,
  onToggleMute,
  onRefreshPrices,
  onSelectNavElevator,
  onToggleGps,
  onOpenElevators,
  onSaveGame,
  onResetSave,
  onResetVehicles,
}: SettingsModalProps) {
  if (!open) return null;

  const t = TRANSLATIONS[language];
  const formattedClock = formatGameClock(gameTimeHours);

  const TIME_PRESETS = [
    { label: t.morning, hours: 7.5, sub: '07:30' },
    { label: t.day, hours: 12.5, sub: '12:30' },
    { label: t.sunset, hours: 19.4, sub: '19:24' },
    { label: t.night, hours: 23.0, sub: '23:00' },
  ];

  const SPEED_OPTIONS = [
    { label: t.speedPause, value: 0 },
    { label: t.speedNormal, value: 1 },
    { label: '5×', value: 5 },
    { label: '15×', value: 15 },
  ];

  const focusCrop: StorageCropKey =
    activeCargo === 'corn' ||
    activeCargo === 'sunflower' ||
    activeCargo === 'barley' ||
    activeCargo === 'rapeseed' ||
    activeCargo === 'soybeans' ||
    activeCargo === 'hay' ||
    activeCargo === 'silage'
      ? activeCargo
      : activeCargo === 'straw_bales'
        ? 'hay'
        : 'grain';

  const cargoDisplay = activeCargo !== 'none' ? (t.cargoNames[activeCargo] ?? activeCargo) : t.cargoEmpty;
  const elvRows = ELEVATORS.map((elv) => {
    const gross = elevatorPrices[elv.id]?.[focusCrop] ?? elv.grainPrice;
    const net = Math.round(gross * (1 - elv.feePercent / 100));
    return { elv, net, gross };
  });
  const maxNet = Math.max(...elvRows.map((r) => r.net));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.settingsTitle}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/15 bg-[#121720]/97 p-4 text-white shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="text-base font-extrabold tracking-wide text-amber-400 sm:text-lg">
              {t.settingsTitle}
            </h2>
            <p className="text-[11px] text-white/60 sm:text-xs">{t.settingsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-bold text-white/85 transition hover:bg-white/20"
          >
            {t.close}
          </button>
        </div>

        {/* 1. LANGUAGE SELECTOR (Slovak / Ukrainian / English) */}
        <div className="mb-3 rounded-xl border border-amber-400/25 bg-amber-950/20 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <IconGlobe className="mr-1 h-3.5 w-3.5" /> {t.languageLabel}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-lang={opt.id}
                  onClick={() => onSelectLanguage(opt.id)}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'border-amber-400 bg-amber-400 text-stone-950 shadow'
                      : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
                  }`}
                >
                  <span className="font-mono text-[10px] font-black opacity-80">{opt.flag}</span>
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1B. SAVE & NEW GAME CONTROLS — RIGHT AT THE TOP WHEN YOU OPEN SETTINGS! */}
        {!inTitleScreen && (onSaveGame || onResetSave || onResetVehicles) && (
          <div className="mb-4 rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-3">
            <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              {t.saveSectionTitle}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {onSaveGame && (
                <button
                  type="button"
                  onClick={onSaveGame}
                  className="cursor-pointer rounded-xl border border-emerald-400/70 bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-stone-950 shadow transition hover:bg-emerald-400"
                >
                  <IconSave className="mr-1.5 h-3.5 w-3.5" /> {t.saveGameBtn}
                </button>
              )}
              {onResetSave && (
                <button
                  type="button"
                  onClick={onResetSave}
                  className="cursor-pointer rounded-xl border border-rose-400/50 bg-rose-500/20 px-4 py-2.5 text-xs font-extrabold text-rose-200 transition hover:bg-rose-500/35"
                >
                  <IconRefresh className="mr-1.5 h-3.5 w-3.5" /> {t.resetSaveBtn}
                </button>
              )}
            </div>
            {onResetVehicles && (
              <button
                type="button"
                onClick={() => {
                  onResetVehicles();
                  onClose();
                }}
                className="mt-2 w-full cursor-pointer rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 py-2.5 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/35"
              >
                <IconTractor className="mr-1.5 h-4 w-4" /> {t.resetDefaultVehiclesBtn}
              </button>
            )}
          </div>
        )}

        {/* 2. ELEVATOR MARKET WITH 4 UNIQUE SVG LOGOS & CLICK-TO-PLOT ROAD GPS ROUTE! */}
        <div className="mb-4 rounded-xl border border-emerald-400/35 bg-emerald-950/20 p-3.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                {t.elevatorMarketTitle}
              </div>
              <div className="text-[11px] text-white/70">
                {t.cargoLabel} <span className="font-bold text-amber-200">{cargoDisplay}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleGps}
                className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                  gpsEnabled
                    ? 'border-cyan-300 bg-cyan-400 text-stone-950'
                    : 'border-white/20 bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {gpsEnabled
                  ? `${t.gpsRouteActive}${navRouteDistM > 0 ? ` (${navRouteDistM} m)` : ''}`
                  : t.gpsRouteOff}
              </button>
              <button
                type="button"
                onClick={onRefreshPrices}
                className="cursor-pointer rounded-md border border-emerald-400/35 bg-emerald-900/50 px-2 py-0.5 text-[10px] font-bold text-emerald-200 transition hover:bg-emerald-800/70"
              >
                {t.refreshPrices}
              </button>
              {!inTitleScreen && onOpenElevators && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenElevators();
                  }}
                  className="cursor-pointer rounded-md border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/35"
                >
                  {t.allElevators}
                </button>
              )}
            </div>
          </div>

          <p className="mb-2.5 text-[11px] text-white/55">{t.elevatorMarketHint}</p>

          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {elvRows.map(({ elv, net }) => {
              const isBest = net === maxNet;
              const isSelected = gpsEnabled && selectedElevatorId === elv.id;
              return (
                <button
                  key={elv.id}
                  type="button"
                  onClick={() => onSelectNavElevator(elv.id)}
                  className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                    isSelected
                      ? 'border-cyan-400 bg-cyan-950/60 shadow-inner'
                      : isBest
                        ? 'border-emerald-400/50 bg-emerald-950/40 hover:border-emerald-300'
                        : 'border-white/10 bg-white/[0.04] hover:border-white/30 hover:bg-white/10'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ElevatorLogoSvg elevatorId={elv.id} accent={elv.accentHex} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-white">{elv.name}</div>
                      <div className="text-[10px] text-white/60">
                        -{elv.feePercent}% · {isSelected ? t.gpsRouteActive : t.plotRouteTo}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div
                      className={`whitespace-nowrap font-mono text-sm font-black ${
                        isBest ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {net.toLocaleString('uk-UA')} ₴{isBest ? <IconStar className="ml-1 h-3 w-3 text-emerald-300" /> : null}
                    </div>
                    <div className="text-[9px] text-white/55">{t.bestPriceNet}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Compact Best-Price Grid for all 6 Crops */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {CROP_CATALOG.map((crop) => {
              const best = getBestElevatorForCrop(crop.id, elevatorPrices);
              return (
                <div
                  key={crop.id}
                  className="rounded-lg border border-white/10 bg-black/25 px-2 py-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[10px] font-bold text-amber-200">
                      {t.cargoNames[crop.id] ?? crop.label}
                    </span>
                    <span className="whitespace-nowrap font-mono text-[10px] font-extrabold text-emerald-300">
                      {best.netPrice.toLocaleString('uk-UA')} ₴
                    </span>
                  </div>
                  <div className="truncate text-[9px] text-white/55">{best.elevator.name}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. CONTINUOUS IN-GAME CLOCK */}
        <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-white/75">
              {t.gameTime}
            </span>
            <span className="rounded-lg bg-amber-400/20 px-2.5 py-0.5 font-mono text-base font-extrabold text-amber-300">
              {formattedClock}
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={23.75}
            step={0.25}
            value={Math.floor(gameTimeHours * 4) / 4}
            onChange={(e) => onSetGameTimeHours(parseFloat(e.target.value))}
            className="mb-3 h-2 w-full cursor-pointer accent-amber-400"
          />

          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {TIME_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onSetGameTimeHours(preset.hours)}
                className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center transition hover:border-amber-400/60 hover:bg-amber-400/15"
              >
                <div className="text-[11px] font-bold text-white">{preset.label}</div>
                <div className="font-mono text-[10px] text-white/55">{preset.sub}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <span className="text-[11px] font-semibold text-white/70">{t.timeSpeed}</span>
            <div className="flex flex-wrap gap-1">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onSetTimeScale(opt.value)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    timeScale === opt.value
                      ? 'bg-amber-400 text-black'
                      : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. PAINT COLOR FOR CURRENT ACTIVE VEHICLE */}
        {!inTitleScreen && (
          <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-white/75">
                {t.vehicleColor}
              </span>
              <span className="truncate text-xs font-semibold text-amber-300">
                {activeVehicleName}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PAINT_PRESETS.map((p) => {
                const selected = activePaintId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPaint(p.id)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                      selected
                        ? 'border-amber-400 bg-amber-400/20 text-white'
                        : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-white/50 shadow-inner"
                      style={{ backgroundColor: p.hex }}
                    />
                    <span className="truncate text-[11px] font-semibold">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. CAMERA & AUDIO SETTINGS */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-white/75">
              {t.cameraLabel}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onSetCameraMode('thirdPerson')}
                className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold transition ${
                  cameraMode === 'thirdPerson'
                    ? 'bg-amber-400 text-black'
                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                }`}
              >
                {t.thirdPerson}
              </button>
              <button
                type="button"
                onClick={() => onSetCameraMode('hood')}
                className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold transition ${
                  cameraMode === 'hood'
                    ? 'bg-amber-400 text-black'
                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                }`}
              >
                {t.firstPerson}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-white/75">
              {t.audioLabel}
            </span>
            <button
              type="button"
              onClick={onToggleMute}
              className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition ${
                muted
                  ? 'bg-rose-500/80 text-white hover:bg-rose-500'
                  : 'bg-emerald-500 text-black hover:bg-emerald-400'
              }`}
            >
              {muted ? t.soundOff : t.soundOn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
