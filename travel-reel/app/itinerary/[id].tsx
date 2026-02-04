import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  useColorScheme,
  Linking,
  Alert,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin, AlertTriangle } from 'lucide-react-native';
import { colors, spacing, borderRadius, typography } from '@/constants';
import { Button } from '../../components/common/Button';
import { StopCard } from '../../components/features/StopCard';
import { useItinerary } from '../../hooks/useItinerary';

const MANY_STOPS_THRESHOLD = 15;
const GOOGLE_MAPS_MAX_STOPS = 7;

export default function ItineraryScreen() {
  const { id, tripId } = useLocalSearchParams<{ id: string; tripId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const { itinerary, loading, error, fetchItinerary, confirmItinerary } = useItinerary();
  const [checkedStops, setCheckedStops] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [openingMaps, setOpeningMaps] = useState(false);

  const isConfirmed = itinerary?.status === 'confirmed';

  useEffect(() => {
    if (id) {
      fetchItinerary(id);
    }
  }, [id]);

  // Initialize all stops as checked when itinerary loads
  useEffect(() => {
    if (itinerary) {
      setCheckedStops(new Set(itinerary.stops.map((s) => s.id)));
    }
  }, [itinerary]);

  const activeStops = useMemo(() => {
    if (!itinerary) return [];
    return itinerary.stops.filter((s) => checkedStops.has(s.id));
  }, [itinerary, checkedStops]);

  const uncheckedStopIds = useMemo(() => {
    if (!itinerary) return [];
    return itinerary.stops.filter((s) => !checkedStops.has(s.id)).map((s) => s.id);
  }, [itinerary, checkedStops]);

  const handleToggleStop = (stopId: string) => {
    setCheckedStops((prev) => {
      const next = new Set(prev);
      if (next.has(stopId)) {
        next.delete(stopId);
      } else {
        next.add(stopId);
      }
      return next;
    });
  };

  const handleOpenInGoogleMaps = () => {
    if (activeStops.length === 0) return;

    const stops = activeStops;
    const origin = stops[0].location;
    const destination = stops[stops.length - 1].location;

    const encodeName = (name: string) => encodeURIComponent(name);

    let url = `https://www.google.com/maps/dir/?api=1`
      + `&origin=${encodeName(origin.name)}`
      + `&origin_place_id=${origin.placeId}`
      + `&destination=${encodeName(destination.name)}`
      + `&destination_place_id=${destination.placeId}`
      + `&travelmode=walking`;

    if (stops.length > 2) {
      const waypoints = stops
        .slice(1, -1)
        .map((s) => encodeName(s.location.name))
        .join('|');
      const waypointPlaceIds = stops
        .slice(1, -1)
        .map((s) => s.location.placeId)
        .join('|');
      url += `&waypoints=${waypoints}&waypoint_place_ids=${waypointPlaceIds}`;
    }

    setOpeningMaps(true);
    Linking.openURL(url)
      .catch(() => {
        Alert.alert('Error', 'Could not open Google Maps');
      })
      .finally(() => {
        setOpeningMaps(false);
      });
  };

  const handleConfirm = async () => {
    if (!itinerary) return;

    setConfirming(true);
    const result = await confirmItinerary(itinerary.id, uncheckedStopIds);
    setConfirming(false);

    if (result.error) {
      Alert.alert('Error', result.error);
      return;
    }

    if (tripId) {
      router.replace({
        pathname: '/trip/[id]',
        params: { id: tripId },
      });
    } else {
      router.back();
    }
  };

  if (loading) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Itinerary',
            headerShown: true,
            headerStyle: { backgroundColor: c.background },
            headerTintColor: c.primary,
            headerShadowVisible: false,
          }}
        />
        <View style={[styles.container, { backgroundColor: c.background }]}>
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={c.primary} />
            <Text style={[styles.loadingText, { color: c.mutedForeground }]}>
              Loading itinerary...
            </Text>
          </View>
        </View>
      </>
    );
  }

  if (error || !itinerary) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Itinerary',
            headerShown: true,
            headerStyle: { backgroundColor: c.background },
            headerTintColor: c.primary,
            headerShadowVisible: false,
          }}
        />
        <View style={[styles.container, { backgroundColor: c.background }]}>
          <View style={styles.centerContainer}>
            <Text style={[styles.errorText, { color: c.destructive }]}>
              {error || 'Itinerary not found'}
            </Text>
            <Button
              title="Go Back"
              variant="outline"
              onPress={() => router.back()}
            />
          </View>
        </View>
      </>
    );
  }

  const stopCount = itinerary.stops.length;
  const checkedCount = activeStops.length;
  const showManyStopsWarning = stopCount >= MANY_STOPS_THRESHOLD;
  const googleMapsDisabled = checkedCount === 0 || checkedCount > GOOGLE_MAPS_MAX_STOPS;

  return (
    <>
      <Stack.Screen
        options={{
          title: itinerary.name,
          headerShown: true,
          headerStyle: { backgroundColor: c.background },
          headerTintColor: c.primary,
          headerShadowVisible: false,
        }}
      />
      <View style={[styles.container, { backgroundColor: c.background }]}>
        {/* Header info */}
        <View style={styles.headerInfo}>
          <View style={styles.headerRow}>
            <MapPin size={16} color={c.primary} strokeWidth={2} />
            <Text style={[styles.stopCount, { color: c.foreground }]}>
              {isConfirmed
                ? `${stopCount} ${stopCount === 1 ? 'stop' : 'stops'}`
                : `${checkedCount} of ${stopCount} stops selected`}
            </Text>
          </View>
        </View>

        {/* Warning for many stops */}
        {showManyStopsWarning && (
          <View style={[styles.warningBanner, { backgroundColor: colors.categories.gastronomia.background }]}>
            <AlertTriangle size={16} color={colors.categories.gastronomia.text} strokeWidth={2} />
            <Text style={[styles.warningText, { color: colors.categories.gastronomia.text }]}>
              {stopCount} stops is a lot for one day. Consider splitting into multiple itineraries.
            </Text>
          </View>
        )}

        {/* Stop list */}
        <FlatList
          data={itinerary.stops}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <StopCard
              stop={item}
              isLast={index === itinerary.stops.length - 1}
              {...(!isConfirmed && {
                checked: checkedStops.has(item.id),
                onToggle: handleToggleStop,
              })}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />

        {/* Footer */}
        <View
          style={[
            styles.footer,
            {
              paddingBottom: insets.bottom + spacing[4],
              backgroundColor: c.background,
              borderTopColor: c.border,
            },
          ]}
        >
          <Button
            title="View on Google Maps"
            variant="sunset"
            size="lg"
            fullWidth
            disabled={googleMapsDisabled}
            loading={openingMaps}
            onPress={handleOpenInGoogleMaps}
          />
          {googleMapsDisabled && checkedCount > GOOGLE_MAPS_MAX_STOPS && (
            <Text style={[styles.helperText, { color: c.mutedForeground }]}>
              Google Maps supports up to {GOOGLE_MAPS_MAX_STOPS} stops
            </Text>
          )}
          {!isConfirmed && (
            <Button
              title="Confirm"
              variant="outline"
              size="lg"
              fullWidth
              loading={confirming}
              onPress={handleConfirm}
            />
          )}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[8],
  },
  loadingText: {
    marginTop: spacing[4],
    fontSize: 16,
  },
  errorText: {
    fontSize: 16,
    marginBottom: spacing[6],
    textAlign: 'center',
  },
  headerInfo: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[3],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  stopCount: {
    fontSize: 15,
    fontFamily: typography.fontFamily.semiBold,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing[4],
    marginBottom: spacing[3],
    padding: spacing[3],
    borderRadius: borderRadius.lg,
    gap: spacing[2],
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    fontFamily: typography.fontFamily.medium,
  },
  listContent: {
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  footer: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[4],
    borderTopWidth: 1,
    gap: spacing[2],
  },
  helperText: {
    fontSize: 12,
    textAlign: 'center',
    fontFamily: typography.fontFamily.medium,
  },
});
