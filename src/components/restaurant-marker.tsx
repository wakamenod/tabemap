import { Marker } from 'react-native-maps';

import type { Restaurant } from '@/features/restaurants/types';

type Props = {
  restaurant: Restaurant;
};

/** 未訪問（評価がまだ無い）お店は色を変えて区別する */
const VISITED_COLOR = '#e11d48';
const UNVISITED_COLOR = '#64748b';

export function RestaurantMarker({ restaurant }: Props) {
  const isVisited = restaurant.rating !== null;

  return (
    <Marker
      coordinate={restaurant.coords}
      title={restaurant.name}
      // タップすると出る吹き出しの2行目。未訪問なら住所を出す
      description={isVisited ? `${'★'.repeat(restaurant.rating ?? 0)}` : '未訪問'}
      pinColor={isVisited ? VISITED_COLOR : UNVISITED_COLOR}
    />
  );
}
