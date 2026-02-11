import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ViewStyle, ScrollView } from 'react-native';
import { Marker, Callout, Polyline } from 'react-native-maps';
import { MapViewContainer } from './MapViewContainer';
import { CustomMapMarker } from './CustomMapMarker';
import { ItinerarySummaryWithStops } from '../../types/api.types';
import { colors, typography, spacing, borderRadius } from '@/constants';

interface TripMapViewProps {
  itineraries: ItinerarySummaryWithStops[];
  style?: ViewStyle;
  onItineraryPress?: (itineraryId: string) => void;
}

export function TripMapView({ itineraries, style, onItineraryPress }: TripMapViewProps) {
  const palette = colors.itineraryPalette;

  const allCoordinates = useMemo(
    () =>
      itineraries.flatMap((itin) =>
        (itin.days ?? []).flatMap((day) =>
          day.stops.map((s) => ({
            latitude: s.location.lat,
            longitude: s.location.lng,
          }))
        )
      ),
    [itineraries]
  );

  return (
    <View style={[styles.container, style]}>
      <MapViewContainer
        coordinates={allCoordinates}
        style={styles.map}
        mapPadding={{ top: 60, right: 60, bottom: 80, left: 60 }}
      >
        {itineraries.map((itin, itinIndex) => {
          const itinColor = palette[itinIndex % palette.length];
          const allStops = (itin.days ?? []).flatMap((day) => day.stops);
          const itinCoords = allStops.map((s) => ({
            latitude: s.location.lat,
            longitude: s.location.lng,
          }));

          return (
            <React.Fragment key={itin.id}>
              {itinCoords.length > 1 && (
                <Polyline
                  coordinates={itinCoords}
                  strokeColor={itinColor}
                  strokeWidth={3}
                />
              )}
              {allStops.map((stop) => (
                <Marker
                  key={stop.id}
                  coordinate={{
                    latitude: stop.location.lat,
                    longitude: stop.location.lng,
                  }}
                  tracksViewChanges={false}
                  onCalloutPress={() => onItineraryPress?.(itin.id)}
                >
                  <CustomMapMarker
                    orderIndex={stop.orderIndex}
                    category={stop.location.category}
                    color={itinColor}
                  />
                  <Callout tooltip={false}>
                    <View style={calloutStyles.container}>
                      <Text style={calloutStyles.name} numberOfLines={1}>
                        {stop.location.name}
                      </Text>
                      <Text style={calloutStyles.itinName} numberOfLines={1}>
                        {itin.name}
                      </Text>
                    </View>
                  </Callout>
                </Marker>
              ))}
            </React.Fragment>
          );
        })}
      </MapViewContainer>

      {/* Legend */}
      {itineraries.length > 1 && (
        <View style={styles.legendContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {itineraries.map((itin, index) => (
              <View key={itin.id} style={styles.legendItem}>
                <View
                  style={[
                    styles.legendDot,
                    { backgroundColor: palette[index % palette.length] },
                  ]}
                />
                <Text style={styles.legendText} numberOfLines={1}>
                  {itin.name}
                </Text>
              </View>
            ))}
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
  itinName: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  legendContainer: {
    position: 'absolute',
    bottom: spacing[3],
    left: spacing[3],
    right: spacing[3],
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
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
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: spacing[1],
  },
  legendText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 12,
    color: colors.light.foreground,
    maxWidth: 120,
  },
});
