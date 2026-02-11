export interface CountryBounds {
  low: { latitude: number; longitude: number };
  high: { latitude: number; longitude: number };
}

/**
 * Bounding boxes for countries, used as locationBias (preference, not restriction)
 * in Google Places Text Search API requests.
 */
const COUNTRY_BOUNDS: Record<string, CountryBounds> = {
  // Europe
  'Italy': { low: { latitude: 35.49, longitude: 6.63 }, high: { latitude: 47.09, longitude: 18.52 } },
  'France': { low: { latitude: 41.36, longitude: -5.14 }, high: { latitude: 51.09, longitude: 9.56 } },
  'Spain': { low: { latitude: 27.64, longitude: -18.16 }, high: { latitude: 43.79, longitude: 4.33 } },
  'Portugal': { low: { latitude: 36.84, longitude: -9.52 }, high: { latitude: 42.15, longitude: -6.19 } },
  'Germany': { low: { latitude: 47.27, longitude: 5.87 }, high: { latitude: 55.06, longitude: 15.04 } },
  'United Kingdom': { low: { latitude: 49.96, longitude: -8.17 }, high: { latitude: 60.86, longitude: 1.75 } },
  'Greece': { low: { latitude: 34.80, longitude: 19.37 }, high: { latitude: 41.75, longitude: 29.65 } },
  'Netherlands': { low: { latitude: 50.75, longitude: 3.37 }, high: { latitude: 53.47, longitude: 7.21 } },
  'Belgium': { low: { latitude: 49.50, longitude: 2.55 }, high: { latitude: 51.50, longitude: 6.40 } },
  'Switzerland': { low: { latitude: 45.82, longitude: 5.96 }, high: { latitude: 47.81, longitude: 10.49 } },
  'Austria': { low: { latitude: 46.37, longitude: 9.53 }, high: { latitude: 49.02, longitude: 17.16 } },
  'Czech Republic': { low: { latitude: 48.55, longitude: 12.09 }, high: { latitude: 51.06, longitude: 18.86 } },
  'Czechia': { low: { latitude: 48.55, longitude: 12.09 }, high: { latitude: 51.06, longitude: 18.86 } },
  'Poland': { low: { latitude: 49.00, longitude: 14.12 }, high: { latitude: 54.84, longitude: 24.15 } },
  'Hungary': { low: { latitude: 45.74, longitude: 16.11 }, high: { latitude: 48.58, longitude: 22.90 } },
  'Croatia': { low: { latitude: 42.39, longitude: 13.49 }, high: { latitude: 46.55, longitude: 19.43 } },
  'Ireland': { low: { latitude: 51.42, longitude: -10.48 }, high: { latitude: 55.38, longitude: -5.99 } },
  'Denmark': { low: { latitude: 54.56, longitude: 8.08 }, high: { latitude: 57.75, longitude: 15.16 } },
  'Sweden': { low: { latitude: 55.34, longitude: 11.11 }, high: { latitude: 69.06, longitude: 24.17 } },
  'Norway': { low: { latitude: 57.96, longitude: 4.65 }, high: { latitude: 71.19, longitude: 31.08 } },
  'Finland': { low: { latitude: 59.81, longitude: 20.55 }, high: { latitude: 70.09, longitude: 31.59 } },
  'Iceland': { low: { latitude: 63.39, longitude: -24.53 }, high: { latitude: 66.53, longitude: -13.50 } },
  'Romania': { low: { latitude: 43.62, longitude: 20.26 }, high: { latitude: 48.27, longitude: 29.73 } },
  'Bulgaria': { low: { latitude: 41.24, longitude: 22.36 }, high: { latitude: 44.21, longitude: 28.61 } },
  'Serbia': { low: { latitude: 42.23, longitude: 18.82 }, high: { latitude: 46.19, longitude: 23.01 } },
  'Slovenia': { low: { latitude: 45.42, longitude: 13.38 }, high: { latitude: 46.88, longitude: 16.60 } },
  'Slovakia': { low: { latitude: 47.73, longitude: 16.83 }, high: { latitude: 49.60, longitude: 22.56 } },
  'Montenegro': { low: { latitude: 41.85, longitude: 18.46 }, high: { latitude: 43.57, longitude: 20.36 } },
  'Albania': { low: { latitude: 39.64, longitude: 19.26 }, high: { latitude: 42.66, longitude: 21.06 } },
  'North Macedonia': { low: { latitude: 40.85, longitude: 20.46 }, high: { latitude: 42.37, longitude: 23.03 } },
  'Bosnia and Herzegovina': { low: { latitude: 42.56, longitude: 15.72 }, high: { latitude: 45.28, longitude: 19.62 } },
  'Estonia': { low: { latitude: 57.52, longitude: 21.83 }, high: { latitude: 59.68, longitude: 28.21 } },
  'Latvia': { low: { latitude: 55.67, longitude: 20.97 }, high: { latitude: 58.08, longitude: 28.24 } },
  'Lithuania': { low: { latitude: 53.90, longitude: 20.93 }, high: { latitude: 56.45, longitude: 26.84 } },
  'Malta': { low: { latitude: 35.81, longitude: 14.18 }, high: { latitude: 36.08, longitude: 14.57 } },
  'Cyprus': { low: { latitude: 34.57, longitude: 32.27 }, high: { latitude: 35.70, longitude: 34.60 } },
  'Luxembourg': { low: { latitude: 49.45, longitude: 5.73 }, high: { latitude: 50.18, longitude: 6.53 } },
  'Monaco': { low: { latitude: 43.72, longitude: 7.41 }, high: { latitude: 43.75, longitude: 7.44 } },

  // Asia
  'Japan': { low: { latitude: 24.05, longitude: 122.93 }, high: { latitude: 45.55, longitude: 153.99 } },
  'South Korea': { low: { latitude: 33.11, longitude: 124.60 }, high: { latitude: 38.61, longitude: 131.87 } },
  'China': { low: { latitude: 18.16, longitude: 73.50 }, high: { latitude: 53.56, longitude: 134.77 } },
  'Taiwan': { low: { latitude: 21.90, longitude: 120.01 }, high: { latitude: 25.30, longitude: 122.01 } },
  'Thailand': { low: { latitude: 5.61, longitude: 97.35 }, high: { latitude: 20.46, longitude: 105.64 } },
  'Vietnam': { low: { latitude: 8.56, longitude: 102.14 }, high: { latitude: 23.39, longitude: 109.46 } },
  'Indonesia': { low: { latitude: -11.01, longitude: 95.01 }, high: { latitude: 6.08, longitude: 141.02 } },
  'Malaysia': { low: { latitude: 0.86, longitude: 99.64 }, high: { latitude: 7.36, longitude: 119.27 } },
  'Singapore': { low: { latitude: 1.26, longitude: 103.64 }, high: { latitude: 1.47, longitude: 104.01 } },
  'Philippines': { low: { latitude: 4.59, longitude: 116.95 }, high: { latitude: 21.12, longitude: 126.60 } },
  'India': { low: { latitude: 6.75, longitude: 68.16 }, high: { latitude: 35.50, longitude: 97.40 } },
  'Sri Lanka': { low: { latitude: 5.92, longitude: 79.65 }, high: { latitude: 9.84, longitude: 81.88 } },
  'Nepal': { low: { latitude: 26.35, longitude: 80.06 }, high: { latitude: 30.45, longitude: 88.20 } },
  'Cambodia': { low: { latitude: 10.41, longitude: 102.34 }, high: { latitude: 14.69, longitude: 107.63 } },
  'Myanmar': { low: { latitude: 9.60, longitude: 92.19 }, high: { latitude: 28.55, longitude: 101.17 } },
  'Laos': { low: { latitude: 13.91, longitude: 100.09 }, high: { latitude: 22.50, longitude: 107.70 } },
  'Bangladesh': { low: { latitude: 20.74, longitude: 88.01 }, high: { latitude: 26.63, longitude: 92.67 } },
  'Pakistan': { low: { latitude: 23.69, longitude: 60.87 }, high: { latitude: 37.08, longitude: 77.84 } },
  'Mongolia': { low: { latitude: 41.58, longitude: 87.75 }, high: { latitude: 52.15, longitude: 119.93 } },

  // Middle East
  'Turkey': { low: { latitude: 35.82, longitude: 25.66 }, high: { latitude: 42.11, longitude: 44.82 } },
  'United Arab Emirates': { low: { latitude: 22.63, longitude: 51.50 }, high: { latitude: 26.08, longitude: 56.38 } },
  'UAE': { low: { latitude: 22.63, longitude: 51.50 }, high: { latitude: 26.08, longitude: 56.38 } },
  'Saudi Arabia': { low: { latitude: 16.38, longitude: 34.57 }, high: { latitude: 32.15, longitude: 55.67 } },
  'Israel': { low: { latitude: 29.49, longitude: 34.27 }, high: { latitude: 33.33, longitude: 35.89 } },
  'Jordan': { low: { latitude: 29.19, longitude: 34.96 }, high: { latitude: 33.37, longitude: 39.30 } },
  'Lebanon': { low: { latitude: 33.05, longitude: 35.11 }, high: { latitude: 34.69, longitude: 36.62 } },
  'Oman': { low: { latitude: 16.65, longitude: 51.88 }, high: { latitude: 26.39, longitude: 59.84 } },
  'Qatar': { low: { latitude: 24.47, longitude: 50.74 }, high: { latitude: 26.15, longitude: 51.64 } },
  'Bahrain': { low: { latitude: 25.79, longitude: 50.38 }, high: { latitude: 26.29, longitude: 50.65 } },
  'Kuwait': { low: { latitude: 28.53, longitude: 46.55 }, high: { latitude: 30.09, longitude: 48.43 } },
  'Iran': { low: { latitude: 25.06, longitude: 44.05 }, high: { latitude: 39.78, longitude: 63.32 } },
  'Iraq': { low: { latitude: 29.06, longitude: 38.79 }, high: { latitude: 37.38, longitude: 48.57 } },

  // Americas
  'United States': { low: { latitude: 24.52, longitude: -124.77 }, high: { latitude: 49.38, longitude: -66.95 } },
  'USA': { low: { latitude: 24.52, longitude: -124.77 }, high: { latitude: 49.38, longitude: -66.95 } },
  'Canada': { low: { latitude: 41.68, longitude: -141.00 }, high: { latitude: 83.11, longitude: -52.62 } },
  'Mexico': { low: { latitude: 14.53, longitude: -118.40 }, high: { latitude: 32.72, longitude: -86.71 } },
  'Brazil': { low: { latitude: -33.75, longitude: -73.98 }, high: { latitude: 5.27, longitude: -34.79 } },
  'Argentina': { low: { latitude: -55.06, longitude: -73.56 }, high: { latitude: -21.78, longitude: -53.64 } },
  'Colombia': { low: { latitude: -4.23, longitude: -79.00 }, high: { latitude: 12.45, longitude: -66.87 } },
  'Peru': { low: { latitude: -18.35, longitude: -81.33 }, high: { latitude: -0.04, longitude: -68.65 } },
  'Chile': { low: { latitude: -55.98, longitude: -75.64 }, high: { latitude: -17.51, longitude: -66.96 } },
  'Ecuador': { low: { latitude: -5.01, longitude: -81.08 }, high: { latitude: 1.68, longitude: -75.19 } },
  'Bolivia': { low: { latitude: -22.90, longitude: -69.64 }, high: { latitude: -9.68, longitude: -57.50 } },
  'Uruguay': { low: { latitude: -34.97, longitude: -58.43 }, high: { latitude: -30.09, longitude: -53.18 } },
  'Paraguay': { low: { latitude: -27.59, longitude: -62.65 }, high: { latitude: -19.29, longitude: -54.26 } },
  'Venezuela': { low: { latitude: 0.65, longitude: -73.35 }, high: { latitude: 12.20, longitude: -59.81 } },
  'Costa Rica': { low: { latitude: 8.03, longitude: -85.95 }, high: { latitude: 11.22, longitude: -82.55 } },
  'Panama': { low: { latitude: 7.20, longitude: -83.05 }, high: { latitude: 9.65, longitude: -77.17 } },
  'Guatemala': { low: { latitude: 13.74, longitude: -92.23 }, high: { latitude: 17.82, longitude: -88.22 } },
  'Cuba': { low: { latitude: 19.83, longitude: -84.95 }, high: { latitude: 23.19, longitude: -74.13 } },
  'Dominican Republic': { low: { latitude: 17.47, longitude: -72.01 }, high: { latitude: 19.93, longitude: -68.32 } },
  'Puerto Rico': { low: { latitude: 17.88, longitude: -67.27 }, high: { latitude: 18.52, longitude: -65.59 } },
  'Jamaica': { low: { latitude: 17.70, longitude: -78.37 }, high: { latitude: 18.53, longitude: -76.18 } },
  'Honduras': { low: { latitude: 12.98, longitude: -89.35 }, high: { latitude: 16.51, longitude: -83.15 } },
  'Nicaragua': { low: { latitude: 10.71, longitude: -87.69 }, high: { latitude: 15.03, longitude: -83.13 } },
  'El Salvador': { low: { latitude: 13.15, longitude: -90.13 }, high: { latitude: 14.45, longitude: -87.69 } },
  'Belize': { low: { latitude: 15.89, longitude: -89.22 }, high: { latitude: 18.50, longitude: -87.49 } },

  // Africa
  'Morocco': { low: { latitude: 27.67, longitude: -13.17 }, high: { latitude: 35.92, longitude: -0.99 } },
  'Egypt': { low: { latitude: 22.00, longitude: 24.70 }, high: { latitude: 31.67, longitude: 36.90 } },
  'South Africa': { low: { latitude: -34.84, longitude: 16.45 }, high: { latitude: -22.13, longitude: 32.89 } },
  'Kenya': { low: { latitude: -4.68, longitude: 33.91 }, high: { latitude: 5.51, longitude: 41.91 } },
  'Tanzania': { low: { latitude: -11.75, longitude: 29.33 }, high: { latitude: -0.99, longitude: 40.44 } },
  'Nigeria': { low: { latitude: 4.27, longitude: 2.69 }, high: { latitude: 13.89, longitude: 14.68 } },
  'Ghana': { low: { latitude: 4.74, longitude: -3.26 }, high: { latitude: 11.17, longitude: 1.20 } },
  'Ethiopia': { low: { latitude: 3.40, longitude: 32.99 }, high: { latitude: 14.90, longitude: 47.99 } },
  'Tunisia': { low: { latitude: 30.23, longitude: 7.52 }, high: { latitude: 37.35, longitude: 11.60 } },
  'Rwanda': { low: { latitude: -2.84, longitude: 28.86 }, high: { latitude: -1.05, longitude: 30.90 } },
  'Uganda': { low: { latitude: -1.48, longitude: 29.57 }, high: { latitude: 4.23, longitude: 35.00 } },
  'Senegal': { low: { latitude: 12.31, longitude: -17.53 }, high: { latitude: 16.69, longitude: -11.36 } },
  'Madagascar': { low: { latitude: -25.61, longitude: 43.22 }, high: { latitude: -11.95, longitude: 50.48 } },
  'Mauritius': { low: { latitude: -20.53, longitude: 57.30 }, high: { latitude: -19.97, longitude: 57.81 } },
  'Namibia': { low: { latitude: -28.97, longitude: 11.72 }, high: { latitude: -16.96, longitude: 25.26 } },
  'Botswana': { low: { latitude: -26.91, longitude: 19.99 }, high: { latitude: -17.78, longitude: 29.37 } },
  'Zimbabwe': { low: { latitude: -22.42, longitude: 25.24 }, high: { latitude: -15.61, longitude: 33.07 } },
  'Zambia': { low: { latitude: -18.08, longitude: 21.99 }, high: { latitude: -8.22, longitude: 33.49 } },
  'Mozambique': { low: { latitude: -26.87, longitude: 30.22 }, high: { latitude: -10.47, longitude: 40.84 } },

  // Oceania
  'Australia': { low: { latitude: -43.64, longitude: 113.15 }, high: { latitude: -10.06, longitude: 153.64 } },
  'New Zealand': { low: { latitude: -47.29, longitude: 166.43 }, high: { latitude: -34.39, longitude: 178.57 } },
  'Fiji': { low: { latitude: -20.68, longitude: 177.01 }, high: { latitude: -16.02, longitude: -179.79 } },

  // Caribbean
  'Bahamas': { low: { latitude: 20.91, longitude: -80.47 }, high: { latitude: 27.26, longitude: -72.71 } },
  'Barbados': { low: { latitude: 13.04, longitude: -59.65 }, high: { latitude: 13.34, longitude: -59.43 } },
  'Trinidad and Tobago': { low: { latitude: 10.04, longitude: -61.93 }, high: { latitude: 11.36, longitude: -60.49 } },
  'Aruba': { low: { latitude: 12.41, longitude: -70.06 }, high: { latitude: 12.63, longitude: -69.87 } },

  // Central Asia
  'Georgia': { low: { latitude: 41.05, longitude: 40.01 }, high: { latitude: 43.59, longitude: 46.74 } },
  'Armenia': { low: { latitude: 38.84, longitude: 43.45 }, high: { latitude: 41.30, longitude: 46.63 } },
  'Azerbaijan': { low: { latitude: 38.39, longitude: 44.77 }, high: { latitude: 41.91, longitude: 50.37 } },
  'Kazakhstan': { low: { latitude: 40.57, longitude: 46.49 }, high: { latitude: 55.44, longitude: 87.31 } },
  'Uzbekistan': { low: { latitude: 37.17, longitude: 55.99 }, high: { latitude: 45.59, longitude: 73.13 } },

  // Other
  'Maldives': { low: { latitude: -0.70, longitude: 72.64 }, high: { latitude: 7.11, longitude: 73.76 } },
  'Seychelles': { low: { latitude: -9.76, longitude: 46.21 }, high: { latitude: -4.28, longitude: 56.30 } },
  'Hawaii': { low: { latitude: 18.91, longitude: -160.24 }, high: { latitude: 22.24, longitude: -154.81 } },
};

/**
 * Check if a coordinate falls within the given bounds.
 */
export function isLocationInBounds(lat: number, lng: number, bounds: CountryBounds): boolean {
  return (
    lat >= bounds.low.latitude &&
    lat <= bounds.high.latitude &&
    lng >= bounds.low.longitude &&
    lng <= bounds.high.longitude
  );
}

/**
 * Get the bounding box for a country name. Case-insensitive lookup.
 * Returns null if the country is not in the lookup table.
 */
export function getCountryBounds(name: string): CountryBounds | null {
  // Try exact match first
  if (COUNTRY_BOUNDS[name]) return COUNTRY_BOUNDS[name];

  // Case-insensitive lookup
  const lowerName = name.toLowerCase();
  for (const [key, value] of Object.entries(COUNTRY_BOUNDS)) {
    if (key.toLowerCase() === lowerName) return value;
  }

  return null;
}
