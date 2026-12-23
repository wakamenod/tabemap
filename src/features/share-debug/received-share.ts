import { clearSharedPayloads, getSharedPayloads, type SharePayload } from 'expo-sharing';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * 共有で届いた中身。仮の確認画面（src/app/share-debug.tsx）のためのもの。
 *
 * 届いた中身は端末の外に送らず、ログにも出さない。expo-sharing の useIncomingShare と
 * getResolvedSharedPayloadsAsync は、リンク先へ自動で通信するので使わないこと。
 */
type ReceivedShare = {
  /**
   * cold: 起動していない状態から共有で開いた。warm: 起動済みのところへ共有で戻ってきた。
   * null: 共有で開かれていない
   */
  launch: 'cold' | 'warm' | null;
  payloads: SharePayload[];
  error: string | null;
};

// 共有で開かれたことは、コンポーネントの外で動く +native-intent.ts で分かるので、
// React の state ではなくここに置く
let current: ReceivedShare = { launch: null, payloads: [], error: null };
const listeners = new Set<() => void>();

function update(changes: Partial<ReceivedShare>) {
  current = { ...current, ...changes };
  listeners.forEach((listener) => listener());
}

export function recordShareLaunch(launch: ReceivedShare['launch']) {
  update({ launch });
}

/** 端末に残っている中身を読み直す。通信はしない */
export function readReceivedShare() {
  if (Platform.OS !== 'ios') return;
  try {
    update({ payloads: getSharedPayloads(), error: null });
  } catch (e) {
    update({ payloads: [], error: `読み取れませんでした: ${String(e)}` });
  }
}

/** 端末から中身を消す。消せたら true */
export function clearReceivedShare(): boolean {
  try {
    clearSharedPayloads();
  } catch (e) {
    update({ error: `消せませんでした: ${String(e)}` });
    return false;
  }
  update({ launch: null, payloads: [], error: null });
  return true;
}

export function useReceivedShare(): ReceivedShare {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}
