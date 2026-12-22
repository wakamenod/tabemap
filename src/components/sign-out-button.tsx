import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet } from 'react-native';

import { signOut } from '@/features/auth/auth-actions';

/** ヘッダーに置くログアウトボタン。押し間違えてもすぐには消えないよう、確認をはさむ。 */
export function SignOutButton() {
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      // 終わると AuthProvider の状態が変わり、このボタンごとログイン画面に切り替わる
      await signOut();
    } catch (e) {
      console.warn('ログアウトできませんでした', e);
      Alert.alert('ログアウトできませんでした', '時間をおいて、もう一度お試しください。');
    } finally {
      setIsSigningOut(false);
    }
  }

  function confirmSignOut() {
    Alert.alert('ログアウトしますか？', 'もう一度使うには、ログインが必要です。', [
      { text: 'キャンセル', style: 'cancel' },
      { text: 'ログアウト', style: 'destructive', onPress: handleSignOut },
    ]);
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="ログアウト"
      accessibilityState={{ busy: isSigningOut }}
      onPress={confirmSignOut}
      disabled={isSigningOut}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {/* 期限切れのセッションがあって通信できないと、終わるまで 30 秒ほどかかることがある */}
      {isSigningOut ? (
        <ActivityIndicator />
      ) : (
        <SymbolView
          name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }}
          size={20}
          tintColor="#6b7280"
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.5,
  },
});
