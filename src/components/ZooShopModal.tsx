import { ZOO_CATALOG } from '../game/config';
import type { LanguageId } from '../game/i18n';
import type { HudSnapshot } from '../game/types';
import { IconClose } from './GameIcons';

interface ZooShopModalProps {
  hud: HudSnapshot;
  language: LanguageId;
  onClose: () => void;
  onBuyAnimal: (animalId: 'cow' | 'sheep' | 'pig', loadToTrailer: boolean) => boolean;
  onSellAnimal: (animalId: 'cow' | 'sheep' | 'pig') => boolean;
  onTeleportToZoo: () => void;
}

const ZOO_UI: Record<
  LanguageId,
  {
    title: string;
    balance: string;
    cows: string;
    sheep: string;
    pigs: string;
    income: string;
    toZoo: string;
    owned: string;
    buyFarm: string;
    toTrailer: string;
    needTrailer: string;
    sellBack: string;
    noAnimals: string;
    subtitle: string;
    loadTrailerTip: string;
    needTrailerTip: string;
  }
> = {
  uk: {
    title: 'ЗООМАГАЗИН · РИНОК ТВАРИН',
    balance: 'Баланс',
    cows: 'Корови',
    sheep: 'Вівці',
    pigs: 'Свині',
    income: 'Дохід',
    toZoo: 'До локації Зоомагазину',
    owned: 'У загоні',
    buyFarm: 'Купити на ферму',
    toTrailer: 'У скотовоз (+500 ₴)',
    needTrailer: 'Потрібен скотовоз [G]',
    sellBack: 'Продати назад',
    noAnimals: 'Немає в загоні',
    subtitle: 'Купуйте або продавайте худобу назад (75% вартості) ·',
    loadTrailerTip: 'Завантажити тварину у причеплений скотовоз Fliegl',
    needTrailerTip: 'Причепіть Скотовоз-причіп Fliegl [G] з магазину техніки',
  },
  sk: {
    title: 'ZOOSHOP · TRH SO ZVIERATAMI',
    balance: 'Zostatok',
    cows: 'Kravy',
    sheep: 'Ovce',
    pigs: 'Ošípané',
    income: 'Príjem',
    toZoo: 'Na pozíciu Zooshopu',
    owned: 'Vo výbehu',
    buyFarm: 'Kúpiť na farmu',
    toTrailer: 'Do prívesu (+500 ₴)',
    needTrailer: 'Treba príves [G]',
    sellBack: 'Predať späť',
    noAnimals: 'Žiadne vo výbehu',
    subtitle: 'Nakupujte alebo predávajte dobytok späť (75% ceny) ·',
    loadTrailerTip: 'Naložiť zviera do pripojeného prívesu Fliegl',
    needTrailerTip: 'Pripojte príves na dobytok Fliegl [G] z obchodu',
  },
  en: {
    title: 'ANIMAL MARKET · LIVESTOCK',
    balance: 'Balance',
    cows: 'Cows',
    sheep: 'Sheep',
    pigs: 'Pigs',
    income: 'Income',
    toZoo: 'Go to Animal Market',
    owned: 'Owned',
    buyFarm: 'Buy to Farm',
    toTrailer: 'Load Trailer (+500 ₴)',
    needTrailer: 'Need Livestock Trailer [G]',
    sellBack: 'Sell Back',
    noAnimals: 'None in pen',
    subtitle: 'Buy or sell livestock back (75% value) ·',
    loadTrailerTip: 'Load animal into attached Fliegl livestock trailer',
    needTrailerTip: 'Attach the Fliegl livestock trailer [G] from the dealership',
  },
};

export function ZooShopModal({
  hud,
  language,
  onClose,
  onBuyAnimal,
  onSellAnimal,
  onTeleportToZoo,
}: ZooShopModalProps) {
  const ui = ZOO_UI[language];
  const hasLivestockTrailer = hud.attachedImplementKind === 'livestock_trailer';
  const totalPassive =
    hud.ownedAnimals.cows * 320 + hud.ownedAnimals.sheep * 170 + hud.ownedAnimals.pigs * 220;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ui.title}
        className="w-full max-w-2xl rounded-2xl border border-pink-400/35 bg-[#151318]/96 p-5 text-stone-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-wide text-pink-300">
              {ui.title}
            </h2>
            <p className="mt-0.5 text-xs text-stone-300">
              {ui.subtitle}{' '}
              <span className="font-semibold text-amber-300">Fliegl</span> (+500 ₴).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-950/50 px-3 py-1.5 text-right">
              <div className="text-[10px] uppercase tracking-wider text-stone-400">{ui.balance}</div>
              <div className="font-mono-num text-base font-extrabold text-emerald-400">
                {hud.money.toLocaleString('uk-UA')} ₴
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-stone-200 transition hover:bg-white/20"
            >
              <IconClose className="mr-1 h-3.5 w-3.5" /> [Esc]
            </button>
          </div>
        </div>

        {/* Herd Summary Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-bold">
            <span className="text-orange-300">{ui.cows}: {hud.ownedAnimals.cows}</span>
            <span className="text-slate-200">{ui.sheep}: {hud.ownedAnimals.sheep}</span>
            <span className="text-pink-300">{ui.pigs}: {hud.ownedAnimals.pigs}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num font-bold text-emerald-300">
              {ui.income}: +{totalPassive} ₴ / 30с
            </span>
            <button
              type="button"
              onClick={() => {
                onTeleportToZoo();
                onClose();
              }}
              className="cursor-pointer rounded-md border border-pink-400/40 bg-pink-950/70 px-2.5 py-1 text-[11px] font-bold text-pink-200 transition hover:bg-pink-900"
            >
              {ui.toZoo}
            </button>
          </div>
        </div>

        {/* Animal Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ZOO_CATALOG.map((animal) => {
            const canAfford = hud.money >= animal.price;
            const ownedCount =
              animal.id === 'cow'
                ? hud.ownedAnimals.cows
                : animal.id === 'sheep'
                  ? hud.ownedAnimals.sheep
                  : hud.ownedAnimals.pigs;
            const sellPrice = Math.round(animal.price * 0.75);
            return (
              <div
                key={animal.id}
                className="flex flex-col justify-between rounded-xl border border-white/12 bg-black/40 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-white">{animal.name}</h3>
                    <span className="font-mono-num text-sm font-black text-amber-300">
                      {animal.price.toLocaleString('uk-UA')} ₴
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-pink-200/85">
                    {animal.breed}
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-stone-300">{animal.feedHint}</p>
                  <div className="mt-2 flex items-center justify-between rounded bg-white/5 px-2 py-1 text-[10px] text-emerald-300">
                    <span>{animal.targetPastureLabel}</span>
                    <span className="font-mono-num font-extrabold text-amber-200">
                      {ui.owned}: {ownedCount}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyAnimal(animal.id, false)}
                    className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                      canAfford
                        ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                        : 'cursor-not-allowed bg-white/10 text-stone-500'
                    }`}
                  >
                    {ui.buyFarm}
                  </button>
                  <button
                    type="button"
                    disabled={!canAfford || !hasLivestockTrailer}
                    title={
                      hasLivestockTrailer
                        ? ui.loadTrailerTip
                        : ui.needTrailerTip
                    }
                    onClick={() => {
                      if (onBuyAnimal(animal.id, true)) onClose();
                    }}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[11px] font-bold transition ${
                      canAfford && hasLivestockTrailer
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
                        : 'cursor-not-allowed border-white/10 bg-white/5 text-stone-500'
                    }`}
                  >
                    {hasLivestockTrailer ? ui.toTrailer : ui.needTrailer}
                  </button>
                  <button
                    type="button"
                    disabled={ownedCount <= 0}
                    onClick={() => onSellAnimal(animal.id)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[11px] font-extrabold transition ${
                      ownedCount > 0
                        ? 'border-rose-400/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/35'
                        : 'cursor-not-allowed border-white/10 bg-white/5 text-stone-500'
                    }`}
                  >
                    {ownedCount > 0
                      ? `${ui.sellBack} (+${sellPrice.toLocaleString('uk-UA')} ₴)`
                      : ui.noAnimals}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
