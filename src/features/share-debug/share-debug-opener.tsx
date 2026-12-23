import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import {
  readReceivedShare,
  recordShareLaunch,
  useReceivedShare,
} from '@/features/share-debug/received-share';

/** 共有で何か届いていたら、仮の確認画面を開く。表示するものはない */
export function ShareDebugOpener() {
  const router = useRouter();
  const { launch, payloads, error } = useReceivedShare();
  const hasShare = launch !== null || payloads.length > 0 || error !== null;

  useEffect(() => {
    readReceivedShare();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        // 拡張は、中身を保存してからアプリを開く。アプリが開かなかったときも、
        // 手で開けばここで読める。
        readReceivedShare();
      } else if (state === 'background') {
        // 次に手で開いたときに、前の共有の開き方を出さない
        recordShareLaunch(null);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (hasShare) router.navigate('/share-debug');
  }, [hasShare, router]);

  return null;
}
