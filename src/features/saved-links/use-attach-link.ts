import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { attachLink, type LinkToSave } from '@/features/saved-links/saved-link-api';
import type { SavedLink } from '@/features/saved-links/types';
import { savedLinksQueryKey, withAttachedLink } from '@/features/saved-links/use-saved-links';

/** 登録済みのお店にリンクを付けるフック。失敗しても自動では送り直さない。 */
export function useAttachLink() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ link, restaurantId }: { link: LinkToSave; restaurantId: string }) =>
      attachLink(link, restaurantId),
    onSuccess: (_, { link, restaurantId }) => {
      queryClient.setQueryData<SavedLink[]>(savedLinksQueryKey(userId), (current) =>
        withAttachedLink(current, link, restaurantId),
      );
    },
    // 失敗に見えても、応答が届かなかっただけで付いていることがある
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: savedLinksQueryKey(userId) });
    },
  });
}
