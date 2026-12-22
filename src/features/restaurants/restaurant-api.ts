import type { Restaurant } from '@/features/restaurants/types';
import type { Database } from '@/lib/database.types';
import { isMappableCoordinates } from '@/lib/geo';
import { supabase } from '@/lib/supabase';

/** restaurants テーブルの読み書き。DB の形を知っているのはこのファイルだけにする。 */

type RestaurantRow = Database['public']['Tables']['restaurants']['Row'];

/** network: サーバーから応答がなかった / rejected: 何度送っても通らない（権限など） / server: それ以外 */
export type RestaurantApiFailure = 'network' | 'rejected' | 'server';

export class RestaurantApiError extends Error {
  readonly reason: RestaurantApiFailure;

  constructor(status: number, cause: unknown) {
    super(`restaurants の読み書きに失敗しました（status: ${status}）`, { cause });
    this.name = 'RestaurantApiError';
    // supabase-js は、応答がなかったときに status を 0 にする
    this.reason = status === 0 ? 'network' : status >= 400 && status < 500 ? 'rejected' : 'server';
  }
}

export async function fetchRestaurants(userId: string, signal: AbortSignal): Promise<Restaurant[]> {
  const { data, error, status } = await supabase
    .from('restaurants')
    .select('*')
    // 他人の行は RLS が返さないので、守りとしては不要。「誰の一覧か」をここでも指定しておくと、
    // 取得中にアカウントが替わっても、別の人の行がこのユーザーのキャッシュに入らない。
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    // 登録日時が同じ行の順番が、取得のたびに入れ替わらないようにする
    .order('id')
    .abortSignal(signal)
    // 再試行は react-query に任せる。両方が行うと、回数が掛け算になる。
    .retry(false);

  // supabase-js は失敗しても例外を投げない。react-query は例外で失敗を知るので、投げ直す。
  if (error) throw new RestaurantApiError(status, error);
  return data.map(toRestaurant);
}

function toRestaurant(row: RestaurantRow): Restaurant {
  return {
    id: row.id,
    name: row.name,
    // 空文字も「なし」として扱い、画面側は null だけを気にすればよいようにする
    address: row.address || null,
    coords: toCoords(row.lat, row.lng),
    googlePlaceId: row.google_place_id,
    rating: row.rating,
    comment: row.comment || null,
    visitedAt: row.visited_at,
  };
}

function toCoords(lat: number | null, lng: number | null): Restaurant['coords'] {
  if (lat === null || lng === null) return null;
  const coords = { latitude: lat, longitude: lng };
  // DB では範囲を制限していない。ありえない値を地図に渡すとアプリごと落ちることがある。
  return isMappableCoordinates(coords) ? coords : null;
}
