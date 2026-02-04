export type AppCategory = 'cultura' | 'gastronomia' | 'naturaleza' | 'iconico' | 'compras';

const GOOGLE_TYPE_TO_CATEGORY: Record<string, AppCategory> = {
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
  restaurant: 'gastronomia',
  cafe: 'gastronomia',
  bakery: 'gastronomia',
  bar: 'gastronomia',
  coffee_shop: 'gastronomia',
  fast_food_restaurant: 'gastronomia',
  meal_delivery: 'gastronomia',
  meal_takeaway: 'gastronomia',
  ice_cream_shop: 'gastronomia',
  park: 'naturaleza',
  national_park: 'naturaleza',
  hiking_area: 'naturaleza',
  campground: 'naturaleza',
  beach: 'naturaleza',
  marina: 'naturaleza',
  zoo: 'naturaleza',
  aquarium: 'naturaleza',
  botanical_garden: 'naturaleza',
  tourist_attraction: 'iconico',
  landmark: 'iconico',
  monument: 'iconico',
  city_hall: 'iconico',
  convention_center: 'iconico',
  shopping_mall: 'compras',
  clothing_store: 'compras',
  department_store: 'compras',
  market: 'compras',
  gift_shop: 'compras',
  jewelry_store: 'compras',
  book_store: 'compras',
};

export function mapGoogleTypeToCategory(googleType: string | undefined, fallback?: string): AppCategory {
  if (googleType && GOOGLE_TYPE_TO_CATEGORY[googleType]) {
    return GOOGLE_TYPE_TO_CATEGORY[googleType];
  }
  // Try to match the fallback to a valid category
  const validCategories: AppCategory[] = ['cultura', 'gastronomia', 'naturaleza', 'iconico', 'compras'];
  if (fallback && validCategories.includes(fallback as AppCategory)) {
    return fallback as AppCategory;
  }
  return 'iconico';
}
