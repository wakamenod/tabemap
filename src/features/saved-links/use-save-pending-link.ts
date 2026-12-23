import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { savePendingLink } from '@/features/saved-links/saved-link-api';
import { savedLinksQueryKey } from '@/features/saved-links/use-saved-links';

/** リンクだけを「あとで登録」に入れるフック。失敗しても自動では送り直さない。 */
export function useSavePendingLink() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: savePendingLink,
    // 失敗に見えても、応答が届かなかっただけで保存はできていることがある
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: savedLinksQueryKey(userId) });
    },
  });
}
