import { skipToken, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { fetchSavedLinks, SavedLinkApiError } from '@/features/saved-links/saved-link-api';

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
