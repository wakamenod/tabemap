import { useEffect, useRef, useState } from 'react';

import type { Coordinates } from '@/lib/geo';
import { geocodeAddress } from '@/lib/geocode';

export type AddressSearchState =
  | { status: 'idle' }
  | { status: 'searching' }
  /** address: 位置と組になっている住所。あとで住所が書き換えられたことに気づくために持つ */
  | { status: 'found'; address: string }
  | { status: 'notFound' }
  | { status: 'failed' };

/** 住所から位置を探し、見つかったら onFound を呼ぶフック */
export function useAddressSearch(onFound: (coords: Coordinates) => void) {
  const [state, setState] = useState<AddressSearchState>({ status: 'idle' });
  // 何回目の検索か。待っている間に地図を押すなどして番号が進んでいたら、
  // 古い検索の結果なので捨てる（後から届いて、選び直した位置を上書きしないため）。
  const latestRef = useRef(0);

  // 画面を閉じた後に届いた結果も捨てる
  useEffect(() => {
    return () => {
      latestRef.current += 1;
    };
  }, []);

  async function search(address: string) {
    latestRef.current += 1;
    const current = latestRef.current;
    setState({ status: 'searching' });

    let next: AddressSearchState;
    let coords: Coordinates | null = null;
    try {
      coords = await geocodeAddress(address);
      next = coords ? { status: 'found', address } : { status: 'notFound' };
    } catch (e) {
      console.warn('住所から位置を探せませんでした', e);
      next = { status: 'failed' };
    }

    if (latestRef.current !== current) return;
    setState(next);
    if (coords) onFound(coords);
  }

  /** 検索をやめて、住所と位置が別の方法（お店の候補）でそろったものとして扱う */
  function markFound(address: string) {
    latestRef.current += 1;
    setState({ status: 'found', address });
  }

  /** 検索をやめて、結果の表示も消す */
  function reset() {
    latestRef.current += 1;
    setState({ status: 'idle' });
  }

  return { state, search, markFound, reset };
}
