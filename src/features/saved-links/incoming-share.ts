import { clearSharedPayloads, getSharedPayloads, type SharePayload } from 'expo-sharing';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { parseSharedItems, type SharedLink } from '@/features/saved-links/shared-link';

/**
 * 共有メニューから届いた中身の受け渡し。
 *
 * 共有の拡張は、中身を端末に保存してからアプリを開く。登録画面に渡すまでは端末に残るので、
 * ログインの前や入力の途中に届いても、後から開ける。
 *
 * expo-sharing の useIncomingShare と getResolvedSharedPayloadsAsync は、リンク先へ自動で
 * 通信するので使わないこと。共有文には店名や電話番号が入るので、ログにも出さない。
 */

/** 登録画面に渡した共有。画面の引数に入れると履歴に残るので、番号だけを渡してここから読む */
type OpenedShare = SharedLink & { id: string };

let opened: OpenedShare | null = null;
let openedCount = 0;

let isWaiting = false;
const listeners = new Set<() => void>();

/** 届いている共有があれば受け取り、端末からは消す。なければ null */
export function takeIncomingShare(): OpenedShare | null {
  const payloads = readPayloads();
  setWaiting(false);
  if (payloads.length === 0) return null;

  removePayloads();
  openedCount += 1;
  opened = { id: String(openedCount), ...parseSharedItems(payloads) };
  return opened;
}

export function getOpenedShare(id: string): OpenedShare | null {
  return opened?.id === id ? opened : null;
}

/** 入力の途中で開けないときに、届いているかどうかだけを調べる */
export function checkWaitingShare() {
  setWaiting(readPayloads().length > 0);
}

/** 入力の画面を閉じるのを待っている共有があるか */
export function useHasWaitingShare(): boolean {
  return useSyncExternalStore(subscribe, getIsWaiting, getIsWaiting);
}

/** ログアウトしたときに、次にログインした人に見えないように全部消す */
export function discardShares() {
  opened = null;
  setWaiting(false);
  removePayloads();
}

function readPayloads(): SharePayload[] {
  // 今は iOS だけで受け取る。Web では例外になる
  if (Platform.OS !== 'ios') return [];
  try {
    return getSharedPayloads();
  } catch {
    console.warn('共有された中身を読み取れませんでした');
    return [];
  }
}

function removePayloads() {
  if (Platform.OS !== 'ios') return;
  try {
    clearSharedPayloads();
  } catch {
    console.warn('共有された中身を消せませんでした');
  }
}

function setWaiting(next: boolean) {
  if (next === isWaiting) return;
  isWaiting = next;
  listeners.forEach((listener) => listener());
}

function getIsWaiting() {
  return isWaiting;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
