import type { Coordinates } from '@/lib/geo';

/**
 * 登録したお店1件。
 * Phase 2 で Supabase のテーブルに対応させるが、まずは画面側の型として定義する。
 */
export type Restaurant = {
  id: string;
  name: string;
  address: string;
  coords: Coordinates;
  /** Google Places の place_id。手入力で登録した場合は null */
  googlePlaceId: string | null;
  /** 1〜5。まだ行っていない（気になるだけの）お店は null */
  rating: number | null;
  comment: string | null;
  /** YYYY-MM-DD。未訪問は null */
  visitedAt: string | null;
};
