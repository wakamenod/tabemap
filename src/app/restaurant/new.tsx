import { Stack, useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import { RestaurantForm } from '@/components/restaurant-form';

export default function NewRestaurantScreen() {
  const router = useRouter();

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="キャンセル"
              // back() と違い、この画面が直接開かれて戻る先がないときも地図に移れる
              onPress={() => router.dismissTo('/')}
              hitSlop={8}
              style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
            >
              <Text style={styles.cancelText}>キャンセル</Text>
            </Pressable>
          ),
        }}
      />
      {/* 保存は Step 14 で作る */}
      <RestaurantForm onSubmit={() => Alert.alert('保存はまだできません')} />
    </>
  );
}

const styles = StyleSheet.create({
  cancel: {
    paddingHorizontal: 8,
  },
  cancelText: {
    fontSize: 16,
    color: '#2563eb',
  },
  pressed: {
    opacity: 0.5,
  },
});
