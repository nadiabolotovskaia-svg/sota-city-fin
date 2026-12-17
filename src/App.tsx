import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  HelpCircle,
  Hexagon,
  ImagePlus,
  KeyRound,
  LocateFixed,
  LogOut,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_ACCENTS,
  CITY_CONFIG,
  Category,
  ChannelProfile,
  TelegramUser,
} from './config/cityConfig';
import {
  buildInitialProfiles,
  generateSpiralGrid,
  groupOwnerClusters,
} from './utils/hexGrid';
import { CityCanvas, HoveredCellInfo } from './components/CityCanvas';
import {
  BottomSheet,
  ClaimPayload,
  EditProfilePayload,
  resizeImageFile,
} from './components/BottomSheet';
import { validateImageFile } from './utils/moderation';
import {
  LANGUAGE_STORAGE_KEY,
  Language,
  TRANSLATIONS,
} from './i18n/translations';
import {
  computeDaysLeft,
  computeExpiresAt,
  deleteCellsByIds,
  extractSupabaseErrorMessage,
  fetchActiveCells,
  fetchCitySettings,
  isSameOwner,
  markOrderPaid,
  markUserFreeTrialUsed,
  normalizeTelegramUrl,
  syncUserLogin,
  updateCellsByIds,
  updateCitySettings,
  uploadCellImage,
  upsertProfileCells,
} from './lib/supabase';

const STORAGE_KEY = 'sota_city_state_v1';
const MASTER_KEY_HASH_STORAGE_KEY = 'sota_city_master_key_hash_v1';
const MASTER_KEY_CUSTOM_FLAG_KEY = 'sota_city_master_key_custom_v1';
const ADMIN_SESSION_KEY = 'sota_city_admin_session_v1';
const DEFAULT_MASTER_KEY = 'SOTA-ADMIN-2027';

function makeTelegramAvatar(letter: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
    <rect width="80" height="80" rx="40" fill="#2AABEE"/>
    <text x="40" y="50" text-anchor="middle" fill="#FFFFFF" font-family="Manrope, sans-serif" font-weight="700" font-size="32">${letter}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function parseTelegramUserFromSearch(search: string): TelegramUser | null {
  try {
    const params = new URLSearchParams(search);
    const rawId = params.get('tg_id')?.trim();
    if (!rawId) return null;
    const rawUsername = params.get('username')?.trim().replace(/^@+/, '') ?? '';
    const rawName = params.get('name')?.trim() ?? '';
    const username = rawUsername || rawName.replace(/\s+/g, '_') || `id${rawId}`;
    const firstName = rawName || username;
    const letter = (firstName || username || 'T').charAt(0).toUpperCase();
    return {
      id: rawId,
      username,
      firstName,
      avatarUrl: makeTelegramAvatar(letter),
    };
  } catch {
    return null;
  }
}

async function hashMasterKey(raw: string): Promise<string> {
  const normalized = raw.trim().toUpperCase();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const data = new TextEncoder().encode(`sota-city-master-v1:${normalized}`);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback if SubtleCrypto is unavailable
    }
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  const str = `sota-city-master-v1:${normalized}`;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function generateStrongMasterKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `SOTA-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export default function App() {
  const grid = useMemo(
    () => generateSpiralGrid(CITY_CONFIG.TOTAL_CELLS, CITY_CONFIG.HEX_RADIUS),
    []
  );

  const initialProfiles = useMemo(() => buildInitialProfiles(grid), [grid]);

  const [profiles, setProfiles] = useState<ChannelProfile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
          return parsed.profiles;
        }
      }
    } catch {
      // Ignore invalid storage
    }
    return initialProfiles;
  });

  const [unlockedCount, setUnlockedCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.unlockedCount === 'number') {
          return Math.max(CITY_CONFIG.INITIAL_UNLOCKED, Math.min(CITY_CONFIG.TOTAL_CELLS, parsed.unlockedCount));
        }
      }
    } catch {
      // Ignore
    }
    return CITY_CONFIG.INITIAL_UNLOCKED;
  });

  const urlAuthUserRef = useRef<TelegramUser | null>(
    typeof window !== 'undefined' ? parseTelegramUserFromSearch(window.location.search) : null
  );

  const [telegramUser, setTelegramUser] = useState<TelegramUser | null>(() => {
    if (urlAuthUserRef.current) {
      return urlAuthUserRef.current;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.telegramUser && typeof parsed.telegramUser.id === 'string') {
          return parsed.telegramUser;
        }
      }
    } catch {
      // Ignore
    }
    return null;
  });

  const [usedTrialTelegramIds, setUsedTrialTelegramIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.usedTrialTelegramIds)) {
          return parsed.usedTrialTelegramIds;
        }
      }
    } catch {
      // Ignore
    }
    return [];
  });

  const [activeCategory, setActiveCategory] = useState<Category | 'Все'>('Все');
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved === 'en' || saved === 'ru') return saved;
    } catch {
      // Ignore
    }
    return 'ru';
  });
  const t = TRANSLATIONS[lang];
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const [selectedCellId, setSelectedCellId] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [multiSelectedIds, setMultiSelectedIds] = useState<number[]>([]);
  const [adminDeleteMode, setAdminDeleteMode] = useState(false);
  const [selectedForDeletion, setSelectedForDeletion] = useState<number[]>([]);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [masterKeyInput, setMasterKeyInput] = useState('');
  const [masterKeyError, setMasterKeyError] = useState<string | null>(null);
  const [isCustomMasterKey, setIsCustomMasterKey] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MASTER_KEY_CUSTOM_FLAG_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [generatedMasterKey, setGeneratedMasterKey] = useState<string | null>(null);
  const [copiedMasterKey, setCopiedMasterKey] = useState(false);

  const [founderName, setFounderName] = useState('');
  const [founderDesc, setFounderDesc] = useState('');
  const [founderLink, setFounderLink] = useState('');
  const [founderPhoto, setFounderPhoto] = useState('');
  const [moderateCellInput, setModerateCellInput] = useState('');
  const [extendDaysInput, setExtendDaysInput] = useState('30');
  const [founderPhotoUploading, setFounderPhotoUploading] = useState(false);
  const [subscriberInput, setSubscriberInput] = useState(() => String(unlockedCount));

  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [unlockedPopoverOpen, setUnlockedPopoverOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTab, setHelpTab] = useState<'rules' | 'offer' | 'privacy'>('rules');
  const [hidePendingPhotosOnMap, setHidePendingPhotosOnMap] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.hidePendingPhotosOnMap === 'boolean') {
          return parsed.hidePendingPhotosOnMap;
        }
      }
    } catch {
      // Ignore
    }
    return true;
  });
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [refreshingCabinet, setRefreshingCabinet] = useState(false);
  const [renewalRequest, setRenewalRequest] = useState<{
    profile: ChannelProfile;
    nonce: number;
  } | null>(null);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [focusTarget, setFocusTarget] = useState<{ cellId: number; nonce: number } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoveredCellInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dbStatus, setDbStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const founderFileInputRef = useRef<HTMLInputElement | null>(null);
  const logoTapRef = useRef<{ count: number; lastTime: number }>({ count: 0, lastTime: 0 });
  const remoteMasterKeyRef = useRef<string | null>(null);

  // Initialize default Master Key hash in localStorage on first run & hydrate live state from Supabase
  useEffect(() => {
    let active = true;
    try {
      if (!localStorage.getItem(MASTER_KEY_HASH_STORAGE_KEY)) {
        hashMasterKey(DEFAULT_MASTER_KEY).then((h) => {
          if (!active) return;
          try {
            if (!localStorage.getItem(MASTER_KEY_HASH_STORAGE_KEY)) {
              localStorage.setItem(MASTER_KEY_HASH_STORAGE_KEY, h);
            }
          } catch {
            // Ignore storage errors
          }
        });
      }
    } catch {
      // Ignore storage errors
    }

    const redirectedUser = urlAuthUserRef.current;
    if (redirectedUser && typeof window !== 'undefined') {
      urlAuthUserRef.current = null;
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('tg_id');
        url.searchParams.delete('username');
        url.searchParams.delete('name');
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // Ignore history API restrictions
      }
      setToast(t.toasts.loggedInAs(redirectedUser.username));
    }

    const paidOrderId = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('paid_order') : null;
    if (paidOrderId && typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('paid_order');
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // Ignore history API restrictions
      }
      setToast(t.toasts.paymentConfirmed);
    }

    (async () => {
      const [settingsRes, cellsRes] = await Promise.all([
        fetchCitySettings(),
        fetchActiveCells(),
      ]);
      if (!active) return;

      const initialErr = settingsRes.error || cellsRes.error;
      if (initialErr) {
        setDbStatus({
          ok: false,
          message: `DB Error: ${extractSupabaseErrorMessage(initialErr)}`,
        });
      } else {
        setDbStatus({
          ok: true,
          message: 'DB: Supabase OK',
        });
      }

      if (settingsRes.data) {
        if (typeof settingsRes.data.unlocked_count === 'number') {
          const nextUnlocked = Math.max(
            CITY_CONFIG.INITIAL_UNLOCKED,
            Math.min(CITY_CONFIG.TOTAL_CELLS, settingsRes.data.unlocked_count)
          );
          setUnlockedCount(nextUnlocked);
          setSubscriberInput(String(nextUnlocked));
        }
        if (typeof settingsRes.data.hide_unapproved_photos === 'boolean') {
          setHidePendingPhotosOnMap(settingsRes.data.hide_unapproved_photos);
        }
        if (settingsRes.data.admin_master_key) {
          remoteMasterKeyRef.current = settingsRes.data.admin_master_key;
          const defaultHash = await hashMasterKey(DEFAULT_MASTER_KEY);
          if (!active) return;
          const isDefault =
            settingsRes.data.admin_master_key === DEFAULT_MASTER_KEY ||
            settingsRes.data.admin_master_key === defaultHash;
          setIsCustomMasterKey(!isDefault);
        }
      }

      if (!cellsRes.error) {
        const hasFounderInDb = cellsRes.profiles.some((p) => p.isFounder || p.cellIds.includes(0));
        const founderSeed = initialProfiles.find((p) => p.isFounder);
        const merged =
          !hasFounderInDb && founderSeed
            ? [founderSeed, ...cellsRes.profiles]
            : cellsRes.profiles;
        setProfiles(merged);
      }

      const activeUser = redirectedUser ?? telegramUser;
      if (activeUser) {
        const { freeTrialUsed, error: userErr } = await syncUserLogin(activeUser);
        if (!active) return;
        if (userErr) {
          setDbStatus((prev) =>
            prev && !prev.ok ? prev : { ok: false, message: `DB Error: ${userErr}` }
          );
        }
        if (freeTrialUsed === true) {
          setUsedTrialTelegramIds((prev) =>
            prev.includes(activeUser.id) ? prev : [...prev, activeUser.id]
          );
        } else if (freeTrialUsed === false) {
          setUsedTrialTelegramIds((prev) => prev.filter((id) => id !== activeUser.id));
        }
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          profiles,
          unlockedCount,
          telegramUser,
          usedTrialTelegramIds,
          hidePendingPhotosOnMap,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [profiles, unlockedCount, telegramUser, usedTrialTelegramIds, hidePendingPhotosOnMap]);

  // Re-fetch active cells from Supabase automatically whenever Personal Cabinet opens
  useEffect(() => {
    if (!loginModalOpen || !telegramUser) return;
    let active = true;
    setRefreshingCabinet(true);
    (async () => {
      try {
        const [cellsRes, userRes] = await Promise.all([
          fetchActiveCells(),
          syncUserLogin(telegramUser),
        ]);
        if (!active) return;
        if (cellsRes.error) {
          setDbStatus({
            ok: false,
            message: `DB Error: ${extractSupabaseErrorMessage(cellsRes.error)}`,
          });
        } else {
          setDbStatus({ ok: true, message: 'DB: Supabase OK' });
          const hasFounderInDb = cellsRes.profiles.some(
            (p) => p.isFounder || p.cellIds.includes(0)
          );
          const founderSeed = initialProfiles.find((p) => p.isFounder);
          const merged =
            !hasFounderInDb && founderSeed
              ? [founderSeed, ...cellsRes.profiles]
              : cellsRes.profiles;
          setProfiles(merged);
        }
        if (userRes.freeTrialUsed === true) {
          setUsedTrialTelegramIds((prev) =>
            prev.includes(telegramUser.id) ? prev : [...prev, telegramUser.id]
          );
        } else if (userRes.freeTrialUsed === false) {
          setUsedTrialTelegramIds((prev) => prev.filter((id) => id !== telegramUser.id));
        }
      } finally {
        if (active) setRefreshingCabinet(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loginModalOpen, telegramUser, initialProfiles]);

  useEffect(() => {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const toggleLanguage = useCallback(() => {
    setLang((prev) => (prev === 'ru' ? 'en' : 'ru'));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      const id = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(id);
    }
  }, [searchOpen]);

  // Sync subscriber input and Founder #0 draft fields when Admin Panel opens
  useEffect(() => {
    if (!adminOpen) return;
    setSubscriberInput(String(unlockedCount));
    const founder = profiles.find((p) => p.isFounder);
    if (founder) {
      setFounderName(founder.name);
      setFounderDesc(founder.description);
      setFounderLink(founder.telegramUrl || founder.handle);
      setFounderPhoto(founder.avatarUrl);
    }
  }, [adminOpen, profiles, unlockedCount]);

  const handleLogoTap = useCallback(() => {
    const now = Date.now();
    if (now - logoTapRef.current.lastTime > 1500) {
      logoTapRef.current.count = 1;
    } else {
      logoTapRef.current.count += 1;
    }
    logoTapRef.current.lastTime = now;

    if (logoTapRef.current.count >= 5) {
      logoTapRef.current.count = 0;
      logoTapRef.current.lastTime = 0;
      if (adminUnlocked) {
        setAdminOpen((v) => !v);
      } else {
        setMasterKeyInput('');
        setMasterKeyError(null);
        setAdminAuthOpen(true);
      }
    }
  }, [adminUnlocked]);

  const handleVerifyMasterKey = useCallback(async (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setMasterKeyError(t.adminAuth.emptyError);
      return;
    }
    const enteredHash = await hashMasterKey(trimmed);

    let isMatch = false;
    const remoteKey = remoteMasterKeyRef.current?.trim();
    if (remoteKey) {
      isMatch =
        enteredHash === remoteKey ||
        trimmed === remoteKey ||
        trimmed.toUpperCase() === remoteKey.toUpperCase();
    } else {
      let storedHash: string | null = null;
      try {
        storedHash = localStorage.getItem(MASTER_KEY_HASH_STORAGE_KEY);
      } catch {
        // Ignore
      }
      if (!storedHash) {
        storedHash = await hashMasterKey(DEFAULT_MASTER_KEY);
      }
      isMatch = enteredHash === storedHash;
    }

    if (isMatch) {
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
      } catch {
        // Ignore
      }
      setAdminUnlocked(true);
      setAdminAuthOpen(false);
      setAdminOpen(true);
      setMasterKeyInput('');
      setMasterKeyError(null);
    } else {
      setMasterKeyError(t.adminAuth.invalidError);
    }
  }, [t.adminAuth.emptyError, t.adminAuth.invalidError]);

  const handleGenerateNewMasterKey = useCallback(async () => {
    const nextKey = generateStrongMasterKey();
    const nextHash = await hashMasterKey(nextKey);
    const res = await updateCitySettings({ admin_master_key: nextHash });
    if (!res.ok) {
      const errMsg = res.error || 'Не удалось сохранить ключ в Supabase';
      setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
      showToast(`Ошибка Supabase: ${errMsg}`);
      return;
    }
    setDbStatus({ ok: true, message: 'DB: Supabase OK' });
    remoteMasterKeyRef.current = nextHash;
    try {
      localStorage.setItem(MASTER_KEY_HASH_STORAGE_KEY, nextHash);
      localStorage.setItem(MASTER_KEY_CUSTOM_FLAG_KEY, '1');
    } catch {
      // Ignore
    }
    setIsCustomMasterKey(true);
    setGeneratedMasterKey(nextKey);
    setCopiedMasterKey(false);
    showToast(t.toasts.masterKeyGenerated);
  }, [showToast, t.toasts.masterKeyGenerated]);

  const handleCopyGeneratedKey = useCallback(async () => {
    if (!generatedMasterKey) return;
    try {
      await navigator.clipboard.writeText(generatedMasterKey);
    } catch {
      // Ignore clipboard fallback
    }
    setCopiedMasterKey(true);
    showToast(t.toasts.masterKeyCopied);
    setTimeout(() => setCopiedMasterKey(false), 2200);
  }, [generatedMasterKey, showToast, t.toasts.masterKeyCopied]);

  const handleFounderPhotoUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const check = validateImageFile(file, lang);
      if (!check.ok) {
        showToast(check.error);
        return;
      }
      setFounderPhotoUploading(true);
      try {
        const dataUrl = await resizeImageFile(file, 512);
        const uploadedUrl = await uploadCellImage(dataUrl, 'founder_0');
        setFounderPhoto(uploadedUrl);
        showToast(t.toasts.founderPhotoUploaded);
      } catch (err: any) {
        showToast(err?.message || t.toasts.imageUploadFailed);
      } finally {
        setFounderPhotoUploading(false);
      }
    },
    [lang, showToast, t.toasts.founderPhotoUploaded, t.toasts.imageUploadFailed]
  );

  const handleSaveFounder = useCallback(async () => {
    if (!founderName.trim()) {
      showToast(t.toasts.founderNameRequired);
      return;
    }
    const { handle, url } = normalizeTelegramUrl(founderLink || '@sota_city_hq');
    const existingFounder = profiles.find((p) => p.isFounder);
    const updatedFounder: ChannelProfile | null = existingFounder
      ? {
          ...existingFounder,
          name: founderName.trim(),
          description: founderDesc.trim() || existingFounder.description,
          handle,
          telegramUrl: url,
          avatarUrl: founderPhoto || existingFounder.avatarUrl,
          clusterPhotoUrl: founderPhoto || existingFounder.clusterPhotoUrl,
          moderationStatus: 'approved',
        }
      : null;

    if (updatedFounder) {
      const res = await upsertProfileCells(updatedFounder, computeExpiresAt(3650));
      if (!res.ok) {
        const errMsg = res.error || 'Не удалось обновить Штаб #0';
        setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
        showToast(`Ошибка Supabase: ${errMsg}`);
        return;
      }
      setDbStatus({ ok: true, message: 'DB: Supabase OK' });
    }

    setProfiles((prev) =>
      prev.map((p) => (p.isFounder && updatedFounder ? updatedFounder : p))
    );
    showToast(t.toasts.founderUpdated);
  }, [
    founderDesc,
    founderLink,
    founderName,
    founderPhoto,
    profiles,
    showToast,
    t.toasts.founderNameRequired,
    t.toasts.founderUpdated,
  ]);

  const handleClearCellById = useCallback(async () => {
    const parsed = Number.parseInt(moderateCellInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed >= CITY_CONFIG.TOTAL_CELLS) {
      showToast(t.toasts.invalidCellId(CITY_CONFIG.TOTAL_CELLS - 1));
      return;
    }
    if (parsed === 0) {
      showToast(t.toasts.founderCannotDelete);
      return;
    }

    const found = profiles.some((p) => p.cellIds.includes(parsed));
    if (!found) {
      showToast(t.toasts.cellAlreadyFree(parsed));
      return;
    }

    const res = await deleteCellsByIds([parsed]);
    if (!res.ok) {
      const errMsg = res.error || 'Не удалось удалить ячейку в Supabase';
      setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
      showToast(`Ошибка Supabase: ${errMsg}`);
      return;
    }
    setDbStatus({ ok: true, message: 'DB: Supabase OK' });

    setProfiles((prev) =>
      prev
        .map((p) =>
          p.cellIds.includes(parsed)
            ? { ...p, cellIds: p.cellIds.filter((id) => id !== parsed) }
            : p
        )
        .filter((p) => p.cellIds.length > 0)
    );
    if (selectedCellId === parsed) {
      setSheetOpen(false);
      setSelectedCellId(null);
    }
    setModerateCellInput('');
    showToast(t.toasts.cellCleared(parsed));
  }, [moderateCellInput, profiles, selectedCellId, showToast, t.toasts]);

  const handleExtendCellById = useCallback(async () => {
    const parsedId = Number.parseInt(moderateCellInput.trim(), 10);
    if (!Number.isFinite(parsedId) || parsedId < 1 || parsedId >= CITY_CONFIG.TOTAL_CELLS) {
      showToast(t.toasts.cellIdRequiredForExtend(CITY_CONFIG.TOTAL_CELLS - 1));
      return;
    }
    const parsedDays = Number.parseInt(extendDaysInput.trim(), 10);
    const daysToAdd = Number.isFinite(parsedDays) ? Math.max(1, Math.min(365, parsedDays)) : 30;

    const target = profiles.find((p) => !p.isFounder && p.cellIds.includes(parsedId));
    if (!target) {
      showToast(t.toasts.cellNotFoundForExtend(parsedId));
      return;
    }

    const nextDaysLeft = target.daysLeft + daysToAdd;
    const nextExpiresAt = computeExpiresAt(nextDaysLeft);
    const res = await updateCellsByIds(target.cellIds, {
      expires_at: nextExpiresAt,
    });
    if (!res.ok) {
      const errMsg = res.error || 'Не удалось продлить срок в Supabase';
      setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
      showToast(`Ошибка Supabase: ${errMsg}`);
      return;
    }
    setDbStatus({ ok: true, message: 'DB: Supabase OK' });

    setProfiles((prev) =>
      prev.map((p) =>
        p.id === target.id
          ? { ...p, daysLeft: nextDaysLeft, expiresAt: nextExpiresAt }
          : p
      )
    );
    setExtendDaysInput(String(daysToAdd));
    showToast(t.toasts.cellExtended(parsedId, daysToAdd, nextDaysLeft));
  }, [extendDaysInput, moderateCellInput, profiles, showToast, t.toasts]);

  const handleStartAdminDeleteMode = useCallback(() => {
    if (!adminUnlocked) return;
    setAdminOpen(false);
    setSheetOpen(false);
    setSearchOpen(false);
    setCategoryDropdownOpen(false);
    setMultiSelectMode(false);
    setMultiSelectedIds([]);
    setSelectedForDeletion([]);
    setAdminDeleteMode(true);
  }, [adminUnlocked]);

  const handleExitAdminDeleteMode = useCallback(() => {
    setAdminDeleteMode(false);
    setSelectedForDeletion([]);
  }, []);

  const handleDeleteSelectedCells = useCallback(async () => {
    if (selectedForDeletion.length === 0) return;
    const toDelete = new Set(selectedForDeletion);
    const deletedIds = Array.from(toDelete);
    const deletedCount = deletedIds.length;

    const res = await deleteCellsByIds(deletedIds);
    if (!res.ok) {
      const errMsg = res.error || 'Не удалось удалить соты в Supabase';
      setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
      showToast(`Ошибка Supabase: ${errMsg}`);
      return;
    }
    setDbStatus({ ok: true, message: 'DB: Supabase OK' });

    setProfiles((prev) =>
      prev
        .map((p) => {
          if (p.isFounder) return p;
          if (!p.cellIds.some((id) => toDelete.has(id))) return p;
          const remaining = p.cellIds.filter((id) => !toDelete.has(id));
          return {
            ...p,
            cellIds: remaining,
            clusterPhotoUrl: remaining.length > 1 ? p.clusterPhotoUrl : undefined,
            moderationStatus: p.moderationStatus === 'pending' ? 'approved' : p.moderationStatus,
          };
        })
        .filter((p) => p.cellIds.length > 0)
    );

    if (selectedCellId !== null && toDelete.has(selectedCellId)) {
      setSheetOpen(false);
      setSelectedCellId(null);
    }

    setSelectedForDeletion([]);
    showToast(t.toasts.deletedCellsCount(deletedCount));
  }, [selectedCellId, selectedForDeletion, showToast, t.toasts]);

  const pendingModeration = useMemo(
    () => profiles.filter((p) => p.moderationStatus === 'pending'),
    [profiles]
  );

  const handleApplySubscribers = useCallback(async () => {
    const parsed = Number.parseInt(subscriberInput.trim(), 10);
    if (!Number.isFinite(parsed)) {
      setSubscriberInput(String(unlockedCount));
      showToast(t.toasts.subscribersRangeError);
      return;
    }
    const clamped = Math.max(
      CITY_CONFIG.INITIAL_UNLOCKED,
      Math.min(CITY_CONFIG.TOTAL_CELLS, parsed)
    );
    const res = await updateCitySettings({ unlocked_count: clamped });
    if (!res.ok) {
      const errMsg = res.error || 'Не удалось обновить unlocked_count в Supabase';
      setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
      showToast(`Ошибка Supabase: ${errMsg}`);
      return;
    }
    setDbStatus({ ok: true, message: 'DB: Supabase OK' });
    setUnlockedCount(clamped);
    setSubscriberInput(String(clamped));
    showToast(t.toasts.unlockedUpdated(clamped.toLocaleString(locale)));
  }, [locale, showToast, subscriberInput, t.toasts, unlockedCount]);

  const handleIncrementSubscribers = useCallback(
    async (delta: number) => {
      const next = Math.max(
        CITY_CONFIG.INITIAL_UNLOCKED,
        Math.min(CITY_CONFIG.TOTAL_CELLS, unlockedCount + delta)
      );
      const res = await updateCitySettings({ unlocked_count: next });
      if (!res.ok) {
        const errMsg = res.error || 'Не удалось обновить unlocked_count в Supabase';
        setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
        showToast(`Ошибка Supabase: ${errMsg}`);
        return;
      }
      setDbStatus({ ok: true, message: 'DB: Supabase OK' });
      setUnlockedCount(next);
      setSubscriberInput(String(next));
    },
    [showToast, unlockedCount]
  );

  const handleApproveModeration = useCallback(
    async (profileId: string) => {
      const target = profiles.find((p) => p.id === profileId);
      if (target) {
        const res = await updateCellsByIds(target.cellIds, { moderation_status: 'approved' });
        if (!res.ok) {
          const errMsg = res.error || 'Не удалось одобрить карточку в Supabase';
          setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
          showToast(`Ошибка Supabase: ${errMsg}`);
          return;
        }
        setDbStatus({ ok: true, message: 'DB: Supabase OK' });
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profileId ? { ...p, moderationStatus: 'approved' } : p
        )
      );
      showToast(t.toasts.moderationApproved);
    },
    [profiles, showToast, t.toasts.moderationApproved]
  );

  const handleRejectModeration = useCallback(
    async (profileId: string) => {
      const target = profiles.find((p) => p.id === profileId);
      if (target) {
        const res = await deleteCellsByIds(target.cellIds);
        if (!res.ok) {
          const errMsg = res.error || 'Не удалось отклонить карточку в Supabase';
          setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
          showToast(`Ошибка Supabase: ${errMsg}`);
          return;
        }
        setDbStatus({ ok: true, message: 'DB: Supabase OK' });
        if (selectedCellId !== null && target.cellIds.includes(selectedCellId)) {
          setSheetOpen(false);
          setSelectedCellId(null);
        }
      }
      setProfiles((prev) => prev.filter((p) => p.id !== profileId));
      showToast(t.toasts.moderationRejected);
    },
    [profiles, selectedCellId, showToast, t.toasts.moderationRejected]
  );

  const currentUserId = telegramUser ? String(telegramUser.id) : null;
  const hasUsedFreeTrial = Boolean(
    telegramUser && usedTrialTelegramIds.includes(telegramUser.id)
  );

  const myProfiles = useMemo(() => {
    if (!telegramUser) return [];
    return profiles.filter((p) => isSameOwner(p.ownerId, telegramUser.id));
  }, [profiles, telegramUser]);

  const myPrimaryCellId =
    myProfiles.length > 0 && myProfiles[0].cellIds.length > 0
      ? myProfiles[0].cellIds[0]
      : null;

  const myStats = useMemo(() => {
    if (!telegramUser) return { cells: 0, maxDays: 0 };
    let cells = 0;
    let maxDays = 0;
    for (const p of myProfiles) {
      cells += p.cellIds.length;
      const activeDays = p.expiresAt ? computeDaysLeft(p.expiresAt) : p.daysLeft;
      if (activeDays > maxDays) maxDays = activeDays;
    }
    return { cells, maxDays };
  }, [myProfiles, telegramUser]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles.slice(0, 8);
    return profiles
      .filter((p) => {
        const nameMatch = p.name.toLowerCase().includes(q);
        const catMatch = p.category.toLowerCase().includes(q);
        const handleMatch = p.handle.toLowerCase().includes(q);
        return nameMatch || catMatch || handleMatch;
      })
      .slice(0, 14);
  }, [profiles, searchQuery]);

  const jumpToCell = useCallback((cellId: number) => {
    setSearchOpen(false);
    setSearchQuery('');
    setCategoryDropdownOpen(false);
    setLoginModalOpen(false);
    setHelpOpen(false);
    setMultiSelectMode(false);
    setMultiSelectedIds([]);
    setSelectedCellId(cellId);
    setSheetOpen(true);
    setFocusTarget({ cellId, nonce: Date.now() });
  }, []);

  const findOwnedCellOnMap = useCallback((cellId: number) => {
    setSearchOpen(false);
    setSearchQuery('');
    setCategoryDropdownOpen(false);
    setLoginModalOpen(false);
    setHelpOpen(false);
    setMultiSelectMode(false);
    setMultiSelectedIds([]);
    setSheetOpen(false);
    setSelectedCellId(cellId);
    setFocusTarget({ cellId, nonce: Date.now() });
  }, []);

  const handleStartRenewalFromCabinet = useCallback((targetProfile: ChannelProfile) => {
    const primaryCell = targetProfile.cellIds[0] ?? null;
    if (primaryCell === null) return;
    setSearchOpen(false);
    setCategoryDropdownOpen(false);
    setLoginModalOpen(false);
    setHelpOpen(false);
    setMultiSelectMode(false);
    setMultiSelectedIds([]);
    setSelectedCellId(primaryCell);
    setSheetOpen(true);
    setRenewalRequest({ profile: targetProfile, nonce: Date.now() });
  }, []);

  const { cellToProfile, clusters } = useMemo(
    () => groupOwnerClusters(profiles, grid, CITY_CONFIG.HEX_RADIUS),
    [profiles, grid]
  );

  const multiSelectedSet = useMemo(() => new Set(multiSelectedIds), [multiSelectedIds]);
  const selectedForDeletionSet = useMemo(
    () => new Set(selectedForDeletion),
    [selectedForDeletion]
  );

  const handleSelectCell = useCallback(
    (cellId: number) => {
      const occupant = cellToProfile.get(cellId);

      if (adminDeleteMode) {
        if (!occupant) {
          showToast(t.toasts.selectOccupiedForDelete);
          return;
        }
        if (occupant.isFounder || cellId === 0) {
          showToast(t.toasts.founderCannotDelete);
          return;
        }
        setSelectedForDeletion((prev) =>
          prev.includes(cellId) ? prev.filter((id) => id !== cellId) : [...prev, cellId]
        );
        return;
      }

      if (multiSelectMode) {
        if (occupant) {
          showToast(t.toasts.cellAlreadyOccupied);
          return;
        }
        setMultiSelectedIds((prev) =>
          prev.includes(cellId) ? prev.filter((id) => id !== cellId) : [...prev, cellId]
        );
        return;
      }

      if (occupant) {
        const isOwnedByMe = Boolean(
          telegramUser && isSameOwner(occupant.ownerId, telegramUser.id)
        );
        const hasLink = Boolean(
          occupant.telegramUrl &&
          occupant.telegramUrl.trim() &&
          occupant.telegramUrl !== 'https://t.me/sota_channel'
        );
        if (!isOwnedByMe && hasLink) {
          setHoverInfo(null);
          setSheetOpen(false);
          setSelectedCellId(null);
          const targetUrl =
            occupant.telegramUrl && /^https?:\/\//i.test(occupant.telegramUrl)
              ? occupant.telegramUrl
              : normalizeTelegramUrl(occupant.telegramUrl || occupant.handle).url;
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      }

      setSelectedCellId(cellId);
      setSheetOpen(true);
    },
    [adminDeleteMode, cellToProfile, multiSelectMode, showToast, t.toasts, telegramUser]
  );

  const handleClaim = useCallback(
    async (payload: ClaimPayload) => {
      const { handle, url } = normalizeTelegramUrl(payload.handle);
      const isTrial = payload.mode === 'trial';

      if (isTrial && !payload.skipDbSync) {
        const freeStart = CITY_CONFIG.FREE_UNLOCK_START_ID;
        const freeEnd = freeStart + unlockedCount;
        const hasInvalidTrialCell = payload.cellIds.some(
          (id) => id < freeStart || id >= freeEnd
        );
        if (hasInvalidTrialCell) {
          showToast(t.toasts.trialOnlyCyan);
          return;
        }
        if (!telegramUser) {
          setLoginModalOpen(true);
          showToast(t.toasts.loginForTrial);
          return;
        }
        if (usedTrialTelegramIds.includes(telegramUser.id)) {
          showToast(t.toasts.trialAlreadyUsed);
          return;
        }
      }

      const daysLeft = isTrial ? CITY_CONFIG.TRIAL_DAYS : CITY_CONFIG.PAID_DAYS;
      const newProfile: ChannelProfile = {
        id: payload.profileId || `user_${Date.now()}`,
        ownerId: currentUserId || `guest_${Date.now()}`,
        name: payload.name,
        handle,
        telegramUrl: url,
        category: payload.category,
        description: payload.description,
        avatarUrl: payload.photoUrl || '',
        clusterPhotoUrl: payload.cellIds.length > 1 ? payload.photoUrl : undefined,
        daysLeft,
        expiresAt: computeExpiresAt(daysLeft),
        bonusDaysApplied: 0,
        likes: 1,
        likedByMe: true,
        moderationStatus: 'pending',
        cellIds: payload.cellIds,
      };

      if (!payload.skipDbSync) {
        const cellRes = await upsertProfileCells(newProfile, computeExpiresAt(newProfile.daysLeft));
        if (!cellRes.ok) {
          const errMsg = cellRes.error || 'Не удалось сохранить соту в Supabase';
          setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
          showToast(`Ошибка Supabase: ${errMsg}`);
          return;
        }
        if (isTrial && telegramUser) {
          const userRes = await markUserFreeTrialUsed(telegramUser.id);
          if (!userRes.ok) {
            showToast(`Ошибка профиля: ${userRes.error}`);
          }
        }
        if (!isTrial && payload.orderId) {
          void markOrderPaid(payload.orderId);
        }
      }

      setDbStatus({ ok: true, message: 'DB: Supabase OK' });
      setProfiles((prev) => [...prev, newProfile]);
      if (isTrial && telegramUser) {
        setUsedTrialTelegramIds((prev) =>
          prev.includes(telegramUser.id) ? prev : [...prev, telegramUser.id]
        );
      }

      setSheetOpen(false);
      setMultiSelectMode(false);
      setMultiSelectedIds([]);
      setSelectedCellId(payload.cellIds[0] ?? null);

      showToast(
        isTrial
          ? t.toasts.claimedTrial(payload.cellIds[0], CITY_CONFIG.TRIAL_DAYS)
          : payload.cellIds.length > 1
          ? t.toasts.claimedCluster(payload.cellIds.length)
          : t.toasts.claimedSingle(payload.cellIds[0])
      );
    },
    [currentUserId, showToast, t.toasts, telegramUser, unlockedCount, usedTrialTelegramIds]
  );

  const handleRefreshCells = useCallback(async () => {
    const cellsRes = await fetchActiveCells();
    if (cellsRes.error) {
      setDbStatus({
        ok: false,
        message: `DB Error: ${extractSupabaseErrorMessage(cellsRes.error)}`,
      });
      return profiles;
    }
    setDbStatus({ ok: true, message: 'DB: Supabase OK' });
    const hasFounderInDb = cellsRes.profiles.some((p) => p.isFounder || p.cellIds.includes(0));
    const founderSeed = initialProfiles.find((p) => p.isFounder);
    const merged =
      !hasFounderInDb && founderSeed
        ? [founderSeed, ...cellsRes.profiles]
        : cellsRes.profiles;
    setProfiles(merged);
    return merged;
  }, [initialProfiles, profiles]);

  const handleToggleLike = useCallback(
    async (profileId: string) => {
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return;
      const nextLiked = !target.likedByMe;
      const nextLikes = Math.max(0, target.likes + (nextLiked ? 1 : -1));
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profileId ? { ...p, likedByMe: nextLiked, likes: nextLikes } : p
        )
      );
      if (target.cellIds.length > 0) {
        const res = await updateCellsByIds(target.cellIds, { likes: nextLikes });
        if (!res.ok) {
          showToast(`Ошибка Supabase: ${res.error}`);
        }
      }
    },
    [profiles, showToast]
  );

  const handleUpdateProfilePhoto = useCallback(
    async (profileId: string, photoUrl: string) => {
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return;
      const isCluster = target.cellIds.length > 1;
      if (target.cellIds.length > 0) {
        const res = await updateCellsByIds(target.cellIds, {
          avatar_url: photoUrl,
          cluster_photo_url: isCluster ? photoUrl : null,
          moderation_status: 'pending',
        });
        if (!res.ok) {
          showToast(`Ошибка Supabase: ${res.error}`);
          return;
        }
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profileId
            ? {
                ...p,
                avatarUrl: photoUrl,
                clusterPhotoUrl: isCluster ? photoUrl : p.clusterPhotoUrl,
                moderationStatus: 'pending',
              }
            : p
        )
      );
    },
    [profiles, showToast]
  );

  const handleEditProfile = useCallback(
    async (profileId: string, payload: EditProfilePayload) => {
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return;
      const { handle, url } = normalizeTelegramUrl(payload.handle);
      const isCluster = target.cellIds.length > 1;
      if (target.cellIds.length > 0) {
        const res = await updateCellsByIds(target.cellIds, {
          name: payload.name,
          handle,
          telegram_url: url,
          category: payload.category,
          description: payload.description,
          ...(payload.photoUrl !== undefined
            ? {
                avatar_url: payload.photoUrl,
                cluster_photo_url: isCluster ? payload.photoUrl : null,
              }
            : {}),
          moderation_status: 'pending',
        });
        if (!res.ok) {
          showToast(`Ошибка Supabase: ${res.error}`);
          return;
        }
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profileId
            ? {
                ...p,
                name: payload.name,
                handle,
                telegramUrl: url,
                category: payload.category,
                description: payload.description,
                avatarUrl: payload.photoUrl !== undefined ? payload.photoUrl : p.avatarUrl,
                clusterPhotoUrl: isCluster
                  ? payload.photoUrl !== undefined
                    ? payload.photoUrl
                    : p.clusterPhotoUrl
                  : p.clusterPhotoUrl,
                moderationStatus: 'pending',
              }
            : p
        )
      );
      showToast(t.toasts.changesSaved);
    },
    [profiles, showToast, t.toasts.changesSaved]
  );

  const handleSimulateReferral = useCallback(async () => {
    if (!currentUserId) {
      setLoginModalOpen(true);
      showToast(t.toasts.loginFirstReferral);
      return;
    }

    const ownProfiles = profiles.filter((p) => isSameOwner(p.ownerId, telegramUser?.id ?? currentUserId));
    if (ownProfiles.length === 0) {
      showToast(t.toasts.claimFirstReferral);
      return;
    }

    const updatedById = new Map<string, ChannelProfile>();
    let capped = false;
    for (const p of ownProfiles) {
      const currentBonus = p.bonusDaysApplied ?? 0;
      if (currentBonus >= CITY_CONFIG.MAX_REFERRAL_BONUS_DAYS) {
        capped = true;
        continue;
      }
      const delta = Math.min(
        CITY_CONFIG.REFERRAL_BONUS_DAYS,
        CITY_CONFIG.MAX_REFERRAL_BONUS_DAYS - currentBonus
      );
      const nextDays = p.daysLeft + delta;
      updatedById.set(p.id, {
        ...p,
        daysLeft: nextDays,
        expiresAt: computeExpiresAt(nextDays),
        bonusDaysApplied: currentBonus + delta,
      });
    }

    if (updatedById.size > 0) {
      for (const updated of updatedById.values()) {
        const res = await updateCellsByIds(updated.cellIds, {
          expires_at: updated.expiresAt || computeExpiresAt(updated.daysLeft),
          bonus_days_applied: updated.bonusDaysApplied ?? 0,
        });
        if (!res.ok) {
          showToast(`Ошибка Supabase: ${res.error}`);
          return;
        }
      }
      setProfiles((prev) => prev.map((p) => updatedById.get(p.id) ?? p));
      showToast(t.toasts.referralAdded(CITY_CONFIG.REFERRAL_BONUS_DAYS));
    } else if (capped) {
      showToast(t.toasts.referralLimitReached(CITY_CONFIG.MAX_REFERRAL_BONUS_DAYS));
    }
  }, [currentUserId, profiles, showToast, t.toasts, telegramUser]);

  const handleTestLogin = useCallback(() => {
    const user: TelegramUser = {
      id: '104829102',
      username: 'user',
      firstName: lang === 'ru' ? 'Пользователь' : 'User',
      avatarUrl: makeTelegramAvatar('U'),
    };
    setTelegramUser(user);
    setLoginModalOpen(false);
    void syncUserLogin(user).then(({ freeTrialUsed, error }) => {
      if (error) {
        setDbStatus({ ok: false, message: `DB Error: ${error}` });
        showToast(`Ошибка Supabase: ${error}`);
      }
      if (freeTrialUsed === true) {
        setUsedTrialTelegramIds((prev) =>
          prev.includes(user.id) ? prev : [...prev, user.id]
        );
      } else if (freeTrialUsed === false) {
        setUsedTrialTelegramIds((prev) => prev.filter((id) => id !== user.id));
      }
    });
    showToast(t.toasts.loggedInAs(user.username));
  }, [lang, showToast, t.toasts]);

  const botAuthUrl = `https://t.me/${CITY_CONFIG.TELEGRAM_BOT_USERNAME}?start=auth`;

  const handleLogout = useCallback(() => {
    setTelegramUser(null);
    setLoginModalOpen(false);
    showToast(t.toasts.loggedOut);
  }, [showToast, t.toasts.loggedOut]);

  const handleResetDemo = useCallback(() => {
    setProfiles(initialProfiles);
    setUnlockedCount(CITY_CONFIG.INITIAL_UNLOCKED);
    setUsedTrialTelegramIds([]);
    setTelegramUser(null);
    setMultiSelectMode(false);
    setMultiSelectedIds([]);
    setAdminDeleteMode(false);
    setSelectedForDeletion([]);
    setSelectedCellId(null);
    setSheetOpen(false);
    localStorage.removeItem(STORAGE_KEY);
    showToast(t.toasts.resetDone);
  }, [initialProfiles, showToast, t.toasts.resetDone]);

  const selectedProfile =
    selectedCellId !== null ? cellToProfile.get(selectedCellId) ?? null : null;

  const centerUnlockedCount = 1 + CITY_CONFIG.CORE_VIP_MAX_ID;
  const subscriberUnlockedCount = Math.max(
    0,
    Math.min(CITY_CONFIG.TOTAL_CELLS - centerUnlockedCount, unlockedCount)
  );
  const totalUnlockedCells = centerUnlockedCount + subscriberUnlockedCount;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#090B10] text-slate-100 overflow-hidden relative">
      {/* Top Header (~48px single-row on mobile) */}
      <header className="shrink-0 h-12 px-2.5 sm:px-3.5 bg-[#0D1018]/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-1.5 z-30">
        {/* Left: Golden Hexagon + СОТА СИТИ + unlocked cells pill & breakdown popover */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleLogoTap}
            className="flex items-center gap-1.5 shrink-0 text-left select-none focus:outline-none"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 sm:w-5 sm:h-5 shrink-0"
              aria-hidden="true"
            >
              <polygon
                points="12,2 21,7 21,17 12,22 3,17 3,7"
                fill="rgba(251, 191, 36, 0.22)"
                stroke="#FBBF24"
                strokeWidth="2"
              />
            </svg>
            <h1 className="text-[11px] sm:text-sm font-extrabold tracking-wide text-white whitespace-nowrap shrink-0">
              {t.brandName}
            </h1>
          </button>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setUnlockedPopoverOpen((v) => !v);
                setSearchOpen(false);
                setCategoryDropdownOpen(false);
                setAdminOpen(false);
              }}
              aria-expanded={unlockedPopoverOpen}
              aria-label={t.header.unlockedCellsLabel(totalUnlockedCells.toLocaleString(locale))}
              title={t.header.unlockedCellsLabel(totalUnlockedCells.toLocaleString(locale))}
              className={`px-1.5 sm:px-2 py-0.5 rounded-full border font-mono-num text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition-colors ${
                unlockedPopoverOpen
                  ? 'bg-white/15 border-cyan-400/45 text-white'
                  : 'bg-white/[0.06] hover:bg-white/10 border-white/10 text-slate-200'
              }`}
            >
              <Hexagon className="w-3 h-3 text-cyan-400 shrink-0" aria-hidden="true" />
              <span>{totalUnlockedCells.toLocaleString(locale)}</span>
            </button>

            {unlockedPopoverOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setUnlockedPopoverOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="dialog"
                  aria-label={t.header.unlockedCellsLabel(totalUnlockedCells.toLocaleString(locale))}
                  className="absolute left-0 top-full mt-2 z-40 w-[264px] sm:w-[300px] px-3 py-2.5 rounded-xl bg-[#0D1018]/95 backdrop-blur-xl border border-white/15 shadow-2xl text-[11px] sm:text-xs text-slate-200 leading-snug"
                >
                  <div className="flex items-start gap-2">
                    <Hexagon className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <p>
                      {t.header.unlockedCellsBreakdown(
                        totalUnlockedCells.toLocaleString(locale),
                        CITY_CONFIG.TOTAL_CELLS.toLocaleString(locale),
                        centerUnlockedCount.toLocaleString(locale),
                        subscriberUnlockedCount.toLocaleString(locale)
                      )}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right: 🔍 Search, Темы/Категории, Моя сота (sm+), Войти / Profile, RU/EN, ? */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              setUnlockedPopoverOpen(false);
              setCategoryDropdownOpen(false);
              setAdminOpen(false);
            }}
            aria-label={t.header.searchLabel}
            title={t.header.searchLabel}
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              searchOpen
                ? 'bg-amber-500 text-slate-950'
                : 'bg-white/[0.06] hover:bg-white/10 text-slate-200 border border-white/10'
            }`}
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
          </button>

          <div
            className={`min-h-[32px] sm:min-h-[34px] rounded-xl flex items-center shrink-0 transition-colors ${
              activeCategory !== 'Все'
                ? 'bg-amber-500 text-slate-950'
                : categoryDropdownOpen
                ? 'bg-white/15 text-white border border-white/20'
                : 'bg-white/[0.06] hover:bg-white/10 text-slate-200 border border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setCategoryDropdownOpen((v) => !v);
                setUnlockedPopoverOpen(false);
                setSearchOpen(false);
                setAdminOpen(false);
              }}
              aria-label={t.header.categoriesLabel}
              title={t.header.categoriesLabel}
              className="min-h-[32px] sm:min-h-[34px] px-2 sm:px-2.5 flex items-center justify-center gap-1 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Filter className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
              {activeCategory === 'Все' ? (
                <>
                  <span className="hidden min-[390px]:inline sm:hidden">{t.header.topicsShort}</span>
                  <span className="hidden sm:inline">{t.header.categoriesLabel}</span>
                </>
              ) : (
                <span className="max-w-[56px] min-[390px]:max-w-[78px] sm:max-w-none truncate">
                  {t.categories[activeCategory]}
                </span>
              )}
            </button>
            {activeCategory !== 'Все' && (
              <button
                type="button"
                aria-label={t.header.resetCategoryLabel}
                onClick={() => {
                  setActiveCategory('Все');
                  setCategoryDropdownOpen(false);
                }}
                className="mr-1 w-4 h-4 rounded-full bg-slate-950/20 hover:bg-slate-950/35 flex items-center justify-center shrink-0"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          {telegramUser && myPrimaryCellId !== null && (
            <button
              type="button"
              onClick={() => jumpToCell(myPrimaryCellId)}
              className="hidden sm:inline-flex min-h-[34px] px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-300 text-xs font-semibold items-center gap-1 whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{t.header.myCell}</span>
            </button>
          )}

          {telegramUser ? (
            <button
              type="button"
              onClick={() => {
                setUnlockedPopoverOpen(false);
                setCategoryDropdownOpen(false);
                setSearchOpen(false);
                setLoginModalOpen(true);
              }}
              className="relative min-h-[32px] sm:min-h-[34px] pl-1 pr-2 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 flex items-center gap-1 text-[11px] sm:text-xs shrink-0 max-w-[82px] sm:max-w-[165px]"
            >
              {telegramUser.avatarUrl?.trim() ? (
                <img
                  src={telegramUser.avatarUrl}
                  alt={telegramUser.username}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-5 h-5 rounded-full bg-[#2AABEE] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                  {(telegramUser.firstName || telegramUser.username || 'T').charAt(0).toUpperCase()}
                </span>
              )}
              <span className="font-semibold text-slate-100 truncate">@{telegramUser.username}</span>
              {myPrimaryCellId !== null && (
                <span
                  className="sm:hidden w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setUnlockedPopoverOpen(false);
                setCategoryDropdownOpen(false);
                setSearchOpen(false);
                setLoginModalOpen(true);
              }}
              className="min-h-[32px] sm:min-h-[34px] px-2 sm:px-2.5 rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white text-[11px] sm:text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
            >
              <Send className="w-3 h-3 shrink-0" />
              <span>{t.header.login}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.langSwitchTitle}
            title={t.langSwitchTitle}
            className="text-xs font-medium px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/10 border border-white/10 text-slate-200 whitespace-nowrap shrink-0 transition-colors"
          >
            {lang.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={() => {
              setUnlockedPopoverOpen(false);
              setCategoryDropdownOpen(false);
              setSearchOpen(false);
              setHelpTab('rules');
              setHelpOpen(true);
            }}
            aria-label={t.header.rulesLabel}
            title={t.header.rulesLabel}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 text-slate-300 flex items-center justify-center shrink-0"
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </header>

      {/* Quick Search Bar & Results Dropdown */}
      {searchOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setSearchOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute top-12 left-0 right-0 z-40 bg-[#0D1018]/95 backdrop-blur-xl border-b border-white/15 px-3 py-2.5 shadow-2xl space-y-2">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.search.placeholder}
                className="w-full min-h-[40px] pl-9 pr-9 rounded-xl bg-[#161B28] border border-white/15 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.search.clearLabel}
                  className="absolute right-2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label={t.search.closeLabel}
                  className="absolute right-2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-[48dvh] overflow-y-auto space-y-1">
              {searchResults.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center">
                  {t.search.empty}
                </p>
              ) : (
                searchResults.map((item) => {
                  const targetCell = item.cellIds[0] ?? 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => jumpToCell(targetCell)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] flex items-center justify-between gap-2.5 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.avatarUrl?.trim() ? (
                          hidePendingPhotosOnMap && item.moderationStatus === 'pending' ? (
                            <span className="w-8 h-8 rounded-lg bg-[#182032] border border-amber-400/35 shrink-0 flex items-center justify-center text-amber-300">
                              <Clock className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <img
                              src={item.avatarUrl}
                              alt={item.name}
                              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-white/10"
                            />
                          )
                        ) : (
                          <span
                            className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold text-slate-950"
                            style={{ backgroundColor: CATEGORY_ACCENTS[item.category] }}
                          >
                            {item.name.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {item.handle} · {t.categories[item.category]}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.06] font-mono-num text-[10px] text-amber-300 shrink-0">
                        #{targetCell}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Category Dropdown Grid Popover */}
      {categoryDropdownOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setCategoryDropdownOpen(false)}
            aria-hidden="true"
          />
          <div
            role="menu"
            aria-label={t.categoriesMenu.menuLabel}
            className="absolute top-13 right-2.5 z-40 w-[290px] sm:w-[320px] max-h-[calc(100dvh-4.25rem)] overflow-y-auto bg-[#131824]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-3 shadow-2xl space-y-2.5"
          >
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs font-bold text-white">{t.categoriesMenu.title}</span>
              {activeCategory !== 'Все' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('Все');
                    setCategoryDropdownOpen(false);
                  }}
                  className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
                >
                  {t.categoriesMenu.reset}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('Все');
                  setCategoryDropdownOpen(false);
                }}
                className={`col-span-2 px-3 min-h-[36px] rounded-full text-xs font-semibold flex items-center justify-center transition-colors ${
                  activeCategory === 'Все'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/[0.06] text-slate-200 hover:bg-white/10'
                }`}
              >
                {t.categoriesMenu.all}
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat);
                    setCategoryDropdownOpen(false);
                  }}
                  className={`px-3 min-h-[36px] rounded-full text-xs font-semibold flex items-center gap-2 transition-colors ${
                    activeCategory === cat
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-white/[0.06] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        activeCategory === cat ? '#090B10' : CATEGORY_ACCENTS[cat],
                    }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.categories[cat]}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Hidden Admin Panel Modal (opened via 5-tap + Master Key) */}
      {adminOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setAdminOpen(false)}
            aria-hidden="true"
          />
          <section
            role="dialog"
            aria-modal="true"
            className="relative w-full sm:max-w-lg max-h-[88dvh] bg-[#131824] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="text-sm font-bold text-white shrink-0">{t.adminPanel.title}</h2>
                {dbStatus && (
                  <span
                    title={dbStatus.message}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono-num font-semibold border truncate max-w-[220px] ${
                      dbStatus.ok
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {dbStatus.message}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAdminOpen(false)}
                className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
                aria-label={t.adminPanel.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* 1. Exact Numeric Subscriber Input & Test Mode */}
              <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{t.adminPanel.subscribersTitle}</span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    {unlockedCount.toLocaleString(locale)} / {(10000).toLocaleString(locale)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={CITY_CONFIG.INITIAL_UNLOCKED}
                    max={CITY_CONFIG.TOTAL_CELLS}
                    value={subscriberInput}
                    onChange={(e) => setSubscriberInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplySubscribers();
                      }
                    }}
                    placeholder="7–10000"
                    className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-[#131824] border border-white/15 font-mono-num text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    onClick={handleApplySubscribers}
                    className="min-h-[40px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shrink-0"
                  >
                    {t.adminPanel.update}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleIncrementSubscribers(1)}
                    className="min-h-[40px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 font-mono-num text-xs font-semibold text-slate-200 shrink-0"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleIncrementSubscribers(10)}
                    className="min-h-[40px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 font-mono-num text-xs font-semibold text-slate-200 shrink-0"
                  >
                    +10
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSimulateReferral}
                    className="flex-1 min-w-[140px] min-h-[40px] px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.adminPanel.simulateReferral}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTestLogin}
                    className="min-h-[40px] px-3 rounded-xl bg-[#2AABEE]/15 hover:bg-[#2AABEE]/25 border border-[#2AABEE]/30 text-[#60C6F7] text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.adminPanel.testLoginBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
                    title={t.adminPanel.reset}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.adminPanel.reset}</span>
                  </button>
                </div>
              </div>

              {/* 1b. Moderation Queue */}
              <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t.adminPanel.moderationTitle}</span>
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono-num text-[11px] font-bold ${
                      pendingModeration.length > 0
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/[0.06] text-slate-400'
                    }`}
                  >
                    {pendingModeration.length}
                  </span>
                </div>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-300 py-1 cursor-pointer">
                  <span>{t.adminPanel.hidePendingLabel}</span>
                  <input
                    type="checkbox"
                    checked={hidePendingPhotosOnMap}
                    onChange={async (e) => {
                      const nextVal = e.target.checked;
                      const res = await updateCitySettings({ hide_unapproved_photos: nextVal });
                      if (!res.ok) {
                        const errMsg = res.error || 'Не удалось обновить настройку в Supabase';
                        setDbStatus({ ok: false, message: `DB Error: ${errMsg}` });
                        showToast(`Ошибка Supabase: ${errMsg}`);
                        return;
                      }
                      setDbStatus({ ok: true, message: 'DB: Supabase OK' });
                      setHidePendingPhotosOnMap(nextVal);
                    }}
                    className="accent-amber-400 w-4 h-4 shrink-0"
                  />
                </label>

                {pendingModeration.length === 0 ? (
                  <p className="text-xs text-slate-500 py-1">
                    {t.adminPanel.moderationEmpty}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingModeration.map((item) => {
                      const imgSrc = item.clusterPhotoUrl || item.avatarUrl;
                      return (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl bg-[#131824] border border-white/10 space-y-2.5"
                        >
                          <div className="flex items-start gap-3">
                            {imgSrc?.trim() ? (
                              <img
                                src={imgSrc}
                                alt={item.name}
                                className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                              />
                            ) : (
                              <div
                                className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold text-slate-950 shrink-0"
                                style={{ backgroundColor: CATEGORY_ACCENTS[item.category] }}
                              >
                                {item.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white truncate">
                                  {item.name}
                                </span>
                                <span className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white/[0.06] text-amber-300 shrink-0">
                                  {item.cellIds.map((id) => `#${id}`).join(', ')}
                                </span>
                              </div>

                              <div className="flex items-center flex-wrap gap-1.5 text-[11px]">
                                <span
                                  className="font-semibold"
                                  style={{ color: CATEGORY_ACCENTS[item.category] }}
                                >
                                  {t.categories[item.category]}
                                </span>
                                <span className="text-slate-600">·</span>
                                <a
                                  href={item.telegramUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#2AABEE] hover:underline font-mono-num inline-flex items-center gap-1"
                                >
                                  <span>{item.handle}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>

                              <p className="text-[11px] text-slate-400 leading-snug line-clamp-2 pt-0.5">
                                {item.description}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleApproveModeration(item.id)}
                              className="min-h-[38px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{t.adminPanel.approve}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectModeration(item.id)}
                              className="min-h-[38px] rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{t.adminPanel.reject}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Founder Center Cell (#0) Editor */}
              <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-3">
                <h3 className="text-xs font-bold text-amber-300">
                  {t.adminPanel.founderTitle}
                </h3>

                <div className="flex items-center gap-3">
                  {founderPhoto?.trim() ? (
                    <img
                      src={founderPhoto}
                      alt="#0"
                      className="w-12 h-12 rounded-xl object-cover border border-amber-400/40 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center font-mono-num text-xs font-bold text-amber-300 shrink-0">
                      #0
                    </div>
                  )}
                  <input
                    ref={founderFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFounderPhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={founderPhotoUploading}
                    onClick={() => founderFileInputRef.current?.click()}
                    className="min-h-[38px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {founderPhotoUploading
                        ? t.adminPanel.uploading
                        : t.adminPanel.replacePhoto}
                    </span>
                  </button>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={founderName}
                    onChange={(e) => setFounderName(e.target.value)}
                    placeholder={t.adminPanel.founderNamePlaceholder}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#131824] border border-white/10 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="text"
                    value={founderLink}
                    onChange={(e) => setFounderLink(e.target.value)}
                    placeholder={t.adminPanel.founderLinkPlaceholder}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#131824] border border-white/10 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                  />
                  <textarea
                    rows={2}
                    value={founderDesc}
                    onChange={(e) => setFounderDesc(e.target.value)}
                    placeholder={t.adminPanel.founderDescPlaceholder}
                    className="w-full px-3 py-2 rounded-xl bg-[#131824] border border-white/10 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400 resize-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSaveFounder}
                  className="w-full min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
                >
                  {t.adminPanel.saveFounder}
                </button>
              </div>

              {/* 3. Cell Moderation */}
              <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-2.5">
                <h3 className="text-xs font-bold text-white">{t.adminPanel.cellModerationTitle}</h3>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={CITY_CONFIG.TOTAL_CELLS - 1}
                    value={moderateCellInput}
                    onChange={(e) => setModerateCellInput(e.target.value)}
                    placeholder={t.adminPanel.cellIdPlaceholder}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#131824] border border-white/10 font-mono-num text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleClearCellById}
                    className="min-h-[40px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.adminPanel.clearCellById}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={extendDaysInput}
                    onChange={(e) => setExtendDaysInput(e.target.value)}
                    placeholder={t.adminPanel.daysPlaceholder}
                    className="w-24 min-h-[40px] px-3 rounded-xl bg-[#131824] border border-white/10 font-mono-num text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    onClick={handleExtendCellById}
                    className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.adminPanel.extendCellById}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleStartAdminDeleteMode}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/45 text-rose-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{t.adminPanel.selectOnMapToDelete}</span>
                </button>
              </div>

              {/* 4. Security & Master Key */}
              <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t.adminPanel.securityTitle}</span>
                  </h3>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300">
                    {isCustomMasterKey ? t.adminPanel.customKeyBadge : t.adminPanel.defaultKeyBadge}
                  </span>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {t.adminPanel.securityDesc}
                </p>

                <button
                  type="button"
                  onClick={handleGenerateNewMasterKey}
                  className="w-full min-h-[42px] rounded-xl bg-white/[0.08] hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t.adminPanel.generateKeyBtn}</span>
                </button>

                {generatedMasterKey && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-2">
                    <p className="text-[11px] text-amber-200 font-medium">
                      {t.adminPanel.newKeyNotice}
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 px-2.5 py-2 rounded-lg bg-[#090B10] border border-white/10 font-mono-num text-xs font-bold text-amber-300 select-all">
                        {generatedMasterKey}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyGeneratedKey}
                        className="min-h-[36px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
                      >
                        {copiedMasterKey ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedMasterKey ? t.adminPanel.copied : t.adminPanel.copyKey}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Main 60fps Hex Map Viewport */}
      <main className="flex-1 relative overflow-hidden">
        <CityCanvas
          grid={grid}
          unlockedCount={unlockedCount}
          cellToProfile={cellToProfile}
          clusters={clusters}
          activeCategory={activeCategory}
          selectedCellId={selectedCellId}
          multiSelectMode={multiSelectMode}
          multiSelectedIds={multiSelectedSet}
          recenterNonce={recenterNonce}
          focusTarget={focusTarget}
          hidePendingPhotos={hidePendingPhotosOnMap}
          adminDeleteMode={adminDeleteMode}
          selectedForDeletionIds={selectedForDeletionSet}
          ariaLabel={t.canvasAriaLabel}
          onSelectCell={handleSelectCell}
          onHoverProfile={setHoverInfo}
        />

        {/* Subtle Bottom-Edge Offer & Privacy Policy Links */}
        <div className="absolute bottom-3 left-3.5 z-20 pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setHelpTab('offer');
              setHelpOpen(true);
            }}
            className="text-[11px] font-medium text-slate-400 hover:text-amber-400 underline underline-offset-2 transition-colors bg-[#0D1018]/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10"
          >
            {t.helpModal.footerOfferLink}
          </button>
          <button
            type="button"
            onClick={() => {
              setHelpTab('privacy');
              setHelpOpen(true);
            }}
            className="text-[11px] font-medium text-slate-400 hover:text-amber-400 underline underline-offset-2 transition-colors bg-[#0D1018]/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10"
          >
            {t.helpModal.footerPrivacyLink}
          </button>
        </div>

        {/* Floating Red Admin Delete / Moderation Mode Banner */}
        {adminDeleteMode && (
          <div className="absolute top-3 left-3 right-3 z-30 flex justify-center pointer-events-none">
            <div className="pointer-events-auto w-full max-w-2xl px-3 py-2.5 rounded-2xl bg-rose-950/92 backdrop-blur-xl border border-rose-500/50 shadow-2xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse shrink-0" />
                <span className="text-xs font-bold text-rose-100 truncate">
                  {t.adminDeleteBanner.title}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-500/30 border border-rose-400/40 font-mono-num text-[11px] font-bold text-rose-100 shrink-0">
                  {selectedForDeletion.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 ml-auto shrink-0">
                <button
                  type="button"
                  disabled={selectedForDeletion.length === 0}
                  onClick={handleDeleteSelectedCells}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                    selectedForDeletion.length > 0
                      ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-lg'
                      : 'bg-rose-500/20 text-rose-300/60 border border-rose-500/25 cursor-not-allowed'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.adminDeleteBanner.deleteSelected(selectedForDeletion.length)}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExitAdminDeleteMode}
                  className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white shrink-0"
                >
                  {t.adminDeleteBanner.exit}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Desktop Hover Tooltip for Occupied Cells */}
        {hoverInfo &&
          !sheetOpen &&
          !searchOpen &&
          !categoryDropdownOpen &&
          !adminOpen &&
          !adminAuthOpen &&
          !loginModalOpen &&
          !helpOpen &&
          (() => {
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
            const tooltipW = 240;
            const tooltipH = 74;
            const left = Math.min(hoverInfo.x + 14, Math.max(12, vw - tooltipW - 12));
            const top =
              hoverInfo.y + 16 + tooltipH > vh - 12
                ? Math.max(56, hoverInfo.y - tooltipH - 12)
                : Math.max(56, hoverInfo.y + 16);
            const { profile } = hoverInfo;
            const accent = profile.isFounder
              ? '#FBBF24'
              : CATEGORY_ACCENTS[profile.category] || '#F5A623';
            const shortTg = profile.telegramUrl.replace(/^https?:\/\//i, '');
            return (
              <div
                className="fixed top-0 left-0 z-40 pointer-events-none w-[240px] px-3 py-2.5 rounded-2xl bg-[#0D1018]/92 backdrop-blur-xl border border-white/15 shadow-2xl space-y-1.5"
                style={{ transform: `translate3d(${left}px, ${top}px, 0)` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white truncate">{profile.name}</p>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 inline-flex items-center gap-1 border border-white/10"
                    style={{
                      backgroundColor: `${accent}1F`,
                      color: accent,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: accent }}
                    />
                    <span>{t.categories[profile.category]}</span>
                  </span>
                </div>
                <p className="text-[11px] font-medium text-[#2AABEE] truncate flex items-center gap-1">
                  <Send className="w-3 h-3 shrink-0" />
                  <span className="truncate">{shortTg}</span>
                </p>
              </div>
            );
          })()}

        {/* Bottom Thumb-Zone Controls */}
        <div className="absolute bottom-4 left-3.5 right-3.5 z-30 flex items-end justify-end pointer-events-none gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            {!adminDeleteMode && multiSelectMode && multiSelectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCellId(multiSelectedIds[0]);
                  setSheetOpen(true);
                }}
                className="min-h-[48px] px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-xl flex items-center gap-2 active:scale-[0.98]"
              >
                <span>
                  {t.controls.checkout(
                    multiSelectedIds.length,
                    (multiSelectedIds.length * CITY_CONFIG.FIRST_MONTH_PRICE_RUB).toLocaleString(locale)
                  )}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setRecenterNonce((n) => n + 1)}
              aria-label={t.controls.recenter}
              title={t.controls.recenter}
              className="w-12 h-12 rounded-full bg-[#131824]/90 hover:bg-[#1C2333] border border-white/15 backdrop-blur-md text-amber-400 flex items-center justify-center shadow-xl active:scale-[0.96] transition-transform shrink-0"
            >
              <LocateFixed className="w-5 h-5" />
            </button>

            {!adminDeleteMode && (
              <button
                type="button"
                onClick={() => {
                  setMultiSelectMode((prev) => {
                    const next = !prev;
                    if (!next) setMultiSelectedIds([]);
                    else setSheetOpen(false);
                    return next;
                  });
                }}
                className={`min-h-[48px] px-4 rounded-2xl font-semibold text-xs shadow-xl flex items-center gap-2 backdrop-blur-md border transition-transform active:scale-[0.98] ${
                  multiSelectMode
                    ? 'bg-slate-100 text-slate-950 border-white'
                    : 'bg-[#131824]/90 hover:bg-[#1C2333] text-slate-100 border-white/15'
                }`}
              >
                <CheckSquare className="w-4 h-4 text-amber-400" />
                <span>{multiSelectMode ? t.controls.cancel : t.controls.selectMultiple}</span>
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Telegram Login / Account Modal */}
      {loginModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setLoginModalOpen(false)}
            aria-hidden="true"
          />
          <section
            role="dialog"
            aria-modal="true"
            className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-[#131824] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">
                {telegramUser ? t.loginModal.titleProfile : t.loginModal.titleLogin}
              </h2>
              <button
                type="button"
                onClick={() => setLoginModalOpen(false)}
                className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
                aria-label={t.loginModal.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {telegramUser ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#090B10] border border-white/10">
                  {telegramUser.avatarUrl?.trim() ? (
                    <img
                      src={telegramUser.avatarUrl}
                      alt={telegramUser.username}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#2AABEE] text-white text-base font-bold flex items-center justify-center shrink-0">
                      {(telegramUser.firstName || telegramUser.username || 'T').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">@{telegramUser.username}</p>
                    <p className="text-xs text-slate-400 font-mono-num">ID: {telegramUser.id}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
                    <span className="text-slate-400 block">{t.loginModal.activeCells}</span>
                    <strong className="text-base font-mono-num text-white">{myStats.cells}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
                    <span className="text-slate-400 block">{t.loginModal.daysLeft}</span>
                    <strong className="text-base font-mono-num text-emerald-400">
                      {myStats.maxDays}
                    </strong>
                  </div>
                </div>

                {/* Мои соты (Owned Cells) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                      {t.loginModal.myCellsTitle}
                      {myProfiles.length > 0 ? ` (${myProfiles.length})` : ''}
                    </h3>
                    {refreshingCabinet && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>{t.loginModal.syncingCells}</span>
                      </span>
                    )}
                  </div>

                  {myProfiles.length === 0 ? (
                    <div className="p-3.5 rounded-2xl bg-[#090B10] border border-white/10 text-xs text-slate-400 text-center leading-relaxed">
                      {t.loginModal.myCellsEmpty}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {myProfiles.map((p) => {
                        const targetCell = p.cellIds[0] ?? 0;
                        const thumbUrl = (p.clusterPhotoUrl || p.avatarUrl || '').trim();
                        const activeDays = p.expiresAt ? computeDaysLeft(p.expiresAt) : p.daysLeft;
                        const isPending = p.moderationStatus === 'pending';
                        const renewPrice =
                          Math.max(1, p.cellIds.length) * CITY_CONFIG.RENEWAL_PRICE_RUB;
                        const accent = CATEGORY_ACCENTS[p.category] || '#F5A623';

                        return (
                          <div
                            key={p.id}
                            className="p-3 rounded-2xl bg-[#090B10] border border-white/10 space-y-2.5"
                          >
                            <div className="flex items-start gap-3">
                              {thumbUrl ? (
                                <img
                                  src={thumbUrl}
                                  alt={p.name}
                                  referrerPolicy="no-referrer"
                                  className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                                />
                              ) : (
                                <div
                                  className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold text-slate-950 shrink-0"
                                  style={{ backgroundColor: accent }}
                                >
                                  {p.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-mono-num text-[11px] font-bold text-amber-300 truncate">
                                    {p.cellIds.length > 1
                                      ? `${t.sheet.clusterLabel(p.cellIds.length)} · #${targetCell}`
                                      : t.sheet.cellLabel(targetCell)}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                                      isPending
                                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                                        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                    }`}
                                  >
                                    {isPending
                                      ? t.loginModal.statusPending
                                      : t.loginModal.statusApproved}
                                  </span>
                                </div>

                                <p className="text-sm font-bold text-white truncate">{p.name}</p>

                                <div className="flex items-center flex-wrap gap-1.5 text-[11px]">
                                  <span
                                    className="font-semibold inline-flex items-center gap-1"
                                    style={{ color: accent }}
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: accent }}
                                    />
                                    <span>{t.categories[p.category]}</span>
                                  </span>
                                  <span className="text-slate-600">·</span>
                                  <span className="font-mono-num text-emerald-300 font-semibold">
                                    {t.loginModal.daysRemainingBadge(activeDays)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => findOwnedCellOnMap(targetCell)}
                                className="min-h-[38px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/12 border border-white/10 text-slate-100 font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                              >
                                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>{t.loginModal.findOnMap}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartRenewalFromCabinet(p)}
                                className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                              >
                                <span className="truncate">
                                  {t.loginModal.renewBtn(renewPrice)}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/30 text-slate-200 hover:text-rose-200 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t.loginModal.logout}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5 pt-1">
                <div className="flex flex-col items-center text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#2AABEE]/15 border border-[#2AABEE]/30 flex items-center justify-center">
                    <Send className="w-6 h-6 text-[#2AABEE]" />
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {t.loginModal.description}
                  </p>
                </div>

                <a
                  href={botAuthUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-lg"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>{t.loginModal.botLoginBtn}</span>
                </a>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Rules, Color Legend & Offer Modal (?) */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setHelpOpen(false)}
            aria-hidden="true"
          />
          <section
            role="dialog"
            aria-modal="true"
            className="relative w-full sm:max-w-md max-h-[88dvh] bg-[#131824] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 flex flex-col gap-4 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-white">{t.helpModal.title}</h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                aria-label={t.helpModal.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tab Switcher */}
            <div className="flex items-center gap-1 bg-[#090B10] p-1 rounded-xl border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setHelpTab('rules')}
                className={`flex-1 min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors truncate ${
                  helpTab === 'rules' ? 'bg-amber-500 text-slate-950 font-bold shadow' : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.helpModal.tabRules}
              </button>
              <button
                type="button"
                onClick={() => setHelpTab('offer')}
                className={`flex-1 min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors truncate ${
                  helpTab === 'offer' ? 'bg-amber-500 text-slate-950 font-bold shadow' : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.helpModal.tabOffer}
              </button>
              <button
                type="button"
                onClick={() => setHelpTab('privacy')}
                className={`flex-1 min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors truncate ${
                  helpTab === 'privacy' ? 'bg-amber-500 text-slate-950 font-bold shadow' : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.helpModal.tabPrivacy}
              </button>
            </div>

            {helpTab === 'rules' && (
              <div className="space-y-3 text-xs text-slate-300 leading-relaxed overflow-y-auto pr-0.5">
                <div className="p-3.5 rounded-2xl bg-[#090B10] border border-white/10 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 mt-1" />
                    <span>
                      <strong className="text-white">{t.helpModal.coreTitle}</strong>
                      {t.helpModal.coreDesc}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE] shrink-0 mt-1" />
                    <span>
                      <strong className="text-white">{t.helpModal.openTitle}</strong>
                      {t.helpModal.openDesc}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-500 shrink-0 mt-1" />
                    <span>
                      <strong className="text-white">{t.helpModal.fogTitle}</strong>
                      {t.helpModal.fogDesc}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1.5">
                  <p className="font-semibold text-white">{t.helpModal.termsTitle}</p>
                  <p className="text-slate-400">
                    {t.helpModal.termsLine1Pre}
                    <strong className="text-amber-300">{t.helpModal.termsLine1Price}</strong>
                    {t.helpModal.termsLine1Mid}
                    <strong className="text-slate-200">{t.helpModal.termsLine1Renew}</strong>.
                  </p>
                  <p className="text-slate-400">
                    {t.helpModal.termsLine2Pre}
                    <strong className="text-emerald-300">{t.helpModal.termsLine2Bonus}</strong>
                    {t.helpModal.termsLine2Post}
                  </p>
                </div>
              </div>
            )}

            {helpTab === 'offer' && (
              <div className="space-y-2.5 text-xs text-slate-300 leading-relaxed overflow-y-auto pr-0.5">
                <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-3 font-mono-num text-[11px]">
                  <p className="text-white font-sans font-bold text-xs pb-1 border-b border-white/10">
                    {lang === 'ru'
                      ? 'Публичная оферта и реквизиты (Самозанятый НПД)'
                      : 'Public Offer & Details (Self-employed)'}
                  </p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.offer1}</p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.offer2}</p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.offer3}</p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.offer4}</p>
                  <div className="pt-2 border-t border-white/10 space-y-1 text-slate-300 font-sans whitespace-pre-line">
                    <p className="leading-relaxed">{t.helpModal.offer5}</p>
                  </div>
                </div>
              </div>
            )}

            {helpTab === 'privacy' && (
              <div className="space-y-2.5 text-xs text-slate-300 leading-relaxed overflow-y-auto pr-0.5">
                <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-3 font-mono-num text-[11px]">
                  <p className="text-white font-sans font-bold text-xs pb-1 border-b border-white/10">
                    {lang === 'ru'
                      ? 'Политика обработки персональных данных (152-ФЗ)'
                      : 'Personal Data Processing Policy (152-FZ)'}
                  </p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.privacy1}</p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.privacy2}</p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.privacy3}</p>
                  <p className="text-slate-300 leading-relaxed font-sans">{t.helpModal.privacy4}</p>
                  <div className="pt-2 border-t border-white/10 space-y-1 text-slate-300 font-sans whitespace-pre-line">
                    <p className="leading-relaxed">{t.helpModal.privacy5}</p>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0"
            >
              {t.helpModal.gotIt}
            </button>
          </section>
        </div>
      )}

      {/* Hidden Master Key Prompt Modal */}
      {adminAuthOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setAdminAuthOpen(false)}
            aria-hidden="true"
          />
          <section
            role="dialog"
            aria-modal="true"
            className="relative w-full sm:max-w-sm bg-[#131824] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="text-base font-bold text-white">{t.adminAuth.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setAdminAuthOpen(false)}
                className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                aria-label={t.adminAuth.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleVerifyMasterKey(masterKeyInput);
              }}
              className="space-y-3"
            >
              <label className="block space-y-1.5">
                <span className="text-xs text-slate-400 block">{t.adminAuth.enterKey}</span>
                <input
                  type="password"
                  autoFocus
                  autoComplete="off"
                  value={masterKeyInput}
                  onChange={(e) => {
                    setMasterKeyError(null);
                    setMasterKeyInput(e.target.value);
                  }}
                  placeholder="SOTA-XXXX-XXXX-XXXX"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B10] border border-white/15 font-mono-num text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </label>

              {masterKeyError && (
                <p className="text-xs text-rose-400">{masterKeyError}</p>
              )}

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
              >
                {t.adminAuth.submit}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Native Mobile Bottom Sheet */}
      <BottomSheet
        isOpen={sheetOpen}
        selectedCellId={selectedCellId}
        profile={selectedProfile}
        unlockedCount={unlockedCount}
        hasUsedFreeTrial={hasUsedFreeTrial}
        multiSelectMode={multiSelectMode}
        multiSelectedIds={multiSelectedIds}
        telegramUser={telegramUser}
        currentUserId={currentUserId}
        hidePendingPhotos={hidePendingPhotosOnMap}
        lang={lang}
        renewalRequest={renewalRequest}
        onClose={() => {
          setSheetOpen(false);
          setRenewalRequest(null);
        }}
        onRequireLogin={() => {
          setSheetOpen(false);
          setRenewalRequest(null);
          setLoginModalOpen(true);
        }}
        onClaim={handleClaim}
        onToggleLike={handleToggleLike}
        onUpdateProfilePhoto={handleUpdateProfilePhoto}
        onEditProfile={handleEditProfile}
        onToast={showToast}
        onRefreshCells={handleRefreshCells}
      />

      {/* Persistent Top-Layer Toast Notification (above all modals) */}
      {toast && (
        <div
          role="alert"
          aria-live="assertive"
          className={`fixed ${
            adminDeleteMode ? 'top-20 sm:top-16' : 'top-3.5'
          } left-1/2 -translate-x-1/2 z-[9999] w-[min(92vw,440px)] flex items-center justify-between gap-3 pl-4 pr-2 py-2.5 rounded-2xl bg-[#1A202E]/98 border border-amber-400/45 text-xs sm:text-[13px] font-medium text-slate-100 shadow-2xl backdrop-blur-xl`}
        >
          <span className="leading-snug text-left flex-1 break-words">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={lang === 'ru' ? 'Закрыть уведомление' : 'Close notification'}
            className="w-8 h-8 rounded-xl bg-white/[0.08] hover:bg-white/15 active:scale-95 text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
