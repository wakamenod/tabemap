import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationPicker } from '@/components/location-picker';
import { StarRatingInput } from '@/components/star-rating-input';
import {
  restaurantFormSchema,
  type RestaurantFormValues,
} from '@/features/restaurants/restaurant-form-schema';
import { useAddressSearch } from '@/hooks/use-address-search';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import type { Coordinates } from '@/lib/geo';

type Props = {
  /** 入力欄の最初の値。使うのは開いたときだけで、後から変えても入力内容は変わらない */
  initialValues: RestaurantFormValues;
  /** 保存ボタンの文言 */
  submitLabel: string;
  /** 検証に通った入力内容を受け取る */
  onSubmit: (values: RestaurantFormValues) => void;
  isSaving?: boolean;
  /** 保存が終わったか。終わった後は、閉じるときに確認しない */
  isSaved?: boolean;
  /** 保存に失敗したときの文言 */
  errorMessage?: string | null;
};

/** お店の入力フォーム。保存のしかたは知らず、入力と検証だけを受け持つ。 */
export function RestaurantForm({
  initialValues,
  submitLabel,
  onSubmit,
  isSaving = false,
  isSaved = false,
  errorMessage = null,
}: Props) {
  const insets = useSafeAreaInsets();
  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { isDirty },
  } = useForm<RestaurantFormValues>({
    resolver: zodResolver(restaurantFormSchema),
    defaultValues: initialValues,
  });

  useConfirmDiscard({ hasUnsavedChanges: isDirty && !isSaved, isSaving });

  // 入力欄ではない所で値を使うときは useWatch で読む。値が変わると再レンダリングされる。
  const address = useWatch({ control, name: 'address' });
  const coords = useWatch({ control, name: 'coords' });

  const { state: searchState, search, reset: resetSearch } = useAddressSearch(setCoords);
  const isSearching = searchState.status === 'searching';
  // 保存した後も、画面が閉じるまでの間に押せないようにする
  const isLocked = isSaving || isSaved;
  // 探している途中で保存すると、もうすぐ見つかる位置が抜けたまま保存されてしまう
  const canSubmit = !isLocked && !isSearching;

  function setCoords(next: Coordinates | null) {
    // setValue は既定では「入力途中」と見なされないので、shouldDirty を付ける
    setValue('coords', next, { shouldDirty: true });
  }

  function searchAddress() {
    const query = getValues('address').trim();
    if (query === '' || isSearching) return;
    // 出したままだと、結果を確かめる地図が隠れる
    Keyboard.dismiss();
    search(query);
  }

  function handleInvalid(errors: FieldErrors<RestaurantFormValues>) {
    // 画面に文字が増えただけでは読み上げられないので、明示的に伝える
    const message = errors.name?.message;
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }

  return (
    // キーボードの分だけ、iOS は ScrollView 自身が余白を足す（automaticallyAdjustKeyboardInsets）。
    // モーダルの中でも高さの計算がずれない。Android にはこの機能がないので、外側を縮める。
    <KeyboardAvoidingView style={styles.fill} behavior="padding" enabled={Platform.OS !== 'ios'}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <Field label="店名（必須）" error={fieldState.error?.message}>
              <TextInput
                // ref を渡すと、検証に失敗したときに react-hook-form がこの欄へ移動させる
                ref={field.ref}
                style={[styles.input, fieldState.error && styles.inputError]}
                accessibilityLabel="店名（必須）"
                // 入力欄を選んだときに、何が問題なのかも読み上げる
                accessibilityHint={fieldState.error?.message}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                editable={!isLocked}
                returnKeyType="done"
              />
            </Field>
          )}
        />

        <Controller
          control={control}
          name="address"
          render={({ field }) => (
            <Field label="住所">
              <TextInput
                ref={field.ref}
                style={styles.input}
                accessibilityLabel="住所"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                editable={!isLocked}
                returnKeyType="search"
                onSubmitEditing={searchAddress}
              />
            </Field>
          )}
        />

        <Field label="位置">
          <LocationPicker
            address={address}
            value={coords}
            searchState={searchState}
            onSearch={searchAddress}
            onPick={(picked) => {
              resetSearch();
              setCoords(picked);
            }}
            onClear={() => {
              resetSearch();
              setCoords(null);
            }}
            disabled={isLocked}
          />
        </Field>

        <Controller
          control={control}
          name="rating"
          render={({ field }) => (
            <Field label="評価">
              <StarRatingInput value={field.value} onChange={field.onChange} disabled={isLocked} />
            </Field>
          )}
        />

        <Controller
          control={control}
          name="comment"
          render={({ field }) => (
            <Field label="コメント">
              <TextInput
                ref={field.ref}
                style={[styles.input, styles.multiline]}
                accessibilityLabel="コメント"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                editable={!isLocked}
                multiline
              />
            </Field>
          )}
        />

        {errorMessage && <Text style={styles.error}>{errorMessage}</Text>}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={submitLabel}
          accessibilityState={{ disabled: !canSubmit, busy: isSaving }}
          // handleSubmit は検証をしてから、通れば 1 つ目、通らなければ 2 つ目の関数を呼ぶ
          onPress={handleSubmit(onSubmit, handleInvalid)}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.pressed,
            !canSubmit && styles.buttonDisabled,
          ]}
        >
          {isSaving ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>{submitLabel}</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type FieldProps = {
  label: string;
  error?: string;
  children: ReactNode;
};

/** 見出し・入力欄・エラーの 1 組 */
function Field({ label, error, children }: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    padding: 16,
    gap: 20,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#ffffff',
  },
  inputError: {
    borderColor: '#b91c1c',
  },
  multiline: {
    height: 120,
    paddingTop: 12,
    paddingBottom: 12,
    // Android では、何もしないと文字が上下の中央から始まる
    textAlignVertical: 'top',
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: '#b91c1c',
  },
  button: {
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563eb',
  },
  buttonDisabled: {
    backgroundColor: '#9ca3af',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  pressed: {
    opacity: 0.7,
  },
});
