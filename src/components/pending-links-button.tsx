import { Pressable, StyleSheet, Text } from 'react-native';

type Props = {
  count: number;
  onPress: () => void;
};

/** 一覧の上に出す、「あとで登録」への入り口 */
export function PendingLinksButton({ count, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`あとで登録、${count}件`}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Text style={styles.text}>あとで登録（{count}）</Text>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  text: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  arrow: {
    fontSize: 20,
    color: '#9ca3af',
  },
  pressed: {
    backgroundColor: '#f3f4f6',
  },
});
