import { skipToken, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import {
  fetchSavedLinks,
  SavedLinkApiError,
  type LinkToSave,
} from '@/features/saved-links/saved-link-api';
import type { SavedLink } from '@/features/saved-links/types';

const MAX_RETRIES = 2;

/** キャッシュのキー。先頭のユーザー id で、人ごとに別のデータとして扱われる。 */
export function savedLinksQueryKey(userId: string | null) {
  return [userId, 'saved-links'] as const;
}

/** ログイン中のユーザーが保存したリンクを、お店に付いているものも含めて全部取得するフック */
export function useSavedLinks() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;

  return useQuery({
    queryKey: savedLinksQueryKey(userId),
    queryFn: userId === null ? skipToken : ({ signal }) => fetchSavedLinks(userId, signal),
    retry: (failureCount, error) =>
      failureCount < MAX_RETRIES &&
      !(error instanceof SavedLinkApiError && error.reason === 'rejected'),
  });
}

/**
 * お店に付けたリンクを、取り直しを待たずに一覧へ反映する。
 * まだ一覧を取得できていないとき（undefined）は、1 件だけの一覧に見えてしまうので足さない。
 */
export function withAttachedLink(
  current: SavedLink[] | undefined,
  { id, url }: LinkToSave,
  restaurantId: string,
): SavedLink[] | undefined {
  if (!current) return undefined;
  const others = current.filter(
    (link) => link.id !== id && !(link.url === url && link.restaurantId === restaurantId),
  );
  return [{ id, url, restaurantId, createdAt: new Date().toISOString() }, ...others];
}
