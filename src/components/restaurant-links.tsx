import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/restaurant-detail';
import { SavedLinkRow } from '@/components/saved-link-row';
import { openLink } from '@/features/saved-links/open-link';
import { useDeleteSavedLink } from '@/features/saved-links/use-delete-saved-link';
import { useSavedLinks } from '@/features/saved-links/use-saved-links';

/** 詳細画面の「リンク」の欄。押すと元のアプリか Safari で開く。 */
export function RestaurantLinks({ restaurantId }: { restaurantId: string }) {
  const { data, isError, isFetching, refetch } = useSavedLinks();
  const { confirmDelete, deletingId } = useDeleteSavedLink();
  const links = data?.filter((link) => link.restaurantId === restaurantId);

  return (
    <Section label="リンク">
      {links?.map((link) => (
        <SavedLinkRow
          key={link.id}
          link={link}
          main={{ role: 'link', label: 'リンクを開きます', onPress: () => openLink(link.url) }}
          actions={[{ label: '消す', onPress: () => confirmDelete(link) }]}
          isDeleting={link.id === deletingId}
        />
      ))}
      {links?.length === 0 && <Text style={styles.message}>なし</Text>}
      {!links &&
        (isError ? (
          <View style={styles.error}>
            <Text style={styles.message}>リンクを読み込めませんでした。</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="リンクをもう一度読み込む"
              accessibilityState={{ disabled: isFetching, busy: isFetching }}
              onPress={() => refetch()}
              disabled={isFetching}
              hitSlop={12}
              style={({ pressed }) => (pressed || isFetching) && styles.pressed}
            >
              <Text style={styles.retry}>再試行</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.message}>読み込んでいます…</Text>
        ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  message: {
    fontSize: 14,
    color: '#6b7280',
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  retry: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
  pressed: {
    opacity: 0.5,
  },
});
