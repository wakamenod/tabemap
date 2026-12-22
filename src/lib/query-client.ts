import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

/** サーバーから取得したデータのキャッシュ。アプリ全体で 1 つを共有する。 */
export const queryClient = new QueryClient();

// react-query には「画面に戻ってきたら取り直す」機能があるが、判断に使うのはブラウザの
// イベントなので、アプリでは AppState を伝えないと働かない。アプリの外（別の端末や AI）で
// 変わったデータも、これで前面に戻ったときに反映される。
// supabase.ts と同じく、一度だけ登録するためモジュールの直下に置く。
AppState.addEventListener('change', (state) => {
  focusManager.setFocused(state === 'active');
});
