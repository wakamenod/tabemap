import { useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { Alert } from 'react-native';

type Options = {
  /** 入力途中の内容があるか */
  hasUnsavedChanges: boolean;
  isSaving: boolean;
};

/**
 * 入力途中で画面を閉じようとしたら、本当に閉じてよいかを確かめるフック。
 * キャンセルボタン、下へのスワイプ、Android の戻る操作のどれで閉じても働く。
 *
 * usePreventRemove を expo-router から直接読めるのは SDK 58 から。SDK 57 ではこの場所にある。
 */
export function useConfirmDiscard({ hasUnsavedChanges, isSaving }: Options) {
  const navigation = useNavigation();

  usePreventRemove(hasUnsavedChanges || isSaving, ({ data }) => {
    function discard() {
      // 確認を出している間に保存が終わり、先に画面が閉じていることがある
      if (!navigation.isFocused()) return;
      // 止めていた「閉じる」操作を、もう一度実行する
      navigation.dispatch(data.action);
    }

    Alert.alert(
      isSaving ? '保存の途中です' : '入力した内容を破棄しますか？',
      isSaving
        ? '今閉じても、入力した内容が保存されることがあります。'
        : '閉じると、入力した内容は消えます。',
      [
        { text: isSaving ? '待つ' : '入力を続ける', style: 'cancel' },
        { text: isSaving ? '閉じる' : '破棄する', style: 'destructive', onPress: discard },
      ],
    );
  });
}
