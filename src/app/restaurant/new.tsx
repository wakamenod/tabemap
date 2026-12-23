import { randomUUID } from 'expo-crypto';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { HeaderCancelButton } from '@/components/header-cancel-button';
import { LinkToRegister } from '@/components/link-to-register';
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
import { getOpenedShare } from '@/features/saved-links/incoming-share';

const FAILURE_MESSAGE: Record<RestaurantApiFailure, string> = {
  network: '通信できず、登録を確認できませんでした。接続を確認して、もう一度お試しください。',
  rejected: '登録できませんでした。入力内容を確認するか、ログインし直してからお試しください。',
  server: '登録できませんでした。時間をおいて、もう一度お試しください。',
};

const LINK_NOT_ATTACHED_MESSAGE =
  'お店は登録しましたが、リンクを保存できませんでした。もう一度「登録する」を押すと、リンクだけを送り直せます。';

export default function NewRestaurantScreen() {
  /** shareId: 共有から開いたとき */
  const { shareId } = useLocalSearchParams<{ shareId?: string }>();
  // key: 画面を閉じずに引数だけが変わったとき、前の入力内容を引き継がない
  return <NewRestaurant key={shareId} shareId={shareId} />;
}

function NewRestaurant({ shareId }: { shareId: string | undefined }) {
  const router = useRouter();
  // 開いたときのものを使い続ける
  const [share] = useState(() => (shareId === undefined ? null : getOpenedShare(shareId)));
  const [linkId] = useState(() => randomUUID());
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
      { id, values, link: share?.url ? { id: linkId, url: share.url } : null },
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
        isSaving={isPending}
        isSaved={created !== undefined}
        errorMessage={error && failureMessage(error)}
        suggestsPlaces
        nameHint={share?.nameHint}
        autoFocusName={share !== null}
        header={share && <LinkToRegister url={share.url} />}
      />
    </>
  );
}

function failureMessage(error: Error): string {
  if (error instanceof LinkNotAttachedError) return LINK_NOT_ATTACHED_MESSAGE;
  return FAILURE_MESSAGE[error instanceof RestaurantApiError ? error.reason : 'server'];
}
