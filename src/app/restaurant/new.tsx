import { randomUUID } from 'expo-crypto';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { HeaderCancelButton } from '@/components/header-cancel-button';
import { LinkToRegister } from '@/components/link-to-register';
import { RegisteredNotice } from '@/components/registered-notice';
import { RestaurantForm } from '@/components/restaurant-form';
import {
  RestaurantApiError,
  type RestaurantApiFailure,
} from '@/features/restaurants/restaurant-api';
import {
  EMPTY_RESTAURANT_FORM,
  type RestaurantFormValues,
} from '@/features/restaurants/restaurant-form-schema';
import {
  LinkNotAttachedError,
  useCreateRestaurant,
} from '@/features/restaurants/use-create-restaurant';
import { useRestaurants } from '@/features/restaurants/use-restaurants';
import { getOpenedShare } from '@/features/saved-links/incoming-share';
import { SavedLinkApiError, type SavedLinkApiFailure } from '@/features/saved-links/saved-link-api';
import { useAttachLink } from '@/features/saved-links/use-attach-link';
import { useSavePendingLink } from '@/features/saved-links/use-save-pending-link';
import { useSavedLinks } from '@/features/saved-links/use-saved-links';

const FAILURE_MESSAGE: Record<RestaurantApiFailure, string> = {
  network: '通信できず、登録を確認できませんでした。接続を確認して、もう一度お試しください。',
  rejected: '登録できませんでした。入力内容を確認するか、ログインし直してからお試しください。',
  server: '登録できませんでした。時間をおいて、もう一度お試しください。',
};

const LINK_FAILURE_MESSAGE: Record<SavedLinkApiFailure, string> = {
  network:
    '通信できず、リンクの保存を確認できませんでした。接続を確認して、もう一度お試しください。',
  restaurantGone: 'お店が見つかりませんでした。別の端末などで削除された可能性があります。',
  rejected: 'リンクを保存できませんでした。ログインし直してからお試しください。',
  server: 'リンクを保存できませんでした。時間をおいて、もう一度お試しください。',
};

const LINK_NOT_ATTACHED_MESSAGE =
  'お店は登録しましたが、リンクを保存できませんでした。もう一度「登録する」を押すと、リンクだけを送り直せます。';

export default function NewRestaurantScreen() {
  /** shareId: 共有から開いたとき / savedLinkId: 「あとで登録」のリンクから開いたとき */
  const { shareId, savedLinkId } = useLocalSearchParams<{
    shareId?: string;
    savedLinkId?: string;
  }>();
  // key: 画面を閉じずに引数だけが変わったとき、前の入力内容を引き継がない
  return (
    <NewRestaurant key={`${shareId}/${savedLinkId}`} shareId={shareId} savedLinkId={savedLinkId} />
  );
}

type NewRestaurantProps = {
  shareId: string | undefined;
  savedLinkId: string | undefined;
};

function NewRestaurant({ shareId, savedLinkId }: NewRestaurantProps) {
  const router = useRouter();
  const { mutate, reset, isPending, error, data: created } = useCreateRestaurant();
  const savePending = useSavePendingLink();
  const attach = useAttachLink();
  const { data: savedLinks } = useSavedLinks();
  const { data: restaurants } = useRestaurants();

  // 開いたときのものを使い続ける。裏で一覧が取り直されても、入力の途中では変えない。
  const [source] = useState(() => {
    if (shareId !== undefined) return getOpenedShare(shareId);
    const saved = savedLinks?.find(({ id }) => id === savedLinkId);
    return saved ? { url: saved.url, nameHint: null } : null;
  });
  const url = source?.url ?? null;

  // 画面を開いている間は同じ id を使い、失敗して送り直しても 1 件になるようにする
  const [id] = useState(() => randomUUID());
  const [newLinkId] = useState(() => randomUUID());
  // 「あとで登録」に同じリンクがあれば、その続きとして扱う。お店に付けると、そこから消える。
  const pendingLink = savedLinks?.find((link) => link.restaurantId === null && link.url === url);
  const linkToSave = url === null ? null : { id: pendingLink?.id ?? newLinkId, url };
  // このリンクが付いている、ほかのお店
  const linkedRestaurants =
    restaurants?.filter(
      (restaurant) =>
        restaurant.id !== id &&
        savedLinks?.some((link) => link.restaurantId === restaurant.id && link.url === url),
    ) ?? [];
  const [isLinkedNoticeClosed, setIsLinkedNoticeClosed] = useState(false);
  /** 「別のお店として登録」を選んだ候補 */
  const [closedOvertureId, setClosedOvertureId] = useState<string | null>(null);
  // state の変更が画面に反映される前に 2 回目が押されることがあるので、
  // その場で書き換わる ref でも送信中かどうかを見る。
  const isSubmittingRef = useRef(false);

  const isLinkSaved = savePending.isSuccess;
  useEffect(() => {
    if (isLinkSaved) router.dismissTo('/');
  }, [isLinkSaved, router]);

  const attachedId = attach.isSuccess ? attach.variables.restaurantId : undefined;
  useEffect(() => {
    if (attachedId) router.replace({ pathname: '/restaurant/[id]', params: { id: attachedId } });
  }, [attachedId, router]);

  // 閉じるのは、保存済みになったことが画面に反映されてから。mutate の onSuccess で閉じると、
  // まだ「入力途中」と見なされて、破棄の確認が出てしまう。
  const createdId = created?.id;
  useEffect(() => {
    if (createdId) router.dismissTo({ pathname: '/', params: { createdId } });
  }, [createdId, router]);

  function handleSubmit(values: RestaurantFormValues) {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    savePending.reset();
    attach.reset();
    mutate(
      { id, values, link: linkToSave },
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

  function handleSaveLinkOnly(linkUrl: string) {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    reset();
    attach.reset();
    savePending.mutate(
      { id: newLinkId, url: linkUrl },
      {
        onSuccess: () => AccessibilityInfo.announceForAccessibility('あとで登録に保存しました'),
        onError: (e) => {
          isSubmittingRef.current = false;
          console.warn('リンクを保存できませんでした', e);
          AccessibilityInfo.announceForAccessibility(linkFailureMessage(e));
        },
      },
    );
  }

  function handleAttach(restaurantId: string) {
    if (linkToSave === null || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    reset();
    savePending.reset();
    attach.mutate(
      { link: linkToSave, restaurantId },
      {
        onSuccess: () => AccessibilityInfo.announceForAccessibility('リンクを追加しました'),
        onError: (e) => {
          isSubmittingRef.current = false;
          console.warn('リンクを追加できませんでした', e);
          AccessibilityInfo.announceForAccessibility(linkFailureMessage(e));
        },
      },
    );
  }

  // お店だけ先に登録できていることがある（リンクを保存できなかった、応答が届かなかった）。
  // そのときにリンクを別の所へ保存すると、このお店に付かなくなる。
  const isRestaurantCreated =
    error instanceof LinkNotAttachedError ||
    (restaurants?.some((restaurant) => restaurant.id === id) ?? false);
  const canSaveLinkOnly = shareId !== undefined && !isRestaurantCreated;
  const isBusy = isPending || savePending.isPending || attach.isPending;
  const isSaved = created !== undefined || isLinkSaved || attach.isSuccess;

  /** 選んだ候補のお店が登録済みなら、新しく登録する代わりに、リンクを足すことを勧める */
  function renderPlaceNotice(overtureId: string) {
    if (url === null || isRestaurantCreated || overtureId === closedOvertureId) return null;
    const registered = restaurants?.find(
      (restaurant) => restaurant.id !== id && restaurant.overtureId === overtureId,
    );
    // このリンクも付いているなら、上の案内で伝えている
    if (!registered || linkedRestaurants.includes(registered)) return null;
    return (
      <RegisteredNotice
        message={`「${registered.name}」は登録済みです。`}
        actions={[
          {
            label: `登録済みの「${registered.name}」にリンクを追加`,
            onPress: () => handleAttach(registered.id),
            isBusy: attach.isPending,
          },
          { label: '別のお店として登録', onPress: () => setClosedOvertureId(overtureId) },
        ]}
        disabled={isBusy || isSaved}
        errorMessage={attach.error && linkFailureMessage(attach.error)}
      />
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <HeaderCancelButton
              // back() と違い、この画面が直接開かれて戻る先がないときも地図に移れる
              onPress={() => router.dismissTo('/')}
            />
          ),
        }}
      />
      <RestaurantForm
        initialValues={EMPTY_RESTAURANT_FORM}
        submitLabel="登録する"
        onSubmit={handleSubmit}
        isSaving={isBusy}
        isSaved={isSaved}
        errorMessage={error && failureMessage(error)}
        suggestsPlaces
        nameHint={source?.nameHint}
        // 共有された店名で候補を探すときは、キーボードで候補を隠さない
        autoFocusName={source !== null && source.nameHint === null}
        header={
          source && (
            <LinkToRegister url={url}>
              {!isLinkedNoticeClosed &&
                !isSaved &&
                linkedRestaurants.map((restaurant) => (
                  <RegisteredNotice
                    key={restaurant.id}
                    message={`「${restaurant.name}」に登録済みです。`}
                    actions={[
                      {
                        label: 'お店を見る',
                        onPress: () =>
                          router.replace({
                            pathname: '/restaurant/[id]',
                            params: { id: restaurant.id },
                          }),
                      },
                      { label: '別のお店として登録', onPress: () => setIsLinkedNoticeClosed(true) },
                    ]}
                    disabled={isBusy}
                  />
                ))}
              {pendingLink && (
                <Text style={styles.message}>「あとで登録」に入っているリンクです。</Text>
              )}
              {url !== null && canSaveLinkOnly && !pendingLink && (
                <SaveLinkOnlyButton
                  onPress={() => handleSaveLinkOnly(url)}
                  isSaving={savePending.isPending}
                  isDisabled={isBusy || isSaved}
                  errorMessage={savePending.error && linkFailureMessage(savePending.error)}
                />
              )}
            </LinkToRegister>
          )
        }
        renderPlaceNotice={renderPlaceNotice}
      />
    </>
  );
}

type SaveLinkOnlyButtonProps = {
  onPress: () => void;
  isSaving: boolean;
  isDisabled: boolean;
  errorMessage: string | null;
};

/** お店が分からないときや急いでいるときに、リンクだけを「あとで登録」に入れる */
function SaveLinkOnlyButton({
  onPress,
  isSaving,
  isDisabled,
  errorMessage,
}: SaveLinkOnlyButtonProps) {
  return (
    <View style={styles.linkOnly}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="リンクだけ保存"
        accessibilityHint="お店は後から登録できます"
        accessibilityState={{ disabled: isDisabled, busy: isSaving }}
        onPress={onPress}
        disabled={isDisabled}
        style={({ pressed }) => [styles.linkOnlyButton, pressed && styles.pressed]}
      >
        {isSaving ? (
          <ActivityIndicator />
        ) : (
          <Text style={styles.linkOnlyText}>リンクだけ保存（あとで登録）</Text>
        )}
      </Pressable>
      {errorMessage && <Text style={styles.error}>{errorMessage}</Text>}
    </View>
  );
}

function linkFailureMessage(error: Error): string {
  return LINK_FAILURE_MESSAGE[error instanceof SavedLinkApiError ? error.reason : 'server'];
}

function failureMessage(error: Error): string {
  if (error instanceof LinkNotAttachedError) return LINK_NOT_ATTACHED_MESSAGE;
  return FAILURE_MESSAGE[error instanceof RestaurantApiError ? error.reason : 'server'];
}

const styles = StyleSheet.create({
  message: {
    fontSize: 13,
    lineHeight: 18,
    color: '#374151',
  },
  linkOnly: {
    gap: 6,
  },
  linkOnlyButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2563eb',
    backgroundColor: '#ffffff',
  },
  linkOnlyText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: '#b91c1c',
  },
  pressed: {
    opacity: 0.6,
  },
});
