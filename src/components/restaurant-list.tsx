import { useEffect, useRef } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestaurantListItem } from '@/components/restaurant-list-item';
import type { Restaurant } from '@/features/restaurants/types';

type Props = {
  restaurants: Restaurant[];
  selectedId: string | null;
  onSelect: (restaurant: Restaurant) => void;
  onOpenDetail: (restaurant: Restaurant) => void;
};

export function RestaurantList({ restaurants, selectedId, onSelect, onOpenDetail }: Props) {
  // ホームインジケータに最後の行が隠れないよう、下端の余白を足す
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Restaurant>>(null);

  // 地図のピンから選択されたときに、その行まで自動でスクロールする。
  // 「どこへスクロールするか」は一覧自身の責務なので、親から命令されるのではなく
  // selectedId の変化を見て自分で動く形にしている。
  // restaurants は再取得でも変わる。そのたびに動くと、自分でスクロールした位置から
  // 引き戻されてしまうので、どの選択までスクロール済みかを覚えておく。
  const scrolledIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (selectedId === scrolledIdRef.current) return;
    if (selectedId === null) {
      scrolledIdRef.current = null;
      return;
    }
    const index = restaurants.findIndex((restaurant) => restaurant.id === selectedId);
    if (index < 0) return;
    scrolledIdRef.current = selectedId;
    listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
  }, [selectedId, restaurants]);

  return (
    <FlatList
      ref={listRef}
      data={restaurants}
      // FlatList の key は keyExtractor で指定する（JSX の key 属性ではない）
      keyExtractor={(restaurant) => restaurant.id}
      renderItem={({ item }) => (
        <RestaurantListItem
          restaurant={item}
          isSelected={item.id === selectedId}
          onPress={onSelect}
          onOpenDetail={onOpenDetail}
        />
      )}
      // 行の高さがまちまち（コメントの有無・行数）なので、FlatList は
      // まだ描画していない行の位置を知らない。失敗したら一度おおよその位置まで
      // 飛ばしてから、描画が追いついた次のフレームで測り直す。
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: true });
        requestAnimationFrame(() => {
          listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
        });
      }}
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
