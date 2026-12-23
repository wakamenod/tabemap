import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/auth-context';
import {
  checkWaitingShare,
  discardShares,
  takeIncomingShare,
} from '@/features/saved-links/incoming-share';

/**
 * 共有が届いていたら、登録画面を開く。表示するものはない。
 *
 * 見るのは、起動したとき、ログインしたとき、前面に戻ったとき、入力の画面を閉じたとき。
 * 開かれ方ではなく端末に残った中身で判断するので、共有からアプリが自動で開かなくても、
 * 手で開けば続きができる。
 */
export function IncomingShareOpener() {
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;
  // 入力中の画面は変えず、閉じるまで待つ
  const isEditing = pathname === '/restaurant/new' || /^\/restaurant\/[^/]+\/edit$/.test(pathname);

  // 前面に戻った回数。変わるたびに、下の effect がもう一度動く
  const [activeCount, setActiveCount] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setActiveCount((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (userId === null) return;
    // ログアウトか、別の人に替わったときに動く
    return discardShares;
  }, [userId]);

  useEffect(() => {
    // 未ログインなら端末に残しておき、ログインしてから開く
    if (userId === null) return;
    if (isEditing) {
      checkWaitingShare();
      return;
    }
    const share = takeIncomingShare();
    if (share) router.navigate({ pathname: '/restaurant/new', params: { shareId: share.id } });
  }, [userId, isEditing, activeCount, router]);

  return null;
}
