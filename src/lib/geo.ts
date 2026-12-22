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
