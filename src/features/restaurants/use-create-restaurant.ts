import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { createRestaurant } from '@/features/restaurants/restaurant-api';
import type { Restaurant } from '@/features/restaurants/types';
import { restaurantsQueryKey } from '@/features/restaurants/use-restaurants';

/** お店を登録し、成功したら一覧に反映するフック。失敗しても自動では送り直さない。 */
export function useCreateRestaurant() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createRestaurant,
    onSuccess: (created) => {
      // 返ってきた行を、取り直しを待たずに一覧へ足す。登録の直後に通信が切れても表示できる。
      // まだ一覧を取得できていないとき（undefined）は、1 件だけの一覧に見えてしまうので足さない。
      queryClient.setQueryData<Restaurant[]>(restaurantsQueryKey(userId), (current) =>
        current ? [created, ...current.filter(({ id }) => id !== created.id)] : undefined,
      );
    },
    // 成功でも失敗でも、サーバーと合わせるため裏で取り直す。
    // 失敗に見えても、応答が届かなかっただけで登録はできていることがある。
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: restaurantsQueryKey(userId) });
    },
  });
}
