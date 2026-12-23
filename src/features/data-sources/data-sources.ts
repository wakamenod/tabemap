import { APACHE_2_0 } from '@/features/data-sources/licenses/apache-2.0';
import { CC0_1_0 } from '@/features/data-sources/licenses/cc0-1.0';
import { CDLA_PERMISSIVE_2_0 } from '@/features/data-sources/licenses/cdla-permissive-2.0';

/**
 * 「データの出典」画面の内容。
 *
 * 候補のデータを取り込み直したら、`npm run places:sources` の出力と見比べて、
 * 版と出典をそろえること（README の「お店の候補データの出典」も同じ）。
 */

/** 取り込んだ Overture Maps の版 */
export const OVERTURE_RELEASE = '2026-12-16.0';

/** 出典ごとの表示。文は https://docs.overturemaps.org/attribution/#places の案内のまま */
export const PLACE_ATTRIBUTIONS = [
  'Data from Meta. Available under CDLA Permissive 2.0.',
  'Data from Foursquare. Copyright 2024 Foursquare Labs, Inc. All rights reserved. Available under Apache 2.0. Foursquare data was transformed to the Overture schema. Changed: 2026-03-18.',
  'Data from AllThePlaces. Available under CC0 1.0.',
  'Data from Microsoft. Available under CDLA Permissive 2.0.',
  'Data from Uberall. Available under CDLA Permissive 2.0.',
  'Data from PinMeTo. Available under CDLA Permissive 2.0.',
];

/** 取り込むときに変えた点（規則は scripts/places） */
export const PLACE_CHANGES = [
  '日本の飲食店だけを取り出し、店名、住所、位置、信頼度のほかの項目を除きました。',
  '閉店と明記されたお店と、店名が記号だけのお店を除きました。',
  '近くにある同じ店名のお店を、1 件にまとめました。',
  '住所の重なりを除き、抜けていた都道府県を補い、ローマ字の町名を漢字に直しました。',
];

export const LICENSES = [
  { name: 'CDLA-Permissive-2.0', text: CDLA_PERMISSIVE_2_0 },
  { name: 'Apache-2.0', text: APACHE_2_0 },
  { name: 'CC0-1.0', text: CC0_1_0 },
];
