import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';

import type { AddressSearchState } from '@/hooks/use-address-search';
import { regionFromCoordinates, TOKYO_STATION, type Coordinates } from '@/lib/geo';

/** お店の位置が合っているかを確かめる広さ（km） */
const PIN_RADIUS_KM = 0.3;
/** 位置が決まる前に見せる広さ（km）。地図から探せるよう、少し広くする */
const BROWSE_RADIUS_KM = 1.5;

type Props = {
  address: string;
  value: Coordinates | null;
  /** 位置が決まる前に見せる場所。分からなければ null */
  currentCoords: Coordinates | null;
  searchState: AddressSearchState;
  onSearch: () => void;
  /** 地図が押された */
  onPick: (coords: Coordinates) => void;
  onClear: () => void;
  disabled?: boolean;
};

/** お店の位置を、住所からの検索か、地図を押すことで決める。お店の候補から決まった位置も表示する */
export function LocationPicker({
  address,
  value,
  currentCoords,
  searchState,
  onSearch,
  onPick,
  onClear,
  disabled = false,
}: Props) {
  const mapRef = useRef<MapView | null>(null);
  const [isMapReady, setIsMapReady] = useState(false);
  // 自分で地図を動かした後や、位置が決まった後は、現在地へ動かさない
  const keepRegionRef = useRef(value !== null);
  // 位置が決まっているお店の編集では、その場所から始める
  const [initialRegion] = useState(() =>
    value
      ? regionFromCoordinates(value, PIN_RADIUS_KM)
      : regionFromCoordinates(TOKYO_STATION, BROWSE_RADIUS_KM),
  );

  useEffect(() => {
    if (!isMapReady || !currentCoords || keepRegionRef.current) return;
    mapRef.current?.animateToRegion(regionFromCoordinates(currentCoords, BROWSE_RADIUS_KM), 0);
  }, [isMapReady, currentCoords]);

  // 住所やお店の候補から決まったときだけ、その場所へ寄る。地図を押して決めたときは、
  // もう見えている場所なので動かさない。
  const foundAddress = searchState.status === 'found' ? searchState.address : null;
  useEffect(() => {
    if (foundAddress === null || !value) return;
    keepRegionRef.current = true;
    mapRef.current?.animateToRegion(regionFromCoordinates(value, PIN_RADIUS_KM), 400);
  }, [foundAddress, value]);

  function handlePressMap(event: MapPressEvent) {
    if (disabled) return;
    keepRegionRef.current = true;
    onPick(event.nativeEvent.coordinate);
  }

  const isSearching = searchState.status === 'searching';
  const canSearch = address.trim() !== '' && !isSearching && !disabled;

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="住所から位置を探す"
        accessibilityState={{ disabled: !canSearch, busy: isSearching }}
        onPress={onSearch}
        disabled={!canSearch}
        style={({ pressed }) => [
          styles.searchButton,
          !canSearch && styles.searchButtonDisabled,
          pressed && styles.pressed,
        ]}
      >
        {isSearching ? (
          <ActivityIndicator />
        ) : (
          <Text style={[styles.searchText, !canSearch && styles.searchTextDisabled]}>
            住所から位置を探す
          </Text>
        )}
      </Pressable>

      <Text style={styles.message} accessibilityLiveRegion="polite">
        {locationMessage(address, value, searchState)}
      </Text>

      <View style={styles.mapFrame}>
        <MapView
          ref={mapRef}
          style={styles.map}
          accessibilityLabel="お店の位置を決める地図"
          initialRegion={initialRegion}
          showsUserLocation
          showsMyLocationButton={false}
          // 誤操作で傾いたり回ったりすると、小さな地図では戻しにくい
          rotateEnabled={false}
          pitchEnabled={false}
          onMapReady={() => setIsMapReady(true)}
          onPanDrag={() => {
            keepRegionRef.current = true;
          }}
          onPress={handlePressMap}
        >
          {value && <Marker coordinate={value} />}
        </MapView>
      </View>

      {value && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="位置を消す"
          onPress={onClear}
          disabled={disabled}
          hitSlop={8}
          style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
        >
          <Text style={styles.clearText}>位置を消す</Text>
        </Pressable>
      )}
    </View>
  );
}

function locationMessage(
  address: string,
  value: Coordinates | null,
  searchState: AddressSearchState,
): string {
  switch (searchState.status) {
    case 'searching':
      return '位置を探しています…';
    case 'notFound':
      return `見つかりませんでした。${howToContinue(value)}`;
    case 'failed':
      return `位置を探せませんでした。接続を確認してください。${howToContinue(value)}`;
    case 'found':
      // 位置が決まった後に住所を書き換えると、住所と違う場所のピンが残ってしまう
      return searchState.address === address.trim()
        ? 'ピンの位置を確かめてください。違っていたら、地図を押して直せます。'
        : '住所が変わっています。もう一度探すか、地図を押して直してください。';
    case 'idle':
      return value
        ? '地図を押すと、位置を変えられます。'
        : '住所から探すか、地図を押して決めます。位置なしでも保存できます。';
  }
}

/** 探した結果が得られなかったときの、次にできること。前に決めたピンは消さずに残している */
function howToContinue(value: Coordinates | null): string {
  return value
    ? 'ピンは前の位置のままです。地図を押して直すか、位置を消せます。'
    : '住所を変えて探すか、地図を押して決められます。位置なしでも保存できます。';
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  searchButton: {
    // 大きな文字サイズで折り返しても、文字が枠に収まるようにする
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonDisabled: {
    borderColor: '#d1d5db',
  },
  searchText: {
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  searchTextDisabled: {
    color: '#6b7280',
  },
  message: {
    fontSize: 13,
    lineHeight: 18,
    color: '#4b5563',
  },
  mapFrame: {
    height: 220,
    borderRadius: 10,
    // 角丸からはみ出す地図を切り取る
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  clearButton: {
    alignSelf: 'flex-end',
    paddingVertical: 4,
  },
  clearText: {
    fontSize: 13,
    color: '#b91c1c',
  },
  pressed: {
    opacity: 0.5,
  },
});
