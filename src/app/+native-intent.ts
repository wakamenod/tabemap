/**
 * アプリの外から開かれた URL を、画面の URL に直す（expo-router の決まった名前のファイル）。
 *
 * 共有の拡張は tabemap://expo-sharing を開くが、その名前の画面はない。登録画面は、
 * IncomingShareOpener が届いた中身を見て開く。
 */
export function redirectSystemPath({ path, initial }: { path: string | null; initial: boolean }) {
  if (!path || !isShareUrl(path)) return path;
  // 未起動なら地図から始める。起動済みなら null を返して、今の画面を保つ。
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
