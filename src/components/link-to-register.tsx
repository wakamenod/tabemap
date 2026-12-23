import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { openLink } from '@/features/saved-links/open-link';
import { describeService } from '@/features/saved-links/shared-link';

type Props = {
  /** お店と一緒に保存するリンク。null は、共有の中にリンクがなかったとき */
  url: string | null;
  /** 下に並べる操作 */
  children?: ReactNode;
};

/** 登録画面の上に出す、これから登録するリンク */
export function LinkToRegister({ url, children }: Props) {
  if (url === null) {
    return (
      <View style={styles.card}>
        <Text style={styles.message}>
          リンクが見つかりませんでした。店名を入力して、お店だけを登録できます。
        </Text>
      </View>
    );
  }

  const service = describeService(url);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={styles.service}>{service} のリンク</Text>
          <Text style={styles.url} numberOfLines={2}>
            {url}
          </Text>
        </View>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${service} のリンクを開く`}
          onPress={() => openLink(url)}
          hitSlop={8}
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
        >
          <Text style={styles.openText}>開く</Text>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: '#374151',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  service: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  url: {
    fontSize: 13,
    lineHeight: 18,
    color: '#4b5563',
  },
  open: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  openText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2563eb',
  },
  pressed: {
    opacity: 0.5,
  },
});
