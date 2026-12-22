import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { isMappableCoordinates, type Coordinates } from '@/lib/geo';

/** 応答がないまま待ち続けないための上限（ミリ秒） */
const TIMEOUT_MS = 10_000;

/**
 * 住所から座標を探す。見つからなければ null、探せなかったとき（通信できないなど）は例外。
 *
 * OS の機能（iOS は Apple、Android は Google）を使うので、API キーも料金も要らない。
 * 短い間に何度も呼ぶと OS に断られるため、入力のたびではなくボタンを押したときだけ呼ぶこと。
 */
export async function geocodeAddress(address: string): Promise<Coordinates | null> {
  // Android だけは、位置情報の許可がないと使えない
  if (Platform.OS === 'android') {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) throw new Error('位置情報が許可されていないため、住所を探せません');
  }

  const results = await withTimeout(Location.geocodeAsync(address), TIMEOUT_MS);
  // 候補が複数あっても、最も確からしい先頭だけを使う。違っていたら地図で直してもらう。
  const [first] = results;
  if (!first) return null;
  const coords = { latitude: first.latitude, longitude: first.longitude };
  return isMappableCoordinates(coords) ? coords : null;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('時間切れです')), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
