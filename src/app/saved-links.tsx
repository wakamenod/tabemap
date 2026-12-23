import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SavedLinkRow } from '@/components/saved-link-row';
import { openLink } from '@/features/saved-links/open-link';
import { useDeleteSavedLink } from '@/features/saved-links/use-delete-saved-link';
import { useSavedLinks } from '@/features/saved-links/use-saved-links';

/** まだお店になっていないリンクの一覧。選ぶと、そのリンクの登録画面を開く。 */
export default function SavedLinksScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, isError, isFetching, refetch } = useSavedLinks();
  const { confirmDelete, deletingId } = useDeleteSavedLink();
  const pending = data?.filter(({ restaurantId }) => restaurantId === null);

  return (
    <View style={styles.screen}>
      {isError && (
        <View style={styles.error} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>リンクを読み込めませんでした。</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="リンクをもう一度読み込む"
            accessibilityState={{ disabled: isFetching, busy: isFetching }}
            onPress={() => refetch()}
            disabled={isFetching}
            hitSlop={8}
            style={({ pressed }) => (pressed || isFetching) && styles.pressed}
          >
            <Text style={styles.retry}>再試行</Text>
          </Pressable>
        </View>
      )}
      <FlatList
        data={pending}
        keyExtractor={({ id }) => id}
        renderItem={({ item }) => (
          <SavedLinkRow
            link={item}
            main={{
              role: 'button',
              label: 'お店を登録します',
              onPress: () =>
                // push ではなく navigate。素早く 2 回押しても、登録画面は 1 つしか開かない
                router.navigate({ pathname: '/restaurant/new', params: { savedLinkId: item.id } }),
            }}
            actions={[
              { label: '開く', onPress: () => openLink(item.url) },
              { label: '消す', onPress: () => confirmDelete(item) },
            ]}
            isDeleting={item.id === deletingId}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          pending && pending.length > 0 ? (
            <Text style={styles.message}>選ぶと、お店を登録できます。</Text>
          ) : null
        }
        ListEmptyComponent={
          isError ? null : (
            <Text style={styles.message}>
              {pending ? 'あとで登録するリンクはありません。' : 'リンクを読み込んでいます…'}
            </Text>
          )
        }
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    paddingHorizontal: 16,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#e5e7eb',
  },
  message: {
    paddingVertical: 12,
    fontSize: 14,
    lineHeight: 20,
    color: '#6b7280',
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#fef3c7',
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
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
