import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  useColorScheme,
  Alert,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, borderRadius, textStyles } from '@/constants';
import { Button } from '../components/common/Button';
import {
  LocationCard,
  SearchLocationModal,
  FloatingActionButton,
  EmptyState,
  DatePickerModal,
} from '../components/features';
import { useLocations, LocationExtractionWithLocation } from '../hooks/useLocations';
import { useAuth } from '../hooks/useAuth';
import { usePendingItinerary, PendingStop } from '../contexts/PendingItineraryContext';
import { optimizeRoute, haversineDistance, RoutableLocation } from '../utils/routing';

export default function LocationsScreen() {
  const { reelId, tripId, tripName } = useLocalSearchParams<{
    reelId: string;
    tripId: string;
    tripName?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const {
    locations,
    loading,
    error,
    fetchLocations,
    confirmLocation,
    removeLocation,
    addLocation,
    confirmAll,
  } = useLocations();

  const { user } = useAuth();
  const { setPending } = usePendingItinerary();

  const [searchModalVisible, setSearchModalVisible] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [builtStops, setBuiltStops] = useState<PendingStop[]>([]);

  useEffect(() => {
    if (reelId) {
      fetchLocations(reelId);
    }
  }, [reelId]);

  const visibleLocations = locations.filter((loc) => !loc.userRemoved);
  const locationCount = visibleLocations.length;

  const handleConfirm = async (extractionId: string) => {
    const { error } = await confirmLocation(extractionId);
    if (error) {
      Alert.alert('Error', error);
    }
  };

  const handleRemove = async (extractionId: string) => {
    const { error } = await removeLocation(extractionId);
    if (error) {
      Alert.alert('Error', error);
    }
  };

  const handleAddLocation = async (name: string) => {
    if (!reelId) return;
    const { error } = await addLocation(name, reelId);
    if (error) {
      throw new Error(error);
    }
  };

  const buildPendingStops = (confirmedLocs: LocationExtractionWithLocation[]): PendingStop[] => {
    const routable: (RoutableLocation & { loc: LocationExtractionWithLocation })[] = confirmedLocs
      .filter((l) => l.resolvedLocation)
      .map((l, i) => ({
        id: l.resolvedLocation!.locationId,
        lat: l.resolvedLocation!.lat,
        lng: l.resolvedLocation!.lng,
        loc: l,
      }));

    const optimized = optimizeRoute(routable);

    return optimized.map((r, i) => {
      const distanceToNext =
        i < optimized.length - 1
          ? Math.round(haversineDistance(r, optimized[i + 1]) * 100) / 100
          : null;

      return {
        tempId: `pending-${r.loc.id}-${i}`,
        orderIndex: i,
        distanceToNextKm: distanceToNext,
        userNotes: null,
        locationId: r.loc.resolvedLocation!.locationId,
        location: {
          id: r.loc.resolvedLocation!.locationId,
          name: r.loc.resolvedLocation!.name,
          lat: r.loc.resolvedLocation!.lat,
          lng: r.loc.resolvedLocation!.lng,
          placeId: r.loc.resolvedLocation!.placeId,
          category: r.loc.resolvedLocation!.category,
          city: r.loc.resolvedLocation!.city ?? null,
          country: r.loc.resolvedLocation!.country ?? null,
        },
      };
    });
  };

  const handleConfirmAll = async () => {
    if (!reelId || !tripId) return;
    setIsConfirming(true);
    const { error, confirmedLocations } = await confirmAll(reelId, tripId);
    setIsConfirming(false);

    if (error) {
      Alert.alert('Error', error);
      return;
    }

    if (confirmedLocations && confirmedLocations.length > 0) {
      const stops = buildPendingStops(confirmedLocations);
      setBuiltStops(stops);
      setDatePickerVisible(true);
    } else {
      Alert.alert('Error', 'No confirmed locations found');
    }
  };

  const navigateToItinerary = (plannedDate: string | null) => {
    setPending({
      tripId,
      reelId,
      itineraryName: `${tripName || 'Trip'} Itinerary`,
      plannedDate,
      stops: builtStops,
    });

    router.replace({
      pathname: '/itinerary/[id]',
      params: { id: 'new', tripId },
    });
  };

  const handleDateConfirm = async (result: { date: Date; name?: string }) => {
    setDatePickerVisible(false);
    const dateString = result.date.toISOString().split('T')[0];
    navigateToItinerary(dateString);
  };

  const handleDateSkip = () => {
    setDatePickerVisible(false);
    navigateToItinerary(null);
  };

  if (loading && locations.length === 0) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Validate Locations',
            headerBackVisible: false,
          }}
        />
        <View style={[styles.container, { backgroundColor: c.background }]}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={c.primary} />
            <Text style={[styles.loadingText, { color: c.mutedForeground }]}>
              Loading locations...
            </Text>
          </View>
        </View>
      </>
    );
  }

  if (error) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Validate Locations',
            headerBackVisible: false,
          }}
        />
        <View style={[styles.container, { backgroundColor: c.background }]}>
          <View style={styles.errorContainer}>
            <Text style={[styles.errorText, { color: c.destructive }]}>Error: {error}</Text>
            <Button
              title="Try Again"
              variant="sunset"
              onPress={() => fetchLocations(reelId)}
            />
          </View>
        </View>
      </>
    );
  }

  if (locationCount === 0) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Validate Locations (0)',
            headerBackVisible: false,
          }}
        />
        <View style={[styles.container, { backgroundColor: c.background }]}>
          <EmptyState
            title="No locations found"
            description="Add locations manually using the + button"
          />
          <FloatingActionButton
            onPress={() => setSearchModalVisible(true)}
          />
          <SearchLocationModal
            visible={searchModalVisible}
            onClose={() => setSearchModalVisible(false)}
            onAdd={handleAddLocation}
          />
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: `Validate Locations (${locationCount})`,
          headerBackVisible: false,
        }}
      />
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <FlatList
          data={visibleLocations}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <LocationCard
              extraction={item}
              onConfirm={handleConfirm}
              onRemove={handleRemove}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />

        {/* Footer Button */}
        <View
          style={[
            styles.footer,
            {
              paddingBottom: insets.bottom + spacing[4],
              backgroundColor: c.background,
            },
          ]}
        >
          <Button
            title={isConfirming ? 'Confirming...' : 'Confirm All & Continue'}
            variant="sunset"
            size="lg"
            fullWidth
            onPress={handleConfirmAll}
            disabled={isConfirming}
          />
        </View>

        {/* FAB */}
        <FloatingActionButton
          onPress={() => setSearchModalVisible(true)}
          style={{ bottom: insets.bottom + spacing[4] + 56 + spacing[4] }}
        />

        {/* Search Modal */}
        <SearchLocationModal
          visible={searchModalVisible}
          onClose={() => setSearchModalVisible(false)}
          onAdd={handleAddLocation}
        />

        {/* Date Picker Modal */}
        <DatePickerModal
          visible={datePickerVisible}
          currentDate={null}
          onConfirm={handleDateConfirm}
          onSkip={handleDateSkip}
          title="When are you planning this?"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingTop: spacing[4],
    paddingBottom: spacing[8],
  },
  footer: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[4],
    borderTopWidth: 1,
    borderTopColor: 'transparent',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[8],
  },
  loadingText: {
    marginTop: spacing[4],
    fontSize: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[8],
  },
  errorText: {
    fontSize: 16,
    marginBottom: spacing[6],
    textAlign: 'center',
  },
});
