import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

type Props = {
  onPress: () => void;
};

/** 地図の画面のヘッダーに置く、「データの出典」を開くボタン */
export function DataSourcesButton({ onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="データの出典"
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <SymbolView
        name={{ ios: 'info.circle', android: 'info', web: 'info' }}
        size={20}
        tintColor="#6b7280"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.5,
  },
});
