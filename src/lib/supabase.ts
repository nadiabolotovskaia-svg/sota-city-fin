import { createClient } from '@supabase/supabase-js';
import {
  CATEGORIES,
  CITY_CONFIG,
  Category,
  ChannelProfile,
  TelegramUser,
} from '../config/cityConfig';

const SUPABASE_URL = 'https://kasqcrjvyfhowncvwdic.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_0JJWygw_1Ir9G_cwyl1J5A_rf7xio33';
export const CELL_IMAGES_BUCKET = 'cell-images';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export interface CitySettingsRow {
  id?: number;
  unlocked_count?: number;
  hide_unapproved_photos?: boolean;
  admin_master_key?: string | null;
}

export interface CellRow {
  cell_id: number;
  profile_id?: string | null;
  owner_id?: string | null;
  name?: string | null;
  handle?: string | null;
  telegram_url?: string | null;
  category?: string | null;
  description?: string | null;
  avatar_url?: string | null;
  cluster_photo_url?: string | null;
  likes?: number | null;
  bonus_days_applied?: number | null;
  is_founder?: boolean | null;
  moderation_status?: 'pending' | 'approved' | string | null;
  expires_at?: string | null;
}

export interface OrderRecordInput {
  orderId: string;
  telegramId: string | null;
  userId?: string | null;
  cellIds: number[];
  amountRub: number;
  channelName: string;
  handle: string;
  category: Category;
  description: string;
  photoUrl?: string;
  payload?: any;
}

function isValidCategory(val: unknown): val is Category {
  return typeof val === 'string' && (CATEGORIES as readonly string[]).includes(val);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Uploads a compressed data URL (or File/Blob) to the public Supabase Storage bucket `cell-images`.
 * Falls back cleanly to the original data URL if storage upload fails.
 */
export async function uploadCellImage(
  source: string | File | Blob,
  prefix = 'cell'
): Promise<string> {
  if (typeof source === 'string' && /^https?:\/\//i.test(source)) {
    return source;
  }

  let fallbackDataUrl = typeof source === 'string' ? source : '';
  try {
    let blob: Blob;
    if (typeof source === 'string') {
      if (!source.startsWith('data:')) {
        return source;
      }
      blob = dataUrlToBlob(source);
    } else {
      blob = source;
    }

    const ext = blob.type.includes('png')
      ? 'png'
      : blob.type.includes('webp')
      ? 'webp'
      : 'jpg';
    const randomSuffix = Math.random().toString(36).slice(2, 8);
    const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filePath = `${safePrefix}/${Date.now()}_${randomSuffix}.${ext}`;

    const { error } = await supabase.storage
      .from(CELL_IMAGES_BUCKET)
      .upload(filePath, blob, {
        contentType: blob.type || 'image/jpeg',
        cacheControl: '31536000',
        upsert: true,
      });

    if (error) {
      console.warn('[Supabase] Ошибка загрузки в cell-images:', error.message);
      return fallbackDataUrl;
    }

    const { data } = supabase.storage.from(CELL_IMAGES_BUCKET).getPublicUrl(filePath);
    return data?.publicUrl || fallbackDataUrl;
  } catch (err) {
    console.warn('[Supabase] Не удалось загрузить изображение, используется локальный URL:', err);
    return fallbackDataUrl;
  }
}

export function computeExpiresAt(days: number, fromDate = new Date()): string {
  const safeDays = Math.max(0, days);
  return new Date(fromDate.getTime() + safeDays * 86_400_000).toISOString();
}

export function computeDaysLeft(expiresAt?: string | null): number {
  if (!expiresAt) return CITY_CONFIG.PAID_DAYS;
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(ms)) return CITY_CONFIG.PAID_DAYS;
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export async function fetchCitySettings(): Promise<{
  data: CitySettingsRow | null;
  error: unknown;
}> {
  try {
    const { data, error } = await supabase
      .from('city_settings')
      .select('id, unlocked_count, hide_unapproved_photos, admin_master_key')
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('[Supabase] fetchCitySettings:', error.message);
      return { data: null, error };
    }
    return { data: data as CitySettingsRow | null, error: null };
  } catch (err) {
    console.warn('[Supabase] fetchCitySettings exception:', err);
    return { data: null, error: err };
  }
}

export async function updateCitySettings(patch: Partial<CitySettingsRow>): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('city_settings')
      .upsert({ id: 1, ...patch }, { onConflict: 'id' });

    if (error) {
      console.warn('[Supabase] updateCitySettings:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] updateCitySettings exception:', err);
    return false;
  }
}

export function mapRowsToProfiles(rows: CellRow[]): ChannelProfile[] {
  const grouped = new Map<string, ChannelProfile>();

  for (const row of rows) {
    const cellId = Number(row.cell_id);
    if (!Number.isFinite(cellId)) continue;

    const groupKey =
      row.profile_id ||
      (row.is_founder || cellId === 0
        ? 'founder_0'
        : `${row.owner_id || 'anon'}::${row.name || ''}::${row.handle || ''}`);

    const existing = grouped.get(groupKey);
    if (existing) {
      if (!existing.cellIds.includes(cellId)) {
        existing.cellIds.push(cellId);
      }
      if (!existing.clusterPhotoUrl && row.cluster_photo_url) {
        existing.clusterPhotoUrl = row.cluster_photo_url;
      }
      if (!existing.avatarUrl && row.avatar_url) {
        existing.avatarUrl = row.avatar_url;
      }
      const rowDays = computeDaysLeft(row.expires_at);
      if (rowDays > existing.daysLeft) {
        existing.daysLeft = rowDays;
      }
      continue;
    }

    const isFounder = Boolean(row.is_founder || cellId === 0);
    const modStatus: 'pending' | 'approved' | undefined =
      row.moderation_status === 'pending'
        ? 'pending'
        : row.moderation_status === 'approved'
        ? 'approved'
        : undefined;

    grouped.set(groupKey, {
      id: row.profile_id || (isFounder ? 'founder_0' : `cell_${cellId}`),
      ownerId: row.owner_id || (isFounder ? 'founder_system' : `owner_${cellId}`),
      name: row.name || (isFounder ? 'Сота Сити · Штаб' : `Сота #${cellId}`),
      handle: row.handle || '@sota_city',
      telegramUrl: row.telegram_url || 'https://t.me/sota_city_hq',
      category: isValidCategory(row.category) ? row.category : 'Бизнес',
      description: row.description || '',
      avatarUrl: row.avatar_url || row.cluster_photo_url || '',
      clusterPhotoUrl: row.cluster_photo_url || undefined,
      daysLeft: isFounder ? 999 : computeDaysLeft(row.expires_at),
      bonusDaysApplied: typeof row.bonus_days_applied === 'number' ? row.bonus_days_applied : 0,
      likes: typeof row.likes === 'number' ? row.likes : 0,
      likedByMe: false,
      isFounder,
      moderationStatus: modStatus,
      cellIds: [cellId],
    });
  }

  return Array.from(grouped.values()).map((profile) => {
    const sortedIds = [...profile.cellIds].sort((a, b) => a - b);
    return {
      ...profile,
      cellIds: sortedIds,
      clusterPhotoUrl:
        sortedIds.length > 1 || profile.isFounder ? profile.clusterPhotoUrl : undefined,
    };
  });
}

export async function fetchActiveCells(): Promise<{
  profiles: ChannelProfile[];
  error: unknown;
}> {
  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('cells')
      .select('*')
      .or(`expires_at.gt.${nowIso},is_founder.eq.true,cell_id.eq.0`)
      .order('cell_id', { ascending: true });

    if (error) {
      console.warn('[Supabase] fetchActiveCells:', error.message);
      return { profiles: [], error };
    }

    const rows = (data || []) as CellRow[];
    return { profiles: mapRowsToProfiles(rows), error: null };
  } catch (err) {
    console.warn('[Supabase] fetchActiveCells exception:', err);
    return { profiles: [], error: err };
  }
}

export function profileToCellRows(profile: ChannelProfile, expiresAtIso?: string): CellRow[] {
  const expiresAt =
    expiresAtIso ||
    (profile.isFounder
      ? computeExpiresAt(3650)
      : computeExpiresAt(Math.max(1, profile.daysLeft)));

  return profile.cellIds.map((cellId) => ({
    cell_id: cellId,
    profile_id: profile.id,
    owner_id: profile.ownerId,
    name: profile.name,
    handle: profile.handle,
    telegram_url: profile.telegramUrl,
    category: profile.category,
    description: profile.description,
    avatar_url: profile.avatarUrl,
    cluster_photo_url: profile.clusterPhotoUrl ?? null,
    likes: profile.likes,
    bonus_days_applied: profile.bonusDaysApplied ?? 0,
    is_founder: Boolean(profile.isFounder),
    moderation_status: profile.moderationStatus ?? 'approved',
    expires_at: expiresAt,
  }));
}

export async function upsertProfileCells(
  profile: ChannelProfile,
  expiresAtIso?: string
): Promise<boolean> {
  try {
    const rows = profileToCellRows(profile, expiresAtIso);
    if (rows.length === 0) return true;
    const { error } = await supabase
      .from('cells')
      .upsert(rows, { onConflict: 'cell_id' });

    if (error) {
      console.warn('[Supabase] upsertProfileCells:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] upsertProfileCells exception:', err);
    return false;
  }
}

export async function updateCellsByIds(
  cellIds: number[],
  patch: Partial<CellRow>
): Promise<boolean> {
  if (cellIds.length === 0) return true;
  try {
    const { error } = await supabase
      .from('cells')
      .update(patch)
      .in('cell_id', cellIds);

    if (error) {
      console.warn('[Supabase] updateCellsByIds:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] updateCellsByIds exception:', err);
    return false;
  }
}

export async function deleteCellsByIds(cellIds: number[]): Promise<boolean> {
  if (cellIds.length === 0) return true;
  try {
    const { error } = await supabase
      .from('cells')
      .delete()
      .in('cell_id', cellIds);

    if (error) {
      console.warn('[Supabase] deleteCellsByIds:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] deleteCellsByIds exception:', err);
    return false;
  }
}

export async function syncUserLogin(user: TelegramUser): Promise<{
  freeTrialUsed: boolean | null;
}> {
  try {
    const { data: existing, error: fetchErr } = await supabase
      .from('users')
      .select('telegram_id, free_trial_used')
      .eq('telegram_id', user.id)
      .maybeSingle();

    if (fetchErr) {
      console.warn('[Supabase] syncUserLogin select:', fetchErr.message);
    }

    const freeTrialUsed = Boolean(existing?.free_trial_used);

    const { error: upsertErr } = await supabase.from('users').upsert(
      {
        telegram_id: user.id,
        username: user.username,
        first_name: user.firstName,
        avatar_url: user.avatarUrl,
        free_trial_used: freeTrialUsed,
      },
      { onConflict: 'telegram_id' }
    );

    if (upsertErr) {
      console.warn('[Supabase] syncUserLogin upsert:', upsertErr.message);
      return { freeTrialUsed: fetchErr ? null : freeTrialUsed };
    }

    return { freeTrialUsed };
  } catch (err) {
    console.warn('[Supabase] syncUserLogin exception:', err);
    return { freeTrialUsed: null };
  }
}

export async function markUserFreeTrialUsed(telegramId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('users')
      .update({ free_trial_used: true })
      .eq('telegram_id', telegramId);

    if (error) {
      console.warn('[Supabase] markUserFreeTrialUsed:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] markUserFreeTrialUsed exception:', err);
    return false;
  }
}

export async function createPendingOrder(order: OrderRecordInput): Promise<boolean> {
  try {
    const payloadData = order.payload ?? {
      name: order.channelName,
      handle: order.handle,
      category: order.category,
      description: order.description,
      photoUrl: order.photoUrl,
      cellIds: order.cellIds,
      amountRub: order.amountRub,
    };

    const row: Record<string, any> = {
      order_id: order.orderId,
      telegram_id: order.telegramId,
      user_id: order.userId ?? order.telegramId,
      cell_ids: order.cellIds,
      amount_rub: order.amountRub,
      channel_name: order.channelName,
      handle: order.handle,
      category: order.category,
      description: order.description,
      photo_url: order.photoUrl ?? null,
      payload: payloadData,
      status: 'pending',
    };

    const { error } = await supabase.from('orders').upsert(row, { onConflict: 'order_id' });

    if (error) {
      console.warn('[Supabase] createPendingOrder:', error.message);
      // Fallback if user_id or payload columns are missing in custom schema
      if (error.message.includes('column') || error.message.includes('schema') || (error as any).code === 'PGRST204') {
        const fallbackRow = {
          order_id: order.orderId,
          telegram_id: order.telegramId,
          cell_ids: order.cellIds,
          amount_rub: order.amountRub,
          channel_name: order.channelName,
          handle: order.handle,
          category: order.category,
          description: order.description,
          photo_url: order.photoUrl ?? null,
          status: 'pending',
        };
        const fallbackRes = await supabase.from('orders').upsert(fallbackRow, { onConflict: 'order_id' });
        if (fallbackRes.error) {
          console.warn('[Supabase] createPendingOrder fallback:', fallbackRes.error.message);
          return false;
        }
        return true;
      }
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] createPendingOrder exception:', err);
    return false;
  }
}

export async function checkOrderStatus(orderId: string): Promise<'paid' | 'pending' | null> {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('status')
      .eq('order_id', orderId)
      .maybeSingle();

    if (error || !data) {
      if (error) console.warn('[Supabase] checkOrderStatus:', error.message);
      return null;
    }
    return data.status === 'paid' ? 'paid' : 'pending';
  } catch (err) {
    console.warn('[Supabase] checkOrderStatus exception:', err);
    return null;
  }
}

export async function markOrderPaid(orderId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('orders')
      .update({ status: 'paid' })
      .eq('order_id', orderId);

    if (error) {
      console.warn('[Supabase] markOrderPaid:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] markOrderPaid exception:', err);
    return false;
  }
}
