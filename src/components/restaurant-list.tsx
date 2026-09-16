import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestaurantListItem } from '@/components/restaurant-list-item';
import type { Restaurant } from '@/features/restaurants/types';

type Props = {
  restaurants: Restaurant[];
};

export function RestaurantList({ restaurants }: Props) {
  // ホームインジケータに最後の行が隠れないよう、下端の余白を足す
  const insets = useSafeAreaInsets();

  return (
    <FlatList
      data={restaurants}
      // FlatList の key は keyExtractor で指定する（JSX の key 属性ではない）
      keyExtractor={(restaurant) => restaurant.id}
      renderItem={({ item }) => <RestaurantListItem restaurant={item} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={<Text style={styles.header}>登録したお店 {restaurants.length}件</Text>}
      ListEmptyComponent={<Text style={styles.empty}>まだお店が登録されていません。</Text>}
      contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      style={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    backgroundColor: '#ffffff',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
    backgroundColor: '#e5e7eb',
  },
  empty: {
    padding: 16,
    fontSize: 14,
    color: '#6b7280',
  },
});
