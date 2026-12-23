import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestaurantDetail } from '@/components/restaurant-detail';
import { RestaurantListStatus } from '@/components/restaurant-list-status';
import { RestaurantUnavailable } from '@/components/restaurant-unavailable';
import { useRestaurant } from '@/features/restaurants/use-restaurant';

export default function RestaurantDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { restaurant, missingReason, isError, isFetching, refetch } = useRestaurant(id);

  if (!restaurant) {
    return (
      <RestaurantUnavailable
        reason={missingReason}
        isRetrying={isFetching}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <View style={styles.screen}>
      {/* 取得済みのお店は、再取得に失敗しても出したままにする */}
      {isError && (
        <RestaurantListStatus
          status="error"
          hasStaleData
          isRetrying={isFetching}
          onRetry={() => refetch()}
        />
      )}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <RestaurantDetail restaurant={restaurant} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    padding: 16,
    gap: 24,
  },
});
