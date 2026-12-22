import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';

import { useAuth } from '@/features/auth/auth-context';
import { queryClient } from '@/lib/query-client';

/**
 * 取得したデータのキャッシュを配り、ログアウトしたらその人の分を消す。
 *
 * 前の人のデータが見えないことは、キャッシュのキーにユーザーの id を含めることで保証している
 * （人が変わればキーが変わり、前の人の分は参照されない）。ここで消すのは、
 * 使わなくなったデータをメモリに残さないため。
 */
export function UserQueryProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;

  useEffect(() => {
    if (userId === null) return;
    // クリーンアップ関数は、userId が別の値に変わったときに「前の」userId で呼ばれる。
    // 取得の途中だったものも、キャッシュから外すと結果が捨てられる。
    return () => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] === userId });
      // 保存の処理（mutation）も、送った内容を覚えている
      queryClient.getMutationCache().clear();
    };
  }, [userId]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
