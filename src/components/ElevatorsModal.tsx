import { CROP_CATALOG, ELEVATORS } from '../game/config';
import { OWN_STORAGE_SILO } from '../game/mapLayout';
import type { CropKind, HudSnapshot, StorageCropKey } from '../game/types';
import { IconRefresh, IconStar } from './GameIcons';

interface ElevatorsModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onStoreCargo: () => void;
  onWithdrawCargo: (crop: StorageCropKey) => void;
  onSelectSeederCrop: (crop: CropKind) => void;
  onRefreshPrices: () => void;
}

const STORAGE_ITEMS: readonly {
  key: StorageCropKey;
  label: string;
  short: string;
  colorCls: string;
}[] = [
  { key: 'grain', label: 'Пшениця', short: 'Пшен.', colorCls: 'text-amber-300' },
  { key: 'corn', label: 'Кукурудза', short: 'Кукур.', colorCls: 'text-yellow-300' },
  { key: 'sunflower', label: 'Соняшник', short: 'Соняш.', colorCls: 'text-orange-300' },
  { key: 'barley', label: 'Ячмінь', short: 'Ячм.', colorCls: 'text-lime-300' },
  { key: 'rapeseed', label: 'Ріпак', short: 'Ріпак', colorCls: 'text-yellow-200' },
  { key: 'soybeans', label: 'Соя', short: 'Соя', colorCls: 'text-emerald-300' },
  { key: 'hay', label: 'Сіно', short: 'Сіно', colorCls: 'text-sky-300' },
  { key: 'silage', label: 'Силос', short: 'Силос', colorCls: 'text-teal-300' },
];

const STORABLE_SET = new Set<string>(STORAGE_ITEMS.map((i) => i.key));

export function ElevatorsModal({
  hud,
  onClose,
  onStoreCargo,
  onWithdrawCargo,
  onSelectSeederCrop,
  onRefreshPrices,
}: ElevatorsModalProps) {
  const refPos =
    hud.playerMode === 'onFoot'
      ? hud.farmerPos
      : hud.ownedVehicles.find((v) => v.id === hud.activeVehicleId) ?? hud.farmerPos;
  const distToOwnSilo = Math.round(
    Math.hypot(refPos.x - OWN_STORAGE_SILO.x, refPos.z - OWN_STORAGE_SILO.z),
  );
  const canStoreCurrent =
    hud.nearStorageSilo && hud.playerMode === 'driving' && STORABLE_SET.has(hud.cargo);

  // Compute the best net price across all 4 elevators for each commodity
  const bestNetByCrop: Record<StorageCropKey, { elevatorId: string; net: number }> = {} as Record<
    StorageCropKey,
    { elevatorId: string; net: number }
  >;
  for (const item of STORAGE_ITEMS) {
    let bestNet = -1;
    let bestId = '';
    for (const elv of ELEVATORS) {
      const raw = hud.elevatorPrices[elv.id]?.[item.key] ?? 2000;
      const net = Math.round(raw * (1 - elv.feePercent / 100));
      if (net > bestNet) {
        bestNet = net;
        bestId = elv.id;
      }
    }
    bestNetByCrop[item.key] = { elevatorId: bestId, net: bestNet };
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-3 md:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="elevators-title"
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-amber-300/35 bg-[#171512]/97 p-4 text-stone-100 shadow-2xl md:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <h2
              id="elevators-title"
              className="font-display text-xl font-extrabold tracking-wide text-white md:text-2xl"
            >
              ЕЛЕВАТОРИ, СХОВИЩЕ ВРОЖАЮ ТА ПОСІВНА
            </h2>
            <p className="mt-0.5 text-xs text-stone-300">
              Беріть зерно зі свого сховища (0% комісії) та везіть туди, де зараз{' '}
              <span className="inline-flex items-center gap-1 font-bold text-emerald-300"><IconStar /> Найкраща ціна</span>! Ціни на кожному
              елеваторі постійно змінюються.
            </p>
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-stone-200 transition hover:bg-white/20"
          >
            Закрити [Esc]
          </button>
        </div>

        {/* 1. OWN STORAGE SILO (8 crops stocked from start!) */}
        <div className="mt-4 rounded-lg border border-yellow-400/45 bg-yellow-950/25 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-yellow-400" />
              <h3 className="text-base font-bold text-yellow-300">{OWN_STORAGE_SILO.label}</h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-300">
                Зберігання: 0% комісії
              </span>
              <span className="font-mono-num text-stone-300">{distToOwnSilo} м</span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4">
            {STORAGE_ITEMS.map((item) => {
              const count = hud.farmStorage[item.key] ?? 0;
              const best = bestNetByCrop[item.key];
              const bestElv = ELEVATORS.find((e) => e.id === best.elevatorId);
              return (
                <div key={item.key} className="rounded border border-white/10 bg-black/35 p-2">
                  <div className="text-[11px] font-bold text-stone-200">{item.label}</div>
                  <div className={`font-mono-num mt-0.5 text-base font-extrabold ${item.colorCls}`}>
                    {count} куз.
                  </div>
                  <div className="mt-0.5 text-[10px] text-emerald-300">
                    Макс: {best.net} ₴ ({bestElv?.name.split(' ')[0]})
                  </div>
                  {hud.nearStorageSilo &&
                    hud.playerMode === 'driving' &&
                    count > 0 &&
                    hud.cargo === 'none' && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => onWithdrawCargo(item.key)}
                        className="mt-1.5 w-full cursor-pointer rounded bg-amber-400 px-2 py-1 text-[11px] font-bold text-stone-950 transition hover:bg-amber-300"
                      >
                        Насипати в кузов
                      </button>
                    )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-stone-300">
              {hud.nearStorageSilo
                ? 'Ви біля свого елеватора — можна висипати врожай або насипати будь-яку культуру на продаж.'
                : 'Під’їдьте до власного елеватора на базі, щоб вивантажити чи набрати зерно.'}
            </span>
            {canStoreCurrent && (
              <button
                type="button"
                tabIndex={-1}
                onClick={onStoreCargo}
                className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-stone-950 transition hover:bg-emerald-400"
              >
                Висипати поточний вантаж у сховище
              </button>
            )}
          </div>
        </div>

        {/* 2. SEEDER CROP PICKER */}
        <div className="mt-4 rounded-lg border border-lime-400/35 bg-lime-950/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-lime-300">
                Що засипати в сівалку СЗ-3.6 (Посівна культура)
              </h3>
              <p className="text-[11px] text-stone-300">
                Оберіть культуру для посіву на ваших полях — кожна має свою вартість насіння та ціну
                продажу.
              </p>
            </div>
            <span className="rounded bg-lime-500/20 px-2.5 py-1 text-xs font-bold text-lime-200">
              Обрано: {CROP_CATALOG.find((c) => c.id === hud.seederCrop)?.label ?? 'Пшениця'}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
            {CROP_CATALOG.map((crop) => {
              const active = hud.seederCrop === crop.id;
              return (
                <button
                  key={crop.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectSeederCrop(crop.id);
                  }}
                  className={`cursor-pointer rounded-lg border p-2 text-left outline-none transition ${
                    active
                      ? 'border-lime-400 bg-lime-500/25 shadow-md'
                      : 'border-white/10 bg-black/35 hover:border-white/30 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: crop.colorHex }}
                    />
                    <span className="text-xs font-extrabold text-white">{crop.label}</span>
                  </div>
                  <div className="mt-1 text-[10px] text-stone-300">
                    Насіння: <span className="font-mono-num font-bold text-amber-300">{crop.seedCost} ₴</span>
                  </div>
                  <div className="text-[10px] text-emerald-300">
                    База: ~{crop.basePrice} ₴
                  </div>
                  <div className="mt-0.5 text-[9px] text-stone-400">
                    {crop.headerHint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. LIVE FLUCTUATING REGIONAL ELEVATOR PRICES */}
        <div className="mt-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
                Біржові ціни регіональних елеваторів (чистими на руки)
              </h3>
              <p className="text-[11px] text-stone-400">
                Зеленим позначено <IconStar className="h-3 w-3 text-emerald-300" /> найкращу пропозицію для кожної культури прямо зараз.
              </p>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRefreshPrices();
              }}
              className="cursor-pointer rounded-lg border border-amber-400/45 bg-amber-950/60 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-900"
            >
              <IconRefresh className="mr-1 h-3.5 w-3.5" /> Оновити котирування
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {ELEVATORS.map((elv) => {
              const dist = Math.round(Math.hypot(refPos.x - elv.x, refPos.z - elv.z));
              const row = hud.elevatorPrices[elv.id];

              return (
                <div
                  key={elv.id}
                  className="rounded-lg border border-white/12 bg-black/35 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3.5 w-3.5 rounded-full border border-white/40"
                        style={{ backgroundColor: elv.accentHex }}
                      />
                      <h4 className="text-sm font-extrabold text-white md:text-base">{elv.name}</h4>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono-num font-bold text-amber-300">
                        Комісія: {elv.feePercent}%
                      </span>
                      <span className="font-mono-num text-stone-300">{dist} м</span>
                    </div>
                  </div>

                  <p className="mt-0.5 text-[11px] text-stone-400">{elv.subtitle}</p>

                  <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center text-xs sm:grid-cols-8">
                    {STORAGE_ITEMS.map((item) => {
                      const raw = row?.[item.key] ?? 2000;
                      const net = Math.round(raw * (1 - elv.feePercent / 100));
                      const isBest = bestNetByCrop[item.key].elevatorId === elv.id;
                      return (
                        <div
                          key={item.key}
                          className={`rounded border p-1.5 ${
                            isBest
                              ? 'border-emerald-400/70 bg-emerald-950/50'
                              : 'border-white/10 bg-white/5'
                          }`}
                        >
                          <div className="text-[10px] font-semibold text-stone-300">
                            {item.short}
                          </div>
                          <div
                            className={`font-mono-num mt-0.5 text-xs font-extrabold ${
                              isBest ? 'text-emerald-300' : 'text-stone-100'
                            }`}
                          >
                            {net} ₴
                          </div>
                          {isBest && (
                            <div className="text-[9px] font-black uppercase text-emerald-400">
                              <IconStar className="mr-0.5 h-3 w-3" /> Топ
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
