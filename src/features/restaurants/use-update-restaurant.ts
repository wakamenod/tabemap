import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { updateRestaurant } from '@/features/restaurants/restaurant-api';
import type { Restaurant } from '@/features/restaurants/types';
import { restaurantsQueryKey } from '@/features/restaurants/use-restaurants';

/** お店を変更し、成功したら一覧に反映するフック。失敗しても自動では送り直さない。 */
export function useUpdateRestaurant() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateRestaurant,
    onSuccess: (updated) => {
      // 返ってきた行で、取り直しを待たずに一覧を置き換える
      queryClient.setQueryData<Restaurant[]>(restaurantsQueryKey(userId), (current) =>
        current?.map((restaurant) => (restaurant.id === updated.id ? updated : restaurant)),
      );
    },
    // 失敗に見えても、応答が届かなかっただけで変更はできていることがある。
    // 既に削除されていたときも、これで一覧から消える。
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: restaurantsQueryKey(userId) });
    },
  });
}
