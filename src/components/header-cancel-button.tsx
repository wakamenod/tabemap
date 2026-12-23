import { Pressable, StyleSheet, Text } from 'react-native';

type Props = {
  onPress: () => void;
};

/** 入力用のモーダルのヘッダーに置く「キャンセル」 */
export function HeaderCancelButton({ onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="キャンセル"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {/* ヘッダーの高さは文字サイズで変わらないので、収まる大きさまでにする */}
      <Text style={styles.text} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        キャンセル
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 8,
  },
  text: {
    fontSize: 16,
    color: '#2563eb',
  },
  pressed: {
    opacity: 0.5,
  },
});
