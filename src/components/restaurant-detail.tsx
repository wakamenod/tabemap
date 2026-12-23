import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { StarRating } from '@/components/star-rating';
import type { Restaurant } from '@/features/restaurants/types';
import { regionFromCoordinates, type Coordinates } from '@/lib/geo';

/** 周りの道や駅が分かる広さ（km） */
const MAP_RADIUS_KM = 0.3;

type Props = {
  restaurant: Restaurant;
};

/** お店 1 件の内容を表示する。操作（編集や削除）は持たない。 */
export function RestaurantDetail({ restaurant }: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Text style={styles.name} accessibilityRole="header">
          {restaurant.name}
        </Text>
        {restaurant.rating === null ? (
          <Text style={styles.unvisited}>未訪問</Text>
        ) : (
          <StarRating rating={restaurant.rating} />
        )}
      </View>

      <Section label="住所">
        <OptionalText value={restaurant.address} />
      </Section>

      <Section label="位置">
        {restaurant.coords ? (
          <LocationMap coords={restaurant.coords} />
        ) : (
          <Text style={styles.none}>地図の位置は未登録</Text>
        )}
      </Section>

      <Section label="コメント">
        <OptionalText value={restaurant.comment} />
      </Section>
    </View>
  );
}

function LocationMap({ coords }: { coords: Coordinates }) {
  return (
    // 見るだけの地図。操作を受け取ると、画面をスクロールしようとした指が地図に取られる。
    <View style={styles.mapFrame} pointerEvents="none">
      <MapView
        // initialRegion が効くのは作られたときだけ。編集で位置が変わったら作り直す。
        key={`${coords.latitude},${coords.longitude}`}
        style={styles.map}
        accessibilityLabel="お店の位置の地図"
        initialRegion={regionFromCoordinates(coords, MAP_RADIUS_KM)}
      >
        <Marker coordinate={coords} />
      </MapView>
    </View>
  );
}

/** 見出しと中身の 1 組 */
export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

function OptionalText({ value }: { value: string | null }) {
  if (value === null) return <Text style={styles.none}>なし</Text>;
  // selectable: 長押しでコピーできるようにする（住所を他のアプリで使うなど）
  return (
    <Text style={styles.body} selectable>
      {value}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 20,
  },
  heading: {
    gap: 6,
  },
  name: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
  },
  unvisited: {
    fontSize: 13,
    color: '#6b7280',
  },
  section: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    color: '#111827',
  },
  none: {
    fontSize: 14,
    color: '#6b7280',
  },
  mapFrame: {
    height: 180,
    borderRadius: 10,
    // 角丸からはみ出す地図を切り取る
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
});
