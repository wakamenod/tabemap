import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';

import { useAuth } from '@/features/auth/auth-context';
import { deleteSavedLink, SavedLinkApiError } from '@/features/saved-links/saved-link-api';
import type { SavedLink } from '@/features/saved-links/types';
import { savedLinksQueryKey } from '@/features/saved-links/use-saved-links';

/** 確認してからリンクを消すフック */
export function useDeleteSavedLink() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const queryClient = useQueryClient();

  const { mutate, isPending, variables } = useMutation({
    mutationFn: ({ id }: SavedLink) => deleteSavedLink(id),
    onSuccess: (_, { id }) => {
      queryClient.setQueryData<SavedLink[]>(savedLinksQueryKey(userId), (current) =>
        current?.filter((link) => link.id !== id),
      );
    },
    onError: (e) => {
      console.warn('リンクを消せませんでした', e);
      const isOffline = e instanceof SavedLinkApiError && e.reason === 'network';
      Alert.alert(
        'リンクを消せませんでした',
        isOffline
          ? '接続を確認して、もう一度お試しください。'
          : '時間をおいて、もう一度お試しください。',
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: savedLinksQueryKey(userId) });
    },
  });

  function confirmDelete(link: SavedLink) {
    Alert.alert('リンクを消しますか？', link.url, [
      { text: 'キャンセル', style: 'cancel' },
      { text: '消す', style: 'destructive', onPress: () => mutate(link) },
    ]);
  }

  return { confirmDelete, deletingId: isPending ? variables.id : null };
}
