import { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

/**
 * ログインとログアウトの処理。成功したときの画面の切り替えは AuthProvider が受け持つ。
 * ログイン方法を増やすときは、signInWithPassword と同じ形の関数をここに足す。
 */

export type SignInFailure = 'invalidCredentials' | 'network' | 'rateLimited' | 'unknown';

export type SignInResult = { ok: true } | { ok: false; reason: SignInFailure };

export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? { ok: false, reason: toSignInFailure(error) } : { ok: true };
  } catch (e) {
    // サーバーの応答は error で返る。例外になるのは、端末に保存できなかったときなど。
    return { ok: false, reason: toSignInFailure(e) };
  }
}

function toSignInFailure(error: unknown): SignInFailure {
  // message は変わりうるので、code や status で見分ける
  if (isAuthApiError(error)) {
    if (error.code === 'invalid_credentials') return 'invalidCredentials';
    if (error.status === 429) return 'rateLimited';
  }
  // 同じ種類のエラーにはサーバー側の障害（5xx）も含まれる。応答がなかったときだけ status が 0 になる。
  if (isAuthRetryableFetchError(error) && error.status === 0) return 'network';

  console.warn('ログインに失敗しました', error);
  return 'unknown';
}

/**
 * この端末だけをログアウトする。端末からセッションを消せなかったときは例外を投げる。
 */
export async function signOut(): Promise<void> {
  // 既定の scope は 'global' で、他の端末もログアウトしてしまう。さらに 'global' は
  // 通信できないとセッションが端末に残る。'local' は先に端末から消し、その後でサーバーに伝える。
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  // サーバーに伝えられなかっただけなら、端末からは消えているので成功として扱う
  if (error) console.warn('ログアウトをサーバーに伝えられませんでした', error);
}
