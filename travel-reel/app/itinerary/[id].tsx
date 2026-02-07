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
  TouchableOpacity,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin, AlertTriangle, Pencil, X as XIcon, GripVertical, Plus } from 'lucide-react-native';
import DraggableFlatList, { ScaleDecorator, RenderItemParams } from 'react-native-draggable-flatlist';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { colors, spacing, borderRadius, typography } from '@/constants';
import { Button } from '../../components/common/Button';
import { StopCard } from '../../components/features/StopCard';
import { SearchLocationModal } from '../../components/features/SearchLocationModal';
import { useItinerary } from '../../hooks/useItinerary';
import { ItineraryStop } from '../../types/api.types';

const MANY_STOPS_THRESHOLD = 15;
const GOOGLE_MAPS_MAX_STOPS = 7;

export default function ItineraryScreen() {
  const { id, tripId } = useLocalSearchParams<{ id: string; tripId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const { itinerary, loading, error, fetchItinerary, confirmItinerary, addStop, removeStop, reorderStops } = useItinerary();
  const [checkedStops, setCheckedStops] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [openingMaps, setOpeningMaps] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editStops, setEditStops] = useState<ItineraryStop[]>([]);
  const [deletedStopIds, setDeletedStopIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);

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

  // Edit mode functions
  const enterEditMode = () => {
    if (!itinerary) return;
    setEditStops([...itinerary.stops]);
    setDeletedStopIds([]);
    setEditMode(true);
  };

  const cancelEditMode = () => {
    setEditStops([]);
    setDeletedStopIds([]);
    setEditMode(false);
  };

  const handleEditDelete = (stopId: string) => {
    setDeletedStopIds((prev) => [...prev, stopId]);
    setEditStops((prev) => {
      const filtered = prev.filter((s) => s.id !== stopId);
      return filtered.map((s, i) => ({ ...s, orderIndex: i }));
    });
  };

  const handleEditReorder = ({ data }: { data: ItineraryStop[] }) => {
    setEditStops(data.map((s, i) => ({ ...s, orderIndex: i })));
  };

  const handleAddPlace = async (place: { description: string; placeId: string }) => {
    if (!itinerary) return;

    try {
      // Fetch place details from Google Places API
      const apiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
      if (!apiKey) {
        throw new Error('Google Places API key not configured');
      }

      const detailsResponse = await fetch(
        `https://places.googleapis.com/v1/places/${place.placeId}?fields=displayName,location,types,addressComponents`,
        {
          headers: {
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'displayName,location,types,addressComponents',
          },
        }
      );

      if (!detailsResponse.ok) {
        throw new Error('Failed to fetch place details');
      }

      const details = await detailsResponse.json();

      // Helper to infer category from place types
      const inferCategory = (types: string[] = []): string => {
        if (types.some((t) => ['museum', 'art_gallery', 'church', 'temple', 'synagogue', 'mosque'].includes(t))) {
          return 'cultura';
        }
        if (types.some((t) => ['restaurant', 'cafe', 'bar', 'bakery', 'meal_takeaway', 'food'].includes(t))) {
          return 'gastronomia';
        }
        if (types.some((t) => ['park', 'natural_feature', 'beach', 'campground'].includes(t))) {
          return 'naturaleza';
        }
        if (types.some((t) => ['shopping_mall', 'store', 'clothing_store', 'jewelry_store'].includes(t))) {
          return 'compras';
        }
        return 'iconico';
      };

      // Helper to extract city from address components
      const extractCity = (components: any[] = []): string | undefined => {
        const cityComponent = components.find((c: any) =>
          c.types.includes('locality') || c.types.includes('administrative_area_level_2')
        );
        return cityComponent?.longText;
      };

      // Helper to extract country from address components
      const extractCountry = (components: any[] = []): string | undefined => {
        const countryComponent = components.find((c: any) => c.types.includes('country'));
        return countryComponent?.longText;
      };

      const result = await addStop(itinerary.id, {
        placeId: place.placeId,
        name: place.description,
        lat: details.location?.latitude ?? 0,
        lng: details.location?.longitude ?? 0,
        category: inferCategory(details.types),
        city: extractCity(details.addressComponents),
        country: extractCountry(details.addressComponents),
      });

      if (result.error) {
        throw new Error(result.error);
      }

      if (result.stop) {
        setEditStops((prev) => [...prev, result.stop!]);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add location';
      throw new Error(message);
    }
  };

  const handleSave = async () => {
    if (!itinerary) return;

    setSaving(true);

    try {
      // Remove deleted stops
      for (const stopId of deletedStopIds) {
        const result = await removeStop(itinerary.id, stopId);
        if (result.error) {
          Alert.alert('Error', result.error);
          setSaving(false);
          return;
        }
      }

      // Reorder remaining stops
      const currentStopIds = editStops.map((s) => s.id);
      const reorderResult = await reorderStops(itinerary.id, currentStopIds);
      if (reorderResult.error) {
        Alert.alert('Error', reorderResult.error);
        setSaving(false);
        return;
      }

      // Re-fetch to get fresh data
      await fetchItinerary(itinerary.id);
      setEditMode(false);
      setEditStops([]);
      setDeletedStopIds([]);
    } catch (err) {
      Alert.alert('Error', 'Failed to save changes');
    } finally {
      setSaving(false);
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
          headerRight: () =>
            isConfirmed && !editMode ? (
              <TouchableOpacity onPress={enterEditMode} style={{ paddingRight: spacing[4] }}>
                <Pencil size={20} color={c.primary} />
              </TouchableOpacity>
            ) : undefined,
        }}
      />
      <GestureHandlerRootView style={[styles.container, { backgroundColor: c.background }]}>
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

        {/* Stop list - Edit mode or View mode */}
        {editMode ? (
          <DraggableFlatList
            data={editStops}
            keyExtractor={(item) => item.id}
            renderItem={({ item, drag, isActive, getIndex }) => {
              const index = getIndex() ?? 0;
              return (
                <ScaleDecorator>
                  <View style={styles.editRow}>
                    <TouchableOpacity
                      onPress={() => handleEditDelete(item.id)}
                      style={styles.deleteButton}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <XIcon size={18} color={colors.light.destructive} />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <StopCard stop={item} isLast={index === editStops.length - 1} />
                    </View>
                    <TouchableOpacity
                      onLongPress={drag}
                      disabled={isActive}
                      style={styles.dragHandle}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <GripVertical size={20} color={c.mutedForeground} />
                    </TouchableOpacity>
                  </View>
                </ScaleDecorator>
              );
            }}
            onDragEnd={handleEditReorder}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        ) : (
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
        )}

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
          {editMode ? (
            <>
              <Button
                title="Add Stop"
                variant="outline"
                size="lg"
                fullWidth
                onPress={() => setShowSearchModal(true)}
                leftIcon={<Plus size={18} color={c.primary} />}
              />
              <View style={styles.editFooterButtons}>
                <Button
                  title="Cancel"
                  variant="ghost"
                  size="lg"
                  onPress={cancelEditMode}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Save"
                  variant="sunset"
                  size="lg"
                  loading={saving}
                  onPress={handleSave}
                  style={{ flex: 1 }}
                />
              </View>
            </>
          ) : (
            <>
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
            </>
          )}
        </View>

        {/* Search Location Modal */}
        <SearchLocationModal
          visible={showSearchModal}
          onClose={() => setShowSearchModal(false)}
          onAdd={async () => {}} // No-op since we use onAddPlace
          onAddPlace={handleAddPlace}
        />
      </GestureHandlerRootView>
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
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[1],
  },
  deleteButton: {
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[2],
    justifyContent: 'center',
    alignItems: 'center',
  },
  dragHandle: {
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[2],
    justifyContent: 'center',
    alignItems: 'center',
  },
  editFooterButtons: {
    flexDirection: 'row',
    gap: spacing[3],
  },
});
