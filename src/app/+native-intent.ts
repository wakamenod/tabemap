import { recordShareLaunch } from '@/features/share-debug/received-share';

/**
 * アプリの外から開かれた URL を、画面の URL に直す（expo-router の決まった名前のファイル）。
 * 共有の拡張は tabemap://expo-sharing を開くが、その名前の画面はない。
 */
export function redirectSystemPath({ path, initial }: { path: string | null; initial: boolean }) {
  if (!path || !isShareUrl(path)) return path;

  recordShareLaunch(initial ? 'cold' : 'warm');
  // 未起動なら最初の画面から始める。起動済みなら null を返して、今の画面を保つ。
  return initial ? '/' : null;
}

function isShareUrl(path: string): boolean {
  try {
    return new URL(path).hostname === 'expo-sharing';
  } catch {
    // URL ではなくパスだけのとき
    return false;
  }
}
