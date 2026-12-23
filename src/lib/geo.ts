import type { Region } from 'react-native-maps';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

/** 現在地が分からないときに見せる場所 */
export const TOKYO_STATION: Coordinates = { latitude: 35.681236, longitude: 139.767125 };

/**
 * 地図に出せる座標か。範囲の外の値を MapView に渡すと、iOS では例外で落ちることがある。
 * 緯度は、メルカトル図法の地図に描ける範囲がおよそ ±85 度まで。
 */
export function isMappableCoordinates({ latitude, longitude }: Coordinates): boolean {
  return Math.abs(latitude) <= 85 && Math.abs(longitude) <= 180;
}

/** 緯度1度あたりの距離はどこでもほぼ一定で約111km */
const KM_PER_LATITUDE_DEGREE = 111;

/**
 * 指定座標を中心に、おおよそ radiusKm の半径が収まる Region を作る。
 *
 * Region の latitudeDelta / longitudeDelta は「画面に収める緯度・経度の幅（度）」。
 * 緯度は1度 ≒ 111km で固定だが、経度1度の距離は高緯度ほど縮む（赤道で111km、
 * 緯度35度では約91km）ので、cos(緯度) で割って補正しないと日本では横に潰れて見える。
 */
export function regionFromCoordinates(coords: Coordinates, radiusKm: number): Region {
  const latitudeDelta = (radiusKm * 2) / KM_PER_LATITUDE_DEGREE;
  const longitudeDelta = latitudeDelta / Math.cos((coords.latitude * Math.PI) / 180);

  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    latitudeDelta,
    longitudeDelta,
  };
}

const EARTH_RADIUS_KM = 6371;

/** 2 点の間の直線距離（km）。地球を球とみなす半正矢（haversine）の公式で求める。 */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const latA = toRadians(a.latitude);
  const latB = toRadians(b.latitude);
  const h =
    Math.sin((latB - latA) / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(toRadians(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** 距離を「約350m」「約1.2km」「約12km」の形にする。現在地の誤差があるので、細かい桁は出さない。 */
export function formatDistance(km: number): string {
  // 995m 以上は、10m 単位に丸めると 1000m になる
  if (km < 0.995) return `約${Math.max(10, Math.round(km * 100) * 10)}m`;
  if (km < 9.95) return `約${km.toFixed(1)}km`;
  return `約${Math.round(km)}km`;
}
