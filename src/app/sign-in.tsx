import { useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { signInWithPassword, type SignInFailure } from '@/features/auth/auth-actions';
import { useAuth } from '@/features/auth/auth-context';

/**
 * 失敗の理由ごとの文言。Record なので、理由が増えたのに文言を足し忘れると型エラーになる。
 * 登録されているメールアドレスを他人が調べられないよう、アカウントの有無には触れない。
 */
const FAILURE_MESSAGE: Record<SignInFailure, string> = {
  invalidCredentials: 'メールアドレスまたはパスワードが正しくありません。',
  network: '通信できませんでした。接続を確認して、もう一度お試しください。',
  rateLimited: '試した回数が多すぎます。しばらく待ってから、もう一度お試しください。',
  unknown: 'ログインできませんでした。時間をおいて、もう一度お試しください。',
};

const RESTORE_FAILED_MESSAGE =
  '前回のログイン状態を確認できませんでした。接続を確認してアプリを開き直すか、もう一度ログインしてください。';

export default function SignInScreen() {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [failure, setFailure] = useState<SignInFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // state の変更が画面に反映される前に 2 回目が押されることがあるので、
  // その場で書き換わる ref でも送信中かどうかを見る。
  const isSubmittingRef = useRef(false);
  const passwordRef = useRef<TextInput>(null);

  // パスワードは、前後の空白も含めて入力されたまま扱う
  const canSubmit = email.trim() !== '' && password !== '' && !isSubmitting;

  async function handleSubmit() {
    if (!canSubmit || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setFailure(null);

    // 成功すると AuthProvider の状態が変わり、この画面は地図に置き換わる
    const result = await signInWithPassword(email.trim(), password);

    isSubmittingRef.current = false;
    setIsSubmitting(false);
    if (!result.ok) {
      setFailure(result.reason);
      // 画面に文字が増えただけでは読み上げられないので、明示的に伝える
      AccessibilityInfo.announceForAccessibility(FAILURE_MESSAGE[result.reason]);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      {/* キーボードの高さだけ下に余白を作り、入りきらない分はスクロールできるようにする */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          // 既定ではキーボードを閉じるだけで終わる最初のタップを、ボタンにも届ける
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title} accessibilityRole="header">
            食べマップ
          </Text>

          {auth.status === 'signedOut' && auth.restoreFailed && (
            <Text style={styles.notice}>{RESTORE_FAILED_MESSAGE}</Text>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>メールアドレス</Text>
            <TextInput
              style={styles.input}
              accessibilityLabel="メールアドレス"
              value={email}
              onChangeText={setEmail}
              // email ではなく username にすると、保存済みのログイン情報の候補が
              // パスワードと組で出る（iCloud キーチェーンなど）
              autoComplete="username"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isSubmitting}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>パスワード</Text>
            <TextInput
              ref={passwordRef}
              style={styles.input}
              accessibilityLabel="パスワード"
              value={password}
              onChangeText={setPassword}
              autoComplete="current-password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isSubmitting}
              returnKeyType="go"
              onSubmitEditing={handleSubmit}
            />
          </View>

          {failure && <Text style={styles.error}>{FAILURE_MESSAGE[failure]}</Text>}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ログイン"
            accessibilityState={{ disabled: !canSubmit, busy: isSubmitting }}
            onPress={handleSubmit}
            disabled={!canSubmit}
            style={({ pressed }) => [
              styles.button,
              pressed && styles.pressed,
              !canSubmit && styles.disabled,
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.buttonText}>ログイン</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  fill: {
    flex: 1,
  },
  content: {
    // flex: 1 と違い、中身が画面より長くなったときはそのまま伸びてスクロールできる
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  notice: {
    fontSize: 13,
    lineHeight: 18,
    color: '#374151',
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#ffffff',
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    color: '#b91c1c',
  },
  button: {
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563eb',
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    backgroundColor: '#9ca3af',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
});
