import type { SavedLink } from '@/features/saved-links/types';
import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

/** saved_links テーブルの読み書き。DB の形を知っているのはこのファイルだけにする。 */

type SavedLinkRow = Database['public']['Tables']['saved_links']['Row'];

/** 一意制約に反した（PostgreSQL のエラーコード） */
const UNIQUE_VIOLATION = '23505';
/** 外部キーの相手がない */
const FOREIGN_KEY_VIOLATION = '23503';

/** network: サーバーから応答がなかった / restaurantGone: 付ける先のお店がもうない / ほかは RestaurantApiFailure と同じ */
export type SavedLinkApiFailure = 'network' | 'restaurantGone' | 'rejected' | 'server';

export class SavedLinkApiError extends Error {
  readonly reason: SavedLinkApiFailure;

  // DB のエラーの詳細にはリンクが入ることがある。ログに残らないよう、コードだけを受け取る。
  constructor(status: number, code: string) {
    super(`saved_links の読み書きに失敗しました（status: ${status}, code: ${code}）`);
    this.name = 'SavedLinkApiError';
    this.reason =
      status === 0
        ? 'network'
        : code === FOREIGN_KEY_VIOLATION
          ? 'restaurantGone'
          : status >= 400 && status < 500
            ? 'rejected'
            : 'server';
  }
}

export async function fetchSavedLinks(userId: string, signal: AbortSignal): Promise<SavedLink[]> {
  const { data, error, status } = await supabase
    .from('saved_links')
    .select('*')
    // 絞り込む理由と並べ方は、fetchRestaurants と同じ
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .order('id')
    .abortSignal(signal)
    .retry(false);

  if (error) throw new SavedLinkApiError(status, error.code);
  return data.map(toSavedLink);
}

/**
 * 保存するリンク。id は保存する側で決めた UUID で、同じリンクの送り直しだと分かるようにする。
 * 「あとで登録」から登録するときは、そのリンクの id を使う。
 */
export type LinkToSave = { id: string; url: string };

/**
 * リンクをお店に付ける。「あとで登録」にあったリンクなら、そこからは消える。
 *
 * 同じリンクが既にそのお店に付いているときも、付いたものとして成功にする。
 */
export async function attachLink({ id, url }: LinkToSave, restaurantId: string): Promise<void> {
  const { error, status } = await supabase
    .from('saved_links')
    .upsert({ id, url, restaurant_id: restaurantId });

  if (!error) return;
  if (error.code !== UNIQUE_VIOLATION) throw new SavedLinkApiError(status, error.code);
  // 別の行として既に付いている。「あとで登録」に残った行は、もう要らない。
  await deleteSavedLink(id);
}

/** リンクだけを「あとで登録」に入れる。同じリンクが既に入っているときも成功にする */
export async function savePendingLink({ id, url }: LinkToSave): Promise<void> {
  const { error, status } = await supabase.from('saved_links').insert({ id, url });
  if (error && error.code !== UNIQUE_VIOLATION) throw new SavedLinkApiError(status, error.code);
}

/** リンクを消す。既になかったときも成功にする */
export async function deleteSavedLink(id: string): Promise<void> {
  const { error, status } = await supabase.from('saved_links').delete().eq('id', id);
  if (error) throw new SavedLinkApiError(status, error.code);
}

function toSavedLink(row: SavedLinkRow): SavedLink {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    url: row.url,
    createdAt: row.created_at,
  };
}
