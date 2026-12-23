import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestaurantDetail } from '@/components/restaurant-detail';
import { RestaurantLinks } from '@/components/restaurant-links';
import { RestaurantListStatus } from '@/components/restaurant-list-status';
import { RestaurantUnavailable } from '@/components/restaurant-unavailable';
import {
  RestaurantApiError,
  type RestaurantApiFailure,
} from '@/features/restaurants/restaurant-api';
import type { Restaurant } from '@/features/restaurants/types';
import { useDeleteRestaurant } from '@/features/restaurants/use-delete-restaurant';
import { useRestaurant } from '@/features/restaurants/use-restaurant';
import { useSavedLinks } from '@/features/saved-links/use-saved-links';
import { useConfirmLeave } from '@/hooks/use-confirm-leave';

const DELETE_FAILURE_MESSAGE: Record<RestaurantApiFailure, string> = {
  network: '通信できず、削除を確認できませんでした。接続を確認して、もう一度お試しください。',
  rejected: '削除できませんでした。ログインし直してから、もう一度お試しください。',
  server: '削除できませんでした。時間をおいて、もう一度お試しください。',
};

export default function RestaurantDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // key: 画面を閉じずに id だけが変わったとき、前のお店の削除の状態を引き継がない
  return <RestaurantDetailContent key={id} id={id} />;
}

function RestaurantDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { restaurant, missingReason, isError, isFetching, refetch } = useRestaurant(id);
  const { data: savedLinks } = useSavedLinks();
  const hasLinks = savedLinks?.some(({ restaurantId }) => restaurantId === id) ?? false;
  const {
    mutate: remove,
    isPending: isDeleting,
    isSuccess: isDeleted,
    error: deleteError,
    variables: deleteTarget,
  } = useDeleteRestaurant();
  // その場で書き換わる ref で、二重の送信を防ぐ（登録の画面と同じ理由）
  const isDeletingRef = useRef(false);

  // 途中で閉じると、失敗したことを伝える場所がなくなる
  useConfirmLeave(isDeleting, {
    title: '削除の途中です',
    message: '今閉じても、お店が削除されることがあります。',
    stay: '待つ',
    leave: '閉じる',
  });

  // 閉じるのは、削除済みになったことが画面に反映されてから。先に閉じると、上の確認が出てしまう。
  useEffect(() => {
    if (isDeleted) router.dismissTo('/');
  }, [isDeleted, router]);

  function handleDelete(target: Restaurant) {
    if (isDeletingRef.current) return;
    isDeletingRef.current = true;
    remove(target, {
      // 成功したときは ref を戻さない。画面が閉じるまでの間に、もう一度送らないようにするため。
      onError: (e) => {
        isDeletingRef.current = false;
        console.warn('お店を削除できませんでした', e);
        AccessibilityInfo.announceForAccessibility(deleteFailureMessage(e));
      },
    });
  }

  function confirmDelete(target: Restaurant) {
    const what = hasLinks ? `「${target.name}」と、保存したリンク` : `「${target.name}」`;
    Alert.alert('お店を削除しますか？', `${what}を削除します。元には戻せません。`, [
      { text: 'キャンセル', style: 'cancel' },
      { text: '削除する', style: 'destructive', onPress: () => handleDelete(target) },
    ]);
  }

  // 削除すると一覧から先に消える。地図に戻るまでの間に「見つかりません」と出ないよう、
  // 削除したお店を表示し続ける。
  const isLocked = isDeleting || isDeleted;
  const shown = restaurant ?? (isLocked ? deleteTarget : undefined);

  if (!shown) {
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
        <RestaurantDetail restaurant={shown} />
        <RestaurantLinks restaurantId={id} />

        <View style={styles.actions}>
          {deleteError && <Text style={styles.error}>{deleteFailureMessage(deleteError)}</Text>}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="編集する"
            accessibilityState={{ disabled: isLocked }}
            onPress={() => router.navigate({ pathname: '/restaurant/[id]/edit', params: { id } })}
            disabled={isLocked}
            style={({ pressed }) => [
              styles.button,
              styles.editButton,
              pressed && styles.pressed,
              isLocked && styles.editDisabled,
            ]}
          >
            <Text style={styles.editText}>編集する</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="削除する"
            accessibilityState={{ disabled: isLocked, busy: isDeleting }}
            onPress={() => confirmDelete(shown)}
            disabled={isLocked}
            style={({ pressed }) => [
              styles.button,
              styles.deleteButton,
              pressed && styles.pressed,
              isLocked && styles.deleteDisabled,
            ]}
          >
            {isDeleting ? <ActivityIndicator /> : <Text style={styles.deleteText}>削除する</Text>}
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function deleteFailureMessage(error: Error): string {
  return DELETE_FAILURE_MESSAGE[error instanceof RestaurantApiError ? error.reason : 'server'];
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
  actions: {
    gap: 12,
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
  editDisabled: {
    backgroundColor: '#9ca3af',
  },
  editText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  deleteButton: {
    borderWidth: 1,
    borderColor: '#b91c1c',
  },
  deleteDisabled: {
    borderColor: '#d1d5db',
  },
  deleteText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#b91c1c',
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: '#b91c1c',
  },
  pressed: {
    opacity: 0.7,
  },
});
