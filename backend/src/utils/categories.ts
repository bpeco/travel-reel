/** Single source of truth for valid app categories */
export const APP_CATEGORIES = ['gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature'] as const;

export type AppCategory = (typeof APP_CATEGORIES)[number];

const GOOGLE_TYPE_TO_CATEGORY: Record<string, AppCategory> = {
  // Landmarks — iconic places, monuments, plazas, fountains, viewpoints
  historical_landmark: 'landmarks',
  monument: 'landmarks',
  landmark: 'landmarks',
  plaza: 'landmarks',
  fountain: 'landmarks',
  historical_place: 'landmarks',
  tourist_attraction: 'landmarks',
  city_hall: 'landmarks',
  observation_deck: 'landmarks',

  // Culture — museums, galleries, theaters, religious buildings, libraries
  museum: 'culture',
  art_gallery: 'culture',
  church: 'culture',
  hindu_temple: 'culture',
  mosque: 'culture',
  synagogue: 'culture',
  library: 'culture',
  cultural_center: 'culture',
  performing_arts_theater: 'culture',

  // Activities — general experiences, entertainment, sports
  amusement_park: 'activities',
  bowling_alley: 'activities',
  casino: 'activities',
  movie_theater: 'activities',
  stadium: 'activities',
  convention_center: 'activities',
  spa: 'activities',
  gym: 'activities',
  golf_course: 'activities',

  // Gastronomy — food & drink (non-bar)
  restaurant: 'gastronomy',
  cafe: 'gastronomy',
  bakery: 'gastronomy',
  coffee_shop: 'gastronomy',
  fast_food_restaurant: 'gastronomy',
  meal_delivery: 'gastronomy',
  meal_takeaway: 'gastronomy',
  ice_cream_shop: 'gastronomy',

  // Nightlife — bars, clubs, pubs
  bar: 'nightlife',
  night_club: 'nightlife',
  pub: 'nightlife',
  karaoke: 'nightlife',
  event_venue: 'nightlife',

  // Nature — parks, beaches, outdoor
  park: 'nature',
  national_park: 'nature',
  hiking_area: 'nature',
  campground: 'nature',
  beach: 'nature',
  marina: 'nature',
  zoo: 'nature',
  aquarium: 'nature',
  botanical_garden: 'nature',

  // Shopping — retail, markets
  shopping_mall: 'shopping',
  clothing_store: 'shopping',
  department_store: 'shopping',
  market: 'shopping',
  gift_shop: 'shopping',
  jewelry_store: 'shopping',
  book_store: 'shopping',
};

/**
 * Maps a Google Places primaryType to an app category.
 * Falls back to 'activities' if no match is found.
 */
export function mapGoogleTypeToCategory(googleType: string | undefined, fallback?: string): AppCategory {
  if (googleType && GOOGLE_TYPE_TO_CATEGORY[googleType]) {
    return GOOGLE_TYPE_TO_CATEGORY[googleType];
  }
  if (fallback && (APP_CATEGORIES as readonly string[]).includes(fallback)) {
    return fallback as AppCategory;
  }
  return 'activities';
}
