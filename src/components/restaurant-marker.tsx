import { Marker } from 'react-native-maps';

import type { LocatedRestaurant } from '@/features/restaurants/types';

type Props = {
  restaurant: LocatedRestaurant;
  isSelected: boolean;
  onPress: (restaurant: LocatedRestaurant) => void;
};

/** 未訪問（評価がまだ無い）お店は色を変えて区別する */
const VISITED_COLOR = '#e11d48';
const UNVISITED_COLOR = '#64748b';
const SELECTED_COLOR = '#2563eb';

export function RestaurantMarker({ restaurant, isSelected, onPress }: Props) {
  const isVisited = restaurant.rating !== null;

  return (
    <Marker
      coordinate={restaurant.coords}
      title={restaurant.name}
      // タップすると出る吹き出しの2行目。未訪問なら住所を出す
      description={isVisited ? `${'★'.repeat(restaurant.rating ?? 0)}` : '未訪問'}
      pinColor={isSelected ? SELECTED_COLOR : isVisited ? VISITED_COLOR : UNVISITED_COLOR}
      // 選択中のピンは他のピンに隠れないよう手前に出す
      zIndex={isSelected ? 1 : 0}
      onPress={() => onPress(restaurant)}
    />
  );
}
