import { Stack, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearReceivedShare, useReceivedShare } from '@/features/share-debug/received-share';

const LAUNCH_LABEL = {
  cold: '未起動から、共有で開いた',
  warm: '起動済みのところへ、共有で戻ってきた',
};

/**
 * 共有で届いた中身を、そのまま表示する仮の画面。実機で何が届くかを確かめるためのもの。
 * 登録画面とつないだら、このファイルと src/features/share-debug を消し、_layout.tsx と
 * +native-intent.ts から使っているところを外す。
 */
export default function ShareDebugScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { launch, payloads, error } = useReceivedShare();

  function handleClear() {
    if (!clearReceivedShare()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
    >
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              onPress={handleClear}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            >
              <Text style={styles.buttonText}>消す</Text>
            </Pressable>
          ),
        }}
      />
      <Text style={styles.body}>
        開き方: {launch ? LAUNCH_LABEL[launch] : '共有ではなく、手で開いた'}
      </Text>
      <Text style={styles.body}>届いた項目: {payloads.length} 件</Text>
      {error && <Text style={styles.error}>{error}</Text>}

      {payloads.map((payload, index) => (
        <View key={index} style={styles.item}>
          <Text style={styles.label}>
            {index + 1}. 種類: {payload.shareType}（{payload.mimeType ?? 'MIME なし'}）
          </Text>
          <Text style={styles.value} selectable>
            {payload.value}
          </Text>
        </View>
      ))}

      <Text style={styles.hint}>長押しでコピーできます。中身は端末の外に送りません。</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    padding: 16,
    gap: 12,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: '#374151',
  },
  item: {
    gap: 6,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#f3f4f6',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  value: {
    fontSize: 15,
    lineHeight: 22,
    color: '#111827',
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    color: '#6b7280',
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: '#b91c1c',
  },
  button: {
    minWidth: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2563eb',
  },
});
