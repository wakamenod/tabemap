import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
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
import { PlaceSuggestions } from '@/components/place-suggestions';
import { StarRatingInput } from '@/components/star-rating-input';
import { toNameQueries } from '@/features/places/name-queries';
import type { Place } from '@/features/places/place-api';
import {
  restaurantFormSchema,
  type RestaurantFormValues,
} from '@/features/restaurants/restaurant-form-schema';
import { useHasWaitingShare } from '@/features/saved-links/incoming-share';
import { useAddressSearch } from '@/hooks/use-address-search';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useCurrentLocation } from '@/hooks/use-current-location';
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
  /** 店名の入力中に、お店の候補を出すか */
  suggestsPlaces?: boolean;
  /**
   * 共有された店名。店名を入力するまでの間、候補の検索にだけ使う。
   * 店名の欄には入れず、保存もしないこと
   */
  nameHint?: string | null;
  /** 開いたときに店名の欄を選んだ状態にするか */
  autoFocusName?: boolean;
  /** 入力欄の上に出すもの */
  header?: ReactNode;
  /** お店の候補を選んだとき、店名の下に出すもの。渡るのは選んだ候補の Overture の id */
  renderPlaceNotice?: (overtureId: string) => ReactNode;
};

/** お店の入力フォーム。保存のしかたは知らず、入力と検証だけを受け持つ。 */
export function RestaurantForm({
  initialValues,
  submitLabel,
  onSubmit,
  isSaving = false,
  isSaved = false,
  errorMessage = null,
  suggestsPlaces = false,
  nameHint = null,
  autoFocusName = false,
  header,
  renderPlaceNotice,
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
  const name = useWatch({ control, name: 'name' });
  const address = useWatch({ control, name: 'address' });
  const coords = useWatch({ control, name: 'coords' });
  const overtureId = useWatch({ control, name: 'overtureId' });

  // 許可を求めるのは地図のため。候補には、許可されていれば同じ現在地を使うだけにする。
  const location = useCurrentLocation();
  const currentCoords = location.status === 'granted' ? location.coords : null;

  // 候補を探すための店名。候補を選んだら空に戻し、次に店名を直すまで候補を出さない。
  const [suggestionQuery, setSuggestionQuery] = useState('');
  const hasSuggestionQuery = suggestionQuery.trim() !== '';
  const hintQueries = nameHint !== null && name.trim() === '' ? toNameQueries(nameHint) : [];
  const hasWaitingShare = useHasWaitingShare();
  const isNameFocusedRef = useRef(false);
  // 日本語の変換中に候補を選ぶと、キーボードが閉じるときに変換中だった文字が確定し、
  // 選んだ店名を上書きする変更として届く。選んでから入力欄を離れるまでは、変更を無視する。
  const ignoresNameChangeRef = useRef(false);

  const { state: searchState, search, markFound, reset: resetSearch } = useAddressSearch(setCoords);
  const isSearching = searchState.status === 'searching';
  // 保存した後も、画面が閉じるまでの間に押せないようにする
  const isLocked = isSaving || isSaved;
  // 探している途中で保存すると、もうすぐ見つかる位置が抜けたまま保存されてしまう
  const canSubmit = !isLocked && !isSearching;

  function setCoords(next: Coordinates | null) {
    // setValue は既定では「入力途中」と見なされないので、shouldDirty を付ける
    setValue('coords', next, { shouldDirty: true });
  }

  function handleNameFocusChange(isFocused: boolean) {
    isNameFocusedRef.current = isFocused;
    ignoresNameChangeRef.current = false;
  }

  function handleNameChange(name: string) {
    if (!suggestsPlaces) return;
    setSuggestionQuery(name);
    // 支店名を足すなどの手直しなら同じお店のままだが、全部消したら別のお店の入力とみなす。
    // 違うお店の id が残るより、手入力と同じ扱いになるほうがよい。
    if (name.trim() === '') setValue('overtureId', null);
  }

  function selectPlace(place: Place) {
    // 出したままだと、位置を確かめる地図が隠れる
    Keyboard.dismiss();
    if (getValues('address').trim() === '' && getValues('coords') === null) {
      ignoresNameChangeRef.current = isNameFocusedRef.current;
      applyPlace(place);
      return;
    }
    Alert.alert(
      '住所と位置を置き換えますか？',
      place.address === ''
        ? `「${place.name}」の位置に変わります。この候補には住所がないため、入力済みの住所は消えます。`
        : `「${place.name}」の住所と位置に変わります。\n${place.address}`,
      [
        { text: 'キャンセル', style: 'cancel' },
        { text: '置き換える', onPress: () => applyPlace(place) },
      ],
    );
  }

  function applyPlace(place: Place) {
    // 検証に失敗した後なら、店名のエラーもここで消す
    setValue('name', place.name, { shouldDirty: true, shouldValidate: true });
    setValue('address', place.address, { shouldDirty: true });
    setValue('overtureId', place.id, { shouldDirty: true });
    setCoords(place.coords);
    // 住所を探している途中なら、その結果で上書きされないように止める
    markFound(place.address);
    setSuggestionQuery('');
    AccessibilityInfo.announceForAccessibilityWithOptions(
      `${place.name}を入力しました。ピンの位置を確かめてください。`,
      // 候補が消えて読み上げの位置が動くので、その読み上げに消されないようにする
      { queue: true },
    );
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
        {hasWaitingShare && (
          <Text style={styles.notice}>
            別の共有が届いています。この画面を閉じると、続けて開きます。
          </Text>
        )}
        {header}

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
                onChangeText={(name) => {
                  if (ignoresNameChangeRef.current) return;
                  field.onChange(name);
                  handleNameChange(name);
                }}
                onFocus={() => handleNameFocusChange(true)}
                onBlur={() => {
                  field.onBlur();
                  handleNameFocusChange(false);
                }}
                editable={!isLocked}
                returnKeyType="done"
                autoFocus={autoFocusName}
              />
              {(hasSuggestionQuery || hintQueries.length > 0) && (
                <PlaceSuggestions
                  // 入力を始めたら、共有された店名の候補を引き継がない
                  key={hasSuggestionQuery ? 'input' : 'share'}
                  queries={hasSuggestionQuery ? [suggestionQuery] : hintQueries}
                  isFromShare={!hasSuggestionQuery}
                  currentCoords={currentCoords}
                  onSelect={selectPlace}
                  disabled={isLocked}
                />
              )}
            </Field>
          )}
        />

        {overtureId !== null && renderPlaceNotice?.(overtureId)}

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
            currentCoords={currentCoords}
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
  notice: {
    fontSize: 13,
    lineHeight: 18,
    color: '#374151',
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
