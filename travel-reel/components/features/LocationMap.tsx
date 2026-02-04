import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { colors, spacing, borderRadius, textStyles } from '@/constants';
import { LocationExtractionWithLocation } from '../../hooks/useLocations';

interface LocationMapProps {
  locations: LocationExtractionWithLocation[];
  onMarkerPress?: (extractionId: string) => void;
}

export const LocationMap: React.FC<LocationMapProps> = ({ locations }) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const resolvedLocations = locations.filter(
    (loc) => loc.resolvedLocation && !loc.userRemoved
  );

  // Determine primary city/country from resolved locations
  const cities = resolvedLocations
    .map((loc) => loc.resolvedLocation?.city)
    .filter(Boolean);
  const countries = resolvedLocations
    .map((loc) => loc.resolvedLocation?.country)
    .filter(Boolean);
  const primaryCity = cities.length > 0 ? cities[0] : null;
  const primaryCountry = countries.length > 0 ? countries[0] : null;

  const locationLabel = primaryCity && primaryCountry
    ? `${primaryCity}, ${primaryCountry}`
    : primaryCity || primaryCountry || 'Unknown area';

  return (
    <View style={[styles.container, { backgroundColor: c.card }]}>
      <MapPin size={20} color={c.primary} strokeWidth={2} />
      <View style={styles.textContainer}>
        <Text style={[styles.count, { color: c.foreground }]}>
          {resolvedLocations.length} location{resolvedLocations.length !== 1 ? 's' : ''}
        </Text>
        <Text style={[styles.area, { color: c.mutedForeground }]} numberOfLines={1}>
          {locationLabel}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    gap: spacing[3],
  },
  textContainer: {
    flex: 1,
  },
  count: {
    fontSize: 16,
    fontWeight: '600',
  },
  area: {
    fontSize: 14,
    marginTop: 2,
  },
});
