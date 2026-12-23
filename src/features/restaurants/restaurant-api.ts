import type { RestaurantFormValues } from '@/features/restaurants/restaurant-form-schema';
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

/** 変更しようとしたお店が、もうない（別の端末などで削除された） */
export class RestaurantNotFoundError extends Error {
  constructor(id: string) {
    super(`対象のお店がありません（id: ${id}）`);
    this.name = 'RestaurantNotFoundError';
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

export type NewRestaurant = {
  /** 登録する側で決めた id（UUID）。同じお店の送り直しだと分かるようにするため */
  id: string;
  values: RestaurantFormValues;
};

/**
 * お店を登録し、保存された行を返す。
 *
 * 通信が途中で切れると、サーバーでは保存できたのに失敗に見えることがある。もう一度送ると
 * 同じお店が 2 件になるので、insert ではなく upsert を使い、同じ id の行があれば上書きする。
 * 上書きできるのも、RLS により本人の行だけ。
 */
export async function createRestaurant({ id, values }: NewRestaurant): Promise<Restaurant> {
  const { data, error, status } = await supabase
    .from('restaurants')
    // user_id は送らない。DB の既定値で、ログイン中のユーザーの id が入る。
    .upsert({
      id,
      name: values.name,
      // 未入力は、空文字ではなく NULL として保存する
      address: values.address || null,
      lat: values.coords?.latitude ?? null,
      lng: values.coords?.longitude ?? null,
      overture_id: values.overtureId,
      rating: values.rating,
      comment: values.comment || null,
    })
    // select() を付けないと、保存した行は返ってこない
    .select()
    .single();

  if (error) throw new RestaurantApiError(status, error);
  return toRestaurant(data);
}

export type RestaurantUpdate = {
  id: string;
  /** 変更する項目だけ。1 つ以上あること */
  changes: Partial<RestaurantFormValues>;
};

/**
 * お店の一部の項目を変更し、変更後の行を返す。もう存在しなければ RestaurantNotFoundError。
 *
 * 登録と違って upsert は使わない。削除済みのお店を、もう一度作ってしまうため。
 */
export async function updateRestaurant({ id, changes }: RestaurantUpdate): Promise<Restaurant> {
  const { name, address, coords, rating, comment } = changes;
  const { data, error, status } = await supabase
    .from('restaurants')
    // undefined の列は送られず、今の値のまま残る。編集で変えない列（overture_id など）も同じ。
    .update({
      name,
      address: address === undefined ? undefined : address || null,
      lat: coords === undefined ? undefined : (coords?.latitude ?? null),
      lng: coords === undefined ? undefined : (coords?.longitude ?? null),
      rating,
      comment: comment === undefined ? undefined : comment || null,
    })
    .eq('id', id)
    // 対象が 0 行でもエラーにはならない。変更できた行を返してもらい、あったかどうかで見分ける。
    .select()
    // single() と違い、0 行のときはエラーではなく null になる
    .maybeSingle();

  if (error) throw new RestaurantApiError(status, error);
  if (!data) throw new RestaurantNotFoundError(id);
  return toRestaurant(data);
}

/**
 * お店を削除する。既になかったとき（対象が 0 行）も、消えたものとして成功にする。
 *
 * 0 行になるのは「行がない」か「RLS で見えない」とき。RLS の条件は参照と削除で同じなので、
 * 見えているのに消せない行はない。その前提が崩れても、削除の後に一覧を取り直す
 * （use-delete-restaurant.ts）ので、残っている行は一覧に戻ってくる。
 */
export async function deleteRestaurant(id: string): Promise<void> {
  const { data, error, status } = await supabase
    .from('restaurants')
    .delete()
    .eq('id', id)
    // 付けないと、消した行が返らず、0 行だったことに気づけない
    .select('id');

  if (error) throw new RestaurantApiError(status, error);
  if (data.length === 0) console.warn('削除しようとしたお店は、既にありませんでした', id);
}

function toRestaurant(row: RestaurantRow): Restaurant {
  return {
    id: row.id,
    name: row.name,
    // 空文字も「なし」として扱い、画面側は null だけを気にすればよいようにする
    address: row.address || null,
    coords: toCoords(row.lat, row.lng),
    googlePlaceId: row.google_place_id,
    overtureId: row.overture_id,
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
