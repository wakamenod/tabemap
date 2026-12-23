import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView from 'react-native-maps';

import { AddRestaurantButton } from '@/components/add-restaurant-button';
import { CurrentLocationButton } from '@/components/current-location-button';
import { NoticeBanner } from '@/components/notice-banner';
import { PendingLinksButton } from '@/components/pending-links-button';
import { RestaurantList } from '@/components/restaurant-list';
import { RestaurantListStatus } from '@/components/restaurant-list-status';
import { RestaurantMarker } from '@/components/restaurant-marker';
import { hasCoords, type Restaurant } from '@/features/restaurants/types';
import { useRestaurants } from '@/features/restaurants/use-restaurants';
import { useSavedLinks } from '@/features/saved-links/use-saved-links';
import { useCurrentLocation, type LocationState } from '@/hooks/use-current-location';
import { regionFromCoordinates, TOKYO_STATION } from '@/lib/geo';

/** 地図に収める半径（km） */
const RADIUS_KM = 5;

/** 1軒を選んだときに寄る半径（km） */
const FOCUS_RADIUS_KM = 0.4;

/** 現在地が使えないときの表示位置（東京駅） */
const FALLBACK_REGION = regionFromCoordinates(TOKYO_STATION, RADIUS_KM);

/**
 * 状態ごとに出す注意書き。granted / loading のときは何も出さないので、
 * Partial<Record<...>> で「一部のキーだけ持つ」ことを型で表している。
 * キーを LocationState['status'] に縛っているため、typo すると型エラーになる。
 */
const NOTICE: Partial<Record<LocationState['status'], string>> = {
  denied: '位置情報が許可されていないため、現在地を表示できません。設定アプリから許可できます。',
  error: '現在地を取得できませんでした。',
};

export default function MapScreen() {
  const router = useRouter();
  // 登録画面から戻ってきたときに、登録したお店の id が入る
  const { createdId } = useLocalSearchParams<{ createdId?: string }>();
  const location = useCurrentLocation();
  const { data: restaurants, isError, isFetching, refetch } = useRestaurants();

  const { data: savedLinks } = useSavedLinks();
  const pendingCount = savedLinks?.filter(({ restaurantId }) => restaurantId === null).length ?? 0;

  // ref は「再レンダリングを起こさずに値を持ち続けたい」ときの入れ物。
  // MapView の実体を掴んで animateToRegion() を呼ぶために使う。
  const mapRef = useRef<MapView | null>(null);
  // ユーザーが自分で地図を動かしたかどうか。state にすると値の更新で
  // 再レンダリングが走ってしまうが、描画には影響しない情報なので ref が適切。
  const userMovedMapRef = useRef(false);

  // MapView のネイティブ側の初期化が終わる前に animateToRegion() を呼んでも
  // 命令が捨てられてしまうため、onMapReady を待ってから動かす。
  const [isMapReady, setIsMapReady] = useState(false);

  // 選択中のお店。ピンと一覧の両方がこの値を必要とするので、
  // どちらか一方ではなく共通の親であるこの画面が持つ（lifting state up）。
  // 実体そのものではなく id を持つのがポイント。
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // 登録画面から戻ってきたら、登録したお店を選んだ状態にして、増えたことが分かるようにする。
  // createdId は戻ってきた後も残るので、反応済みの id を覚えて 1 回だけにする。
  // effect で state を変えると、変える前の表示が一度描画されてしまう。レンダリング中に変えれば、
  // React は描画する前にやり直す。
  const created = restaurants?.find((restaurant) => restaurant.id === createdId);
  const [handledCreatedId, setHandledCreatedId] = useState<string | null>(null);
  if (created && created.id !== handledCreatedId) {
    setHandledCreatedId(created.id);
    setSelectedId(created.id);
  }

  // 選択中のお店が一覧からなくなったら（ここや別の端末で削除された）、選択も外す
  if (selectedId !== null && restaurants && !restaurants.some(({ id }) => id === selectedId)) {
    setSelectedId(null);
  }

  const coords = location.status === 'granted' ? location.coords : null;
  // 該当しない状態なら undefined になる。
  const notice = NOTICE[location.status];

  // 現在地が取れたら（かつユーザーがまだ地図を触っていなければ）そこへ移動する。
  useEffect(() => {
    if (!isMapReady || !coords || userMovedMapRef.current) return;
    mapRef.current?.animateToRegion(regionFromCoordinates(coords, RADIUS_KM), 600);
  }, [isMapReady, coords]);

  /** お店に地図を寄せる */
  function focusMap(restaurant: Restaurant) {
    // 位置が分からないお店は一覧で選ばれるだけにして、地図は今の場所のままにする
    if (!hasCoords(restaurant)) return;
    // 明示的に選んだ以上、現在地への自動追従はもう邪魔なので止める
    userMovedMapRef.current = true;
    mapRef.current?.animateToRegion(regionFromCoordinates(restaurant.coords, FOCUS_RADIUS_KM), 400);
  }

  // 地図は React の外にあるものなので、レンダリング中ではなく effect で動かす
  const focusedCreatedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isMapReady || !created || created.id === focusedCreatedIdRef.current) return;
    focusedCreatedIdRef.current = created.id;
    focusMap(created);
  }, [isMapReady, created]);

  function handleRecenter() {
    if (!coords) return;
    setSelectedId(null);
    userMovedMapRef.current = false;
    mapRef.current?.animateToRegion(regionFromCoordinates(coords, RADIUS_KM), 400);
  }

  // ピンからでも一覧からでも呼ばれる共通の処理。
  function handleSelectRestaurant(restaurant: Restaurant) {
    setSelectedId(restaurant.id);
    focusMap(restaurant);
  }

  return (
    <View style={styles.container}>
      {/* 地図と、その上に重ねる要素をひとまとめにする。
          overlay の position: 'absolute' はこの View を基準にする。 */}
      <View style={styles.mapSection}>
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
        >
          {/*
            配列を map() で JSX の配列に変換して子要素として渡す。
            key には「その要素を一意に識別できる変わらない値」を渡す。
            配列の添字（index）を使うと、並び替えや削除のときに
            React が別の要素と取り違えるので id を使う。
          */}
          {restaurants?.filter(hasCoords).map((restaurant) => (
            <RestaurantMarker
              key={restaurant.id}
              restaurant={restaurant}
              isSelected={restaurant.id === selectedId}
              onPress={handleSelectRestaurant}
            />
          ))}
        </MapView>

        {notice && (
          <View style={styles.noticeSlot} pointerEvents="none">
            <NoticeBanner message={notice} />
          </View>
        )}

        <View style={styles.buttonSlot}>
          <CurrentLocationButton onPress={handleRecenter} disabled={!coords} />
          {/* push ではなく navigate。素早く 2 回押しても、登録画面は 1 つしか開かない */}
          <AddRestaurantButton onPress={() => router.navigate('/restaurant/new')} />
        </View>
      </View>

      <View style={styles.listSection}>
        {pendingCount > 0 && (
          <PendingLinksButton
            count={pendingCount}
            onPress={() => router.navigate('/saved-links')}
          />
        )}
        {/* 取得済みのデータがあれば、再取得に失敗しても一覧は出したままにする */}
        {(isError || !restaurants) && (
          <RestaurantListStatus
            status={isError ? 'error' : 'loading'}
            hasStaleData={restaurants !== undefined}
            isRetrying={isFetching}
            onRetry={() => refetch()}
          />
        )}
        {restaurants && (
          <RestaurantList
            restaurants={restaurants}
            selectedId={selectedId}
            onSelect={handleSelectRestaurant}
            // push ではなく navigate。素早く 2 回押しても、詳細は 1 つしか開かない
            onOpenDetail={({ id }) =>
              router.navigate({ pathname: '/restaurant/[id]', params: { id } })
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  // flex は「余った領域を兄弟どうしで何対何に分けるか」の比率。
  // 5 : 4 なので画面のおよそ 56% が地図、44% が一覧になる。
  mapSection: {
    flex: 5,
  },
  listSection: {
    flex: 4,
    backgroundColor: '#ffffff',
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
    bottom: 16,
    gap: 12,
  },
});
