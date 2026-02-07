import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  useColorScheme,
  Linking,
  Alert,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MapPin,
  AlertTriangle,
  GripVertical,
  Plus,
  ArrowLeft,
  Edit2,
  Calendar,
  List,
  Map as MapIcon,
} from 'lucide-react-native';
import DraggableFlatList, { ScaleDecorator } from 'react-native-draggable-flatlist';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import {
  colors,
  spacing,
  borderRadius,
  typography,
  textStyles,
  shadows,
  gradientSunset,
} from '@/constants';
import { Button } from '../../components/common/Button';
import { StopCard } from '../../components/features/StopCard';
import { StatsCards } from '../../components/features/StatsCards';
import { FloatingActionBar } from '../../components/features/FloatingActionBar';
import { ScoutChatDrawer, ScoutMinimizedPill } from '../../components/features/ScoutChatDrawer';
import { SearchLocationModal } from '../../components/features/SearchLocationModal';
import { ConfirmItineraryModal } from '../../components/features/ConfirmItineraryModal';
import { useItinerary } from '../../hooks/useItinerary';
import { useAuth } from '../../hooks/useAuth';
import { useChat } from '../../hooks/useChat';
import { usePendingItinerary, PendingStop } from '../../contexts/PendingItineraryContext';
import { api } from '../../services/api';
import { ItineraryStop } from '../../types/api.types';
import { PendingAction } from '../../types/chat.types';
import { findOptimalInsertionIndex, haversineDistance } from '../../utils/routing';
import { supabase } from '../../services/supabase';

const MANY_STOPS_THRESHOLD = 15;
const GOOGLE_MAPS_MAX_STOPS = 7;

function inferCategory(types: string[] = []): string {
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
}

function extractCity(components: any[] = []): string | undefined {
  const cityComponent = components.find((c: any) =>
    c.types.includes('locality') || c.types.includes('administrative_area_level_2')
  );
  return cityComponent?.longText;
}

function extractCountry(components: any[] = []): string | undefined {
  const countryComponent = components.find((c: any) => c.types.includes('country'));
  return countryComponent?.longText;
}

export default function ItineraryScreen() {
  const { id, tripId } = useLocalSearchParams<{ id: string; tripId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const { user } = useAuth();
  const { itinerary, loading, error, fetchItinerary, addStop, removeStop, reorderStops } = useItinerary();
  const chat = useChat();
  const { pending, clearPending, updateStops } = usePendingItinerary();

  const isCreationMode = id === 'new';

  // Creation mode: checked stops (by tempId)
  const [creationCheckedStops, setCreationCheckedStops] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

  // Edit mode for confirmed itineraries
  const [editMode, setEditMode] = useState(false);
  const [editStops, setEditStops] = useState<ItineraryStop[]>([]);
  const [editCheckedStops, setEditCheckedStops] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [scoutState, setScoutState] = useState<'closed' | 'minimized' | 'open'>('closed');
  const [viewMode, setViewMode] = useState<'timeline' | 'map'>('timeline');

  // Trip data for ConfirmItineraryModal (creation mode)
  const [itineraryCount, setItineraryCount] = useState(0);
  const [tripStartDate, setTripStartDate] = useState<Date | null>(null);

  // Load itinerary data for view/edit modes
  useEffect(() => {
    if (!isCreationMode && id) {
      fetchItinerary(id);
    }
  }, [id, isCreationMode]);

  // Initialize creation mode checked stops
  useEffect(() => {
    if (isCreationMode && pending) {
      setCreationCheckedStops(new Set(pending.stops.map((s) => s.tempId)));
    }
  }, [isCreationMode, pending]);

  // Fetch trip data for creation mode (day number + start date)
  useEffect(() => {
    if (!isCreationMode || !pending?.tripId) return;
    const fetchTripData = async () => {
      const [tripResult, countResult] = await Promise.all([
        supabase
          .from('trips')
          .select('start_date')
          .eq('id', pending.tripId)
          .single(),
        supabase
          .from('itineraries')
          .select('id', { count: 'exact', head: true })
          .eq('trip_id', pending.tripId)
          .is('deleted_at', null),
      ]);
      if (countResult.count != null) {
        setItineraryCount(countResult.count);
      }
      if (tripResult.data?.start_date) {
        setTripStartDate(new Date(tripResult.data.start_date + 'T00:00:00'));
      }
    };
    fetchTripData();
  }, [isCreationMode, pending?.tripId]);

  // Set trip context for Scout when itinerary loads
  useEffect(() => {
    if (!isCreationMode && itinerary && id) {
      chat.setTripContext({
        tripId: itinerary.tripId,
        itineraryId: id,
        itineraryName: itinerary.name,
      });
    }
  }, [itinerary?.id, isCreationMode]);

  // Set trip context for Scout in creation mode (includes stops summary)
  useEffect(() => {
    if (isCreationMode && pending) {
      const checkedStops = pending.stops.filter((s) =>
        creationCheckedStops.has(s.tempId)
      );
      const stopsContext = checkedStops.length > 0
        ? checkedStops
            .map(
              (s, i) =>
                `${i + 1}. ${s.location.name} (${s.location.category}${s.location.city ? `, ${s.location.city}` : ''})`
            )
            .join('\n')
        : undefined;

      chat.setTripContext({
        tripId: pending.tripId,
        itineraryName: pending.itineraryName,
        stopsContext,
        isCreationMode: true,
      });
    }
  }, [isCreationMode, pending?.tripId, pending?.stops, creationCheckedStops]);

  // Convert pending stops to ItineraryStop-compatible shape for rendering
  const pendingAsItineraryStops: ItineraryStop[] = useMemo(() => {
    if (!pending) return [];
    return pending.stops.map((s) => ({
      id: s.tempId,
      orderIndex: s.orderIndex,
      distanceToNextKm: s.distanceToNextKm,
      userNotes: s.userNotes,
      location: s.location,
    }));
  }, [pending]);

  // The stops to render depends on mode
  const displayStops = useMemo(() => {
    if (isCreationMode) return pendingAsItineraryStops;
    if (editMode) return editStops;
    return itinerary?.stops ?? [];
  }, [isCreationMode, editMode, pendingAsItineraryStops, editStops, itinerary]);

  // Checked stops for creation mode
  const creationActiveStops = useMemo(() => {
    if (!isCreationMode) return [];
    return pendingAsItineraryStops.filter((s) => creationCheckedStops.has(s.id));
  }, [isCreationMode, pendingAsItineraryStops, creationCheckedStops]);

  // Active stops for floating action bar (Google Maps)
  const activeStopsForMaps = useMemo(() => {
    if (isCreationMode) return creationActiveStops;
    if (editMode) return editStops.filter((s) => editCheckedStops.has(s.id));
    return itinerary?.stops ?? [];
  }, [isCreationMode, editMode, creationActiveStops, editStops, editCheckedStops, itinerary]);

  const foodStopsCount = useMemo(() => {
    const stops = isCreationMode ? pendingAsItineraryStops : itinerary?.stops ?? [];
    return stops.filter((s) => s.location.category === 'gastronomia').length;
  }, [isCreationMode, pendingAsItineraryStops, itinerary]);

  const handleToggleCreationStop = (stopId: string) => {
    setCreationCheckedStops((prev) => {
      const next = new Set(prev);
      if (next.has(stopId)) {
        next.delete(stopId);
      } else {
        next.add(stopId);
      }
      return next;
    });
  };

  const handleToggleEditStop = (stopId: string) => {
    setEditCheckedStops((prev) => {
      const next = new Set(prev);
      if (next.has(stopId)) {
        next.delete(stopId);
      } else {
        next.add(stopId);
      }
      return next;
    });
  };

  // Handle Scout actions in creation mode (in-memory only, no DB)
  const handleCreationAction = async (action: PendingAction, confirmed: boolean) => {
    if (!pending || !confirmed) return;

    if (action.type === 'add_stop' && action.params.placeName) {
      try {
        const apiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
        if (!apiKey) return;

        // Search for the place by name
        const searchResponse = await fetch(
          `https://places.googleapis.com/v1/places:searchText`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.types,places.addressComponents',
            },
            body: JSON.stringify({ textQuery: action.params.placeName }),
          }
        );

        if (!searchResponse.ok) return;
        const searchData = await searchResponse.json();
        const place = searchData.places?.[0];
        if (!place) return;

        const lat = place.location?.latitude ?? 0;
        const lng = place.location?.longitude ?? 0;

        // Find optimal insertion position
        const currentStops = pending.stops.filter((s) =>
          creationCheckedStops.has(s.tempId)
        );
        const routableStops = currentStops.map((s) => ({
          id: s.tempId,
          lat: s.location.lat,
          lng: s.location.lng,
        }));
        const insertIndex = action.params.position !== undefined
          ? action.params.position
          : findOptimalInsertionIndex(routableStops, { lat, lng });

        const tempId = `scout_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const newStop: PendingStop = {
          tempId,
          orderIndex: pending.stops.length,
          distanceToNextKm: null,
          userNotes: null,
          locationId: place.id,
          location: {
            id: place.id,
            name: place.displayName?.text || action.params.placeName!,
            lat,
            lng,
            placeId: place.id,
            category: inferCategory(place.types),
            city: extractCity(place.addressComponents) ?? null,
            country: extractCountry(place.addressComponents) ?? null,
          },
        };

        // Insert at optimal position and reindex
        const newStops = [...pending.stops];
        newStops.splice(insertIndex, 0, newStop);
        const reindexed = newStops.map((s, i) => ({ ...s, orderIndex: i }));

        // Recompute distances
        for (let i = 0; i < reindexed.length - 1; i++) {
          reindexed[i] = {
            ...reindexed[i],
            distanceToNextKm: haversineDistance(
              reindexed[i].location,
              reindexed[i + 1].location
            ),
          };
        }
        if (reindexed.length > 0) {
          reindexed[reindexed.length - 1] = {
            ...reindexed[reindexed.length - 1],
            distanceToNextKm: null,
          };
        }

        updateStops(reindexed);
        // Auto-check the new stop
        setCreationCheckedStops((prev) => new Set([...prev, tempId]));
      } catch {
        // Silently fail — Scout will still show the suggestion text
      }
    } else if (action.type === 'remove_stop' && action.params.stopName) {
      // Find matching stop by name and uncheck it
      const matchName = action.params.stopName.toLowerCase();
      const matchingStop = pending.stops.find(
        (s) => s.location.name.toLowerCase().includes(matchName)
      );
      if (matchingStop) {
        setCreationCheckedStops((prev) => {
          const next = new Set(prev);
          next.delete(matchingStop.tempId);
          return next;
        });
      }
    }
  };

  const handleOpenInGoogleMaps = () => {
    if (activeStopsForMaps.length === 0) return;

    const stops = activeStopsForMaps;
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

    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'Could not open Google Maps');
    });
  };

  // Creation mode: confirm and persist
  const handleConfirmCreation = async (customName?: string, customDate?: Date) => {
    if (!pending || !user) return;

    setShowConfirmModal(false);
    setConfirming(true);

    // Filter to only checked stops and reindex
    const checkedStops = pending.stops
      .filter((s) => creationCheckedStops.has(s.tempId))
      .map((s, i) => ({
        locationId: s.locationId,
        orderIndex: i,
        userNotes: s.userNotes,
      }));

    if (checkedStops.length === 0) {
      Alert.alert('Error', 'Select at least one stop');
      setConfirming(false);
      return;
    }

    const finalName = customName || pending.itineraryName;
    const finalDate = customDate
      ? customDate.toISOString().split('T')[0]
      : pending.plannedDate;

    const response = await api.confirmNewItinerary({
      tripId: pending.tripId,
      reelId: pending.reelId,
      userId: user.id,
      itineraryName: finalName,
      plannedDate: finalDate,
      stops: checkedStops,
    });

    setConfirming(false);

    if (response.error || !response.data) {
      Alert.alert('Error', response.error || 'Failed to create itinerary');
      return;
    }

    clearPending();
    if (pending.tripId) {
      router.replace({
        pathname: '/trip/[id]',
        params: { id: pending.tripId },
      });
    } else {
      router.back();
    }
  };

  // Edit mode functions
  const enterEditMode = () => {
    if (!itinerary) return;
    setEditStops([...itinerary.stops]);
    setEditCheckedStops(new Set(itinerary.stops.map((s) => s.id)));
    setEditMode(true);
  };

  const cancelEditMode = () => {
    setEditStops([]);
    setEditCheckedStops(new Set());
    setEditMode(false);
  };

  const handleEditReorder = ({ data }: { data: ItineraryStop[] }) => {
    setEditStops(data.map((s, i) => ({ ...s, orderIndex: i })));
  };

  const handleAddPlace = async (place: { description: string; placeId: string }) => {
    if (!itinerary) return;

    try {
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
        setEditCheckedStops((prev) => new Set([...prev, result.stop!.id]));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to add location';
      throw new Error(message);
    }
  };

  const handleSave = async () => {
    if (!itinerary) return;

    setSaving(true);

    try {
      // Remove unchecked stops
      const uncheckedIds = editStops
        .filter((s) => !editCheckedStops.has(s.id))
        .map((s) => s.id);

      for (const stopId of uncheckedIds) {
        const result = await removeStop(itinerary.id, stopId);
        if (result.error) {
          Alert.alert('Error', result.error);
          setSaving(false);
          return;
        }
      }

      // Reorder remaining checked stops
      const checkedStopIds = editStops
        .filter((s) => editCheckedStops.has(s.id))
        .map((s) => s.id);

      if (checkedStopIds.length > 0) {
        const reorderResult = await reorderStops(itinerary.id, checkedStopIds);
        if (reorderResult.error) {
          Alert.alert('Error', reorderResult.error);
          setSaving(false);
          return;
        }
      }

      await fetchItinerary(itinerary.id);
      setEditMode(false);
      setEditStops([]);
      setEditCheckedStops(new Set());
    } catch (err) {
      Alert.alert('Error', 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    if (isCreationMode) {
      Alert.alert(
        'Discard itinerary?',
        "This itinerary hasn't been confirmed yet and will be lost.",
        [
          { text: 'Stay', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              clearPending();
              if (tripId) {
                router.replace({ pathname: '/trip/[id]', params: { id: tripId } });
              } else {
                router.back();
              }
            },
          },
        ]
      );
    } else {
      router.back();
    }
  };

  // Loading state (only for view/edit modes)
  if (!isCreationMode && loading) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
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

  // Error state (only for view/edit modes)
  if (!isCreationMode && (error || !itinerary)) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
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

  // Creation mode: check pending data exists
  if (isCreationMode && !pending) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[styles.container, { backgroundColor: c.background }]}>
          <View style={styles.centerContainer}>
            <Text style={[styles.errorText, { color: c.destructive }]}>
              No pending itinerary data found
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

  const displayName = isCreationMode ? pending!.itineraryName : itinerary!.name;
  const displayPlannedDate = isCreationMode ? pending!.plannedDate : itinerary!.plannedDate;
  const allStops = isCreationMode ? pendingAsItineraryStops : itinerary!.stops;
  const stopCount = allStops.length;
  const checkedCount = isCreationMode
    ? creationActiveStops.length
    : editMode
      ? editStops.filter((s) => editCheckedStops.has(s.id)).length
      : stopCount;
  const showManyStopsWarning = stopCount >= MANY_STOPS_THRESHOLD;
  const googleMapsDisabled = activeStopsForMaps.length === 0 || activeStopsForMaps.length > GOOGLE_MAPS_MAX_STOPS;

  const formattedDate = displayPlannedDate
    ? new Date(displayPlannedDate + 'T00:00:00').toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <GestureHandlerRootView style={[styles.container, { backgroundColor: c.background }]}>
        {/* Sticky Header */}
        <View style={[styles.stickyHeader, { paddingTop: insets.top + spacing[2] }]}>
          <TouchableOpacity
            style={[styles.circleButton, { backgroundColor: c.card }]}
            onPress={handleBack}
          >
            <ArrowLeft size={20} color={c.foreground} />
          </TouchableOpacity>
          <View style={styles.headerActions}>
            {!isCreationMode && !editMode && (
              <TouchableOpacity
                style={[styles.circleButton, { backgroundColor: c.card }]}
                onPress={enterEditMode}
              >
                <Edit2 size={18} color={c.foreground} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Section */}
          <View style={styles.heroSection}>
            <Text style={[styles.titleText, { color: c.foreground }]}>
              {displayName}
            </Text>
            {formattedDate && (
              <View style={styles.metaItem}>
                <Calendar size={14} color={c.mutedForeground} strokeWidth={2} />
                <Text style={[styles.metaText, { color: c.mutedForeground }]}>
                  {formattedDate}
                </Text>
              </View>
            )}
          </View>

          {/* Stats Cards */}
          <View style={styles.statsSection}>
            <StatsCards totalStops={stopCount} foodStops={foodStopsCount} />
          </View>

          {/* View Toggle */}
          <View style={[styles.toggleContainer, { backgroundColor: c.muted }]}>
            <Pressable
              style={[
                styles.toggleTab,
                viewMode === 'timeline' && [styles.toggleTabActive, { backgroundColor: c.card }],
              ]}
              onPress={() => setViewMode('timeline')}
            >
              <List
                size={16}
                color={viewMode === 'timeline' ? c.foreground : c.mutedForeground}
                strokeWidth={2}
              />
              <Text
                style={[
                  styles.toggleText,
                  { color: viewMode === 'timeline' ? c.foreground : c.mutedForeground },
                ]}
              >
                Timeline
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.toggleTab,
                viewMode === 'map' && [styles.toggleTabActive, { backgroundColor: c.card }],
              ]}
              onPress={() => setViewMode('map')}
            >
              <MapIcon
                size={16}
                color={viewMode === 'map' ? c.foreground : c.mutedForeground}
                strokeWidth={2}
              />
              <Text
                style={[
                  styles.toggleText,
                  { color: viewMode === 'map' ? c.foreground : c.mutedForeground },
                ]}
              >
                Map
              </Text>
            </Pressable>
          </View>

          {/* Google Maps limit warning (creation mode) */}
          {isCreationMode && googleMapsDisabled && creationActiveStops.length > GOOGLE_MAPS_MAX_STOPS && (
            <View style={styles.mapsWarning}>
              <Text style={[styles.mapsWarningText, { color: c.destructive }]}>
                Google Maps supports a maximum of {GOOGLE_MAPS_MAX_STOPS} stops. Uncheck some stops to enable Maps navigation.
              </Text>
            </View>
          )}

          {/* Warning for many stops */}
          {showManyStopsWarning && (
            <View style={[styles.warningBanner, { backgroundColor: colors.categories.gastronomia.background }]}>
              <AlertTriangle size={16} color={colors.categories.gastronomia.text} strokeWidth={2} />
              <Text style={[styles.warningText, { color: colors.categories.gastronomia.text }]}>
                {stopCount} stops is a lot for one day. Consider splitting into multiple itineraries.
              </Text>
            </View>
          )}

          {/* Content */}
          {viewMode === 'timeline' ? (
            editMode ? (
              /* Edit mode: checkboxes + drag-and-drop */
              <DraggableFlatList
                data={editStops}
                keyExtractor={(item) => item.id}
                renderItem={({ item, drag, isActive, getIndex }) => {
                  const index = getIndex() ?? 0;
                  const isChecked = editCheckedStops.has(item.id);
                  return (
                    <ScaleDecorator>
                      <View style={[styles.editRow, !isChecked && styles.uncheckedRow]}>
                        <View style={{ flex: 1 }}>
                          <StopCard
                            stop={item}
                            isLast={index === editStops.length - 1}
                            checked={isChecked}
                            onToggle={handleToggleEditStop}
                          />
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
                scrollEnabled={false}
              />
            ) : isCreationMode ? (
              /* Creation mode: checkboxes, no drag */
              <View style={styles.listContent}>
                {pendingAsItineraryStops.map((stop, index) => (
                  <StopCard
                    key={stop.id}
                    stop={stop}
                    isLast={index === pendingAsItineraryStops.length - 1}
                    checked={creationCheckedStops.has(stop.id)}
                    onToggle={handleToggleCreationStop}
                  />
                ))}
              </View>
            ) : (
              /* View mode: no checkboxes */
              <View style={styles.listContent}>
                {(itinerary?.stops ?? []).map((stop, index) => (
                  <StopCard
                    key={stop.id}
                    stop={stop}
                    isLast={index === (itinerary?.stops ?? []).length - 1}
                  />
                ))}
              </View>
            )
          ) : (
            <View style={[styles.mapPlaceholder, { backgroundColor: c.muted }]}>
              <MapIcon size={48} color={c.mutedForeground} strokeWidth={1.5} />
              <Text style={[styles.mapPlaceholderText, { color: c.mutedForeground }]}>
                Map coming soon
              </Text>
            </View>
          )}

          {/* Creation mode Confirm Banner */}
          {isCreationMode && (
            <View style={styles.confirmBannerWrapper}>
              <LinearGradient
                colors={gradientSunset.colors as [string, string, ...string[]]}
                start={gradientSunset.start}
                end={gradientSunset.end}
                style={styles.confirmBanner}
              >
                <View style={styles.confirmBannerContent}>
                  <View>
                    <Text style={styles.confirmBannerText}>
                      {checkedCount} of {stopCount} stops ready
                    </Text>
                    <Text style={styles.confirmBannerSubtext}>
                      Uncheck any stops you don't want to include
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.confirmBannerButton}
                    onPress={() => setShowConfirmModal(true)}
                    disabled={confirming}
                    activeOpacity={0.8}
                  >
                    {confirming ? (
                      <ActivityIndicator size="small" color={gradientSunset.colors[1]} />
                    ) : (
                      <Text style={[styles.confirmBannerButtonText, { color: gradientSunset.colors[1] }]}>
                        Confirm
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </LinearGradient>
            </View>
          )}

        </ScrollView>

        {/* Edit Mode Footer */}
        {editMode && (
          <View
            style={[
              styles.editFooter,
              {
                paddingBottom: insets.bottom + spacing[4],
                backgroundColor: c.background,
                borderTopColor: c.border,
              },
            ]}
          >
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
          </View>
        )}

        {/* Floating Action Bar (scout closed, not in edit mode) */}
        {!editMode && scoutState === 'closed' && (
          <FloatingActionBar
            onMapsPress={handleOpenInGoogleMaps}
            onScoutPress={() => setScoutState('open')}
            disabled={googleMapsDisabled}
          />
        )}

        {/* Scout Minimized Pill */}
        {!editMode && scoutState === 'minimized' && (
          <ScoutMinimizedPill
            onPress={() => setScoutState('open')}
            messageCount={chat.messages.length}
          />
        )}

        {/* Scout Chat Drawer */}
        <ScoutChatDrawer
          visible={scoutState === 'open'}
          onClose={() => setScoutState('closed')}
          onMinimize={() => setScoutState('minimized')}
          tripContext={chat.tripContext}
          onActionConfirmed={() => id && id !== 'new' && fetchItinerary(id)}
          isCreationMode={isCreationMode}
          onCreationAction={handleCreationAction}
        />

        {/* Search Location Modal */}
        <SearchLocationModal
          visible={showSearchModal}
          onClose={() => setShowSearchModal(false)}
          onAdd={async () => {}}
          onAddPlace={handleAddPlace}
        />

        {/* Confirm Itinerary Modal (creation mode) */}
        <ConfirmItineraryModal
          visible={showConfirmModal}
          onConfirm={(name, date) => handleConfirmCreation(name, date)}
          onSkip={() => handleConfirmCreation()}
          defaultName={pending?.itineraryName}
          dayNumber={itineraryCount + 1}
          minimumDate={tripStartDate ?? undefined}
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
  // Sticky header
  stickyHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[2],
  },
  circleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  // Scroll
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing[24],
  },
  // Hero
  heroSection: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[24],
    paddingBottom: spacing[4],
  },
  titleText: {
    ...textStyles.h2,
    marginBottom: spacing[2],
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  metaText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 14,
  },
  // Stats
  statsSection: {
    paddingBottom: spacing[4],
  },
  // Toggle
  toggleContainer: {
    flexDirection: 'row',
    marginHorizontal: spacing[4],
    marginBottom: spacing[4],
    borderRadius: borderRadius.xl,
    padding: spacing[1],
  },
  toggleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[2],
    borderRadius: borderRadius.lg,
    gap: spacing[1],
  },
  toggleTabActive: {
    ...shadows.sm,
  },
  toggleText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
  },
  // Confirm banner
  confirmBannerWrapper: {
    paddingHorizontal: spacing[4],
    marginBottom: spacing[4],
  },
  confirmBanner: {
    borderRadius: borderRadius.xl,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  confirmBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  confirmBannerText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 15,
  },
  confirmBannerSubtext: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: typography.fontFamily.regular,
    fontSize: 13,
    marginTop: 2,
  },
  confirmBannerButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[2],
  },
  confirmBannerButtonText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
  },
  // Google Maps warning
  mapsWarning: {
    paddingHorizontal: spacing[4],
    marginBottom: spacing[3],
  },
  mapsWarningText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.medium,
    textAlign: 'center',
  },
  // Warning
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
  // List content
  listContent: {
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  // Map placeholder
  mapPlaceholder: {
    marginHorizontal: spacing[4],
    borderRadius: borderRadius.xl,
    paddingVertical: spacing[16],
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[3],
  },
  mapPlaceholderText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 16,
  },
  // Edit mode
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[1],
  },
  uncheckedRow: {
    opacity: 0.5,
  },
  dragHandle: {
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[2],
    justifyContent: 'center',
    alignItems: 'center',
  },
  editFooter: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[4],
    borderTopWidth: 1,
    gap: spacing[2],
  },
  editFooterButtons: {
    flexDirection: 'row',
    gap: spacing[3],
  },
});
