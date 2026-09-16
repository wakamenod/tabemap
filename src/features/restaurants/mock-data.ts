import type { Restaurant } from './types';

/**
 * Step 12 で Supabase からの取得に差し替えるまでの仮データ。
 * 渋谷駅周辺の座標を使っている（シミュレータの現在地と合わせるため）。
 */
export const MOCK_RESTAURANTS: Restaurant[] = [
  {
    id: '1',
    name: '中華そば 道玄坂',
    address: '東京都渋谷区道玄坂2-10-12',
    coords: { latitude: 35.6583, longitude: 139.6975 },
    googlePlaceId: null,
    rating: 5,
    comment: '煮干しの効いた醤油。行列は20分くらい。',
    visitedAt: '2026-08-14',
  },
  {
    id: '2',
    name: 'ビストロ 宮益坂',
    address: '東京都渋谷区渋谷1-8-5',
    coords: { latitude: 35.6608, longitude: 139.7042 },
    googlePlaceId: null,
    rating: 4,
    comment: 'ランチのコスパが良い。夜は要予約。',
    visitedAt: '2026-07-02',
  },
  {
    id: '3',
    name: '焼鳥 恵比寿西',
    address: '東京都渋谷区恵比寿西1-15-3',
    coords: { latitude: 35.6494, longitude: 139.7085 },
    googlePlaceId: null,
    rating: 3,
    comment: 'つくねが良い。カウンターのみ。',
    visitedAt: '2026-05-23',
  },
  {
    id: '4',
    name: '喫茶 南平台',
    address: '東京都渋谷区南平台町6-1',
    coords: { latitude: 35.6552, longitude: 139.6948 },
    googlePlaceId: null,
    rating: null,
    comment: null,
    visitedAt: null,
  },
  {
    id: '5',
    name: '蕎麦 神南',
    address: '東京都渋谷区神南1-12-16',
    coords: { latitude: 35.6634, longitude: 139.6995 },
    googlePlaceId: null,
    rating: null,
    comment: '友人におすすめされた。まだ行けていない。',
    visitedAt: null,
  },
];
