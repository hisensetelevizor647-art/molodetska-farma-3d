import {
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  get,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { useEffect, useState } from 'react';
import { getFirebaseAuth, getRealtimeDb, isFirebaseConfigured } from './firebaseConfig';
import {
  loadSavedPlayerSkin,
  normalizePlayerSkin,
  savePlayerSkin,
  type PlayerSkinConfig,
} from './playerSkin';
import type { TimeOfDayId } from './types';

export interface MultiplayerUser {
  uid: string;
  displayName: string;
  photoURL: string | null;
  email: string | null;
  isMock: boolean;
}

export interface RemotePlayer {
  uid: string;
  name: string;
  photoURL: string | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vehicleId: string | null;
  vehicleKind?: string | null;
  vehiclePaintId?: string | null;
  vehicleName?: string | null;
  lastSeen: number;
  isHost: boolean;
  skin?: PlayerSkinConfig;
}

export interface SyncedVehicleState {
  vehicleId: string;
  vehicleKind?: string | null;
  vehiclePaintId?: string | null;
  vehicleName?: string | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  driverUid: string | null;
  driverName: string | null;
  cargo?: string | null;
  cargoFill?: number;
  combineTankFill?: number;
  combineHeaderActive?: boolean;
  combineAugerOpen?: boolean;
  attachedImplementId?: string | null;
  attachedImplementCargo?: string | null;
  attachedImplementCargoFill?: number;
  attachedImplementDumped?: boolean;
  attachedImplementDropped?: boolean;
  updatedAt: number;
}

export type ChatMessageKind = 'text' | 'emoji' | 'system';

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderPhoto: string | null;
  text: string;
  emoji: string | null;
  kind: ChatMessageKind;
  createdAt: number;
}

export interface RoomInfo {
  code: string;
  hostUid: string;
  timeOfDay: TimeOfDayId;
  createdAt: number;
  isMock: boolean;
}

export interface SyncedNpcActor {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
}

export interface NpcWorldState {
  hostUid: string;
  traffic: SyncedNpcActor[];
  workers: SyncedNpcActor[];
  updatedAt: number;
}

export interface SavedRoomEntry {
  code: string;
  hostUid: string;
  isHost: boolean;
  lastJoinedAt: number;
}

export interface MultiplayerSnapshot {
  configured: boolean;
  mode: 'firebase' | 'mock';
  user: MultiplayerUser | null;
  localSkin: PlayerSkinConfig;
  room: RoomInfo | null;
  savedRooms: SavedRoomEntry[];
  players: RemotePlayer[];
  vehicles: Record<string, SyncedVehicleState>;
  npcWorld: NpcWorldState | null;
  messages: ChatMessage[];
  connected: boolean;
  busy: boolean;
  error: string | null;
}

const SAVED_ROOMS_STORAGE_KEY = 'molodetska_saved_rooms_v1';

function loadSavedRooms(): SavedRoomEntry[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (r): r is SavedRoomEntry =>
          Boolean(r) &&
          typeof (r as SavedRoomEntry).code === 'string' &&
          (r as SavedRoomEntry).code.length === 6,
      )
      .sort((a, b) => (b.lastJoinedAt ?? 0) - (a.lastJoinedAt ?? 0))
      .slice(0, 100);
  } catch {
    return [];
  }
}

function persistSavedRooms(rooms: SavedRoomEntry[]): void {
  try {
    window.localStorage.setItem(SAVED_ROOMS_STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // Ignore storage errors
  }
}

export interface QuickEmojiOption {
  emoji: string;
  label: string;
}

export const QUICK_EMOJIS: readonly QuickEmojiOption[] = [
  { emoji: '👍', label: 'Клас!' },
  { emoji: '😂', label: 'Ха-ха!' },
  { emoji: '🚜', label: 'Поїхали!' },
  { emoji: '🔥', label: 'Вогонь!' },
  { emoji: '👋', label: 'Привіт!' },
  { emoji: '❤️', label: 'Дякую!' },
];

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const HEARTBEAT_INTERVAL_MS = 10_000;
const PLAYER_STALE_MS = 45_000;
const ROOM_OP_TIMEOUT_MS = 18_000;

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function toMultiplayerUser(user: User): MultiplayerUser {
  return {
    uid: user.uid,
    displayName: user.displayName || 'Фермер',
    photoURL: user.photoURL,
    email: user.email,
    isMock: false,
  };
}

function createMockUser(): MultiplayerUser {
  const suffix = Math.floor(100 + Math.random() * 900);
  return {
    uid: `mock_${suffix}`,
    displayName: `Фермер #${suffix}`,
    photoURL: null,
    email: null,
    isMock: true,
  };
}

function isLikelyMobileWebView(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent;
  return /wv|WebView|FBAN|FBAV|Instagram|Line|Twitter/i.test(ua);
}

const GOOGLE_WEB_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined)?.trim() ||
  '373246201147-cbrq7ab9ee0tned8tnio7bkq668t3dcr.apps.googleusercontent.com';

interface NativeAndroidBridge {
  requestGoogleIdToken?: (webClientId: string) => void;
}

function requestNativeAndroidGoogleToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const win = window as unknown as {
      MolodetskaNative?: NativeAndroidBridge;
      __onAndroidGoogleIdToken?: (token: string | null, err: string | null) => void;
    };
    const bridge = win.MolodetskaNative;
    if (!bridge?.requestGoogleIdToken) {
      reject(new Error('Native Android Google bridge unavailable'));
      return;
    }
    const timer = window.setTimeout(() => {
      win.__onAndroidGoogleIdToken = undefined;
      reject(new Error('Час очікування Google-входу вичерпано. Спробуйте швидкий вхід за імʼям.'));
    }, 45_000);

    win.__onAndroidGoogleIdToken = (token, err) => {
      window.clearTimeout(timer);
      win.__onAndroidGoogleIdToken = undefined;
      if (token && token.trim()) {
        resolve(token.trim());
      } else {
        reject(new Error(err || 'Вхід через Google скасовано'));
      }
    };
    bridge.requestGoogleIdToken(GOOGLE_WEB_CLIENT_ID);
  });
}

function errorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Вхід через Google скасовано.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Браузер заблокував вікно входу. Дозвольте спливаючі вікна або увійдіть за імʼям.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Цей домен не дозволено в Firebase Auth. Увійдіть швидко за імʼям.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Немає зʼєднання з мережею. Перевірте інтернет.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Цей спосіб входу вимкнено у Firebase Console.';
  }
  if (code === 'permission-denied') {
    return 'Немає доступу до бази даних кімнат. Перевірте правила безпеки Firestore.';
  }
  if (code === 'unavailable') {
    return 'Сервер бази даних тимчасово недоступний. Перевірте підключення до інтернету.';
  }
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

type SnapshotListener = (snapshot: MultiplayerSnapshot) => void;

export class MultiplayerClient {
  private snapshot: MultiplayerSnapshot;
  private listeners = new Set<SnapshotListener>();
  private unsubAuth: Unsubscribe | null = null;
  private unsubRoom: Unsubscribe | null = null;
  private unsubPlayers: Unsubscribe | null = null;
  private unsubVehicles: Unsubscribe | null = null;
  private unsubNpcs: Unsubscribe | null = null;
  private unsubMessages: Unsubscribe | null = null;
  private unsubUserRooms: Unsubscribe | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private pendingNickname: string | null = null;
  private mockMsgCounter = 1;

  constructor() {
    const configured = isFirebaseConfigured();
    this.snapshot = {
      configured,
      mode: configured ? 'firebase' : 'mock',
      user: null,
      localSkin: loadSavedPlayerSkin(),
      room: null,
      savedRooms: loadSavedRooms(),
      players: [],
      vehicles: {},
      npcWorld: null,
      messages: [],
      connected: false,
      busy: false,
      error: null,
    };

    const auth = getFirebaseAuth();
    if (auth) {
      void getRedirectResult(auth).catch(() => undefined);
      this.unsubAuth = onAuthStateChanged(auth, (user) => {
        if (!user) {
          this.detachUserRoomsListener();
          this.updateSnapshot({ user: null, error: null });
          return;
        }
        const mpUser = toMultiplayerUser(user);
        if (this.pendingNickname && (!user.displayName || user.displayName === 'Фермер')) {
          mpUser.displayName = this.pendingNickname;
        }
        this.updateSnapshot({ user: mpUser, error: null });
        this.attachUserRoomsListener(mpUser.uid);
      });
    }
  }

  public getSnapshot(): MultiplayerSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public clearError(): void {
    if (this.snapshot.error !== null) {
      this.updateSnapshot({ error: null });
    }
  }

  public async setLocalSkin(skin: PlayerSkinConfig): Promise<void> {
    const normalized = normalizePlayerSkin(skin);
    savePlayerSkin(normalized);
    this.updateSnapshot({
      localSkin: normalized,
      players: this.snapshot.user
        ? this.snapshot.players.map((p) =>
            p.uid === this.snapshot.user?.uid ? { ...p, skin: normalized } : p,
          )
        : this.snapshot.players,
    });

    const { room, user } = this.snapshot;
    if (!room || !user) {
      return;
    }
    const db = getRealtimeDb();
    if (!db || room.isMock || user.isMock) {
      return;
    }
    try {
      await update(ref(db, `rooms/${room.code}/players/${user.uid}`), {
        skin: normalized,
      });
    } catch {
      // Ignore transient sync errors
    }
  }

  public async signInWithGoogle(): Promise<MultiplayerUser | null> {
    this.updateSnapshot({ busy: true, error: null });
    const auth = getFirebaseAuth();
    if (!auth) {
      const mockUser = createMockUser();
      this.updateSnapshot({ user: mockUser, busy: false, mode: 'mock' });
      return mockUser;
    }

    // Inside the native Kotlin Android APK, use Android Credential Manager Google Sign-In
    // so Google never blocks with WebView 403 disallowed_useragent!
    const hasNativeGoogle =
      typeof window !== 'undefined' &&
      Boolean(
        (window as unknown as { MolodetskaNative?: NativeAndroidBridge }).MolodetskaNative
          ?.requestGoogleIdToken,
      );
    if (hasNativeGoogle) {
      try {
        const idToken = await requestNativeAndroidGoogleToken();
        const credential = GoogleAuthProvider.credential(idToken);
        const result = await signInWithCredential(auth, credential);
        const mpUser = toMultiplayerUser(result.user);
        this.updateSnapshot({ user: mpUser, busy: false });
        return mpUser;
      } catch (nativeErr) {
        this.updateSnapshot({ busy: false, error: errorMessage(nativeErr) });
        return null;
      }
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      if (isLikelyMobileWebView()) {
        await signInWithRedirect(auth, provider);
        this.updateSnapshot({ busy: false });
        return null;
      }
      const result = await signInWithPopup(auth, provider);
      const mpUser = toMultiplayerUser(result.user);
      this.updateSnapshot({ user: mpUser, busy: false });
      return mpUser;
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, provider);
          this.updateSnapshot({ busy: false });
          return null;
        } catch (redirectErr) {
          this.updateSnapshot({ busy: false, error: errorMessage(redirectErr) });
          return null;
        }
      }
      this.updateSnapshot({ busy: false, error: errorMessage(err) });
      return null;
    }
  }

  /**
   * 1-tap online login with a custom farmer nickname using Firebase Anonymous Auth.
   * Works reliably on every Android phone & browser even without Google Play Services.
   */
  public async signInWithNickname(rawName: string): Promise<MultiplayerUser | null> {
    const cleanName = rawName.trim().slice(0, 32) || `Фермер #${Math.floor(100 + Math.random() * 900)}`;
    this.updateSnapshot({ busy: true, error: null });
    const auth = getFirebaseAuth();
    if (!auth) {
      const mockUser: MultiplayerUser = {
        uid: `mock_${Date.now().toString(36)}`,
        displayName: cleanName,
        photoURL: null,
        email: null,
        isMock: true,
      };
      this.updateSnapshot({ user: mockUser, busy: false, mode: 'mock' });
      return mockUser;
    }
    this.pendingNickname = cleanName;
    try {
      const targetUser = auth.currentUser
        ? auth.currentUser
        : (await withTimeout(signInAnonymously(auth), 10_000, 'Сервер авторизації не відповідає.'))
            .user;
      await withTimeout(
        updateProfile(targetUser, { displayName: cleanName }),
        8_000,
        'Не вдалося зберегти імʼя профілю.',
      ).catch(() => undefined);
      const mpUser: MultiplayerUser = {
        uid: targetUser.uid,
        displayName: cleanName,
        photoURL: targetUser.photoURL ?? null,
        email: targetUser.email ?? null,
        isMock: false,
      };
      this.updateSnapshot({ user: mpUser, busy: false, error: null });
      return mpUser;
    } catch (err) {
      this.pendingNickname = null;
      this.updateSnapshot({ busy: false, error: errorMessage(err) });
      return null;
    }
  }

  public async signOut(): Promise<void> {
    this.pendingNickname = null;
    void this.leaveRoom();
    this.updateSnapshot({ user: null, busy: false, error: null });
    const auth = getFirebaseAuth();
    if (auth) {
      try {
        await firebaseSignOut(auth);
      } catch (err) {
        this.updateSnapshot({ error: errorMessage(err) });
      }
    }
  }

  public async createNewRoom(initialTimeOfDay: TimeOfDayId = 'day'): Promise<RoomInfo | null> {
    await this.leaveRoom();
    return this.createRoom(initialTimeOfDay);
  }

  public async createRoom(initialTimeOfDay: TimeOfDayId = 'day'): Promise<RoomInfo | null> {
    if (this.snapshot.room) {
      await this.leaveRoom();
    }
    let user = this.snapshot.user;
    if (!user) {
      user = await this.signInWithGoogle();
      if (!user) {
        return null;
      }
    }

    this.updateSnapshot({ busy: true, error: null });
    const code = generateRoomCode();
    const now = Date.now();
    const db = getRealtimeDb();

    if (!db || user.isMock) {
      const mockRoom: RoomInfo = {
        code,
        hostUid: user.uid,
        timeOfDay: initialTimeOfDay,
        createdAt: now,
        isMock: true,
      };
      const selfPlayer: RemotePlayer = {
        uid: user.uid,
        name: user.displayName,
        photoURL: user.photoURL,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        vehicleId: null,
        lastSeen: now,
        isHost: true,
      };
      this.updateSnapshot({
        mode: 'mock',
        room: mockRoom,
        players: [selfPlayer],
        vehicles: {},
        messages: [
          this.createLocalMessage('system', `Кімнату ${code} створено (офлайн-режим).`, null),
        ],
        connected: true,
        busy: false,
      });
      return mockRoom;
    }

    try {
      const roomRef = ref(db, `rooms/${code}`);
      const roomData: RoomInfo = {
        code,
        hostUid: user.uid,
        timeOfDay: initialTimeOfDay,
        createdAt: now,
        isMock: false,
      };
      await withTimeout(
        set(roomRef, roomData),
        ROOM_OP_TIMEOUT_MS,
        'Сервер не відповідає. Перевірте інтернет і спробуйте ще раз.',
      );
      await withTimeout(
        this.registerPlayerInRoom(code, user, true),
        ROOM_OP_TIMEOUT_MS,
        'Не вдалося зареєструвати гравця у кімнаті.',
      );
      this.attachRoomListeners(code);
      this.recordSavedRoom(roomData, true);
      void this.pushSystemMessage(code, `${user.displayName} створив(ла) кімнату ${code}.`);
      this.updateSnapshot({ room: roomData, connected: true, busy: false, error: null });
      return roomData;
    } catch (err) {
      this.updateSnapshot({ busy: false, error: errorMessage(err) });
      return null;
    }
  }

  public async joinRoom(rawCode: string): Promise<RoomInfo | null> {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 6) {
      this.updateSnapshot({ error: 'Введіть коректний 6-символьний код кімнати.' });
      return null;
    }

    let user = this.snapshot.user;
    if (!user) {
      user = await this.signInWithGoogle();
      if (!user) {
        return null;
      }
    }

    this.updateSnapshot({ busy: true, error: null });
    const db = getRealtimeDb();
    const now = Date.now();

    if (!db || user.isMock) {
      const mockRoom: RoomInfo = {
        code,
        hostUid: user.uid,
        timeOfDay: this.snapshot.room?.timeOfDay ?? 'day',
        createdAt: now,
        isMock: true,
      };
      const selfPlayer: RemotePlayer = {
        uid: user.uid,
        name: user.displayName,
        photoURL: user.photoURL,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        vehicleId: null,
        lastSeen: now,
        isHost: false,
      };
      this.updateSnapshot({
        mode: 'mock',
        room: mockRoom,
        players: [selfPlayer],
        vehicles: {},
        messages: [
          this.createLocalMessage('system', `Ви приєдналися до кімнати ${code} (офлайн-режим).`, null),
        ],
        connected: true,
        busy: false,
      });
      return mockRoom;
    }

    try {
      const roomRef = ref(db, `rooms/${code}`);
      const snap = await withTimeout(
        get(roomRef),
        ROOM_OP_TIMEOUT_MS,
        'Сервер не відповідає. Перевірте інтернет і спробуйте ще раз.',
      );
      if (!snap.exists()) {
        this.updateSnapshot({ busy: false, error: `Кімнату ${code} не знайдено.` });
        return null;
      }
      const data = snap.val() as Partial<RoomInfo>;
      const roomInfo: RoomInfo = {
        code,
        hostUid: data.hostUid ?? user.uid,
        timeOfDay: data.timeOfDay ?? 'day',
        createdAt: data.createdAt ?? now,
        isMock: false,
      };
      await withTimeout(
        this.registerPlayerInRoom(code, user, roomInfo.hostUid === user.uid),
        ROOM_OP_TIMEOUT_MS,
        'Не вдалося зареєструвати гравця у кімнаті.',
      );
      this.attachRoomListeners(code);
      this.recordSavedRoom(roomInfo, roomInfo.hostUid === user.uid);
      void this.pushSystemMessage(code, `${user.displayName} приєднався(лася) до кімнати.`);
      this.updateSnapshot({ room: roomInfo, connected: true, busy: false, error: null });
      return roomInfo;
    } catch (err) {
      this.updateSnapshot({ busy: false, error: errorMessage(err) });
      return null;
    }
  }

  public async deleteSavedRoom(rawCode: string): Promise<void> {
    const code = normalizeRoomCode(rawCode);
    const entry = this.snapshot.savedRooms.find((r) => r.code === code);
    const next = this.snapshot.savedRooms.filter((r) => r.code !== code);
    persistSavedRooms(next);
    this.updateSnapshot({ savedRooms: next });

    if (this.snapshot.room?.code === code) {
      await this.leaveRoom();
    }

    const db = getRealtimeDb();
    if (db && this.snapshot.user && !this.snapshot.user.isMock) {
      void remove(ref(db, `users/${this.snapshot.user.uid}/rooms/${code}`)).catch(() => undefined);
      if (entry?.isHost) {
        void remove(ref(db, `rooms/${code}`)).catch(() => undefined);
      }
    }
  }

  private recordSavedRoom(room: RoomInfo, isHost: boolean): void {
    const entry: SavedRoomEntry = {
      code: room.code,
      hostUid: room.hostUid,
      isHost,
      lastJoinedAt: Date.now(),
    };
    const next = [entry, ...this.snapshot.savedRooms.filter((r) => r.code !== room.code)].slice(
      0,
      100,
    );
    persistSavedRooms(next);
    this.updateSnapshot({ savedRooms: next });

    const db = getRealtimeDb();
    const user = this.snapshot.user;
    if (db && user && !user.isMock) {
      void set(ref(db, `users/${user.uid}/rooms/${room.code}`), entry).catch(() => undefined);
    }
  }

  private attachUserRoomsListener(uid: string): void {
    this.detachUserRoomsListener();
    const db = getRealtimeDb();
    if (!db) return;
    this.unsubUserRooms = onValue(ref(db, `users/${uid}/rooms`), (snap) => {
      const merged = new Map<string, SavedRoomEntry>();
      for (const localEntry of this.snapshot.savedRooms) {
        merged.set(localEntry.code, localEntry);
      }
      const raw = snap.val() as Record<string, Partial<SavedRoomEntry>> | null;
      const cloudCodes = new Set<string>();
      if (raw) {
        for (const [code, data] of Object.entries(raw)) {
          if (!code || code.length !== 6 || !data) continue;
          cloudCodes.add(code);
          const cloudEntry: SavedRoomEntry = {
            code,
            hostUid: data.hostUid ?? uid,
            isHost: Boolean(data.isHost),
            lastJoinedAt: typeof data.lastJoinedAt === 'number' ? data.lastJoinedAt : Date.now(),
          };
          const existing = merged.get(code);
          if (!existing || cloudEntry.lastJoinedAt >= existing.lastJoinedAt) {
            merged.set(code, cloudEntry);
          }
        }
      }
      // Push any local-only rooms up to the user's cloud account history so all rooms follow the account
      for (const entry of merged.values()) {
        if (!cloudCodes.has(entry.code)) {
          void set(ref(db, `users/${uid}/rooms/${entry.code}`), entry).catch(() => undefined);
        }
      }
      const next = Array.from(merged.values())
        .sort((a, b) => (b.lastJoinedAt ?? 0) - (a.lastJoinedAt ?? 0))
        .slice(0, 100);
      persistSavedRooms(next);
      this.updateSnapshot({ savedRooms: next });
    });
  }

  private detachUserRoomsListener(): void {
    this.unsubUserRooms?.();
    this.unsubUserRooms = null;
  }

  public async leaveRoom(): Promise<void> {
    const { room, user } = this.snapshot;
    this.detachRoomListeners();
    this.updateSnapshot({
      room: null,
      players: [],
      vehicles: {},
      npcWorld: null,
      messages: [],
      connected: false,
      busy: false,
      error: null,
    });

    const db = getRealtimeDb();
    if (db && room && user && !room.isMock && !user.isMock) {
      void remove(ref(db, `rooms/${room.code}/players/${user.uid}`)).catch(() => undefined);
      void this.pushSystemMessage(room.code, `${user.displayName} покинув(ла) кімнату.`);
    }
  }

  public async syncTimeOfDay(timeOfDay: TimeOfDayId): Promise<void> {
    const { room } = this.snapshot;
    if (!room) {
      return;
    }
    this.updateSnapshot({ room: { ...room, timeOfDay } });

    const db = getRealtimeDb();
    if (!db || room.isMock) {
      return;
    }
    try {
      await set(ref(db, `rooms/${room.code}/timeOfDay`), timeOfDay);
    } catch (err) {
      this.updateSnapshot({ error: errorMessage(err) });
    }
  }

  /**
   * Attempts to acquire an exclusive driver lock on a vehicle inside the current room.
   * Returns true if acquired (or already owned by current user), false if another player drives it.
   */
  public async tryAcquireVehicleLock(vehicleId: string): Promise<boolean> {
    const { room, user, vehicles } = this.snapshot;
    if (!room || !user) {
      return true;
    }

    const db = getRealtimeDb();
    const now = Date.now();
    if (!db || room.isMock || user.isMock) {
      const existing = vehicles[vehicleId];
      if (existing && existing.driverUid && existing.driverUid !== user.uid) {
        return false;
      }
      const nextVehicles: Record<string, SyncedVehicleState> = {
        ...vehicles,
        [vehicleId]: {
          vehicleId,
          x: existing?.x ?? 0,
          y: existing?.y ?? 0,
          z: existing?.z ?? 0,
          yaw: existing?.yaw ?? 0,
          speed: existing?.speed ?? 0,
          driverUid: user.uid,
          driverName: user.displayName,
          updatedAt: now,
        },
      };
      this.updateSnapshot({ vehicles: nextVehicles });
      return true;
    }

    const vehicleRef = ref(db, `rooms/${room.code}/vehicles/${vehicleId}`);
    try {
      const result = await runTransaction(vehicleRef, (current: Partial<SyncedVehicleState> | null) => {
        if (current && current.driverUid && current.driverUid !== user.uid) {
          return undefined;
        }
        return {
          vehicleId,
          x: current?.x ?? 0,
          y: current?.y ?? 0,
          z: current?.z ?? 0,
          yaw: current?.yaw ?? 0,
          speed: current?.speed ?? 0,
          driverUid: user.uid,
          driverName: user.displayName,
          updatedAt: now,
        } satisfies SyncedVehicleState;
      });
      return result.committed;
    } catch (err) {
      this.updateSnapshot({ error: errorMessage(err) });
      return false;
    }
  }

  public async releaseVehicleLock(vehicleId: string): Promise<void> {
    const { room, user, vehicles } = this.snapshot;
    if (!room || !user) {
      return;
    }

    const existing = vehicles[vehicleId];
    const db = getRealtimeDb();
    if (!db || room.isMock || user.isMock) {
      if (existing && (!existing.driverUid || existing.driverUid === user.uid)) {
        this.updateSnapshot({
          vehicles: {
            ...vehicles,
            [vehicleId]: {
              ...existing,
              driverUid: null,
              driverName: null,
              updatedAt: Date.now(),
            },
          },
        });
      }
      return;
    }

    const vehicleRef = ref(db, `rooms/${room.code}/vehicles/${vehicleId}`);
    try {
      await runTransaction(vehicleRef, (current: Partial<SyncedVehicleState> | null) => {
        if (!current) return current;
        if (current.driverUid === user.uid) {
          return {
            ...current,
            driverUid: null,
            driverName: null,
            speed: 0,
            updatedAt: Date.now(),
          };
        }
        return current;
      });
    } catch {
      // Ignore transient release errors
    }
  }

  public async updatePlayerState(state: {
    x: number;
    y?: number;
    z: number;
    yaw?: number;
    vehicleId: string | null;
    vehicleKind?: string | null;
    vehiclePaintId?: string | null;
    vehicleName?: string | null;
  }): Promise<void> {
    const { room, user } = this.snapshot;
    if (!room || !user) {
      return;
    }

    const now = Date.now();
    const db = getRealtimeDb();
    if (!db || room.isMock || user.isMock) {
      const players = this.snapshot.players.map((p) =>
        p.uid === user.uid
          ? {
              ...p,
              x: state.x,
              y: state.y ?? p.y,
              z: state.z,
              yaw: state.yaw ?? p.yaw,
              vehicleId: state.vehicleId,
              vehicleKind: state.vehicleKind ?? null,
              vehiclePaintId: state.vehiclePaintId ?? null,
              vehicleName: state.vehicleName ?? null,
              lastSeen: now,
            }
          : p,
      );
      this.updateSnapshot({ players });
      return;
    }

    try {
      await update(ref(db, `rooms/${room.code}/players/${user.uid}`), {
        uid: user.uid,
        name: user.displayName,
        photoURL: user.photoURL,
        x: state.x,
        y: state.y ?? 0,
        z: state.z,
        yaw: state.yaw ?? 0,
        vehicleId: state.vehicleId,
        vehicleKind: state.vehicleKind ?? null,
        vehiclePaintId: state.vehiclePaintId ?? null,
        vehicleName: state.vehicleName ?? null,
        lastSeen: now,
        isHost: room.hostUid === user.uid,
        skin: this.snapshot.localSkin,
      } satisfies RemotePlayer);
    } catch {
      // Throttle/ignore silent sync failures
    }
  }

  public async updateVehicleState(state: {
    vehicleId: string;
    vehicleKind?: string | null;
    vehiclePaintId?: string | null;
    vehicleName?: string | null;
    x: number;
    y?: number;
    z: number;
    yaw: number;
    speed: number;
    cargo?: string | null;
    cargoFill?: number;
    combineTankFill?: number;
    combineHeaderActive?: boolean;
    combineAugerOpen?: boolean;
    attachedImplementId?: string | null;
    attachedImplementCargo?: string | null;
    attachedImplementCargoFill?: number;
    attachedImplementDumped?: boolean;
    attachedImplementDropped?: boolean;
  }): Promise<void> {
    const { room, user, vehicles } = this.snapshot;
    if (!room || !user) {
      return;
    }

    const now = Date.now();
    const payload: SyncedVehicleState = {
      vehicleId: state.vehicleId,
      vehicleKind: state.vehicleKind ?? null,
      vehiclePaintId: state.vehiclePaintId ?? null,
      vehicleName: state.vehicleName ?? null,
      x: state.x,
      y: state.y ?? 0,
      z: state.z,
      yaw: state.yaw,
      speed: state.speed,
      driverUid: user.uid,
      driverName: user.displayName,
      cargo: state.cargo ?? null,
      cargoFill: state.cargoFill ?? 0,
      ...(typeof state.combineTankFill === 'number'
        ? { combineTankFill: state.combineTankFill }
        : {}),
      ...(typeof state.combineHeaderActive === 'boolean'
        ? { combineHeaderActive: state.combineHeaderActive }
        : {}),
      ...(typeof state.combineAugerOpen === 'boolean'
        ? { combineAugerOpen: state.combineAugerOpen }
        : {}),
      attachedImplementId: state.attachedImplementId ?? null,
      attachedImplementCargo: state.attachedImplementCargo ?? null,
      attachedImplementCargoFill: state.attachedImplementCargoFill ?? 0,
      ...(typeof state.attachedImplementDumped === 'boolean'
        ? { attachedImplementDumped: state.attachedImplementDumped }
        : {}),
      ...(typeof state.attachedImplementDropped === 'boolean'
        ? { attachedImplementDropped: state.attachedImplementDropped }
        : {}),
      updatedAt: now,
    };

    const db = getRealtimeDb();
    if (!db || room.isMock || user.isMock) {
      this.updateSnapshot({
        vehicles: { ...vehicles, [state.vehicleId]: payload },
      });
      return;
    }

    try {
      await update(ref(db, `rooms/${room.code}/vehicles/${state.vehicleId}`), payload);
    } catch {
      // Ignore transient sync errors
    }
  }

  public async updateNpcWorldState(
    traffic: SyncedNpcActor[],
    workers: SyncedNpcActor[],
  ): Promise<void> {
    const { room, user } = this.snapshot;
    if (!room || !user || room.hostUid !== user.uid) {
      return;
    }
    const db = getRealtimeDb();
    if (!db || room.isMock || user.isMock) {
      return;
    }
    try {
      await set(ref(db, `rooms/${room.code}/world/npcs`), {
        hostUid: user.uid,
        traffic: traffic.slice(0, 80),
        workers: workers.slice(0, 40),
        updatedAt: Date.now(),
      } satisfies NpcWorldState);
    } catch {
      // Ignore transient sync errors
    }
  }

  public async sendChatMessage(rawText: string): Promise<void> {
    const text = rawText.trim().slice(0, 280);
    if (!text) {
      return;
    }
    await this.sendMessageInternal('text', text, null);
  }

  public async sendEmojiReaction(emoji: string, label?: string): Promise<void> {
    const text = label?.trim() || emoji;
    await this.sendMessageInternal('emoji', text, emoji);
  }

  public dispose(): void {
    this.detachRoomListeners();
    if (this.unsubAuth) {
      this.unsubAuth();
      this.unsubAuth = null;
    }
    this.listeners.clear();
  }

  private async sendMessageInternal(
    kind: ChatMessageKind,
    text: string,
    emoji: string | null,
  ): Promise<void> {
    const { room, user } = this.snapshot;
    if (!user) {
      return;
    }

    const db = getRealtimeDb();
    if (!room || !db || room.isMock || user.isMock) {
      const msg = this.createLocalMessage(kind, text, emoji, user);
      this.updateSnapshot({ messages: [...this.snapshot.messages.slice(-79), msg] });
      return;
    }

    try {
      await push(ref(db, `rooms/${room.code}/messages`), {
        senderUid: user.uid,
        senderName: user.displayName,
        senderPhoto: user.photoURL,
        text,
        emoji,
        kind,
        createdAt: Date.now(),
      });
    } catch (err) {
      this.updateSnapshot({ error: errorMessage(err) });
    }
  }

  private createLocalMessage(
    kind: ChatMessageKind,
    text: string,
    emoji: string | null,
    sender?: MultiplayerUser,
  ): ChatMessage {
    const id = `local_${this.mockMsgCounter++}`;
    return {
      id,
      senderUid: sender?.uid ?? 'system',
      senderName: sender?.displayName ?? 'Система',
      senderPhoto: sender?.photoURL ?? null,
      text,
      emoji,
      kind,
      createdAt: Date.now(),
    };
  }

  private async pushSystemMessage(roomCode: string, text: string): Promise<void> {
    const db = getRealtimeDb();
    if (!db) {
      return;
    }
    try {
      await push(ref(db, `rooms/${roomCode}/messages`), {
        senderUid: 'system',
        senderName: 'Система',
        senderPhoto: null,
        text,
        emoji: null,
        kind: 'system',
        createdAt: Date.now(),
      });
    } catch {
      // Non-fatal
    }
  }

  private async registerPlayerInRoom(
    roomCode: string,
    user: MultiplayerUser,
    isHost: boolean,
  ): Promise<void> {
    const db = getRealtimeDb();
    if (!db) {
      return;
    }
    const player: RemotePlayer = {
      uid: user.uid,
      name: user.displayName,
      photoURL: user.photoURL,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      vehicleId: null,
      lastSeen: Date.now(),
      isHost,
      skin: this.snapshot.localSkin,
    };
    const playerRef = ref(db, `rooms/${roomCode}/players/${user.uid}`);
    await set(playerRef, player);
    void onDisconnect(playerRef).remove().catch(() => undefined);
  }

  private attachRoomListeners(roomCode: string): void {
    this.detachRoomListeners();
    const db = getRealtimeDb();
    if (!db) {
      return;
    }

    this.unsubRoom = onValue(ref(db, `rooms/${roomCode}`), (snap) => {
      if (!snap.exists()) {
        return;
      }
      const data = snap.val() as Partial<RoomInfo>;
      const current = this.snapshot.room;
      if (!current) {
        return;
      }
      this.updateSnapshot({
        room: {
          ...current,
          hostUid: data.hostUid ?? current.hostUid,
          timeOfDay: data.timeOfDay ?? current.timeOfDay,
        },
      });
    });

    this.unsubPlayers = onValue(ref(db, `rooms/${roomCode}/players`), (snap) => {
      const now = Date.now();
      const players: RemotePlayer[] = [];
      const raw = snap.val() as Record<string, Partial<RemotePlayer>> | null;
      if (raw) {
        for (const [uid, data] of Object.entries(raw)) {
          if (!data) continue;
          const lastSeen = data.lastSeen ?? now;
          if (now - lastSeen <= PLAYER_STALE_MS || uid === this.snapshot.user?.uid) {
            players.push({
              uid,
              name: data.name ?? 'Фермер',
              photoURL: data.photoURL ?? null,
              x: data.x ?? 0,
              y: data.y ?? 0,
              z: data.z ?? 0,
              yaw: data.yaw ?? 0,
              vehicleId: data.vehicleId ?? null,
              vehicleKind: data.vehicleKind ?? null,
              vehiclePaintId: data.vehiclePaintId ?? null,
              vehicleName: data.vehicleName ?? null,
              lastSeen,
              isHost: Boolean(data.isHost),
              ...(data.skin ? { skin: normalizePlayerSkin(data.skin) } : {}),
            });
          }
        }
      }
      this.updateSnapshot({ players });
    });

    this.unsubVehicles = onValue(ref(db, `rooms/${roomCode}/vehicles`), (snap) => {
      const vehicles: Record<string, SyncedVehicleState> = {};
      const raw = snap.val() as Record<string, Partial<SyncedVehicleState>> | null;
      if (raw) {
        for (const [vid, data] of Object.entries(raw)) {
          if (!data) continue;
          vehicles[vid] = {
            vehicleId: vid,
            vehicleKind: data.vehicleKind ?? null,
            vehiclePaintId: data.vehiclePaintId ?? null,
            vehicleName: data.vehicleName ?? null,
            x: data.x ?? 0,
            y: data.y ?? 0,
            z: data.z ?? 0,
            yaw: data.yaw ?? 0,
            speed: data.speed ?? 0,
            driverUid: data.driverUid ?? null,
            driverName: data.driverName ?? null,
            cargo: data.cargo ?? null,
            ...(typeof data.cargoFill === 'number' ? { cargoFill: data.cargoFill } : {}),
            ...(typeof data.combineTankFill === 'number'
              ? { combineTankFill: data.combineTankFill }
              : {}),
            ...(typeof data.combineHeaderActive === 'boolean'
              ? { combineHeaderActive: data.combineHeaderActive }
              : {}),
            ...(typeof data.combineAugerOpen === 'boolean'
              ? { combineAugerOpen: data.combineAugerOpen }
              : {}),
            attachedImplementId: data.attachedImplementId ?? null,
            attachedImplementCargo: data.attachedImplementCargo ?? null,
            ...(typeof data.attachedImplementCargoFill === 'number'
              ? { attachedImplementCargoFill: data.attachedImplementCargoFill }
              : {}),
            ...(typeof data.attachedImplementDumped === 'boolean'
              ? { attachedImplementDumped: data.attachedImplementDumped }
              : {}),
            ...(typeof data.attachedImplementDropped === 'boolean'
              ? { attachedImplementDropped: data.attachedImplementDropped }
              : {}),
            updatedAt: data.updatedAt ?? Date.now(),
          };
        }
      }
      this.updateSnapshot({ vehicles });
    });

    this.unsubNpcs = onValue(ref(db, `rooms/${roomCode}/world/npcs`), (snap) => {
      if (!snap.exists()) {
        this.updateSnapshot({ npcWorld: null });
        return;
      }
      const data = snap.val() as Partial<NpcWorldState>;
      this.updateSnapshot({
        npcWorld: {
          hostUid: data.hostUid ?? '',
          traffic: Array.isArray(data.traffic) ? data.traffic : [],
          workers: Array.isArray(data.workers) ? data.workers : [],
          updatedAt: data.updatedAt ?? Date.now(),
        },
      });
    });

    const messagesQuery = query(
      ref(db, `rooms/${roomCode}/messages`),
      orderByChild('createdAt'),
      limitToLast(60),
    );
    this.unsubMessages = onValue(messagesQuery, (snap) => {
      const messages: ChatMessage[] = [];
      const raw = snap.val() as Record<string, Partial<ChatMessage>> | null;
      if (raw) {
        for (const [msgId, data] of Object.entries(raw)) {
          if (!data) continue;
          messages.push({
            id: msgId,
            senderUid: data.senderUid ?? 'system',
            senderName: data.senderName ?? 'Фермер',
            senderPhoto: data.senderPhoto ?? null,
            text: data.text ?? '',
            emoji: data.emoji ?? null,
            kind: data.kind ?? 'text',
            createdAt: data.createdAt ?? Date.now(),
          });
        }
        messages.sort((a, b) => a.createdAt - b.createdAt);
      }
      this.updateSnapshot({ messages });
    });

    this.heartbeatTimer = setInterval(() => {
      const { room, user } = this.snapshot;
      if (!room || !user || room.isMock || user.isMock) {
        return;
      }
      void update(ref(db, `rooms/${room.code}/players/${user.uid}`), {
        lastSeen: Date.now(),
      }).catch(() => undefined);
    }, HEARTBEAT_INTERVAL_MS);
  }

  private detachRoomListeners(): void {
    this.unsubRoom?.();
    this.unsubRoom = null;
    this.unsubPlayers?.();
    this.unsubPlayers = null;
    this.unsubVehicles?.();
    this.unsubVehicles = null;
    this.unsubNpcs?.();
    this.unsubNpcs = null;
    this.unsubMessages?.();
    this.unsubMessages = null;
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private updateSnapshot(patch: Partial<MultiplayerSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }
}

export const multiplayerClient = new MultiplayerClient();

export function useMultiplayer(client: MultiplayerClient = multiplayerClient): {
  snapshot: MultiplayerSnapshot;
  client: MultiplayerClient;
} {
  const [snapshot, setSnapshot] = useState<MultiplayerSnapshot>(() => client.getSnapshot());

  useEffect(() => {
    return client.subscribe(setSnapshot);
  }, [client]);

  return { snapshot, client };
}
