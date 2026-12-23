import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestaurantDetail } from '@/components/restaurant-detail';
import { RestaurantListStatus } from '@/components/restaurant-list-status';
import { RestaurantUnavailable } from '@/components/restaurant-unavailable';
import { useRestaurant } from '@/features/restaurants/use-restaurant';

export default function RestaurantDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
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

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="編集する"
          onPress={() => router.navigate({ pathname: '/restaurant/[id]/edit', params: { id } })}
          style={({ pressed }) => [styles.button, styles.editButton, pressed && styles.pressed]}
        >
          <Text style={styles.editText}>編集する</Text>
        </Pressable>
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
  button: {
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButton: {
    backgroundColor: '#2563eb',
  },
  editText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  pressed: {
    opacity: 0.7,
  },
});
