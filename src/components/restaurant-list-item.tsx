import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StarRating } from '@/components/star-rating';
import type { Restaurant } from '@/features/restaurants/types';

type Props = {
  restaurant: Restaurant;
  isSelected: boolean;
  onPress: (restaurant: Restaurant) => void;
  onOpenDetail: (restaurant: Restaurant) => void;
};

export function RestaurantListItem({ restaurant, isSelected, onPress, onOpenDetail }: Props) {
  return (
    // 「詳細」は行の Pressable の中に入れず、隣に並べる。中に入れると、行全体が
    // 1 つのボタンとして読み上げられ、「詳細」だけを選べない。
    <View style={[styles.row, isSelected && styles.selected]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        onPress={() => onPress(restaurant)}
        style={({ pressed }) => [styles.content, pressed && styles.pressed]}
      >
        <View style={styles.header}>
          {/* numberOfLines を付けないと長い店名でレイアウトが崩れる */}
          <Text style={styles.name} numberOfLines={1}>
            {restaurant.name}
          </Text>
          {restaurant.rating === null ? (
            <Text style={styles.unvisited}>未訪問</Text>
          ) : (
            <StarRating rating={restaurant.rating} />
          )}
        </View>

        {restaurant.address && (
          <Text style={styles.address} numberOfLines={1}>
            {restaurant.address}
          </Text>
        )}

        {/* 選んでも地図が動かない理由が分かるようにする */}
        {restaurant.coords === null && <Text style={styles.noCoords}>地図の位置は未登録</Text>}

        {restaurant.comment && (
          <Text style={styles.comment} numberOfLines={2}>
            {restaurant.comment}
          </Text>
        )}
      </Pressable>

      {isSelected && (
        <Pressable
          accessibilityRole="button"
          // 目で見れば分かるが、読み上げではどのお店のボタンか分からないので店名を付ける
          accessibilityLabel={`${restaurant.name}の詳細`}
          onPress={() => onOpenDetail(restaurant)}
          hitSlop={8}
          style={({ pressed }) => [styles.detailButton, pressed && styles.detailPressed]}
        >
          <Text style={styles.detailText}>詳細</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    // 選択中の左端の線の分をあらかじめ空けておく。ここを空けておかないと
    // 選択のたびに文字が右へずれて、画面がガタつく。
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  content: {
    // 「詳細」が出ていないときは、行の幅いっぱいを押せるようにする
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 4,
  },
  selected: {
    backgroundColor: '#eff6ff',
    borderLeftColor: '#2563eb',
  },
  pressed: {
    backgroundColor: '#f3f4f6',
  },
  detailButton: {
    justifyContent: 'center',
    height: 36,
    paddingHorizontal: 14,
    marginRight: 16,
    borderRadius: 18,
    backgroundColor: '#2563eb',
  },
  detailPressed: {
    opacity: 0.7,
  },
  detailText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    // flexShrink を付けると、右の★に押されたときに店名側が縮んで省略される
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  unvisited: {
    fontSize: 12,
    color: '#6b7280',
  },
  address: {
    fontSize: 13,
    color: '#6b7280',
  },
  noCoords: {
    fontSize: 12,
    color: '#6b7280',
  },
  comment: {
    fontSize: 13,
    color: '#374151',
    lineHeight: 18,
  },
});
