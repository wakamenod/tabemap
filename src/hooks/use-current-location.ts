import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

/**
 * 現在地取得の状態。
 * 「読み込み中フラグ」「エラー文字列」「座標」を別々の useState で持つと、
 * `loading: true` なのに `coords` も入っている、のような"ありえない組み合わせ"が
 * 表現できてしまう。状態を1つの判別可能なユニオン型にまとめると、
 * 画面側は status を switch するだけで漏れなく分岐できる。
 */
export type LocationState =
  | { status: 'loading' }
  | { status: 'granted'; coords: Coordinates }
  | { status: 'denied' }
  | { status: 'error'; message: string };

/**
 * 現在地を一度だけ取得するフック。
 *
 * 精度は Balanced（約100m）を指定している。半径数kmの地図を表示する用途では
 * それで十分で、High 以上を指定すると測位に時間がかかり電池も余計に使うため。
 */
export function useCurrentLocation(): LocationState {
  const [state, setState] = useState<LocationState>({ status: 'loading' });

  useEffect(() => {
    // アンマウント後に setState してしまうのを防ぐためのフラグ。
    // 非同期処理が終わる前に画面を離れるケースで必要になる。
    let cancelled = false;

    async function fetchLocation() {
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;

        if (!granted) {
          setState({ status: 'denied' });
          return;
        }

        // 測位には数秒かかることがあるので、まず OS がキャッシュしている
        // 最後の位置を即座に表示し、その後に実測値で上書きする。
        const lastKnown = await Location.getLastKnownPositionAsync();
        if (cancelled) return;
        if (lastKnown) {
          setState({ status: 'granted', coords: toCoordinates(lastKnown) });
        }

        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled) return;
        setState({ status: 'granted', coords: toCoordinates(current) });
      } catch (e) {
        if (cancelled) return;
        setState({
          status: 'error',
          message: e instanceof Error ? e.message : '現在地を取得できませんでした',
        });
      }
    }

    fetchLocation();

    // クリーンアップ関数。この useEffect が破棄されるときに React が呼ぶ。
    return () => {
      cancelled = true;
    };
    // 依存配列が空 = マウント時に一度だけ実行する
  }, []);

  return state;
}

function toCoordinates(location: Location.LocationObject): Coordinates {
  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
  };
}
