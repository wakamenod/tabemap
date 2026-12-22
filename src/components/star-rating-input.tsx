import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  /** 1〜5。null は未訪問 */
  value: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
};

const RATINGS = [1, 2, 3, 4, 5];

/**
 * 評価の入力。「未訪問」を星 0 個で表すと、行ったけれど評価が低いお店と紛らわしいので、
 * 別の選択肢として並べる。
 */
export function StarRatingInput({ value, onChange, disabled = false }: Props) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="評価">
      <View style={styles.stars}>
        {RATINGS.map((rating) => (
          <Pressable
            key={rating}
            // 6 つのうち 1 つを選ぶ形なので、読み上げではラジオボタンとして扱う
            accessibilityRole="radio"
            accessibilityLabel={`5段階中${rating}`}
            accessibilityState={{ checked: value === rating, disabled }}
            onPress={() => onChange(rating)}
            disabled={disabled}
            style={({ pressed }) => [styles.star, pressed && styles.pressed]}
          >
            <Text
              style={[
                styles.starText,
                value !== null && rating <= value ? styles.filled : styles.empty,
              ]}
            >
              ★
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityRole="radio"
        accessibilityLabel="未訪問"
        accessibilityState={{ checked: value === null, disabled }}
        onPress={() => onChange(null)}
        disabled={disabled}
        style={({ pressed }) => [
          styles.unvisited,
          value === null && styles.unvisitedSelected,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.unvisitedText, value === null && styles.unvisitedTextSelected]}>
          未訪問
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stars: {
    flexDirection: 'row',
    // 1 つ目の星の左端を、他の入力欄の左端とおおよそそろえる
    marginLeft: -8,
  },
  star: {
    // 指で押しやすい大きさの目安が 44
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starText: {
    fontSize: 30,
    lineHeight: 36,
  },
  filled: {
    color: '#f59e0b',
  },
  empty: {
    color: '#d1d5db',
  },
  unvisited: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  unvisitedSelected: {
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
  },
  unvisitedText: {
    fontSize: 14,
    color: '#4b5563',
  },
  unvisitedTextSelected: {
    fontWeight: '600',
    color: '#1d4ed8',
  },
  pressed: {
    opacity: 0.5,
  },
});
