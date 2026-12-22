import { randomUUID } from 'expo-crypto';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text } from 'react-native';

import { RestaurantForm } from '@/components/restaurant-form';
import {
  RestaurantApiError,
  type RestaurantApiFailure,
} from '@/features/restaurants/restaurant-api';
import type { RestaurantFormValues } from '@/features/restaurants/restaurant-form-schema';
import { useCreateRestaurant } from '@/features/restaurants/use-create-restaurant';

const FAILURE_MESSAGE: Record<RestaurantApiFailure, string> = {
  network: '通信できず、登録を確認できませんでした。接続を確認して、もう一度お試しください。',
  rejected: '登録できませんでした。入力内容を確認するか、ログインし直してからお試しください。',
  server: '登録できませんでした。時間をおいて、もう一度お試しください。',
};

export default function NewRestaurantScreen() {
  const router = useRouter();
  const { mutate, isPending, error, data: created } = useCreateRestaurant();
  // 画面を開いている間は同じ id を使い、失敗して送り直しても 1 件になるようにする
  const [id] = useState(() => randomUUID());
  // state の変更が画面に反映される前に 2 回目が押されることがあるので、
  // その場で書き換わる ref でも送信中かどうかを見る。
  const isSubmittingRef = useRef(false);

  // 閉じるのは、保存済みになったことが画面に反映されてから。mutate の onSuccess で閉じると、
  // まだ「入力途中」と見なされて、破棄の確認が出てしまう。
  const createdId = created?.id;
  useEffect(() => {
    if (createdId) router.dismissTo({ pathname: '/', params: { createdId } });
  }, [createdId, router]);

  function handleSubmit(values: RestaurantFormValues) {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    mutate(
      { id, values },
      {
        // 成功したときは ref を戻さない。画面が閉じるまでの間に、もう一度送らないようにするため。
        onError: (e) => {
          isSubmittingRef.current = false;
          console.warn('お店を登録できませんでした', e);
          AccessibilityInfo.announceForAccessibility(failureMessage(e));
        },
      },
    );
  }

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
      <RestaurantForm
        onSubmit={handleSubmit}
        isSaving={isPending}
        isSaved={created !== undefined}
        errorMessage={error && failureMessage(error)}
      />
    </>
  );
}

function failureMessage(error: Error): string {
  return FAILURE_MESSAGE[error instanceof RestaurantApiError ? error.reason : 'server'];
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
