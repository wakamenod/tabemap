import { skipToken, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { fetchRestaurants, RestaurantApiError } from '@/features/restaurants/restaurant-api';

const MAX_RETRIES = 2;

/** 一覧のキャッシュのキー。先頭のユーザー id で、人ごとに別のデータとして扱われる。 */
export function restaurantsQueryKey(userId: string | null) {
  return [userId, 'restaurants'] as const;
}

/**
 * ログイン中のユーザーのお店を取得するフック。
 * 同じキーで使う限り、複数の画面から呼んでも通信とデータは共有される。
 */
export function useRestaurants() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;

  return useQuery({
    queryKey: restaurantsQueryKey(userId),
    // skipToken を渡すと取得しない。ログアウトした直後、画面が消えるまでの間に通る。
    queryFn: userId === null ? skipToken : ({ signal }) => fetchRestaurants(userId, signal),
    // 何度試しても同じ結果になる失敗は、待たせずにすぐ知らせる
    retry: (failureCount, error) =>
      failureCount < MAX_RETRIES &&
      !(error instanceof RestaurantApiError && error.reason === 'rejected'),
  });
}
