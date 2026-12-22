import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Database } from '@/lib/database.types';
import { secureSessionStorage } from '@/lib/secure-session-storage';

// Expo はビルド時に process.env.EXPO_PUBLIC_… という記述を値に置き換える。
// process.env[name] や分割代入では置き換わらないので、名前をそのまま書く。
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Supabase の接続情報がありません。.env.example を .env.local にコピーし、' +
      'EXPO_PUBLIC_SUPABASE_URL と EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY を設定してから、' +
      '開発サーバーを再起動してください。',
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: secureSessionStorage,
    persistSession: true,
    autoRefreshToken: true,
    // ブラウザ用の機能（URL に付いたログイン結果の読み取り）。アプリには URL がない。
    detectSessionInUrl: false,
  },
});

// ブラウザ以外では、supabase-js は画面が前面にあるかを判断できず、裏でも更新を続ける。
// そこで AppState に合わせて動かす。二重に登録しないよう、コンポーネントの中ではなく
// 一度だけ実行されるモジュールの直下に置く。
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
