import { useRestaurants } from '@/features/restaurants/use-restaurants';

/** お店を出せない理由 */
export type RestaurantMissingReason = 'loading' | 'error' | 'notFound';

/**
 * id のお店を、一覧のデータから探すフック。
 *
 * 一覧には全部の列が入っているので、1 件だけの取得は作らない。データが 1 か所にあれば、
 * 編集や削除の結果も、一覧と詳細で食い違わない。一覧がまだないとき（直接開かれたとき）は、
 * useRestaurants が取得する。
 */
export function useRestaurant(id: string) {
  const { data, isError, isFetching, refetch } = useRestaurants();

  // 手元の一覧にないだけでは「ない」と言い切れない（別の端末で足したばかりのお店など）。
  // 取り直しに失敗したときは失敗、取り直している間は読み込み中とし、終わってから判断する。
  const missingReason: RestaurantMissingReason = isError
    ? 'error'
    : isFetching || !data
      ? 'loading'
      : 'notFound';

  return {
    restaurant: data?.find((candidate) => candidate.id === id),
    /** restaurant がないときに使う */
    missingReason,
    /** 最後の取得に失敗したか。以前のデータがあれば、restaurant は残っている */
    isError,
    isFetching,
    refetch,
  };
}
