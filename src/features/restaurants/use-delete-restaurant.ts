import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { deleteRestaurant } from '@/features/restaurants/restaurant-api';
import type { Restaurant } from '@/features/restaurants/types';
import { restaurantsQueryKey } from '@/features/restaurants/use-restaurants';
import { savedLinksQueryKey } from '@/features/saved-links/use-saved-links';

/** お店を削除し、成功したら一覧から外すフック。失敗しても自動では送り直さない。 */
export function useDeleteRestaurant() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const queryClient = useQueryClient();

  return useMutation({
    // id だけでなくお店ごと受け取る。一覧から外した後も、画面が閉じるまでの間は
    // variables（渡した値）を使って表示を続けられる。
    mutationFn: ({ id }: Restaurant) => deleteRestaurant(id),
    onSuccess: (_, { id }) => {
      queryClient.setQueryData<Restaurant[]>(restaurantsQueryKey(userId), (current) =>
        current?.filter((restaurant) => restaurant.id !== id),
      );
    },
    // 失敗に見えても、応答が届かなかっただけで削除はできていることがある
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: restaurantsQueryKey(userId) });
      // お店に付いていたリンクも、DB で一緒に消える
      queryClient.invalidateQueries({ queryKey: savedLinksQueryKey(userId) });
    },
  });
}
