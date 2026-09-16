import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

type Props = {
  onPress: () => void;
  disabled?: boolean;
};

/** 地図の上に重ねる「現在地へ戻る」丸ボタン */
export function CurrentLocationButton({ onPress, disabled = false }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="現在地に移動"
      onPress={onPress}
      disabled={disabled}
      // Pressable の style には「押下中かどうか」を受け取る関数を渡せる。
      // これがタップ時のフィードバックになる。
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <SymbolView
        name={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }}
        size={22}
        tintColor={disabled ? '#9ca3af' : '#2563eb'}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    backgroundColor: '#f3f4f6',
  },
});
