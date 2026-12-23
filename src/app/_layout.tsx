import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { DataSourcesButton } from '@/components/data-sources-button';
import { SignOutButton } from '@/components/sign-out-button';
import { AuthProvider, useAuth } from '@/features/auth/auth-context';
import { UserQueryProvider } from '@/features/auth/user-query-provider';
import { ShareDebugOpener } from '@/features/share-debug/share-debug-opener';

// 詳細などがリンクから直接開かれたときも、下に地図を置いて「戻る」で移れるようにする
export const unstable_settings = {
  anchor: 'index',
};

/** 復元がこれより長引いたら、スプラッシュから読み込み中の表示に切り替える（ミリ秒） */
const MAX_SPLASH_MS = 3000;

// 何もしないと、最初の描画と同時にスプラッシュが消える。セッションの復元が終わるまで
// 残しておくため、コンポーネントの外（読み込まれた時点）で止める。
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AuthProvider>
      {/* useAuth は Provider の内側でしか使えないので、画面の出し分けは別のコンポーネントにする */}
      <UserQueryProvider>
        <RootNavigator />
      </UserQueryProvider>
      <StatusBar style="auto" />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { status } = useAuth();
  const router = useRouter();
  const isRestoring = status === 'restoring';

  useEffect(() => {
    if (!isRestoring) {
      SplashScreen.hide();
      return;
    }
    // 期限切れのセッションがあって通信できないと、復元の再試行に 30 秒ほどかかることがある。
    // 固まったように見えないよう、途中でスプラッシュを外して下の読み込み中の表示を見せる。
    const timer = setTimeout(() => SplashScreen.hide(), MAX_SPLASH_MS);
    return () => clearTimeout(timer);
  }, [isRestoring]);

  // どちらの画面を出すか決まるまでは、画面そのものを作らない
  if (isRestoring) {
    return (
      <View style={styles.restoring}>
        <ActivityIndicator accessibilityLabel="ログイン状態を確認しています" />
      </View>
    );
  }

  return (
    <>
      <Stack>
        {/* guard が false の画面には移動できない。表示中に false になると、使える画面に自動で切り替わる。
          守れるのは画面の表示だけで、データはサーバー側の RLS で守る。 */}
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen
            name="index"
            options={{
              title: '食べマップ',
              headerLeft: () => (
                <DataSourcesButton onPress={() => router.navigate('/data-sources')} />
              ),
              headerRight: () => <SignOutButton />,
            }}
          />
          <Stack.Screen
            name="restaurant/new"
            options={{ title: 'お店を登録', presentation: 'modal' }}
          />
          <Stack.Screen name="restaurant/[id]" options={{ title: 'お店の詳細' }} />
          <Stack.Screen
            name="restaurant/[id]/edit"
            options={{ title: 'お店を編集', presentation: 'modal' }}
          />
          <Stack.Screen name="data-sources" options={{ title: 'データの出典' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="sign-in" options={{ title: 'ログイン', headerShown: false }} />
        </Stack.Protected>
        {/* 共有で届いた中身を確かめるための仮の画面。登録画面とつないだら、下の Opener と一緒に外す。
          ログイン前でも見られるように guard の外に置く。最初の画面にならないよう最後に書く。 */}
        <Stack.Screen
          name="share-debug"
          options={{ title: '共有の確認（開発用）', presentation: 'fullScreenModal' }}
        />
      </Stack>
      <ShareDebugOpener />
    </>
  );
}

const styles = StyleSheet.create({
  restoring: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
});
