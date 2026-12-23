import { Alert, Linking } from 'react-native';

import { isOpenableUrl } from '@/features/saved-links/shared-link';

/** 保存したリンクを、元のアプリか Safari で開く */
export async function openLink(url: string) {
  try {
    if (!isOpenableUrl(url)) throw new Error('http と https 以外のリンクです');
    await Linking.openURL(url);
  } catch {
    Alert.alert('リンクを開けませんでした');
  }
}
