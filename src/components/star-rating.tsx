import { StyleSheet, Text } from 'react-native';

type Props = {
  /** 1〜5。null（未訪問）のときは何も表示しない */
  rating: number | null;
};

const MAX_RATING = 5;

/** 評価を★で表示するだけのコンポーネント（入力は StarRatingInput） */
export function StarRating({ rating }: Props) {
  if (rating === null) return null;

  const filled = '★'.repeat(rating);
  const empty = '☆'.repeat(MAX_RATING - rating);

  return (
    <Text style={styles.stars} accessibilityLabel={`5段階中${rating}`}>
      {filled}
      <Text style={styles.empty}>{empty}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  stars: {
    fontSize: 13,
    color: '#f59e0b',
    letterSpacing: 1,
  },
  empty: {
    color: '#d1d5db',
  },
});
