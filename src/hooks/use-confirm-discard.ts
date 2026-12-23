import { useConfirmLeave } from '@/hooks/use-confirm-leave';

type Options = {
  /** 入力途中の内容があるか */
  hasUnsavedChanges: boolean;
  isSaving: boolean;
};

/** 入力途中や保存の途中で画面を閉じようとしたら、本当に閉じてよいかを確かめるフック */
export function useConfirmDiscard({ hasUnsavedChanges, isSaving }: Options) {
  useConfirmLeave(
    hasUnsavedChanges || isSaving,
    isSaving
      ? {
          title: '保存の途中です',
          message: '今閉じても、入力した内容が保存されることがあります。',
          stay: '待つ',
          leave: '閉じる',
        }
      : {
          title: '入力した内容を破棄しますか？',
          message: '閉じると、入力した内容は消えます。',
          stay: '入力を続ける',
          leave: '破棄する',
        },
  );
}
