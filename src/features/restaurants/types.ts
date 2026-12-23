import type { Coordinates } from '@/lib/geo';

/**
 * 登録したお店1件。DB の行（snake_case、lat と lng が別々）を画面で使いやすい形にしたもの。
 * 店名以外は DB で NULL になりうるので、null を許している。
 */
export type Restaurant = {
  id: string;
  name: string;
  address: string | null;
  /** 位置が登録されていないお店は null。緯度だけ、経度だけという状態は作らない */
  coords: Coordinates | null;
  /** Google Places の place_id。手入力で登録した場合は null */
  googlePlaceId: string | null;
  /** 登録のときに選んだ候補の Overture の id。手入力で登録した場合は null */
  overtureId: string | null;
  /** 1〜5。まだ行っていない（気になるだけの）お店は null */
  rating: number | null;
  comment: string | null;
  /** YYYY-MM-DD。未訪問は null */
  visitedAt: string | null;
};

/** 位置が分かっているお店。地図に出せるのはこちらだけ */
export type LocatedRestaurant = Restaurant & { coords: Coordinates };

/**
 * 戻り値の `restaurant is …` は型ガード。filter に渡すと、
 * 残った要素の coords が null でないことを TypeScript も理解する。
 */
export function hasCoords(restaurant: Restaurant): restaurant is LocatedRestaurant {
  return restaurant.coords !== null;
}
