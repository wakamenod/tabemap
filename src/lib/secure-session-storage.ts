import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AESEncryptionKey,
  AESKeySize,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
} from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * Supabase のセッションを端末に暗号化して保存する。
 *
 * SecureStore は大きな値（目安は約 2048 バイト超）を OS に拒否されることがある。
 * セッションは JWT とユーザー情報を含み、この大きさを超えうるので、直接は入れない。
 *   - SecureStore : 短い固定長の暗号鍵だけ
 *   - AsyncStorage: その鍵で暗号化したセッション（平文は置かない）
 */

const ENCRYPTION_KEY_NAME = 'supabase-session-encryption-key';

const KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  // トークンの更新は前面にいる間だけなので、ロック中に読める必要はない。
  // THIS_DEVICE_ONLY で、バックアップから別の端末へ鍵が移るのも防ぐ（移行後は再ログイン）。
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

// 暗号化を挟むと、先に呼んだ setItem の書き込みが、後の removeItem より遅れうる。
// するとログアウトしたセッションが復活するので、呼ばれた順に 1 つずつ実行する。
let lastTask: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = lastTask.then(task);
  // 1 つ失敗しても後続は動かす。失敗そのものは result から呼び出し側に伝わる。
  lastTask = result.catch(() => undefined);
  return result;
}

async function loadKey(): Promise<AESEncryptionKey | null> {
  // 読み取り自体の失敗（端末のロック中など）は一時的かもしれないので、
  // 「鍵がない」とは扱わず、そのまま例外にする。
  const encoded = await SecureStore.getItemAsync(ENCRYPTION_KEY_NAME, KEY_OPTIONS);
  if (!encoded) return null;

  try {
    return await AESEncryptionKey.import(encoded, 'base64');
  } catch {
    return null; // 鍵として読めない値。次の保存のときに作り直す
  }
}

async function createKey(): Promise<AESEncryptionKey> {
  const key = await AESEncryptionKey.generate(AESKeySize.AES256);
  await SecureStore.setItemAsync(ENCRYPTION_KEY_NAME, await key.encoded('base64'), KEY_OPTIONS);
  return key;
}

/** supabase-js の auth.storage に渡すアダプタ */
export const secureSessionStorage = {
  getItem(name: string): Promise<string | null> {
    return enqueue(async () => {
      const encrypted = await AsyncStorage.getItem(name);
      if (encrypted === null) return null;

      const key = await loadKey();
      if (key) {
        try {
          // AES-GCM は改ざんや破損も検出し、中身が変わっていれば復号が失敗する
          const bytes = await aesDecryptAsync(AESSealedData.fromCombined(encrypted), key);
          return new TextDecoder().decode(bytes);
        } catch {
          // 下の「復元できない」処理に進む
        }
      }

      // 鍵がないか、データが壊れている。もう復元できないので、消して未ログインとして扱う。
      console.warn('保存されたセッションを復元できないため削除しました。再ログインが必要です。');
      await AsyncStorage.removeItem(name);
      return null;
    });
  },

  setItem(name: string, value: string): Promise<void> {
    return enqueue(async () => {
      // 鍵は使い回す。毎回作り直すと、鍵と暗号文の片方だけが更新された状態で
      // アプリが終了したときに復号できなくなる。
      // （同じ鍵でも、使い捨ての乱数 nonce は expo-crypto が暗号化のたびに作る）
      const key = (await loadKey()) ?? (await createKey());
      const sealed = await aesEncryptAsync(new TextEncoder().encode(value), key);
      await AsyncStorage.setItem(name, await sealed.combined('base64'));
    });
  },

  removeItem(name: string): Promise<void> {
    // 鍵は他の項目と共用しているので残す。暗号文がなければ鍵だけでは何も分からない。
    return enqueue(() => AsyncStorage.removeItem(name));
  },
};
