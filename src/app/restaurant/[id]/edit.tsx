import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { HeaderCancelButton } from '@/components/header-cancel-button';
import { RestaurantForm } from '@/components/restaurant-form';
import { RestaurantUnavailable } from '@/components/restaurant-unavailable';
import {
  RestaurantApiError,
  RestaurantNotFoundError,
  type RestaurantApiFailure,
} from '@/features/restaurants/restaurant-api';
import {
  pickChangedValues,
  toRestaurantFormValues,
  type RestaurantFormValues,
} from '@/features/restaurants/restaurant-form-schema';
import type { Restaurant } from '@/features/restaurants/types';
import { useRestaurant } from '@/features/restaurants/use-restaurant';
import { useUpdateRestaurant } from '@/features/restaurants/use-update-restaurant';

const FAILURE_MESSAGE: Record<RestaurantApiFailure, string> = {
  network: '通信できず、保存を確認できませんでした。接続を確認して、もう一度お試しください。',
  rejected: '保存できませんでした。入力内容を確認するか、ログインし直してからお試しください。',
  server: '保存できませんでした。時間をおいて、もう一度お試しください。',
};

const NOT_FOUND_MESSAGE = 'このお店は既に削除されているため、保存できませんでした。';

export default function EditRestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <HeaderCancelButton
              // back() と違い、この画面が直接開かれたときも、地図ではなく詳細に移る
              onPress={() => router.dismissTo({ pathname: '/restaurant/[id]', params: { id } })}
            />
          ),
        }}
      />
      {/* key: 画面を閉じずに id だけが変わったとき、前のお店の入力内容を引き継がない */}
      <EditRestaurant key={id} id={id} />
    </>
  );
}

function EditRestaurant({ id }: { id: string }) {
  const { restaurant, missingReason, isFetching, refetch } = useRestaurant(id);

  // 最初に見つかったときの内容を取っておき、編集が終わるまで使い続ける。裏で一覧が
  // 取り直されて、内容が変わったりお店が消えたりしても、入力途中のフォームには影響しない。
  const [original, setOriginal] = useState(restaurant);
  if (!original && restaurant) setOriginal(restaurant);

  if (!original) {
    return (
      <RestaurantUnavailable
        reason={missingReason}
        isRetrying={isFetching}
        onRetry={() => refetch()}
      />
    );
  }
  return <EditForm original={original} />;
}

function EditForm({ original }: { original: Restaurant }) {
  const router = useRouter();
  const [initialValues] = useState(() => toRestaurantFormValues(original));
  const { mutate, isPending, isSuccess, error } = useUpdateRestaurant();
  const [hasNothingToSave, setHasNothingToSave] = useState(false);
  // state の変更が画面に反映される前に 2 回目が押されることがあるので、
  // その場で書き換わる ref でも送信中かどうかを見る。
  const isSubmittingRef = useRef(false);

  // 閉じるのは、保存済みになったことが画面に反映されてから（登録の画面と同じ理由）
  const isDone = isSuccess || hasNothingToSave;
  const { id } = original;
  useEffect(() => {
    if (isDone) router.dismissTo({ pathname: '/restaurant/[id]', params: { id } });
  }, [isDone, id, router]);

  function handleSubmit(values: RestaurantFormValues) {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    const changes = pickChangedValues(initialValues, values);
    // 変更する列がない更新は、サーバーが「対象が 0 行」と返し、削除済みと見分けられない。
    // 保存するものもないので、送らずに閉じる。
    if (Object.keys(changes).length === 0) {
      setHasNothingToSave(true);
      return;
    }

    mutate(
      { id, changes },
      {
        // 成功したときは ref を戻さない。画面が閉じるまでの間に、もう一度送らないようにするため。
        onError: (e) => {
          isSubmittingRef.current = false;
          console.warn('お店を保存できませんでした', e);
          AccessibilityInfo.announceForAccessibility(failureMessage(e));
        },
      },
    );
  }

  return (
    <RestaurantForm
      initialValues={initialValues}
      submitLabel="保存する"
      onSubmit={handleSubmit}
      isSaving={isPending}
      isSaved={isDone}
      errorMessage={error && failureMessage(error)}
    />
  );
}

function failureMessage(error: Error): string {
  if (error instanceof RestaurantNotFoundError) return NOT_FOUND_MESSAGE;
  return FAILURE_MESSAGE[error instanceof RestaurantApiError ? error.reason : 'server'];
}
