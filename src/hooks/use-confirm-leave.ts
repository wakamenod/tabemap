import { useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { Alert } from 'react-native';

type ConfirmText = {
  title: string;
  message: string;
  /** 画面に残るボタンの文言 */
  stay: string;
  /** 閉じるボタンの文言 */
  leave: string;
};

/**
 * enabled の間、画面を閉じようとしたら、本当に閉じてよいかを確かめるフック。
 * 画面のボタン、スワイプ、Android の戻る操作のどれで閉じても働く。
 *
 * usePreventRemove を expo-router から直接読めるのは SDK 58 から。SDK 57 ではこの場所にある。
 */
export function useConfirmLeave(enabled: boolean, text: ConfirmText) {
  const navigation = useNavigation();

  usePreventRemove(enabled, ({ data }) => {
    function leave() {
      // 確認を出している間に処理が終わり、先に画面が閉じていることがある
      if (!navigation.isFocused()) return;
      // 止めていた「閉じる」操作を、もう一度実行する
      navigation.dispatch(data.action);
    }

    Alert.alert(text.title, text.message, [
      { text: text.stay, style: 'cancel' },
      { text: text.leave, style: 'destructive', onPress: leave },
    ]);
  });
}
