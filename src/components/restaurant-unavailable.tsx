import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RestaurantListStatus } from '@/components/restaurant-list-status';
import type { RestaurantMissingReason } from '@/features/restaurants/use-restaurant';

type Props = {
  reason: RestaurantMissingReason;
  isRetrying: boolean;
  onRetry: () => void;
};

/** 1 件のお店を扱う画面で、そのお店を出せないとき（読み込み中・取得の失敗・該当なし）の表示 */
export function RestaurantUnavailable({ reason, isRetrying, onRetry }: Props) {
  const router = useRouter();

  return (
    <View style={styles.screen}>
      {reason === 'notFound' ? (
        <View style={styles.notFound} accessibilityLiveRegion="polite">
          <Text style={styles.text}>
            お店が見つかりませんでした。{'\n'}削除された可能性があります。
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="地図に戻る"
            onPress={() => router.dismissTo('/')}
            hitSlop={8}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.buttonText}>地図に戻る</Text>
          </Pressable>
        </View>
      ) : (
        <RestaurantListStatus
          status={reason}
          hasStaleData={false}
          isRetrying={isRetrying}
          onRetry={onRetry}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    color: '#374151',
    textAlign: 'center',
  },
  button: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  pressed: {
    opacity: 0.6,
  },
});
