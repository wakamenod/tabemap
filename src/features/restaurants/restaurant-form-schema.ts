import { z } from 'zod';

/**
 * 登録フォームの入力内容と、その検証。
 *
 * 入力欄に合わせた形なので、住所とコメントは未入力でも空文字のまま持つ
 * （DB に合わせて null に直すのは、保存するときの restaurant-api.ts の役目）。
 */
export const restaurantFormSchema = z.object({
  // trim() は全角の空白も取り除く。空白だけの店名は、ここで空になって min(1) に引っかかる。
  name: z.string().trim().min(1, { error: '店名を入力してください。' }),
  address: z.string().trim(),
  coords: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  /** 1〜5。null は未訪問 */
  rating: z.number().int().min(1).max(5).nullable(),
  comment: z.string().trim(),
});

// スキーマから型を作る。検証と型を別々に書くと、片方だけ直して食い違うことがある。
export type RestaurantFormValues = z.infer<typeof restaurantFormSchema>;

export const EMPTY_RESTAURANT_FORM: RestaurantFormValues = {
  name: '',
  address: '',
  coords: null,
  rating: null,
  comment: '',
};
