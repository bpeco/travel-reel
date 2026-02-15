import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ViewStyle, ScrollView, TouchableOpacity, useColorScheme } from 'react-native';
import { Check } from 'lucide-react-native';
import { Marker, Callout, Polyline } from 'react-native-maps';
import { MapViewContainer } from './MapViewContainer';
import { CustomMapMarker } from './CustomMapMarker';
import { PlaceMapMarker } from './PlaceMapMarker';
import { ItineraryStop, TripPlace } from '../../types/api.types';
import { colors, typography, spacing, borderRadius } from '@/constants';

const CATEGORY_COLORS: Record<string, string> = {
  gastronomy: colors.categories.gastronomy.base,
  landmarks: colors.categories.landmarks.base,
  culture: colors.categories.culture.base,
  activities: colors.categories.activities.base,
  shopping: colors.categories.shopping.base,
  nightlife: colors.categories.nightlife.base,
  nature: colors.categories.nature.base,
};

const CATEGORY_LABELS: Record<string, string> = {
  gastronomy: 'Food',
  landmarks: 'Landmarks',
  culture: 'Culture',
  activities: 'Activities',
  shopping: 'Shopping',
  nightlife: 'Nightlife',
  nature: 'Nature',
};

export interface DayGroup {
  dayNumber: number;
  label: string;
  color: string;
  stops: ItineraryStop[];
  visible: boolean;
}

interface ItineraryMapViewProps {
  stops: ItineraryStop[];
  style?: ViewStyle;
  dayGroups?: DayGroup[];
  onToggleDayVisibility?: (dayNumber: number) => void;
  tripPlaces?: TripPlace[];
  onAddPlaceAsStop?: (place: TripPlace) => void;
}

export function ItineraryMapView({
  stops,
  style,
  dayGroups,
  onToggleDayVisibility,
  tripPlaces,
  onAddPlaceAsStop,
}: ItineraryMapViewProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isDark = systemColorScheme === 'dark';

  const hasMultiDay = dayGroups && dayGroups.length > 0;

  // Places visibility toggle
  const [placesVisible, setPlacesVisible] = useState(true);

  // Filter out places that are already itinerary stops (by location id)
  const filteredPlaces = useMemo(() => {
    if (!tripPlaces || tripPlaces.length === 0) return [];
    const stopLocationIds = new Set<string>();
    if (hasMultiDay) {
      dayGroups!.forEach((g) => g.stops.forEach((s) => stopLocationIds.add(s.location.id)));
    } else {
      stops.forEach((s) => stopLocationIds.add(s.location.id));
    }
    return tripPlaces.filter((p) => !stopLocationIds.has(p.locationId));
  }, [tripPlaces, stops, dayGroups, hasMultiDay]);

  const hasPlaces = filteredPlaces.length > 0;

  // For single-day: group stops by category and manage visibility
  const categoryGroups = useMemo(() => {
    if (hasMultiDay) return [];

    const groups = new Map<string, ItineraryStop[]>();
    stops.forEach((stop) => {
      const category = stop.location.category;
      if (!groups.has(category)) {
        groups.set(category, []);
      }
      groups.get(category)!.push(stop);
    });

    return Array.from(groups.entries()).map(([category, categoryStops]) => ({
      category,
      color: CATEGORY_COLORS[category] || CATEGORY_COLORS.activities,
      stops: categoryStops,
      visible: true,
    }));
  }, [hasMultiDay, stops]);

  const [categoryVisibility, setCategoryVisibility] = useState<Record<string, boolean>>({});

  const toggleCategoryVisibility = (category: string) => {
    setCategoryVisibility((prev) => ({
      ...prev,
      [category]: !(prev[category] ?? true),
    }));
  };

  const isCategoryVisible = (category: string) => {
    return categoryVisibility[category] ?? true;
  };

  // Filter stops based on category visibility (single-day only)
  const visibleStops = useMemo(() => {
    if (hasMultiDay) return [];
    return stops.filter((stop) => isCategoryVisible(stop.location.category));
  }, [hasMultiDay, stops, categoryVisibility]);

  // Show legend: single-day needs >1 category OR has places; multi-day always shows when provided
  const showCategoryLegend = !hasMultiDay && (categoryGroups.length > 1 || hasPlaces);
  const showMultiDayLegend = hasMultiDay && (!!onToggleDayVisibility || hasPlaces);

  // Coordinates for fitToCoordinates — excludes place markers intentionally
  const coordinates = useMemo(() => {
    if (hasMultiDay) {
      return dayGroups!
        .filter((g) => g.visible)
        .flatMap((g) => g.stops.map((s) => ({ latitude: s.location.lat, longitude: s.location.lng })));
    }
    return visibleStops.map((s) => ({ latitude: s.location.lat, longitude: s.location.lng }));
  }, [hasMultiDay, dayGroups, visibleStops]);

  const mapPadding = (hasMultiDay || showCategoryLegend)
    ? { top: 60, right: 60, bottom: 80, left: 60 }
    : undefined;

  // Render place markers (shared between single-day and multi-day)
  const placeMarkers = placesVisible && hasPlaces ? filteredPlaces.map((place) => (
    <Marker
      key={`place-${place.id}`}
      coordinate={{
        latitude: place.location.lat,
        longitude: place.location.lng,
      }}
      tracksViewChanges={false}
      testID="place-marker"
    >
      <PlaceMapMarker />
      <Callout
        tooltip={false}
        onPress={onAddPlaceAsStop ? () => onAddPlaceAsStop(place) : undefined}
      >
        <View style={calloutStyles.container}>
          <Text style={calloutStyles.name} numberOfLines={1}>
            {place.location.name}
          </Text>
          <Text style={calloutStyles.detail} numberOfLines={1}>
            {CATEGORY_LABELS[place.location.category] || place.location.category}
            {place.location.city ? ` · ${place.location.city}` : ''}
          </Text>
          {onAddPlaceAsStop && (
            <Text style={calloutStyles.addHint}>Tap to add</Text>
          )}
        </View>
      </Callout>
    </Marker>
  )) : null;

  // Render "Saved" legend toggle item
  const savedLegendItem = hasPlaces ? (
    <TouchableOpacity
      key="saved-places"
      style={[
        styles.legendItem,
        !placesVisible && styles.legendItemHidden,
      ]}
      onPress={() => setPlacesVisible((v) => !v)}
      activeOpacity={0.7}
      testID="saved-legend-toggle"
    >
      <View
        style={[
          styles.legendDot,
          { backgroundColor: placesVisible ? colors.tripPlaces : 'transparent', borderColor: colors.tripPlaces },
        ]}
      >
        {placesVisible && (
          <Check size={10} color={colors.white} strokeWidth={3} />
        )}
      </View>
      <Text
        style={[
          styles.legendText,
          { color: isDark ? colors.dark.foreground : colors.light.foreground },
          !placesVisible && styles.legendTextHidden,
        ]}
        numberOfLines={1}
      >
        Saved
      </Text>
    </TouchableOpacity>
  ) : null;

  return (
    <View style={[styles.container, style]}>
      <MapViewContainer coordinates={coordinates} style={styles.map} mapPadding={mapPadding}>
        {hasMultiDay ? (
          // Multi-day: color-coded markers + polylines per day
          <>
            {dayGroups!.filter((g) => g.visible).map((group) => {
              const groupCoords = group.stops.map((s) => ({
                latitude: s.location.lat,
                longitude: s.location.lng,
              }));
              return (
                <React.Fragment key={group.dayNumber}>
                  {groupCoords.length > 1 && (
                    <Polyline
                      coordinates={groupCoords}
                      strokeColor={group.color}
                      strokeWidth={3}
                    />
                  )}
                  {group.stops.map((stop) => (
                    <Marker
                      key={stop.id}
                      coordinate={{
                        latitude: stop.location.lat,
                        longitude: stop.location.lng,
                      }}
                      tracksViewChanges={false}
                    >
                      <CustomMapMarker
                        orderIndex={stop.orderIndex}
                        category={stop.location.category}
                        color={group.color}
                      />
                      <Callout tooltip={false}>
                        <View style={calloutStyles.container}>
                          <Text style={calloutStyles.name} numberOfLines={1}>
                            {stop.location.name}
                          </Text>
                          <Text style={calloutStyles.detail} numberOfLines={1}>
                            {group.label}
                            {stop.location.city ? ` · ${stop.location.city}` : ''}
                          </Text>
                        </View>
                      </Callout>
                    </Marker>
                  ))}
                </React.Fragment>
              );
            })}
            {placeMarkers}
          </>
        ) : (
          // Single-day: category-colored markers + single polyline (filtered by visibility)
          <>
            {visibleStops.map((stop) => (
              <Marker
                key={stop.id}
                coordinate={{
                  latitude: stop.location.lat,
                  longitude: stop.location.lng,
                }}
                tracksViewChanges={false}
              >
                <CustomMapMarker
                  orderIndex={stop.orderIndex}
                  category={stop.location.category}
                />
                <Callout tooltip={false}>
                  <View style={calloutStyles.container}>
                    <Text style={calloutStyles.name} numberOfLines={1}>
                      {stop.location.name}
                    </Text>
                    <Text style={calloutStyles.detail} numberOfLines={1}>
                      {stop.location.category}
                      {stop.location.city ? ` · ${stop.location.city}` : ''}
                    </Text>
                  </View>
                </Callout>
              </Marker>
            ))}
            {coordinates.length > 1 && (
              <Polyline
                coordinates={coordinates}
                strokeColor={colors.coral}
                strokeWidth={3}
              />
            )}
            {placeMarkers}
          </>
        )}
      </MapViewContainer>

      {/* Day Legend with filter checkboxes (multi-day) */}
      {showMultiDayLegend && (
        <View style={[
          styles.legendContainer,
          { backgroundColor: isDark ? 'rgba(15, 20, 25, 0.92)' : 'rgba(255, 255, 255, 0.95)' },
        ]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {onToggleDayVisibility && dayGroups!.map((group) => (
              <TouchableOpacity
                key={group.dayNumber}
                style={[
                  styles.legendItem,
                  !group.visible && styles.legendItemHidden,
                ]}
                onPress={() => onToggleDayVisibility(group.dayNumber)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.legendDot,
                    { backgroundColor: group.visible ? group.color : 'transparent', borderColor: group.color },
                  ]}
                >
                  {group.visible && (
                    <Check size={10} color={colors.white} strokeWidth={3} />
                  )}
                </View>
                <Text
                  style={[
                    styles.legendText,
                    { color: isDark ? colors.dark.foreground : colors.light.foreground },
                    !group.visible && styles.legendTextHidden,
                  ]}
                  numberOfLines={1}
                >
                  {group.label}
                </Text>
              </TouchableOpacity>
            ))}
            {savedLegendItem}
          </ScrollView>
        </View>
      )}

      {/* Category Legend with filter checkboxes (single-day) */}
      {showCategoryLegend && (
        <View style={[
          styles.legendContainer,
          { backgroundColor: isDark ? 'rgba(15, 20, 25, 0.92)' : 'rgba(255, 255, 255, 0.95)' },
        ]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {categoryGroups.map((group) => {
              const isVisible = isCategoryVisible(group.category);
              return (
                <TouchableOpacity
                  key={group.category}
                  style={[
                    styles.legendItem,
                    !isVisible && styles.legendItemHidden,
                  ]}
                  onPress={() => toggleCategoryVisibility(group.category)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: isVisible ? group.color : 'transparent', borderColor: group.color },
                    ]}
                  >
                    {isVisible && (
                      <Check size={10} color={colors.white} strokeWidth={3} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.legendText,
                      { color: isDark ? colors.dark.foreground : colors.light.foreground },
                      !isVisible && styles.legendTextHidden,
                    ]}
                    numberOfLines={1}
                  >
                    {CATEGORY_LABELS[group.category] || group.category}
                  </Text>
                </TouchableOpacity>
              );
            })}
            {savedLegendItem}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const calloutStyles = StyleSheet.create({
  container: {
    minWidth: 120,
    maxWidth: 200,
    padding: spacing[2],
  },
  name: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
    color: colors.black,
  },
  detail: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  addHint: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 11,
    color: colors.tripPlaces,
    marginTop: 4,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  // Legend
  legendContainer: {
    position: 'absolute',
    bottom: spacing[3],
    left: spacing[3],
    right: spacing[3],
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing[4],
    paddingVertical: spacing[1],
    paddingHorizontal: spacing[1],
  },
  legendItemHidden: {
    opacity: 0.4,
  },
  legendDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginRight: spacing[1],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  legendText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 12,
    maxWidth: 80,
  },
  legendTextHidden: {
    textDecorationLine: 'line-through',
  },
});
