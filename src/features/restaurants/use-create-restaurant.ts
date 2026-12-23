import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-context';
import { createRestaurant, type NewRestaurant } from '@/features/restaurants/restaurant-api';
import type { Restaurant } from '@/features/restaurants/types';
import { restaurantsQueryKey } from '@/features/restaurants/use-restaurants';
import { attachLink, type LinkToSave } from '@/features/saved-links/saved-link-api';
import type { SavedLink } from '@/features/saved-links/types';
import { savedLinksQueryKey, withAttachedLink } from '@/features/saved-links/use-saved-links';

/** お店は登録できたが、リンクを付けられなかった */
export class LinkNotAttachedError extends Error {
  constructor(cause: unknown) {
    super('お店は登録しましたが、リンクを付けられませんでした', { cause });
    this.name = 'LinkNotAttachedError';
  }
}

type NewRestaurantWithLink = NewRestaurant & {
  /** 一緒に保存するリンク。なければ null */
  link: LinkToSave | null;
};

/**
 * お店、リンクの順に送る。途中で失敗しても、同じ id で全部を送り直せば、どちらも 1 件になる。
 */
async function createRestaurantWithLink({ link, ...restaurant }: NewRestaurantWithLink) {
  const created = await createRestaurant(restaurant);
  if (link) {
    try {
      await attachLink(link, created.id);
    } catch (e) {
      throw new LinkNotAttachedError(e);
    }
  }
  return created;
}

/** お店を登録し、成功したら一覧に反映するフック。失敗しても自動では送り直さない。 */
export function useCreateRestaurant() {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createRestaurantWithLink,
    onSuccess: (created, { link }) => {
      // 返ってきた行を、取り直しを待たずに一覧へ足す。登録の直後に通信が切れても表示できる。
      // まだ一覧を取得できていないとき（undefined）は、1 件だけの一覧に見えてしまうので足さない。
      queryClient.setQueryData<Restaurant[]>(restaurantsQueryKey(userId), (current) =>
        current ? [created, ...current.filter(({ id }) => id !== created.id)] : undefined,
      );
      if (link) {
        queryClient.setQueryData<SavedLink[]>(savedLinksQueryKey(userId), (current) =>
          withAttachedLink(current, link, created.id),
        );
      }
    },
    // 成功でも失敗でも、サーバーと合わせるため裏で取り直す。
    // 失敗に見えても、応答が届かなかっただけで登録はできていることがある。
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: restaurantsQueryKey(userId) });
      queryClient.invalidateQueries({ queryKey: savedLinksQueryKey(userId) });
    },
  });
}
