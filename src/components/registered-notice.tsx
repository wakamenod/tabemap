import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

type Action = {
  label: string;
  onPress: () => void;
  isBusy?: boolean;
};

type Props = {
  message: string;
  actions: readonly Action[];
  disabled: boolean;
  errorMessage?: string | null;
};

/** 登録しようとしているお店やリンクが、もう登録されているかもしれないことの案内 */
export function RegisteredNotice({ message, actions, disabled, errorMessage }: Props) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Text style={styles.message}>{message}</Text>
      <View style={styles.actions}>
        {actions.map(({ label, onPress, isBusy = false }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled, busy: isBusy }}
            onPress={onPress}
            disabled={disabled}
            style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}
          >
            {isBusy ? <ActivityIndicator /> : <Text style={styles.buttonText}>{label}</Text>}
          </Pressable>
        ))}
      </View>
      {errorMessage && <Text style={styles.error}>{errorMessage}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#fef3c7',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: '#111827',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#ffffff',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  dimmed: {
    opacity: 0.5,
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: '#b91c1c',
  },
});
