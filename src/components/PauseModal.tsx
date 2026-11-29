import { TRANSLATIONS, type LanguageId } from '../game/i18n';
import type { HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  language: LanguageId;
  onResume: () => void;
  onSaveGame: () => void;
  onResetVehicles: () => void;
  onExitToTitle: () => void;
}

export function PauseModal({
  hud,
  language,
  onResume,
  onSaveGame,
  onResetVehicles,
  onExitToTitle,
}: PauseModalProps) {
  const t = TRANSLATIONS[language];
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="w-full max-w-sm rounded-xl border border-amber-300/30 bg-[#171512]/96 p-6 text-stone-100 shadow-2xl"
      >
        <h2
          id="pause-title"
          className="font-display text-2xl font-extrabold tracking-wide text-white"
        >
          {t.pausedTitle}
        </h2>
        <p className="mt-1 text-xs text-stone-400">
          {t.titleLine1} {t.titleLine2}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-white/10 bg-black/30 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              ₴
            </div>
            <div className="font-mono-num mt-0.5 text-xl font-bold text-emerald-400">
              {hud.money} ₴
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/30 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              {t.trips}
            </div>
            <div className="font-mono-num mt-0.5 text-xl font-bold text-amber-300">
              {hud.completedMissions}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="w-full cursor-pointer rounded-lg bg-amber-500 px-4 py-2.5 font-display text-sm font-bold text-stone-950 transition hover:bg-amber-400"
          >
            {t.resume} [Esc]
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onSaveGame();
            }}
            className="w-full cursor-pointer rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-sm font-bold text-emerald-300 transition hover:bg-emerald-500/30"
          >
            {t.saveGameBtn}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResetVehicles();
              onResume();
            }}
            className="w-full cursor-pointer rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            {t.resetToBase}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onExitToTitle();
            }}
            className="w-full cursor-pointer rounded-lg border border-white/10 bg-transparent px-4 py-2.5 text-sm font-medium text-stone-300 transition hover:bg-white/10 hover:text-white"
          >
            {t.exitToTitle}
          </button>
        </div>
      </div>
    </div>
  );
}
