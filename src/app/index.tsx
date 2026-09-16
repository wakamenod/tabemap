import MapView from 'react-native-maps';
import { StyleSheet, View } from 'react-native';

/**
 * 東京駅を中心とした初期表示。
 * latitudeDelta / longitudeDelta は「画面に収める緯度・経度の幅（度）」で、
 * 値が小さいほど拡大される。0.05 度 ≒ 約 5.5km なのでおおよそ半径 3km 相当。
 * Step 5 で現在地を中心にする処理に差し替える。
 */
const INITIAL_REGION = {
  latitude: 35.681236,
  longitude: 139.767125,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};

export default function MapScreen() {
  return (
    <View style={styles.container}>
      <MapView style={styles.map} initialRegion={INITIAL_REGION} showsUserLocation />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    // MapView は明示的なサイズがないと高さ 0 で描画されないため flex: 1 を必ず与える
    flex: 1,
  },
});
