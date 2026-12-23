import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import {
  PlaceSearchError,
  roundForSearch,
  searchPlaces,
  type Place,
} from '@/features/places/place-api';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { distanceKm, type Coordinates } from '@/lib/geo';

/** 入力がこれだけ止まったら検索する（ミリ秒） */
const DEBOUNCE_MS = 300;
const MAX_PLACES = 5;
const MAX_RETRIES = 1;
/** 候補のデータは数か月に 1 度しか変わらないので、しばらくは同じ入力で検索し直さない */
const STALE_MS = 5 * 60 * 1000;

/** distanceKm: 現在地からの距離。現在地が分からなければ null */
export type PlaceCandidate = Place & { distanceKm: number | null };

export type PlaceSearchState =
  /** まだ 1 度も結果が届いていない */
  | { status: 'waiting' }
  /** isPrevious: 次の結果を待つ間、前の入力の候補を出している */
  | { status: 'success'; candidates: PlaceCandidate[]; isPrevious: boolean }
  | { status: 'failed' };

/**
 * 店名からお店の候補を探すフック。
 *
 * queries は試す順の検索の語。前のものが 0 件だったときだけ、次を試す。入力中の店名なら 1 つ。
 * currentCoords は端末の正確な現在地（分からなければ null）。サーバーには丸めて送る。
 * 前の候補を覚えているので、別の入力として始め直すときは、使う側のコンポーネントごと作り直す。
 */
export function usePlaceSearch(
  queries: readonly string[],
  currentCoords: Coordinates | null,
): PlaceSearchState {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const near = currentCoords && roundForSearch(currentCoords);
  // 空白の数だけが違う入力は、同じものとして扱う
  // 配列は描画のたびに別のものになるので、1 つの文字列にして比べる
  const joined = queries.map((query) => query.trim().replace(/\s+/g, ' ')).join('\n');
  const debounced = useDebouncedValue(joined, DEBOUNCE_MS);

  const { data, isError, isPlaceholderData } = useQuery({
    queryKey: [userId, 'places', debounced, near] as const,
    // signal を渡しておくと、入力が変わって要らなくなった検索は react-query が中断する
    queryFn:
      userId === null || !debounced
        ? skipToken
        : ({ signal }) => searchInOrder(debounced.split('\n'), near, signal),
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    retry: (failureCount, error) =>
      failureCount < MAX_RETRIES && !(error instanceof PlaceSearchError && error.isRejected),
  });

  if (isError) return { status: 'failed' };
  if (!data) return { status: 'waiting' };
  return {
    status: 'success',
    // 距離は、丸めた位置ではなく端末の中の位置から求める
    candidates: data.map((place) => ({
      ...place,
      distanceKm: currentCoords && distanceKm(currentCoords, place.coords),
    })),
    isPrevious: isPlaceholderData,
  };
}

async function searchInOrder(
  queries: readonly string[],
  near: Coordinates | null,
  signal: AbortSignal,
): Promise<Place[]> {
  for (const query of queries) {
    const places = await searchPlaces({ query, near, limit: MAX_PLACES }, signal);
    if (places.length > 0) return places;
  }
  return [];
}
