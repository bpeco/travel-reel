export type AppCategory = 'cultura' | 'gastronomia' | 'naturaleza' | 'iconico' | 'compras';

const GOOGLE_TYPE_TO_CATEGORY: Record<string, AppCategory> = {
  // Cultura
  museum: 'cultura',
  art_gallery: 'cultura',
  church: 'cultura',
  hindu_temple: 'cultura',
  mosque: 'cultura',
  synagogue: 'cultura',
  library: 'cultura',
  cultural_center: 'cultura',
  performing_arts_theater: 'cultura',
  historical_landmark: 'cultura',

  // Gastronomia
  restaurant: 'gastronomia',
  cafe: 'gastronomia',
  bakery: 'gastronomia',
  bar: 'gastronomia',
  coffee_shop: 'gastronomia',
  fast_food_restaurant: 'gastronomia',
  meal_delivery: 'gastronomia',
  meal_takeaway: 'gastronomia',
  ice_cream_shop: 'gastronomia',

  // Naturaleza
  park: 'naturaleza',
  national_park: 'naturaleza',
  hiking_area: 'naturaleza',
  campground: 'naturaleza',
  beach: 'naturaleza',
  marina: 'naturaleza',
  zoo: 'naturaleza',
  aquarium: 'naturaleza',
  botanical_garden: 'naturaleza',

  // Iconico
  tourist_attraction: 'iconico',
  landmark: 'iconico',
  monument: 'iconico',
  city_hall: 'iconico',
  convention_center: 'iconico',

  // Compras
  shopping_mall: 'compras',
  clothing_store: 'compras',
  department_store: 'compras',
  market: 'compras',
  gift_shop: 'compras',
  jewelry_store: 'compras',
  book_store: 'compras',
};

/**
 * Maps a Google Places primaryType to an app category.
 * Falls back to 'iconico' if no match is found.
 */
export function mapGoogleTypeToCategory(googleType: string | undefined, fallback?: string): AppCategory {
  if (googleType && GOOGLE_TYPE_TO_CATEGORY[googleType]) {
    return GOOGLE_TYPE_TO_CATEGORY[googleType];
  }
  const validCategories: AppCategory[] = ['cultura', 'gastronomia', 'naturaleza', 'iconico', 'compras'];
  if (fallback && validCategories.includes(fallback as AppCategory)) {
    return fallback as AppCategory;
  }
  return 'iconico';
}
