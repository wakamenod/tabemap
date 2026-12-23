import { isMappableCoordinates, type Coordinates } from '@/lib/geo';
import { supabase } from '@/lib/supabase';

/** お店の候補の検索。DB の関数の形を知っているのはこのファイルだけにする。 */

/** 検索で見つかったお店の候補 */
export type Place = {
  /** Overture の id。データの版が変わると、別のものになることがある */
  id: string;
  name: string;
  /** 分からなければ空文字 */
  address: string;
  coords: Coordinates;
};

export class PlaceSearchError extends Error {
  /** 送り直しても同じ結果になる失敗か（権限がないなど） */
  readonly isRejected: boolean;

  // 検索した店名と位置は、ログに残らないように、メッセージに入れない
  constructor(status: number, cause: unknown) {
    super(`お店の候補を検索できませんでした（status: ${status}）`, { cause });
    this.name = 'PlaceSearchError';
    this.isRejected = status >= 400 && status < 500;
  }
}

type PlaceSearchParams = {
  query: string;
  /** 近い順に並べるための位置。必ず roundForSearch で丸めたものを渡す */
  near: Coordinates | null;
  limit: number;
};

export async function searchPlaces(
  { query, near, limit }: PlaceSearchParams,
  signal: AbortSignal,
): Promise<Place[]> {
  const { data, error, status } = await supabase
    // rpc は POST で送るので、店名と位置は URL に入らず、サーバーのアクセスログにも残らない
    .rpc('search_places', {
      q: query,
      near_lat: near?.latitude,
      near_lng: near?.longitude,
      lim: limit,
    })
    .abortSignal(signal)
    // 再試行は react-query に任せる
    .retry(false);

  if (error) throw new PlaceSearchError(status, error);
  return (
    data
      .map(({ id, name, address, lat, lng }) => ({
        id,
        name,
        address: address.trim(),
        coords: { latitude: lat, longitude: lng },
      }))
      // ありえない値を地図に渡すと、アプリごと落ちることがある
      .filter(({ coords }) => isMappableCoordinates(coords))
  );
}

/**
 * 現在地を、サーバーに送ってよい粗さ（小数 2 桁、約 1km）に丸める。
 * 近い順に並べるにはこれで足り、詳しい居場所を端末の外に出さずに済む。
 */
export function roundForSearch({ latitude, longitude }: Coordinates): Coordinates {
  return { latitude: roundTo2(latitude), longitude: roundTo2(longitude) };
}

function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}
