import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

/**
 * ログイン状態。useCurrentLocation と同じく、判別可能なユニオン型にまとめて
 * 「復元中なのにセッションがある」のような、ありえない組み合わせを作れなくする。
 */
export type AuthState =
  /** 端末に保存したセッションを確認している */
  | { status: 'restoring' }
  | { status: 'signedIn'; session: Session }
  /** restoreFailed: 元から未ログインなのではなく、確認できなかったために未ログインとして扱っている */
  | { status: 'signedOut'; restoreFailed: boolean };

// Context は、途中のコンポーネントに props で渡さなくても、
// Provider の内側ならどこからでも同じ値を読めるようにする仕組み。
// 既定値の null は「Provider の外で読まれた」ことを見分けるために使う。
const AuthContext = createContext<AuthState | null>(null);

/**
 * ログイン状態を 1 か所で持ち、内側の画面に配る。
 *
 * 状態を変えるのは supabase からの通知だけにしている。ログインやログアウトの処理
 * （auth-actions.ts）は supabase を呼ぶだけで済み、ログイン方法が増えてもここは変わらない。
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'restoring' });

  useEffect(() => {
    let cancelled = false;

    // 注意: このコールバックを async にしたり、中で supabase の処理を待ったりしないこと。
    // supabase 側はコールバックの終了を待つので、互いに待ち合って止まることがある。
    // ここでは受け取った値を state に入れるだけにする。
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // 起動時の INITIAL_SESSION は、復元に失敗しても「セッションなし」と区別できず、
      // 保存領域が読めないときは届きもしない。起動時の判定は下の getSession() で行う。
      if (event === 'INITIAL_SESSION') return;
      setState(toAuthState(session));
    });

    async function restore() {
      let restored: AuthState;
      try {
        const { data, error } = await supabase.auth.getSession();
        // 期限切れのセッションを通信できずに更新できなかったときなどは error が入る
        restored = error ? { status: 'signedOut', restoreFailed: true } : toAuthState(data.session);
      } catch (e) {
        // 端末の安全な領域が読めないときなど。ここで拾わないと復元中のまま止まる。
        console.warn('セッションを復元できませんでした', e);
        restored = { status: 'signedOut', restoreFailed: true };
      }
      if (cancelled) return;
      // 待っている間に通知が届いていれば、そちらの方が新しいので上書きしない
      setState((current) => (current.status === 'restoring' ? restored : current));
    }

    restore();

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext value={state}>{children}</AuthContext>;
}

/** ログイン状態を読む。値が変わると、このフックを使っているコンポーネントが再レンダリングされる。 */
export function useAuth(): AuthState {
  const state = use(AuthContext);
  if (state === null) {
    throw new Error('useAuth は AuthProvider の内側で使ってください');
  }
  return state;
}

function toAuthState(session: Session | null): AuthState {
  return session ? { status: 'signedIn', session } : { status: 'signedOut', restoreFailed: false };
}
