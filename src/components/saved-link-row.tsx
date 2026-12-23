import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { describeService } from '@/features/saved-links/shared-link';
import type { SavedLink } from '@/features/saved-links/types';

type Action = {
  label: string;
  onPress: () => void;
};

type Props = {
  link: SavedLink;
  /** 行そのものを押したとき。label は読み上げに使う */
  main: Action & { role: 'button' | 'link' };
  /** 右に並べるボタン */
  actions: readonly Action[];
  isDeleting: boolean;
};

/** 保存したリンク 1 件の行 */
export function SavedLinkRow({ link, main, actions, isDeleting }: Props) {
  const service = describeService(link.url);

  return (
    // ボタンは行の Pressable の中に入れない（理由は restaurant-list-item.tsx と同じ）
    <View style={styles.row}>
      <Pressable
        accessibilityRole={main.role}
        accessibilityLabel={`${service}、${link.url}`}
        accessibilityHint={main.label}
        accessibilityState={{ disabled: isDeleting }}
        onPress={main.onPress}
        disabled={isDeleting}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Text style={styles.service}>{service}</Text>
        <Text style={styles.url} numberOfLines={2}>
          {link.url}
        </Text>
      </Pressable>
      {isDeleting ? (
        <ActivityIndicator style={styles.action} />
      ) : (
        actions.map(({ label, onPress }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={`${service} のリンクを${label}`}
            onPress={onPress}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>{label}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  main: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 2,
  },
  service: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  url: {
    fontSize: 13,
    lineHeight: 18,
    color: '#4b5563',
  },
  action: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  actionText: {
    fontSize: 14,
    color: '#374151',
  },
  pressed: {
    opacity: 0.5,
  },
});
