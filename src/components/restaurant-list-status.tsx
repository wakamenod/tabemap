import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  status: 'loading' | 'error';
  /** 以前に取得した一覧を下に出しているか。出しているときは 1 行分に収める */
  hasStaleData: boolean;
  isRetrying: boolean;
  onRetry: () => void;
};

/** 一覧の読み込み中と、取得の失敗を伝える表示。失敗のときは再試行できる。 */
export function RestaurantListStatus({ status, hasStaleData, isRetrying, onRetry }: Props) {
  if (status === 'loading') {
    return (
      <View style={styles.full}>
        <ActivityIndicator accessibilityLabel="お店を読み込んでいます" />
        <Text style={styles.text}>お店を読み込んでいます…</Text>
      </View>
    );
  }

  return (
    <View style={hasStaleData ? styles.bar : styles.full} accessibilityLiveRegion="polite">
      <Text style={[styles.text, hasStaleData && styles.barText]}>
        {hasStaleData
          ? '最新の状態に更新できませんでした。'
          : 'お店を読み込めませんでした。接続を確認して、もう一度お試しください。'}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="お店をもう一度読み込む"
        accessibilityState={{ disabled: isRetrying, busy: isRetrying }}
        onPress={onRetry}
        disabled={isRetrying}
        hitSlop={8}
        style={({ pressed }) => [styles.button, (pressed || isRetrying) && styles.pressed]}
      >
        <Text style={styles.buttonText}>再試行</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  full: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fef3c7',
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    color: '#374151',
    textAlign: 'center',
  },
  barText: {
    flex: 1,
    fontSize: 13,
    textAlign: 'left',
  },
  button: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  pressed: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
});
