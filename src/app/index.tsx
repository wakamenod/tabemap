import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView from 'react-native-maps';

import { CurrentLocationButton } from '@/components/current-location-button';
import { NoticeBanner } from '@/components/notice-banner';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { regionFromCoordinates } from '@/lib/geo';

/** 地図に収める半径（km） */
const RADIUS_KM = 5;

/** 現在地が使えないときの表示位置（東京駅） */
const FALLBACK_REGION = regionFromCoordinates(
  { latitude: 35.681236, longitude: 139.767125 },
  RADIUS_KM,
);

const NOTICE: Record<string, string> = {
  denied: '位置情報が許可されていないため、現在地を表示できません。設定アプリから許可できます。',
  error: '現在地を取得できませんでした。',
};

export default function MapScreen() {
  const location = useCurrentLocation();

  // ref は「再レンダリングを起こさずに値を持ち続けたい」ときの入れ物。
  // MapView の実体を掴んで animateToRegion() を呼ぶために使う。
  const mapRef = useRef<MapView | null>(null);
  // ユーザーが自分で地図を動かしたかどうか。state にすると値の更新で
  // 再レンダリングが走ってしまうが、描画には影響しない情報なので ref が適切。
  const userMovedMapRef = useRef(false);

  // MapView のネイティブ側の初期化が終わる前に animateToRegion() を呼んでも
  // 命令が捨てられてしまうため、onMapReady を待ってから動かす。
  const [isMapReady, setIsMapReady] = useState(false);

  const coords = location.status === 'granted' ? location.coords : null;

  // 現在地が取れたら（かつユーザーがまだ地図を触っていなければ）そこへ移動する。
  useEffect(() => {
    if (!isMapReady || !coords || userMovedMapRef.current) return;
    mapRef.current?.animateToRegion(regionFromCoordinates(coords, RADIUS_KM), 600);
  }, [isMapReady, coords]);

  const handleRecenter = useCallback(() => {
    if (!coords) return;
    userMovedMapRef.current = false;
    mapRef.current?.animateToRegion(regionFromCoordinates(coords, RADIUS_KM), 400);
  }, [coords]);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={FALLBACK_REGION}
        showsUserLocation
        showsMyLocationButton={false}
        onMapReady={() => setIsMapReady(true)}
        onPanDrag={() => {
          userMovedMapRef.current = true;
        }}
      />

      {location.status in NOTICE && (
        <View style={styles.noticeSlot} pointerEvents="none">
          <NoticeBanner message={NOTICE[location.status]} />
        </View>
      )}

      <View style={styles.buttonSlot}>
        <CurrentLocationButton onPress={handleRecenter} disabled={!coords} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    // MapView は明示的なサイズがないと高さ 0 で描画されないため flex: 1 を必ず与える
    flex: 1,
  },
  // 地図の上に重ねる要素は position: 'absolute' で配置する。
  noticeSlot: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
  },
  buttonSlot: {
    position: 'absolute',
    right: 16,
    bottom: 32,
  },
});
