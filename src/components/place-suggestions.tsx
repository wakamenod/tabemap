import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Place } from '@/features/places/place-api';
import { usePlaceSearch, type PlaceCandidate } from '@/features/places/use-place-search';
import { formatDistance, type Coordinates } from '@/lib/geo';

type Props = {
  /**
   * 検索の語。前から順に、候補が見つかるまで試す。
   * 探すものがないときは、このコンポーネントごと外す（前の候補を引き継がないため）
   */
  queries: readonly string[];
  /** 本人の入力ではなく、共有された店名から探しているか */
  isFromShare?: boolean;
  /** 近い順に並べ、距離を出すための現在地。分からなければ null */
  currentCoords: Coordinates | null;
  onSelect: (place: Place) => void;
  disabled?: boolean;
};

/** 店名に合うお店の候補。選ばずに、そのまま入力を続けてもよい。 */
export function PlaceSuggestions({
  queries,
  isFromShare = false,
  currentCoords,
  onSelect,
  disabled = false,
}: Props) {
  const search = usePlaceSearch(queries, currentCoords);

  // 画面に候補が増えただけでは読み上げられないので、件数を伝える。
  // 前の候補を出している間は伝えず、0 件や失敗は入力の邪魔になるので読み上げない。
  const newCount = search.status === 'success' && !search.isPrevious ? search.candidates.length : 0;
  useEffect(() => {
    if (newCount === 0) return;
    AccessibilityInfo.announceForAccessibilityWithOptions(`お店の候補が${newCount}件あります`, {
      // 入力した文字の読み上げが終わってから伝える
      queue: true,
    });
  }, [newCount]);

  if (search.status === 'waiting') return null;
  if (search.status === 'failed') {
    return <Text style={styles.message}>候補を取得できませんでした</Text>;
  }
  if (search.candidates.length === 0) {
    return (
      <Text style={styles.message}>
        {isFromShare
          ? '共有された店名では、候補が見つかりませんでした。店名を入力してください'
          : '候補がありません。このまま入力できます'}
      </Text>
    );
  }

  const list = (
    <View style={styles.list}>
      {search.candidates.map((candidate, index) => (
        <Pressable
          key={candidate.id}
          accessibilityRole="button"
          accessibilityLabel={describe(candidate)}
          accessibilityHint="店名、住所、位置を入力します"
          accessibilityState={{ disabled }}
          onPress={() => onSelect(candidate)}
          disabled={disabled}
          style={({ pressed }) => [
            styles.row,
            index > 0 && styles.rowBorder,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.texts}>
            <Text style={styles.name} numberOfLines={2}>
              {candidate.name}
            </Text>
            <Text style={styles.address} numberOfLines={2}>
              {candidate.address || '住所の情報がありません'}
            </Text>
          </View>
          {/* 枠が入力欄に似ているので、押せることを文字で示す。読み上げは行のラベルとヒントで伝わる */}
          <View style={styles.side}>
            <Text style={styles.action}>入力</Text>
            {candidate.distanceKm !== null && (
              <Text style={styles.distance}>{formatDistance(candidate.distanceKm)}</Text>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
  if (!isFromShare) return list;
  return (
    <View style={styles.fromShare}>
      {/* 語を減らして探すことがあり、別のお店が混ざりうる */}
      <Text style={styles.message}>近いお店が見つかりました。押すと店名・住所・位置が入ります</Text>
      {list}
    </View>
  );
}

function describe({ name, address, distanceKm }: PlaceCandidate): string {
  const distance = distanceKm === null ? null : `現在地から${formatDistance(distanceKm)}`;
  return [name, address || '住所の情報がありません', distance].filter(Boolean).join('、');
}

const styles = StyleSheet.create({
  fromShare: {
    gap: 6,
  },
  list: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    // 押したときの背景が、角丸からはみ出さないようにする
    overflow: 'hidden',
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#d1d5db',
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  address: {
    fontSize: 13,
    lineHeight: 18,
    color: '#4b5563',
  },
  side: {
    alignItems: 'flex-end',
    gap: 2,
  },
  action: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  distance: {
    fontSize: 13,
    color: '#4b5563',
  },
  message: {
    fontSize: 13,
    lineHeight: 18,
    color: '#6b7280',
  },
  pressed: {
    backgroundColor: '#f3f4f6',
  },
});
