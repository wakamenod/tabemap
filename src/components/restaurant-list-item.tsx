import { StyleSheet, Text, View } from 'react-native';

import { StarRating } from '@/components/star-rating';
import type { Restaurant } from '@/features/restaurants/types';

type Props = {
  restaurant: Restaurant;
};

export function RestaurantListItem({ restaurant }: Props) {
  return (
    <View style={styles.row}>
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

      <Text style={styles.address} numberOfLines={1}>
        {restaurant.address}
      </Text>

      {restaurant.comment && (
        <Text style={styles.comment} numberOfLines={2}>
          {restaurant.comment}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 4,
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
  comment: {
    fontSize: 13,
    color: '#374151',
    lineHeight: 18,
  },
});
