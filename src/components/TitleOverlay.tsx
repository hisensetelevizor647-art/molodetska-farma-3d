import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Users } from 'lucide-react';
import { TRANSLATIONS, type LanguageId } from '../game/i18n';
import { IconSettings } from './GameIcons';

interface TitleOverlayProps {
  language: LanguageId;
  onSelectLanguage: (lang: LanguageId) => void;
  onStart: (startLocation: 'farm' | 'city') => void;
  onOpenSettings: () => void;
  onOpenMultiplayer?: () => void;
}

const LANGUAGE_CHOICES: { id: LanguageId; flag: string; label: string }[] = [
  { id: 'uk', flag: '🇺🇦', label: 'Українська' },
  { id: 'en', flag: '🇬🇧', label: 'English' },
  { id: 'sk', flag: '🇸🇰', label: 'Slovenčina' },
];

export function TitleOverlay({ language, onSelectLanguage, onStart, onOpenSettings, onOpenMultiplayer }: TitleOverlayProps) {
  const t = TRANSLATIONS[language];
  const [startLocation, setStartLocation] = useState<'farm' | 'city'>('farm');
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  const isNativeApp =
    typeof navigator !== 'undefined' && navigator.userAgent.includes('MolodetskaFarmaApp');

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else {
        await document.documentElement.requestFullscreen?.();
      }
    } catch {
      // ignore unsupported fullscreen errors
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-6 md:p-10 [@media(max-height:500px)]:p-2">
      {/* Upper-Left Lockup over negative space (compact & scrollable on landscape smartphones!) */}
      <div className="pointer-events-auto max-h-[94vh] max-w-md overflow-y-auto rounded-xl border border-amber-200/20 bg-[#151310]/92 p-3.5 shadow-2xl sm:p-6 [@media(max-height:500px)]:max-w-sm [@media(max-height:500px)]:p-3">
        <svg
          viewBox="0 0 360 112"
          className="mb-2.5 h-auto max-h-20 w-full sm:mb-4 sm:max-h-28 [@media(max-height:500px)]:mb-1.5 [@media(max-height:500px)]:max-h-14"
          role="img"
          aria-label={`${t.titleLine1} ${t.titleLine2}`}
        >
          <path
            d="M14 16 L86 16 L86 64 Q86 92 50 104 Q14 92 14 64 Z"
            fill="#232B1D"
            stroke="#E5A93B"
            strokeWidth="3"
          />
          <path
            d="M50 28 L50 84 M36 44 L50 56 L64 44 M34 62 L50 74 L66 62"
            fill="none"
            stroke="#F4C45D"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="34" r="4" fill="#B93829" />

          <text
            x="104"
            y="48"
            fill="#F8F5EE"
            fontFamily="Outfit, sans-serif"
            fontSize="30"
            fontWeight="800"
            letterSpacing="0.5"
          >
            {t.titleLine1}
          </text>
          <text
            x="104"
            y="84"
            fill="#E5A93B"
            fontFamily="Outfit, sans-serif"
            fontSize="33"
            fontWeight="800"
            letterSpacing="2"
          >
            {t.titleLine2}
          </text>
          <line
            x1="104"
            y1="96"
            x2="342"
            y2="96"
            stroke="#E5A93B"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
        </svg>

        <p className="mb-3 text-sm leading-relaxed text-stone-200 [@media(max-height:500px)]:mb-2 [@media(max-height:500px)]:line-clamp-2 [@media(max-height:500px)]:text-xs [@media(max-height:500px)]:leading-snug">{t.titleDesc}</p>

        {/* Direct Language Switcher (UK / EN / SK) right on Start Screen! */}
        <div className="mb-3 grid grid-cols-3 gap-1.5 [@media(max-height:500px)]:mb-2">
          {LANGUAGE_CHOICES.map((langOpt) => (
            <button
              key={langOpt.id}
              type="button"
              onClick={() => onSelectLanguage(langOpt.id)}
              className={`cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-extrabold transition ${
                language === langOpt.id
                  ? 'border-amber-300 bg-amber-500/25 text-amber-200 shadow'
                  : 'border-white/15 bg-white/5 text-stone-300 hover:bg-white/15'
              }`}
            >
              <span>{langOpt.flag}</span> <span>{langOpt.label}</span>
            </button>
          ))}
        </div>

        {/* Start Location Switcher: Farm vs Ukrainian City */}
        <div className="mb-4 [@media(max-height:500px)]:mb-2.5">
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400">
            {t.startWhereLabel}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStartLocation('farm')}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-extrabold transition [@media(max-height:500px)]:py-1.5 ${
                startLocation === 'farm'
                  ? 'border-amber-300 bg-amber-500/25 text-amber-200 shadow'
                  : 'border-white/15 bg-white/5 text-stone-300 hover:bg-white/15'
              }`}
            >
              {t.startFarmBtn}
            </button>
            <button
              type="button"
              onClick={() => setStartLocation('city')}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-extrabold transition [@media(max-height:500px)]:py-1.5 ${
                startLocation === 'city'
                  ? 'border-cyan-300 bg-cyan-500/25 text-cyan-200 shadow'
                  : 'border-white/15 bg-white/5 text-stone-300 hover:bg-white/15'
              }`}
            >
              {t.startCityBtn}
            </button>
          </div>
        </div>

        {/* Primary Start Button + Settings Button right beside it! */}
        <div className="flex items-stretch gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart(startLocation);
            }}
            className="flex-1 cursor-pointer rounded-lg border border-amber-300/40 bg-amber-500 px-5 py-3.5 font-display text-base font-bold tracking-wide text-stone-950 shadow-lg transition hover:bg-amber-400 active:scale-[0.99] [@media(max-height:500px)]:py-2.5 [@media(max-height:500px)]:text-sm"
          >
            {startLocation === 'city' ? t.startInCityBtn : t.startGame}
          </button>
          <button
            type="button"
            data-title-settings="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-300/35 bg-white/10 px-4 py-3.5 font-display text-sm font-bold tracking-wide text-amber-200 shadow-lg transition hover:border-amber-300/70 hover:bg-white/20 active:scale-[0.99] [@media(max-height:500px)]:py-2.5 [@media(max-height:500px)]:text-sm"
          >
            <IconSettings className="h-4 w-4" />
            <span>{t.settings}</span>
          </button>
        </div>

        {onOpenMultiplayer && (
          <button
            type="button"
            data-title-multiplayer="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenMultiplayer();
            }}
            className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-4 py-2.5 font-display text-sm font-bold tracking-wide text-emerald-200 shadow-lg transition hover:border-emerald-300/70 hover:bg-emerald-500/30 active:scale-[0.99] [@media(max-height:500px)]:mt-1.5 [@media(max-height:500px)]:py-2 [@media(max-height:500px)]:text-xs"
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>{t.titleMultiplayerBtn}</span>
          </button>
        )}

        {!isNativeApp && (
          <button
            type="button"
            data-title-fullscreen="true"
            onClick={(e) => {
              e.currentTarget.blur();
              void toggleFullscreen();
            }}
            className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2 font-display text-xs font-bold tracking-wide text-stone-100 shadow-lg transition hover:border-amber-300/60 hover:bg-white/20 active:scale-[0.99] [@media(max-height:500px)]:mt-1.5 [@media(max-height:500px)]:py-1.5"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{isFullscreen ? t.fullscreenExit : t.fullscreenEnter}</span>
          </button>
        )}
      </div>

      <div className="hidden text-center text-xs font-medium tracking-wide text-stone-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] sm:block [@media(max-height:500px)]:hidden">
        {t.titleFooterHint}
      </div>
    </div>
  );
}
