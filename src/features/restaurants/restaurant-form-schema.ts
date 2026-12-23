import { z } from 'zod';

import type { Restaurant } from '@/features/restaurants/types';

/**
 * 登録・編集フォームの入力内容と、その検証。
 *
 * 入力欄に合わせた形なので、住所とコメントは未入力でも空文字のまま持つ
 * （DB に合わせて null に直すのは、保存するときの restaurant-api.ts の役目）。
 */
export const restaurantFormSchema = z.object({
  // trim() は全角の空白も取り除く。空白だけの店名は、ここで空になって min(1) に引っかかる。
  name: z.string().trim().min(1, { error: '店名を入力してください。' }),
  address: z.string().trim(),
  coords: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  /** 選んだ候補の Overture の id。入力欄はなく、手入力なら null */
  overtureId: z.string().nullable(),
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
  overtureId: null,
  rating: null,
  comment: '',
};

/** 登録済みのお店を、編集フォームの初期値にする */
export function toRestaurantFormValues(restaurant: Restaurant): RestaurantFormValues {
  return {
    name: restaurant.name,
    address: restaurant.address ?? '',
    coords: restaurant.coords,
    overtureId: restaurant.overtureId,
    rating: restaurant.rating,
    comment: restaurant.comment ?? '',
  };
}

/**
 * 編集で変わった項目だけを取り出す。
 *
 * 全部の項目を送ると、編集している間に別の所（別の端末など）で変わった項目まで、
 * 画面を開いたときの古い値に戻してしまう。
 *
 * 編集画面では候補を選べず、overtureId は変わらないので、ここでは見ない。
 */
export function pickChangedValues(
  initial: RestaurantFormValues,
  values: RestaurantFormValues,
): Partial<RestaurantFormValues> {
  const changes: Partial<RestaurantFormValues> = {};
  // values は検証のときに前後の空白が取り除かれているので、比べる側もそろえる
  if (values.name !== initial.name.trim()) changes.name = values.name;
  if (values.address !== initial.address.trim()) changes.address = values.address;
  if (values.comment !== initial.comment.trim()) changes.comment = values.comment;
  if (values.rating !== initial.rating) changes.rating = values.rating;
  // 座標はオブジェクトなので、!== では中身が同じでも「違う」になる
  if (
    values.coords?.latitude !== initial.coords?.latitude ||
    values.coords?.longitude !== initial.coords?.longitude
  ) {
    changes.coords = values.coords;
  }
  return changes;
}
