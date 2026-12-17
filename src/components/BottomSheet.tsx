import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Heart,
  ImagePlus,
  Lock,
  Pencil,
  RefreshCw,
  Send,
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
} from '../config/cityConfig';
import { validateCellContent, validateImageFile } from '../utils/moderation';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  checkOrderStatus,
  computeExpiresAt,
  fetchActiveCells,
  isSameOwner,
  normalizeTelegramUrl,
  supabase,
  uploadCellImage,
} from '../lib/supabase';

export interface ClaimPayload {
  cellIds: number[];
  name: string;
  handle: string;
  category: Category;
  description: string;
  mode: 'trial' | 'paid';
  photoUrl?: string;
  orderId?: string;
  profileId?: string;
  skipDbSync?: boolean;
}

export interface EditProfilePayload {
  name: string;
  handle: string;
  category: Category;
  description: string;
  photoUrl?: string;
}

interface PendingOrder {
  orderId: string;
  totalRub: number;
  payload: ClaimPayload;
  confirmedByBot: boolean;
  isRenewal?: boolean;
  initialDaysLeft?: number;
}

interface BottomSheetProps {
  isOpen: boolean;
  selectedCellId: number | null;
  profile: ChannelProfile | null;
  unlockedCount: number;
  hasUsedFreeTrial: boolean;
  multiSelectMode: boolean;
  multiSelectedIds: number[];
  telegramUser: TelegramUser | null;
  currentUserId: string | null;
  hidePendingPhotos?: boolean;
  lang?: Language;
  renewalRequest?: { profile: ChannelProfile; nonce: number } | null;
  onClose: () => void;
  onRequireLogin: () => void;
  onClaim: (payload: ClaimPayload) => void;
  onToggleLike: (profileId: string) => void;
  onUpdateProfilePhoto: (profileId: string, photoUrl: string) => void;
  onEditProfile: (profileId: string, payload: EditProfilePayload) => void;
  onToast: (message: string) => void;
  onRefreshCells?: () => Promise<ChannelProfile[]>;
}

export function resizeImageFile(file: File, maxSize = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Некорректный формат изображения'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const MAX_DESCRIPTION_LENGTH = 80;

function generateOrderId(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `SOTA${num}`;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  selectedCellId,
  profile,
  unlockedCount,
  hasUsedFreeTrial,
  multiSelectMode,
  multiSelectedIds,
  telegramUser,
  currentUserId,
  hidePendingPhotos = true,
  lang = 'ru',
  renewalRequest = null,
  onClose,
  onRequireLogin,
  onClaim,
  onToggleLike,
  onUpdateProfilePhoto,
  onEditProfile,
  onToast,
  onRefreshCells,
}) => {
  const t = TRANSLATIONS[lang];
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [category, setCategory] = useState<Category>('Бизнес');
  const [description, setDescription] = useState('');
  const [uploadedPhoto, setUploadedPhoto] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editCategory, setEditCategory] = useState<Category>('Бизнес');
  const [editDesc, setEditDesc] = useState('');
  const [editPhoto, setEditPhoto] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ownerFileInputRef = useRef<HTMLInputElement | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const handledRenewalNonceRef = useRef<number | null>(null);

  useEffect(() => {
    setValidationError(null);
    if (!isOpen) {
      setPendingOrder(null);
      setCheckingStatus(false);
      setIsEditing(false);
    }
  }, [isOpen, selectedCellId]);

  const startRenewalOrder = async (targetProfile: ChannelProfile) => {
    if (submittingOrder) return;
    if (!telegramUser) {
      setValidationError(t.sheet.loginRequiredForPaid);
      onRequireLogin();
      onToast(t.sheet.loginRequiredForPaid);
      return;
    }

    const orderId = generateOrderId();
    const totalRub = Math.max(1, targetProfile.cellIds.length) * CITY_CONFIG.RENEWAL_PRICE_RUB;
    const orderPayload: ClaimPayload & {
      telegramUserId: string;
      action: 'renew';
      extendDays: number;
    } = {
      cellIds: targetProfile.cellIds,
      name: targetProfile.name,
      handle: targetProfile.handle,
      category: targetProfile.category,
      description: targetProfile.description,
      mode: 'paid',
      photoUrl: targetProfile.clusterPhotoUrl || targetProfile.avatarUrl || undefined,
      orderId,
      telegramUserId: telegramUser.id,
      action: 'renew',
      extendDays: 30,
    };

    try {
      localStorage.setItem(
        'sota_pending_order',
        JSON.stringify({
          order_id: orderId,
          user_id: telegramUser.id,
          cell_ids: targetProfile.cellIds,
          amount_rub: totalRub,
          payload: orderPayload,
          status: 'pending',
          created_at: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage quota errors
    }

    setSubmittingOrder(true);
    setValidationError(null);
    try {
      const { error: userUpsertError } = await supabase
        .from('users')
        .upsert(
          {
            telegram_id: telegramUser.id,
            username: telegramUser.username || '',
            first_name: telegramUser.firstName || 'Резидент',
            avatar_url: telegramUser.avatarUrl || '',
          },
          { onConflict: 'telegram_id' }
        );

      if (userUpsertError) {
        const msg = `Ошибка профиля (${userUpsertError.code || 'users'}): ${userUpsertError.message}`;
        setValidationError(msg);
        onToast(msg);
        return;
      }

      const { error: orderInsertError } = await supabase.from('orders').insert({
        order_id: orderId,
        user_id: telegramUser.id,
        cell_ids: targetProfile.cellIds,
        amount_rub: totalRub,
        payload: orderPayload,
        status: 'pending',
      });

      if (orderInsertError) {
        const msg = `Ошибка заказа (${orderInsertError.code || 'orders'}): ${orderInsertError.message}`;
        setValidationError(msg);
        onToast(msg);
        return;
      }

      setPendingOrder({
        orderId,
        totalRub,
        payload: orderPayload,
        confirmedByBot: false,
        isRenewal: true,
        initialDaysLeft: targetProfile.daysLeft,
      });
    } catch (err: any) {
      const msg = err?.message || 'Неизвестная ошибка при создании заказа на продление';
      setValidationError(msg);
      onToast(msg);
    } finally {
      setSubmittingOrder(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !renewalRequest) return;
    if (handledRenewalNonceRef.current === renewalRequest.nonce) return;
    handledRenewalNonceRef.current = renewalRequest.nonce;
    void startRenewalOrder(renewalRequest.profile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, renewalRequest]);

  if (!isOpen) return null;

  const isMultiCheckout = multiSelectMode && multiSelectedIds.length > 0 && !profile;
  const freeUnlockEnd = CITY_CONFIG.FREE_UNLOCK_START_ID + unlockedCount;
  const isCoreVipFree =
    !profile &&
    selectedCellId !== null &&
    selectedCellId >= 1 &&
    selectedCellId <= CITY_CONFIG.CORE_VIP_MAX_ID;
  const isUnlockedFree =
    !profile &&
    selectedCellId !== null &&
    selectedCellId >= CITY_CONFIG.FREE_UNLOCK_START_ID &&
    selectedCellId < freeUnlockEnd;
  const isFoggedFree =
    !profile && selectedCellId !== null && selectedCellId >= freeUnlockEnd;
  const isOwnedByMe = Boolean(
    profile && isSameOwner(profile.ownerId, telegramUser?.id ?? currentUserId)
  );
  const totalMultiPrice = multiSelectedIds.length * CITY_CONFIG.FIRST_MONTH_PRICE_RUB;

  const handleCopyReferral = async () => {
    if (!telegramUser) {
      onRequireLogin();
      return;
    }
    const url = `${window.location.origin}/?ref=${telegramUser.id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
    setCopiedRef(true);
    onToast(t.toasts.referralCopied);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleCopyAmount = async (amount: number) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(String(amount));
      }
      setCopiedAmount(true);
      setTimeout(() => setCopiedAmount(false), 2000);
    } catch {
      setCopiedAmount(true);
      setTimeout(() => setCopiedAmount(false), 2000);
    }
  };

  const handleCheckStatus = async (order: PendingOrder) => {
    if (checkingStatus) return;
    setCheckingStatus(true);
    try {
      const status = await checkOrderStatus(order.orderId);
      let refreshedProfiles: ChannelProfile[] = [];
      if (onRefreshCells) {
        refreshedProfiles = (await onRefreshCells()) || [];
      } else {
        const res = await fetchActiveCells();
        refreshedProfiles = res.profiles;
      }

      const isPaidInDb = status === 'paid';
      const cellOccupied = order.payload.cellIds.some((id) =>
        refreshedProfiles.some(
          (p) =>
            p.cellIds.includes(id) &&
            (isSameOwner(p.ownerId, telegramUser?.id) ||
              (order.payload.handle &&
                p.handle.toLowerCase() === order.payload.handle.toLowerCase()) ||
              p.name === order.payload.name)
        )
      );
      const renewalExtended =
        order.isRenewal &&
        refreshedProfiles.some(
          (p) =>
            order.payload.cellIds.some((id) => p.cellIds.includes(id)) &&
            p.daysLeft > (order.initialDaysLeft ?? 0)
        );

      const isConfirmed = order.isRenewal
        ? isPaidInDb || Boolean(renewalExtended)
        : isPaidInDb || cellOccupied;

      if (isConfirmed) {
        try {
          localStorage.removeItem('sota_pending_order');
        } catch {
          // Ignore storage errors
        }
        onToast(t.toasts.paymentConfirmed);
        resetForm();
        onClose();
      } else {
        onToast(t.sheet.paymentPendingHint);
      }
    } catch {
      onToast(t.sheet.paymentPendingHint);
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'claim' | 'edit' | string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const imgCheck = validateImageFile(file, lang);
    if (!imgCheck.ok) {
      setValidationError(imgCheck.error);
      onToast(imgCheck.error);
      return;
    }
    setValidationError(null);

    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeImageFile(file, 512);
      const ownerPrefix = telegramUser?.id ? `tg_${telegramUser.id}` : 'guest';
      const uploadedUrl = await uploadCellImage(dataUrl, ownerPrefix);
      if (target === 'claim') {
        setUploadedPhoto(uploadedUrl);
      } else if (target === 'edit') {
        setEditPhoto(uploadedUrl);
      } else {
        onUpdateProfilePhoto(target, uploadedUrl);
        onToast(t.toasts.photoUpdated);
      }
    } catch (err: any) {
      const msg = err?.message || t.toasts.imageUploadFailed;
      setValidationError(msg);
      onToast(msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const startEditingProfile = (p: ChannelProfile) => {
    setValidationError(null);
    setEditName(p.name);
    setEditHandle(p.handle);
    setEditCategory(p.category);
    setEditDesc(p.description.slice(0, MAX_DESCRIPTION_LENGTH));
    setEditPhoto(p.clusterPhotoUrl || p.avatarUrl || '');
    setIsEditing(true);
  };

  const handleSaveEdit = (profileId: string) => {
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setValidationError(t.validation.nameRequired);
      onToast(t.validation.nameRequired);
      return;
    }

    const finalDesc =
      editDesc.trim().slice(0, MAX_DESCRIPTION_LENGTH) || t.sheet.defaultDescription;
    const check = validateCellContent(trimmedName, finalDesc, editHandle, lang);
    if (!check.ok) {
      setValidationError(check.error);
      onToast(check.error);
      return;
    }
    setValidationError(null);

    onEditProfile(profileId, {
      name: trimmedName,
      handle: editHandle.trim(),
      category: editCategory,
      description: finalDesc,
      photoUrl: editPhoto || undefined,
    });
    setIsEditing(false);
  };

  const resetForm = () => {
    setName('');
    setHandle('');
    setDescription('');
    setUploadedPhoto(null);
    setPendingOrder(null);
    setValidationError(null);
  };

  const handleSubmitClaim = async (mode: 'trial' | 'paid') => {
    if (uploadingPhoto || submittingOrder) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError(t.validation.nameRequired);
      onToast(t.validation.nameRequired);
      return;
    }

    if (mode === 'trial' && !telegramUser) {
      onRequireLogin();
      onToast(t.toasts.loginForTrialAction);
      return;
    }

    if (mode === 'paid' && !telegramUser) {
      setValidationError(t.sheet.loginRequiredForPaid);
      onRequireLogin();
      onToast(t.sheet.loginRequiredForPaid);
      return;
    }

    const finalDesc =
      description.trim().slice(0, MAX_DESCRIPTION_LENGTH) || t.sheet.defaultDescription;
    const check = validateCellContent(trimmedName, finalDesc, handle, lang);
    if (!check.ok) {
      setValidationError(check.error);
      onToast(check.error);
      return;
    }
    setValidationError(null);

    const targetIds = isMultiCheckout
      ? multiSelectedIds
      : selectedCellId !== null
      ? [selectedCellId]
      : [];
    if (targetIds.length === 0) return;

    const payload: ClaimPayload = {
      cellIds: targetIds,
      name: trimmedName,
      handle: handle.trim(),
      category,
      description: finalDesc,
      mode,
      photoUrl: uploadedPhoto || undefined,
    };

    if (mode === 'trial') {
      if (!telegramUser) {
        onRequireLogin();
        onToast(t.toasts.loginForTrialAction);
        return;
      }
      if (hasUsedFreeTrial) {
        setValidationError(t.toasts.trialAlreadyUsed);
        onToast(t.toasts.trialAlreadyUsed);
        return;
      }
      const freeStart = CITY_CONFIG.FREE_UNLOCK_START_ID;
      const freeEnd = freeStart + unlockedCount;
      const hasInvalidTrialCell = targetIds.some((id) => id < freeStart || id >= freeEnd);
      if (hasInvalidTrialCell) {
        setValidationError(t.toasts.trialOnlyCyan);
        onToast(t.toasts.trialOnlyCyan);
        return;
      }

      setSubmittingOrder(true);
      setValidationError(null);
      try {
        // 1. Upsert user in `users` with free_trial_used: true
        const { error: trialUserError } = await supabase.from('users').upsert(
          {
            telegram_id: telegramUser.id,
            username: telegramUser.username || '',
            first_name: telegramUser.firstName || 'Резидент',
            avatar_url: telegramUser.avatarUrl || '',
            free_trial_used: true,
          },
          { onConflict: 'telegram_id' }
        );

        if (trialUserError) {
          const msg = `Ошибка профиля (${trialUserError.code || 'users'}): ${trialUserError.message}`;
          setValidationError(msg);
          onToast(msg);
          return;
        }

        // 2. Insert cell(s) into `cells` with moderation_status: 'pending'
        const profileId = `user_${Date.now()}`;
        const ownerId = String(telegramUser.id);
        const expiresAt = computeExpiresAt(CITY_CONFIG.TRIAL_DAYS);
        const { handle: normalizedHandle, url: normalizedUrl } = normalizeTelegramUrl(payload.handle);
        const cellRows = targetIds.map((cellId) => ({
          cell_id: cellId,
          profile_id: profileId,
          owner_id: ownerId,
          name: payload.name,
          handle: normalizedHandle,
          telegram_url: normalizedUrl,
          category: payload.category,
          description: payload.description,
          avatar_url: payload.photoUrl || '',
          cluster_photo_url: targetIds.length > 1 ? payload.photoUrl || null : null,
          likes: 1,
          bonus_days_applied: 0,
          is_founder: false,
          moderation_status: 'pending',
          expires_at: expiresAt,
        }));

        const { error: cellInsertError } = await supabase.from('cells').insert(cellRows);
        if (cellInsertError) {
          await supabase
            .from('users')
            .update({ free_trial_used: false })
            .eq('telegram_id', telegramUser.id);
          const msg = `Ошибка размещения (${cellInsertError.code || 'cells'}): ${cellInsertError.message}`;
          setValidationError(msg);
          onToast(msg);
          return;
        }

        onClaim({
          ...payload,
          profileId,
          skipDbSync: true,
        });
        resetForm();
      } catch (err: any) {
        const msg = err?.message || 'Ошибка при сохранении соты в Supabase';
        setValidationError(msg);
        onToast(msg);
      } finally {
        setSubmittingOrder(false);
      }
      return;
    }

    if (!telegramUser) {
      setValidationError(t.sheet.loginRequiredForPaid);
      onRequireLogin();
      onToast(t.sheet.loginRequiredForPaid);
      return;
    }

    // Paid placement via Tribute
    const orderId = generateOrderId();
    const totalRub = targetIds.length * CITY_CONFIG.FIRST_MONTH_PRICE_RUB;
    const orderPayload: ClaimPayload & { telegramUserId: string } = {
      ...payload,
      orderId,
      telegramUserId: telegramUser.id,
    };

    try {
      localStorage.setItem(
        'sota_pending_order',
        JSON.stringify({
          order_id: orderId,
          user_id: telegramUser.id,
          cell_ids: targetIds,
          amount_rub: totalRub,
          payload: orderPayload,
          status: 'pending',
          created_at: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage quota errors
    }

    setSubmittingOrder(true);
    setValidationError(null);
    try {
      // 1. Always upsert logged-in user into `users` first so `user_id` FK never fails
      const { error: userUpsertError } = await supabase
        .from('users')
        .upsert(
          {
            telegram_id: telegramUser.id,
            username: telegramUser.username || '',
            first_name: telegramUser.firstName || 'Резидент',
            avatar_url: telegramUser.avatarUrl || '',
          },
          { onConflict: 'telegram_id' }
        );

      if (userUpsertError) {
        const msg = `Ошибка профиля (${userUpsertError.code || 'users'}): ${userUpsertError.message}`;
        setValidationError(msg);
        onToast(msg);
        return;
      }

      // 2. Insert pending order into `orders`
      const { error: orderInsertError } = await supabase.from('orders').insert({
        order_id: orderId,
        user_id: telegramUser.id,
        cell_ids: targetIds,
        amount_rub: totalRub,
        payload: orderPayload,
        status: 'pending',
      });

      if (orderInsertError) {
        const msg = `Ошибка заказа (${orderInsertError.code || 'orders'}): ${orderInsertError.message}`;
        setValidationError(msg);
        onToast(msg);
        return;
      }

      setPendingOrder({
        orderId,
        totalRub,
        payload: orderPayload,
        confirmedByBot: false,
      });
    } catch (err: any) {
      const msg = err?.message || 'Неизвестная ошибка при создании заказа';
      setValidationError(msg);
      onToast(msg);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const renderClaimForm = (heading: string, subtitle: string) => (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-50">{heading}</h2>
        <p className="text-xs text-slate-400 mt-1 leading-relaxed">{subtitle}</p>
      </div>

      <div className="space-y-3">
        {/* Standard image/avatar upload with instant preview */}
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#090B10] border border-white/10">
          {uploadedPhoto?.trim() ? (
            <img
              src={uploadedPhoto}
              alt={t.sheet.coverTitle}
              className="w-14 h-14 rounded-xl object-cover border border-amber-400/40 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-white/[0.04] border border-dashed border-white/15 flex items-center justify-center text-slate-500 shrink-0">
              <ImagePlus className="w-5 h-5" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-slate-200">
              {uploadingPhoto
                ? t.sheet.uploadingPhoto
                : uploadedPhoto
                ? t.sheet.photoSelected
                : t.sheet.photoPlaceholder}
            </p>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              {t.sheet.photoFormats}
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => handleFileChange(e, 'claim')}
            className="hidden"
          />

          {uploadedPhoto ? (
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => setUploadedPhoto(null)}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-rose-300 flex items-center justify-center shrink-0 disabled:opacity-50"
              aria-label={t.sheet.deletePhoto}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-100 shrink-0 disabled:opacity-50"
            >
              {uploadingPhoto ? t.sheet.uploadingBtn : t.sheet.uploadBtn}
            </button>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            {t.sheet.nameLabel} <span className="text-rose-400">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => {
              setValidationError(null);
              setName(e.target.value);
            }}
            placeholder={t.sheet.namePlaceholder}
            className={`w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400/70 ${
              validationError === t.validation.nameRequired
                ? 'border-rose-500/70'
                : 'border-white/10'
            }`}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              {t.sheet.telegramLabel}
            </label>
            <input
              type="text"
              value={handle}
              onChange={(e) => {
                setValidationError(null);
                setHandle(e.target.value);
              }}
              placeholder={t.sheet.telegramPlaceholder}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              {t.sheet.categoryLabel} <span className="text-rose-400">*</span>
            </label>
            <select
              value={category}
              required
              onChange={(e) => setCategory(e.target.value as Category)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-slate-100 focus:outline-none focus:border-amber-400/70"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t.categories[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-slate-400">
              {t.sheet.descriptionLabel}
            </label>
            <span
              className={`font-mono-num text-[11px] ${
                description.length >= MAX_DESCRIPTION_LENGTH
                  ? 'text-rose-400 font-semibold'
                  : description.length >= 65
                  ? 'text-amber-400 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              {description.length} / {MAX_DESCRIPTION_LENGTH}
            </span>
          </div>
          <textarea
            rows={2}
            maxLength={MAX_DESCRIPTION_LENGTH}
            value={description}
            onChange={(e) => {
              setValidationError(null);
              setDescription(e.target.value.slice(0, MAX_DESCRIPTION_LENGTH));
            }}
            placeholder={t.sheet.descriptionPlaceholder}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400/70 resize-none"
          />
        </div>

        {validationError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{validationError}</span>
          </div>
        )}
      </div>
    </div>
  );

  const renderPaymentStep = (order: PendingOrder) => {
    const tributePayUrl = 'https://' + 't.me/tribute/app?startapp=dWIq';
    const hintParts = t.sheet.tributeHintParts(order.totalRub);
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPendingOrder(null)}
            className="min-h-[36px] px-2.5 -ml-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.sheet.change}</span>
          </button>
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-50">
            {order.isRenewal ? t.sheet.renewalPaymentTitle : t.sheet.paymentTitle}
          </h2>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            {order.isRenewal ? t.sheet.renewalPaymentSubtitle : t.sheet.paymentSubtitle}
          </p>
        </div>

        {/* Order Summary */}
        <div className="p-4 rounded-2xl bg-[#090B10] border border-white/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-400 gap-3">
            <span className="shrink-0">{t.sheet.channelLabel}</span>
            <span className="font-semibold text-slate-100 truncate">
              {order.payload.handle
                ? `${order.payload.name} (${order.payload.handle})`
                : order.payload.name}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400 gap-3">
            <span className="shrink-0">{t.sheet.selectedCellsLabel}</span>
            <span className="font-mono-num text-slate-200 text-right">
              {order.payload.cellIds.map((id) => `#${id}`).join(', ')}
            </span>
          </div>
        </div>

        {/* Exact Amount Badge with One-Tap Copy */}
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/30 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-amber-300 block">
              {t.sheet.exactAmountLabel}
            </span>
            <span className="text-2xl font-extrabold font-mono-num text-amber-400 tracking-tight">
              {order.totalRub.toLocaleString(locale)} ₽
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleCopyAmount(order.totalRub)}
            className="min-h-[40px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors active:scale-95"
          >
            {copiedAmount ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-300">{t.sheet.copiedAmount}</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>{t.sheet.copyAmountBtn}</span>
              </>
            )}
          </button>
        </div>

        {validationError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="space-y-3 pt-1">
          {/* Primary Telegram-Blue Button: Open Tribute Mini App */}
          <a
            href={tributePayUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-lg"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>{t.sheet.payInTributeBtn}</span>
          </a>

          {/* Clear Instruction */}
          <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-slate-300 leading-relaxed">
            {hintParts.pre}
            <strong className="text-white font-semibold">{hintParts.otherAmount}</strong>
            {hintParts.mid1}
            <strong className="text-amber-300 font-bold">{hintParts.exactAmount}</strong>
            {hintParts.mid2}
            <strong className="text-white font-semibold">{hintParts.oneTime}</strong>
            {hintParts.post}
          </div>

          <p className="text-[11px] text-center text-slate-400 leading-relaxed px-1">
            {t.sheet.commissionNotice}
          </p>

          {/* Secondary Button: Check Status */}
          <button
            type="button"
            onClick={() => handleCheckStatus(order)}
            disabled={checkingStatus}
            className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-slate-100 font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-60"
          >
            {checkingStatus ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin shrink-0 text-amber-400" />
                <span>{t.sheet.checkingStatus}</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span>{t.sheet.checkStatusBtn}</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        role="dialog"
        aria-modal="true"
        className="relative w-full md:max-w-lg max-h-[85dvh] bg-[#131824] border-t md:border border-white/10 rounded-t-3xl md:rounded-3xl flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Drag handle */}
        <div className="flex items-center justify-between px-5 pt-3 pb-2 shrink-0">
          <div className="w-10" />
          <div className="w-10 h-1 rounded-full bg-white/20 md:hidden" />
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
            aria-label={t.sheet.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pb-6 overflow-y-auto flex-1 space-y-5">
          {/* 0. PENDING BOT PAYMENT STEP */}
          {pendingOrder && renderPaymentStep(pendingOrder)}

          {/* 1. FOUNDER CELL #0 */}
          {!pendingOrder && profile?.isFounder && (
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                {profile.avatarUrl?.trim() ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-amber-400/50 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center font-mono-num text-base font-bold text-amber-300 shrink-0">
                    #0
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
                    <span>{t.sheet.founderBadge}</span>
                    <span aria-hidden="true">·</span>
                    <span>{t.categories[profile.category]}</span>
                  </div>
                  <h2 className="text-xl font-bold text-white truncate mt-0.5">{profile.name}</h2>
                  <p className="text-xs text-slate-400 font-mono-num">{profile.handle}</p>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{profile.description}</p>

              <div className="flex items-center gap-2 text-xs text-slate-400 py-2 border-y border-white/10">
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{t.sheet.founderLockNote}</span>
              </div>

              <a
                href={profile.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <span>{t.sheet.openTelegram}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          )}

          {/* 2. OCCUPIED CELL (non-founder) */}
          {!pendingOrder && profile && !profile.isFounder && (
            isEditing && isOwnedByMe ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="min-h-[36px] px-2.5 -ml-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{t.sheet.back}</span>
                  </button>
                  <span className="text-xs font-bold text-white">{t.sheet.editTitle}</span>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#090B10] border border-white/10">
                  {editPhoto?.trim() ? (
                    <img
                      src={editPhoto}
                      alt={t.sheet.coverTitle}
                      className="w-14 h-14 rounded-xl object-cover border border-amber-400/40 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-white/[0.04] border border-dashed border-white/15 flex items-center justify-center text-slate-500 shrink-0">
                      <ImagePlus className="w-5 h-5" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-200">{t.sheet.coverTitle}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {t.sheet.photoFormats}
                    </p>
                  </div>
                  <input
                    ref={editFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleFileChange(e, 'edit')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => editFileInputRef.current?.click()}
                    className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-100 shrink-0 disabled:opacity-50"
                  >
                    {uploadingPhoto ? t.sheet.uploadingBtn : t.sheet.replaceBtn}
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      {t.sheet.nameLabel} <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => {
                        setValidationError(null);
                        setEditName(e.target.value);
                      }}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border text-sm text-slate-100 focus:outline-none focus:border-amber-400/70 ${
                        validationError === t.validation.nameRequired
                          ? 'border-rose-500/70'
                          : 'border-white/10'
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        {t.sheet.telegramLabel}
                      </label>
                      <input
                        type="text"
                        value={editHandle}
                        onChange={(e) => {
                          setValidationError(null);
                          setEditHandle(e.target.value);
                        }}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-slate-100 focus:outline-none focus:border-amber-400/70"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        {t.sheet.categoryLabel} <span className="text-rose-400">*</span>
                      </label>
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as Category)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#090B10] border border-white/10 text-sm text-slate-100 focus:outline-none focus:border-amber-400/70"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {t.categories[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-400">
                        {t.sheet.descriptionLabel}
                      </label>
                      <span
                        className={`font-mono-num text-[11px] ${
                          editDesc.length >= MAX_DESCRIPTION_LENGTH
                            ? 'text-rose-400 font-semibold'
                            : editDesc.length >= 65
                            ? 'text-amber-400 font-semibold'
                            : 'text-slate-500'
                        }`}
                      >
                        {editDesc.length} / {MAX_DESCRIPTION_LENGTH}
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={MAX_DESCRIPTION_LENGTH}
                      value={editDesc}
                      onChange={(e) => {
                        setValidationError(null);
                        setEditDesc(e.target.value.slice(0, MAX_DESCRIPTION_LENGTH));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#090B10] border border-white/10 text-sm text-slate-100 focus:outline-none focus:border-amber-400/70 resize-none"
                    />
                  </div>
                </div>

                {validationError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{validationError}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleSaveEdit(profile.id)}
                  className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                >
                  {t.sheet.saveChanges}
                </button>
              </div>
            ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                {(profile.clusterPhotoUrl || profile.avatarUrl)?.trim() ? (
                  hidePendingPhotos && profile.moderationStatus === 'pending' ? (
                    <div className="w-16 h-16 rounded-2xl bg-[#182032] border border-amber-400/35 flex flex-col items-center justify-center gap-1 text-amber-300 shrink-0 px-1 text-center">
                      <Clock className="w-4 h-4" />
                      <span className="text-[9px] font-semibold leading-tight">
                        {t.sheet.pendingCheckShort}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={(profile.clusterPhotoUrl || profile.avatarUrl).trim()}
                      alt={profile.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-2xl object-cover border border-white/15 shrink-0"
                    />
                  )
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/15 flex items-center justify-center text-lg font-bold text-slate-300 shrink-0">
                    {profile.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-400">
                    <span style={{ color: CATEGORY_ACCENTS[profile.category] }} className="font-semibold">
                      {t.categories[profile.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {profile.cellIds.length > 1
                        ? t.sheet.clusterLabel(profile.cellIds.length)
                        : t.sheet.cellLabel(profile.cellIds[0])}
                    </span>
                    {profile.moderationStatus === 'pending' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[10px] font-semibold text-amber-300">
                        <Clock className="w-2.5 h-2.5" />
                        <span>{t.sheet.pendingModerationBadge}</span>
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-white truncate mt-0.5">{profile.name}</h2>
                  <p className="text-xs text-slate-400 font-mono-num">{profile.handle}</p>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{profile.description}</p>

              <div className="flex items-center justify-between py-2.5 border-y border-white/10 text-xs">
                <span className="text-slate-400">
                  {t.sheet.daysRemaining}{' '}
                  <strong className="text-slate-100 font-mono-num">
                    {t.sheet.daysShort(profile.daysLeft)}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => onToggleLike(profile.id)}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border transition-colors ${
                    profile.likedByMe
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${profile.likedByMe ? 'fill-rose-400 text-rose-400' : ''}`} />
                  <span className="font-mono-num font-semibold">{profile.likes}</span>
                </button>
              </div>

              {isOwnedByMe && (
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-emerald-400" />
                      <span>{t.sheet.inviteFriend}</span>
                    </span>
                    <span className="font-mono-num text-emerald-300">
                      +{profile.bonusDaysApplied ?? 0} / {t.sheet.daysShort(CITY_CONFIG.MAX_REFERRAL_BONUS_DAYS)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyReferral}
                    className="w-full min-h-[42px] rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    {copiedRef ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>
                      {copiedRef
                        ? t.sheet.copyReferralCopied
                        : t.sheet.copyReferralBtn(telegramUser?.id ?? '')}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      ref={ownerFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleFileChange(e, profile.id)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => ownerFileInputRef.current?.click()}
                      className="min-h-[42px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">
                        {uploadingPhoto ? t.sheet.uploadingBtn : t.sheet.updatePhotoBtn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditingProfile(profile)}
                      className="min-h-[42px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{t.sheet.editBtn}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={submittingOrder}
                    onClick={() => void startRenewalOrder(profile)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {submittingOrder ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>{t.sheet.creatingInvoice}</span>
                      </>
                    ) : (
                      <span>
                        {t.loginModal.renewBtn(
                          Math.max(1, profile.cellIds.length) * CITY_CONFIG.RENEWAL_PRICE_RUB
                        )}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {Boolean(
                profile.telegramUrl &&
                profile.telegramUrl.trim() &&
                profile.telegramUrl !== '#' &&
                profile.telegramUrl !== 'https://t.me/sota_channel'
              ) && (
                <a
                  href={
                    /^https?:\/\//i.test(profile.telegramUrl)
                      ? profile.telegramUrl
                      : `https://${profile.telegramUrl.replace(/^@/, 't.me/')}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                >
                  <span>
                    {profile.telegramUrl.includes('t.me') ||
                    profile.telegramUrl.includes('telegram') ||
                    profile.telegramUrl.startsWith('@')
                      ? t.sheet.openTelegram
                      : t.sheet.openLink}
                  </span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
            )
          )}

          {/* 3. MULTI-SELECT CHECKOUT */}
          {!pendingOrder && isMultiCheckout && (
            <div className="space-y-4">
              {renderClaimForm(
                t.sheet.multiHeading(multiSelectedIds.length),
                t.sheet.multiSubtitle(multiSelectedIds.map((id) => `#${id}`).join(', '))
              )}

              <div className="pt-2 space-y-2">
                {!telegramUser ? (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2.5">
                    <p className="leading-relaxed">
                      {t.sheet.loginRequiredForPaid}
                    </p>
                    <button
                      type="button"
                      onClick={onRequireLogin}
                      className="w-full min-h-[42px] rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white font-bold text-xs flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t.sheet.loginBtn}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSubmitClaim('paid')}
                    disabled={submittingOrder}
                    className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center active:scale-[0.98] transition-transform shadow-lg disabled:opacity-60"
                  >
                    {submittingOrder ? (
                      <span className="inline-flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{t.sheet.creatingInvoice}</span>
                      </span>
                    ) : (
                      <span>{t.sheet.payTributeBtn(totalMultiPrice)}</span>
                    )}
                  </button>
                )}
                <p className="text-[11px] text-center text-slate-400">
                  {t.sheet.multiPriceHint(
                    CITY_CONFIG.FIRST_MONTH_PRICE_RUB,
                    CITY_CONFIG.RENEWAL_PRICE_RUB
                  )}
                </p>
                <p className="text-[11px] text-center text-slate-400/90 leading-relaxed">
                  {t.sheet.commissionNotice}
                </p>
              </div>
            </div>
          )}

          {/* 4. INNER CORE VIP CELL (#1..#126) — PAID ONLY */}
          {!pendingOrder && isCoreVipFree && !isMultiCheckout && selectedCellId !== null && (
            <div className="space-y-4">
              <div className="px-3.5 py-2.5 rounded-2xl bg-amber-500/12 border border-amber-400/35 text-xs font-semibold text-amber-200 leading-relaxed">
                {t.sheet.coreVipBadge}
              </div>

              {renderClaimForm(
                t.sheet.coreVipHeading(selectedCellId),
                t.sheet.coreVipSubtitle
              )}

              <div className="space-y-2 pt-2">
                {!telegramUser ? (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2.5">
                    <p className="leading-relaxed">
                      {t.sheet.loginRequiredForPaid}
                    </p>
                    <button
                      type="button"
                      onClick={onRequireLogin}
                      className="w-full min-h-[42px] rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white font-bold text-xs flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t.sheet.loginBtn}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSubmitClaim('paid')}
                    disabled={submittingOrder}
                    className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center active:scale-[0.98] transition-transform shadow-lg disabled:opacity-60"
                  >
                    {submittingOrder ? (
                      <span className="inline-flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{t.sheet.creatingInvoice}</span>
                      </span>
                    ) : (
                      <span>{t.sheet.payTributeBtn(CITY_CONFIG.FIRST_MONTH_PRICE_RUB)}</span>
                    )}
                  </button>
                )}
                <p className="text-[11px] text-center text-slate-400">
                  {t.sheet.renewalHint(CITY_CONFIG.RENEWAL_PRICE_RUB)}
                </p>
                <p className="text-[11px] text-center text-slate-400/90 leading-relaxed">
                  {t.sheet.commissionNotice}
                </p>
              </div>
            </div>
          )}

          {/* 5. FREE UNLOCKED OUTER CELL (#127+) */}
          {!pendingOrder && isUnlockedFree && !isMultiCheckout && selectedCellId !== null && (
            <div className="space-y-4">
              {renderClaimForm(
                t.sheet.unlockedHeading(selectedCellId),
                t.sheet.unlockedSubtitle
              )}

              <div className="space-y-2.5 pt-2">
                {!telegramUser ? (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2.5">
                    <p className="leading-relaxed">
                      {t.sheet.loginRequiredForPaid}
                    </p>
                    <button
                      type="button"
                      onClick={onRequireLogin}
                      className="w-full min-h-[42px] rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white font-bold text-xs flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t.sheet.loginBtn}</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={hasUsedFreeTrial || submittingOrder}
                      onClick={() => handleSubmitClaim('trial')}
                      className={`w-full min-h-[48px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-transform ${
                        hasUsedFreeTrial
                          ? 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 active:scale-[0.98] disabled:opacity-60'
                      }`}
                    >
                      {submittingOrder && !hasUsedFreeTrial ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>{lang === 'ru' ? 'Сохраняем соту...' : 'Saving cell...'}</span>
                        </>
                      ) : hasUsedFreeTrial ? (
                        t.sheet.trialUsedBtn(telegramUser.username)
                      ) : (
                        t.sheet.claimTrialBtn(CITY_CONFIG.TRIAL_DAYS)
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSubmitClaim('paid')}
                      disabled={submittingOrder}
                      className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center active:scale-[0.98] transition-transform shadow-lg disabled:opacity-60"
                    >
                      {submittingOrder ? (
                        <span className="inline-flex items-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>{t.sheet.creatingInvoice}</span>
                        </span>
                      ) : (
                        <span>{t.sheet.payTributeBtn(CITY_CONFIG.FIRST_MONTH_PRICE_RUB)}</span>
                      )}
                    </button>
                  </>
                )}
                <p className="text-[11px] text-center text-slate-400">
                  {t.sheet.unlockedHint(CITY_CONFIG.RENEWAL_PRICE_RUB)}
                </p>
                <p className="text-[11px] text-center text-slate-400/90 leading-relaxed">
                  {t.sheet.commissionNotice}
                </p>
              </div>
            </div>
          )}

          {/* 6. FREE FOGGED CELL */}
          {!pendingOrder && isFoggedFree && !isMultiCheckout && selectedCellId !== null && (
            <div className="space-y-4">
              {renderClaimForm(
                t.sheet.fogHeading(selectedCellId),
                t.sheet.fogSubtitle(
                  (
                    selectedCellId -
                    CITY_CONFIG.FREE_UNLOCK_START_ID +
                    1
                  ).toLocaleString(locale),
                  unlockedCount.toLocaleString(locale)
                )
              )}

              <div className="space-y-2 pt-2">
                {!telegramUser ? (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2.5">
                    <p className="leading-relaxed">
                      {t.sheet.loginRequiredForPaid}
                    </p>
                    <button
                      type="button"
                      onClick={onRequireLogin}
                      className="w-full min-h-[42px] rounded-xl bg-[#2AABEE] hover:bg-[#229ED9] text-white font-bold text-xs flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t.sheet.loginBtn}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSubmitClaim('paid')}
                    disabled={submittingOrder}
                    className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center active:scale-[0.98] transition-transform shadow-lg disabled:opacity-60"
                  >
                    {submittingOrder ? (
                      <span className="inline-flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{t.sheet.creatingInvoice}</span>
                      </span>
                    ) : (
                      <span>{t.sheet.payTributeBtn(CITY_CONFIG.FIRST_MONTH_PRICE_RUB)}</span>
                    )}
                  </button>
                )}
                <p className="text-[11px] text-center text-slate-400">
                  {t.sheet.renewalHint(CITY_CONFIG.RENEWAL_PRICE_RUB)}
                </p>
                <p className="text-[11px] text-center text-slate-400/90 leading-relaxed">
                  {t.sheet.commissionNotice}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
