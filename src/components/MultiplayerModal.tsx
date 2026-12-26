import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  LogIn,
  LogOut,
  Moon,
  MoreVertical,
  Palette,
  Plus,
  Sun,
  Sunset,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getMissingFirebaseEnvKeys } from '../game/firebaseConfig';
import {
  multiplayerClient,
  useMultiplayer,
  type MultiplayerClient,
} from '../game/multiplayer';
import {
  BOOTS_COLORS,
  HAT_COLORS,
  HAT_STYLES,
  PANTS_COLORS,
  SHIRT_COLORS,
  SKIN_PRESETS,
  SKIN_TONES,
  type HatStyle,
  type PlayerSkinConfig,
} from '../game/playerSkin';
import {
  TRANSLATIONS,
  localizeEntityName,
  localizeHatStyle,
  localizeMultiplayerText,
  localizeSkinPreset,
  type LanguageId,
} from '../game/i18n';
import type { TimeOfDayId } from '../game/types';

function hexCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export interface MultiplayerModalProps {
  open: boolean;
  onClose: () => void;
  language?: LanguageId;
  currentTimeOfDay?: TimeOfDayId;
  onRemoteTimeOfDayChange?: (timeOfDay: TimeOfDayId) => void;
  onEnterSharedMap?: (mode: 'create' | 'join', roomCode: string) => void;
  client?: MultiplayerClient;
}

const TIME_OF_DAY_META: Record<TimeOfDayId, { icon: typeof Sun; badgeClass: string }> = {
  day: {
    icon: Sun,
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
  sunset: {
    icon: Sunset,
    badgeClass: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
  },
  night: {
    icon: Moon,
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
  },
};

export function MultiplayerModal({
  open,
  onClose,
  language = 'sk',
  currentTimeOfDay = 'day',
  onRemoteTimeOfDayChange,
  onEnterSharedMap,
  client = multiplayerClient,
}: MultiplayerModalProps) {
  const t = TRANSLATIONS[language];
  const { snapshot } = useMultiplayer(client);
  const [joinCode, setJoinCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [copied, setCopied] = useState(false);
  const [skinOpen, setSkinOpen] = useState(false);

  const activeSkin = snapshot.localSkin;
  const updateSkinPart = (patch: Partial<PlayerSkinConfig>) => {
    const next: PlayerSkinConfig = {
      ...activeSkin,
      ...patch,
      presetId: patch.presetId ?? 'custom',
    };
    void client.setLocalSkin(next);
  };
  const [menuRoomCode, setMenuRoomCode] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  const syncedTime = snapshot.room?.timeOfDay;
  useEffect(() => {
    if (syncedTime && onRemoteTimeOfDayChange) {
      onRemoteTimeOfDayChange(syncedTime);
    }
  }, [syncedTime, onRemoteTimeOfDayChange]);

  if (!open) {
    return null;
  }

  const missingEnvKeys = getMissingFirebaseEnvKeys();
  const activeTod = snapshot.room?.timeOfDay ?? currentTimeOfDay;
  const todMeta = TIME_OF_DAY_META[activeTod];
  const todLabel = activeTod === 'day' ? t.day : activeTod === 'sunset' ? t.sunset : t.night;
  const TodIcon = todMeta.icon;

  const handleCopyCode = async () => {
    if (!snapshot.room) {
      return;
    }
    try {
      await navigator.clipboard.writeText(snapshot.room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in non-HTTPS contexts
    }
  };

  const handleCycleTime = () => {
    const order: TimeOfDayId[] = ['day', 'sunset', 'night'];
    const next = order[(order.indexOf(activeTod) + 1) % order.length];
    void client.syncTimeOfDay(next);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-slate-900/98 p-4 text-white shadow-2xl sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight">{t.mpTitle}</h2>
              <p className="text-xs text-slate-400">
                {snapshot.configured ? t.mpFirebaseConnected : t.mpOfflineDemo}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!snapshot.configured && (
          <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
            <p className="font-semibold text-amber-200">{t.mpNotConfiguredTitle}</p>
            <p className="mt-1 text-amber-100/80">
              {t.mpNotConfiguredBody} {missingEnvKeys.join(', ')}.
            </p>
          </div>
        )}

        {snapshot.error && (
          <div className="mb-3 flex items-center justify-between rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            <span>{localizeMultiplayerText(snapshot.error, language)}</span>
            <button
              type="button"
              onClick={() => client.clearError()}
              className="ml-2 text-rose-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {!snapshot.user ? (
          <div className="space-y-3">
            <button
              type="button"
              disabled={snapshot.busy}
              onClick={() => void client.signInWithGoogle()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {snapshot.busy
                ? t.mpSigningIn
                : snapshot.configured
                  ? t.mpSignInGoogle
                  : t.mpSignInDemo}
            </button>

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-white/10" />
              <span>{t.mpOrByName}</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value.slice(0, 28))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !snapshot.busy) {
                    void client.signInWithNickname(nickname);
                  }
                }}
                placeholder={t.mpNamePlaceholder}
                className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={snapshot.busy}
                onClick={() => void client.signInWithNickname(nickname)}
                className="shrink-0 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
              >
                {t.mpEnterBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="flex items-center gap-2.5">
                {snapshot.user.photoURL ? (
                  <img
                    src={snapshot.user.photoURL}
                    alt={snapshot.user.displayName}
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600/40 text-sm font-bold text-emerald-200">
                    {snapshot.user.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-sm font-semibold">{snapshot.user.displayName}</p>
                  <p className="text-[11px] text-slate-400">
                    {snapshot.user.isMock ? t.mpLocalProfile : snapshot.user.email ?? 'Google'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void client.signOut()}
                className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.mpSignOutBtn}
              </button>
            </div>

            {!snapshot.room ? (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={snapshot.busy}
                  onClick={async () => {
                    const room = await client.createRoom(currentTimeOfDay);
                    if (room && onEnterSharedMap) {
                      onEnterSharedMap('create', room.code);
                    }
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  {snapshot.busy
                    ? t.mpCreating
                    : onEnterSharedMap
                      ? t.mpCreateNewMap
                      : t.mpCreateRoom}
                </button>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && !snapshot.busy && joinCode.trim().length >= 6) {
                        const room = await client.joinRoom(joinCode);
                        if (room && onEnterSharedMap) {
                          onEnterSharedMap('join', room.code);
                        }
                      }
                    }}
                    placeholder={t.mpRoomCodePlaceholder}
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-center font-mono text-sm tracking-widest text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={snapshot.busy || joinCode.trim().length < 6}
                    onClick={async () => {
                      const room = await client.joinRoom(joinCode);
                      if (room && onEnterSharedMap) {
                        onEnterSharedMap('join', room.code);
                      }
                    }}
                    className="shrink-0 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                  >
                    {snapshot.busy
                      ? t.mpConnecting
                      : onEnterSharedMap
                        ? t.mpJoinMap
                        : t.mpEnterBtn}
                  </button>
                </div>

                {snapshot.savedRooms.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {t.mpSavedMaps} ({snapshot.savedRooms.length})
                    </p>
                    <ul className="max-h-48 space-y-1.5 overflow-y-auto">
                      {snapshot.savedRooms.map((entry) => {
                        const isConfirming = confirmDeleteCode === entry.code;
                        const isMenuOpen = menuRoomCode === entry.code;
                        return (
                          <li
                            key={entry.code}
                            className="relative rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-xs"
                          >
                            {isConfirming ? (
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-rose-200">
                                  {t.mpDeleteMapPrompt} <span className="font-mono">{entry.code}</span>?
                                </span>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteCode(null);
                                      void client.deleteSavedRoom(entry.code);
                                    }}
                                    className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-rose-400"
                                  >
                                    {t.mpYes}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCode(null)}
                                    className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/20"
                                  >
                                    {t.mpNo}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  {entry.isHost && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                                  <span className="font-mono text-sm font-bold tracking-widest text-emerald-200">
                                    {entry.code}
                                  </span>
                                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                                    {entry.isHost ? t.mpHost : t.mpGuest}
                                  </span>
                                </div>
                                <div className="relative flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={snapshot.busy}
                                    onClick={async () => {
                                      setMenuRoomCode(null);
                                      const room = await client.joinRoom(entry.code);
                                      if (room && onEnterSharedMap) {
                                        onEnterSharedMap('join', room.code);
                                      }
                                    }}
                                    className="rounded-lg bg-sky-500/90 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                                  >
                                    {t.mpEnterBtn}
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={t.mpMapMenuAria}
                                    onClick={() =>
                                      setMenuRoomCode((prev) =>
                                        prev === entry.code ? null : entry.code,
                                      )
                                    }
                                    className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                                  >
                                    <MoreVertical className="h-4 w-4" />
                                  </button>
                                  {isMenuOpen && (
                                    <div className="absolute right-0 top-8 z-20 min-w-[120px] rounded-xl border border-white/15 bg-slate-900 p-1 shadow-xl">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setMenuRoomCode(null);
                                          setConfirmDeleteCode(entry.code);
                                        }}
                                        className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        {t.mpDeleteBtn}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-emerald-300">
                      {t.mpRoomCodeLabel}
                    </p>
                    <p className="font-mono text-xl font-bold tracking-widest text-white">
                      {snapshot.room.code}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCycleTime}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:brightness-110 ${todMeta.badgeClass}`}
                      title={t.mpCycleTimeTitle}
                    >
                      <TodIcon className="h-3.5 w-3.5" />
                      {todLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                          {t.mpCopied}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          {t.mpCopy}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {t.mpPlayers} ({snapshot.players.length})
                  </p>
                  <ul className="max-h-40 space-y-1.5 overflow-y-auto">
                    {snapshot.players.map((player) => (
                      <li
                        key={player.uid}
                        className="flex items-center justify-between rounded-lg bg-black/25 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {player.photoURL ? (
                            <img
                              src={player.photoURL}
                              alt={player.name}
                              className="h-6 w-6 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-700 text-[10px] font-bold">
                              {player.name.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <span className="font-medium text-white">{player.name}</span>
                          {player.isHost && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {player.vehicleId ? `${t.mpDriving} ${localizeEntityName(player.vehicleId, language)}` : t.mpOnFoot}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={snapshot.busy}
                    onClick={() => void client.createNewRoom(currentTimeOfDay)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.mpNewRoom}
                  </button>
                  <button
                    type="button"
                    onClick={() => void client.leaveRoom()}
                    className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
                  >
                    {t.mpLeaveRoom}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        <div className="mt-3 rounded-xl border border-white/10 bg-white/5">
          <button
            type="button"
            onClick={() => setSkinOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left text-xs font-bold text-amber-200 transition hover:bg-white/5"
          >
            <span className="inline-flex items-center gap-1.5">
              <Palette className="h-4 w-4 text-emerald-300" />
              {t.mpPlayerSkin}
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              {skinOpen ? t.mpSkinCollapse : t.mpSkinCustomize}
            </span>
          </button>

          {skinOpen && (
            <div className="space-y-3 border-t border-white/10 p-3">
              {/* Live Layered SVG Avatar Preview */}
              <div className="flex items-center gap-3 rounded-lg bg-black/30 p-2.5">
                <svg viewBox="0 0 80 120" className="h-24 w-16 shrink-0" aria-label={t.mpSkinPreviewAria}>
                  {/* Boots */}
                  <rect x="21" y="98" width="16" height="14" rx="3" fill={hexCss(activeSkin.bootsColor)} />
                  <rect x="43" y="98" width="16" height="14" rx="3" fill={hexCss(activeSkin.bootsColor)} />
                  {/* Overalls / Legs */}
                  <rect x="22" y="72" width="15" height="28" rx="2" fill={hexCss(activeSkin.overallsColor)} />
                  <rect x="43" y="72" width="15" height="28" rx="2" fill={hexCss(activeSkin.overallsColor)} />
                  {/* Shirt */}
                  <rect x="16" y="40" width="48" height="34" rx="5" fill={hexCss(activeSkin.shirtColor)} />
                  {/* Overall Bib & Straps */}
                  <rect x="24" y="48" width="32" height="26" rx="2" fill={hexCss(activeSkin.overallsColor)} />
                  <rect x="24" y="40" width="7" height="16" fill={hexCss(activeSkin.overallsColor)} />
                  <rect x="49" y="40" width="7" height="16" fill={hexCss(activeSkin.overallsColor)} />
                  {/* Hands */}
                  <rect x="10" y="64" width="8" height="10" rx="2" fill={hexCss(activeSkin.skinColor)} />
                  <rect x="62" y="64" width="8" height="10" rx="2" fill={hexCss(activeSkin.skinColor)} />
                  {/* Head */}
                  <rect x="24" y="16" width="32" height="24" rx="5" fill={hexCss(activeSkin.skinColor)} />
                  {/* Eyes */}
                  <circle cx="33" cy="27" r="2.2" fill="#1e293b" />
                  <circle cx="47" cy="27" r="2.2" fill="#1e293b" />
                  {/* Hat */}
                  {activeSkin.hatStyle === 'straw' && (
                    <>
                      <ellipse cx="40" cy="17" rx="26" ry="5" fill={hexCss(activeSkin.hatColor)} />
                      <rect x="24" y="7" width="32" height="10" rx="3" fill={hexCss(activeSkin.hatColor)} />
                    </>
                  )}
                  {activeSkin.hatStyle === 'cap' && (
                    <>
                      <rect x="23" y="9" width="34" height="10" rx="4" fill={hexCss(activeSkin.hatColor)} />
                      <rect x="23" y="15" width="40" height="4" rx="2" fill={hexCss(activeSkin.hatColor)} />
                    </>
                  )}
                  {activeSkin.hatStyle === 'helmet' && (
                    <>
                      <path d="M21 19 A19 15 0 0 1 59 19 Z" fill={hexCss(activeSkin.hatColor)} />
                      <rect x="18" y="17" width="44" height="4" rx="2" fill={hexCss(activeSkin.hatColor)} />
                    </>
                  )}
                  {activeSkin.hatStyle === 'none' && (
                    <rect x="24" y="13" width="32" height="6" rx="3" fill="#422a1b" />
                  )}
                </svg>

                <div className="flex-1 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t.mpSkinModels}
                  </p>
                  <div className="flex flex-col gap-1">
                    {SKIN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => void client.setLocalSkin({ ...preset.skin })}
                        className={`cursor-pointer rounded-lg border px-2 py-1 text-left text-[11px] font-semibold transition ${
                          activeSkin.presetId === preset.id
                            ? 'border-amber-300 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {localizeSkinPreset(preset.id, preset.label, language)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Hat Style */}
              <div>
                <p className="mb-1 text-[11px] font-semibold text-slate-400">{t.mpSkinHatStyle}</p>
                <div className="grid grid-cols-4 gap-1">
                  {HAT_STYLES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSkinPart({ hatStyle: opt.id as HatStyle })}
                      className={`cursor-pointer rounded-md border px-1.5 py-1 text-[10px] font-semibold transition ${
                        activeSkin.hatStyle === opt.id
                          ? 'border-emerald-300 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {localizeHatStyle(opt.id, opt.label, language)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Modular Color Rows */}
              {(
                [
                  { label: t.mpSkinHatColor, key: 'hatColor', options: HAT_COLORS },
                  { label: t.mpSkinShirt, key: 'shirtColor', options: SHIRT_COLORS },
                  { label: t.mpSkinOveralls, key: 'overallsColor', options: PANTS_COLORS },
                  { label: t.mpSkinTone, key: 'skinColor', options: SKIN_TONES },
                  { label: t.mpSkinBoots, key: 'bootsColor', options: BOOTS_COLORS },
                ] as const
              ).map(({ label, key, options }) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-400">{label}</span>
                  <div className="flex gap-1.5">
                    {options.map((c) => {
                      const selected = activeSkin[key] === c.hex;
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          title={c.label}
                          aria-label={`${label}: ${c.label}`}
                          onClick={() => updateSkinPart({ [key]: c.hex })}
                          className={`h-5 w-5 cursor-pointer rounded-full border-2 transition ${
                            selected ? 'scale-110 border-white shadow' : 'border-white/20 hover:scale-105'
                          }`}
                          style={{ backgroundColor: hexCss(c.hex) }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/20"
        >
          {t.close}
        </button>
      </div>
    </div>
  );
}
