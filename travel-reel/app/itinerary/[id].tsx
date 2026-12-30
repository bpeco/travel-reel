import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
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
  Image,
} from 'react-native';
import ReAnimated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  interpolateColor,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MapPin,
  GripVertical,
  Plus,
  ArrowLeft,
  Edit2,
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
import { ItineraryStatsBar } from '../../components/features/ItineraryStatsBar';
import { AddStopButton } from '../../components/features/AddStopButton';
import { FloatingActionBar } from '../../components/features/FloatingActionBar';
import { ScoutChatDrawer, ScoutMinimizedPill } from '../../components/features/ScoutChatDrawer';
import { SearchLocationModal, ConfirmAddParams } from '../../components/features/SearchLocationModal';
import { ConfirmItineraryModal } from '../../components/features/ConfirmItineraryModal';
import { AddPlaceConfirmModal } from '../../components/features/AddPlaceConfirmModal';
import { CollapsibleDayCard } from '../../components/features/CollapsibleDayCard';
import { useItinerary } from '../../hooks/useItinerary';
import { useAuth } from '../../hooks/useAuth';
import { useChat } from '../../hooks/useChat';
import { useTripPlaces } from '../../hooks/useTripPlaces';
import { useDetourSuggestions } from '../../hooks/useDetourSuggestions';
import { usePendingItinerary, PendingStop } from '../../contexts/PendingItineraryContext';
import { ItineraryMapView } from '../../components/features/ItineraryMapView';
import { DetourSuggestionsCard } from '../../components/features/DetourSuggestionsCard';
import { api } from '../../services/api';
import { ItineraryStop, TripPlace } from '../../types/api.types';
import { DetourSuggestion } from '../../hooks/useDetourSuggestions';
import { PendingAction } from '../../types/chat.types';
import { findOptimalInsertionIndex, haversineDistance } from '../../utils/routing';
import { inferCategory, extractCity, extractCountry } from '../../utils/place-details';
import { googlePlacesHeaders } from '../../utils/google-headers';

const GOOGLE_MAPS_MAX_STOPS = 7;

export default function ItineraryScreen() {
  const { id, tripId, tripCoverImage } = useLocalSearchParams<{ id: string; tripId?: string; tripCoverImage?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const { user, hasAIConsent, showAIConsentModal } = useAuth();
  const { itinerary, loading, error, fetchItinerary, silentRefetch, addStop, removeStop, reorderStops } = useItinerary();
  const chat = useChat();
  const { pendingReel, clearPending, updateDayStops } = usePendingItinerary();
  const { places: tripPlaces, fetchPlaces: fetchTripPlaces } = useTripPlaces();

  const isCreationMode = id === 'new';
  const isMultiDay = isCreationMode
    ? (pendingReel?.days?.length ?? 0) > 1
    : (itinerary?.days?.length ?? 0) > 1;

  // Creation mode: checked stops (by tempId)
  const [creationCheckedStops, setCreationCheckedStops] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

  // Edit mode for confirmed itineraries
  const [editMode, setEditMode] = useState(false);
  const [editStopsMap, setEditStopsMap] = useState<Map<string, ItineraryStop[]>>(new Map());
  const [editCheckedStops, setEditCheckedStops] = useState<Set<string>>(new Set());
  const [editActiveDayId, setEditActiveDayId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingSuggestion, setPendingSuggestion] = useState<DetourSuggestion | null>(null);
  const [addingPlace, setAddingPlace] = useState(false);
  const [scoutState, setScoutState] = useState<'closed' | 'minimized' | 'open'>('closed');
  const [viewMode, setViewMode] = useState<'timeline' | 'map'>('timeline');
  const [dayVisibility, setDayVisibility] = useState<Record<number, boolean>>({});

  // Add Stop context (which day was tapped for inline add)
  const [addStopContext, setAddStopContext] = useState<{
    dayId: string;
    dayNumber: number;
    stops: ItineraryStop[];
  } | null>(null);

  // Scroll tracking for animated header
  const scrollY = useSharedValue(0);
  const HERO_HEIGHT = 220;
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const headerBgStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      scrollY.value,
      [HERO_HEIGHT - 100, HERO_HEIGHT - 40],
      ['transparent', c.background],
    ),
  }));

  // Shake animation for Google Maps warning
  const scrollRef = useRef<ScrollView>(null);
  const shakeX = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));
  const triggerShake = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
    shakeX.value = withSequence(
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 50 }),
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 50 }),
      withTiming(-4, { duration: 50 }),
      withTiming(4, { duration: 50 }),
      withTiming(0, { duration: 50 }),
    );
  }, []);

  // Load itinerary data for view/edit modes
  useEffect(() => {
    if (!isCreationMode && id) {
      fetchItinerary(id);
    }
  }, [id, isCreationMode]);

  // Fetch trip places when itinerary loads (non-creation mode)
  useEffect(() => {
    if (!isCreationMode && itinerary?.tripId) {
      fetchTripPlaces(itinerary.tripId);
    }
  }, [isCreationMode, itinerary?.tripId]);

  // Initialize creation mode checked stops (all checked by default)
  useEffect(() => {
    if (isCreationMode && pendingReel) {
      const allStopIds = pendingReel.days.flatMap((d) => d.stops.map((s) => s.tempId));
      setCreationCheckedStops(new Set(allStopIds));
    }
  }, [isCreationMode, pendingReel]);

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

  // Set trip context for Scout in creation mode
  useEffect(() => {
    if (isCreationMode && pendingReel) {
      let stopsContext: string | undefined;

      if (pendingReel.days.length > 1) {
        // Multi-day: group by day
        const dayLines = pendingReel.days.map((d) => {
          const checkedInDay = d.stops.filter((s) => creationCheckedStops.has(s.tempId));
          if (checkedInDay.length === 0) return null;
          const header = `Day ${d.dayNumber}${d.name ? ` — ${d.name}` : ''}:`;
          const stops = checkedInDay
            .map((s, i) => `  ${i + 1}. ${s.location.name} (${s.location.category}${s.location.city ? `, ${s.location.city}` : ''})`)
            .join('\n');
          return `${header}\n${stops}`;
        }).filter(Boolean);
        stopsContext = dayLines.length > 0 ? dayLines.join('\n') : undefined;
      } else {
        // Single-day: flat list
        const allStops = pendingReel.days.flatMap((d) => d.stops);
        const checkedStops = allStops.filter((s) => creationCheckedStops.has(s.tempId));
        stopsContext = checkedStops.length > 0
          ? checkedStops
              .map((s, i) => `${i + 1}. ${s.location.name} (${s.location.category}${s.location.city ? `, ${s.location.city}` : ''})`)
              .join('\n')
          : undefined;
      }

      chat.setTripContext({
        tripId: pendingReel.tripId,
        itineraryName: pendingReel.itineraryName,
        stopsContext,
        isCreationMode: true,
      });
    }
  }, [isCreationMode, pendingReel?.tripId, pendingReel?.days, creationCheckedStops]);

  // Flatten all stops across all days for stats, maps, etc.
  const allStopsFlat: ItineraryStop[] = useMemo(() => {
    if (isCreationMode && pendingReel) {
      return pendingReel.days.flatMap((d) =>
        d.stops.map((s) => ({
          id: s.tempId,
          orderIndex: s.orderIndex,
          distanceToNextKm: s.distanceToNextKm,
          userNotes: s.userNotes,
          location: s.location,
        }))
      );
    }
    if (!isCreationMode && itinerary) {
      return itinerary.days.flatMap((d) => d.stops);
    }
    return [];
  }, [isCreationMode, pendingReel, itinerary]);

  // Active stops for maps (creation: checked only; view: all)
  const activeStopsForMaps = useMemo(() => {
    if (isCreationMode) {
      return allStopsFlat.filter((s) => creationCheckedStops.has(s.id));
    }
    if (editMode) {
      const allEditStops = Array.from(editStopsMap.values()).flat();
      return allEditStops.filter((s) => editCheckedStops.has(s.id));
    }
    return allStopsFlat;
  }, [isCreationMode, editMode, allStopsFlat, creationCheckedStops, editStopsMap, editCheckedStops]);

  // Day groups for multi-day map legend
  const handleToggleMapDayVisibility = useCallback((dayNumber: number) => {
    setDayVisibility((prev) => ({
      ...prev,
      [dayNumber]: !(prev[dayNumber] ?? true),
    }));
  }, []);

  const mapDayGroups = useMemo(() => {
    if (!isMultiDay) return undefined;

    if (isCreationMode && pendingReel) {
      return pendingReel.days.map((day, index) => ({
        dayNumber: day.dayNumber,
        label: day.name || `Day ${day.dayNumber}`,
        color: colors.itineraryPalette[index % colors.itineraryPalette.length],
        stops: day.stops
          .filter((s) => creationCheckedStops.has(s.tempId))
          .map((s): ItineraryStop => ({
            id: s.tempId,
            orderIndex: s.orderIndex,
            distanceToNextKm: s.distanceToNextKm,
            userNotes: s.userNotes,
            location: s.location,
          })),
        visible: dayVisibility[day.dayNumber] ?? true,
      })).filter((g) => g.stops.length > 0);
    }

    if (itinerary) {
      return itinerary.days.map((day, index) => {
        let stops: ItineraryStop[];
        if (editMode) {
          const dayStops = editStopsMap.get(day.id) ?? day.stops;
          stops = dayStops.filter((s) => editCheckedStops.has(s.id));
        } else {
          stops = day.stops;
        }
        return {
          dayNumber: day.dayNumber,
          label: day.name || `Day ${day.dayNumber}`,
          color: colors.itineraryPalette[index % colors.itineraryPalette.length],
          stops,
          visible: dayVisibility[day.dayNumber] ?? true,
        };
      }).filter((g) => g.stops.length > 0);
    }

    return undefined;
  }, [isMultiDay, isCreationMode, editMode, pendingReel, itinerary, creationCheckedStops, editStopsMap, editCheckedStops, dayVisibility]);

  const foodStopsCount = useMemo(() => {
    return allStopsFlat.filter((s) => s.location.category === 'gastronomy').length;
  }, [allStopsFlat]);

  // Detour suggestions (view mode only, non-creation)
  const detourSuggestions = useDetourSuggestions(
    !isCreationMode && !editMode && itinerary ? itinerary.days : [],
    !isCreationMode && !editMode ? tripPlaces : []
  );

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

  // Toggle all stops in a day for edit mode
  const handleToggleEditDay = (dayNumber: number) => {
    if (!itinerary) return;
    const day = itinerary.days.find((d) => d.dayNumber === dayNumber);
    if (!day) return;
    const dayStops = editStopsMap.get(day.id) ?? day.stops;
    const dayStopIds = dayStops.map((s) => s.id);
    const allChecked = dayStopIds.every((id) => editCheckedStops.has(id));

    setEditCheckedStops((prev) => {
      const next = new Set(prev);
      if (allChecked) {
        dayStopIds.forEach((id) => next.delete(id));
      } else {
        dayStopIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  // Toggle all stops in a day for creation mode
  const handleToggleDay = (dayNumber: number) => {
    if (!pendingReel) return;
    const day = pendingReel.days.find((d) => d.dayNumber === dayNumber);
    if (!day) return;

    const dayStopIds = day.stops.map((s) => s.tempId);
    const allChecked = dayStopIds.every((id) => creationCheckedStops.has(id));

    setCreationCheckedStops((prev) => {
      const next = new Set(prev);
      if (allChecked) {
        dayStopIds.forEach((id) => next.delete(id));
      } else {
        dayStopIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  // Handle Scout actions in creation mode (in-memory only, no DB)
  const handleCreationAction = async (actions: PendingAction[], confirmed: boolean) => {
    if (!pendingReel || !confirmed) return;

    for (const action of actions) {
      // Use dayNumber from action params, fallback to first day
      const targetDay = action.params.dayNumber
        ? pendingReel.days.find((d) => d.dayNumber === action.params.dayNumber)
        : pendingReel.days[0];
      if (!targetDay) continue;

      if (action.type === 'add_stop' && action.params.placeName) {
        try {
          const { locationId, lat, lng, category, city, country, placeId, placeName } = action.params;
          if (!locationId || lat == null || lng == null) continue;

          const currentStops = targetDay.stops.filter((s) =>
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
            orderIndex: targetDay.stops.length,
            distanceToNextKm: null,
            userNotes: null,
            locationId,
            location: {
              id: locationId,
              name: placeName!,
              lat,
              lng,
              placeId: placeId || '',
              category: category || 'attraction',
              city: city ?? null,
              country: country ?? null,
            },
          };

          const newStops = [...targetDay.stops];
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

          updateDayStops(targetDay.dayNumber, reindexed);
          setCreationCheckedStops((prev) => new Set([...prev, tempId]));
        } catch {
          // Silently fail
        }
      } else if (action.type === 'move_stop' && action.params.stopName && action.params.fromDayNumber && action.params.toDayNumber) {
        const matchName = action.params.stopName.toLowerCase();
        const fromDay = pendingReel.days.find((d) => d.dayNumber === action.params.fromDayNumber);
        const toDay = pendingReel.days.find((d) => d.dayNumber === action.params.toDayNumber);
        if (fromDay && toDay) {
          const stopIndex = fromDay.stops.findIndex(
            (s) => s.location.name.toLowerCase().includes(matchName) && creationCheckedStops.has(s.tempId)
          );
          if (stopIndex !== -1) {
            const [movedStop] = fromDay.stops.splice(stopIndex, 1);
            const fromReindexed = fromDay.stops.map((s, i) => ({ ...s, orderIndex: i }));
            // Recompute distances for source day
            for (let i = 0; i < fromReindexed.length - 1; i++) {
              fromReindexed[i] = { ...fromReindexed[i], distanceToNextKm: haversineDistance(fromReindexed[i].location, fromReindexed[i + 1].location) };
            }
            if (fromReindexed.length > 0) {
              fromReindexed[fromReindexed.length - 1] = { ...fromReindexed[fromReindexed.length - 1], distanceToNextKm: null };
            }
            updateDayStops(fromDay.dayNumber, fromReindexed);

            const insertIdx = action.params.position !== undefined ? action.params.position : toDay.stops.length;
            const newToStops = [...toDay.stops];
            newToStops.splice(insertIdx, 0, { ...movedStop, orderIndex: insertIdx });
            const toReindexed = newToStops.map((s, i) => ({ ...s, orderIndex: i }));
            // Recompute distances for target day
            for (let i = 0; i < toReindexed.length - 1; i++) {
              toReindexed[i] = { ...toReindexed[i], distanceToNextKm: haversineDistance(toReindexed[i].location, toReindexed[i + 1].location) };
            }
            if (toReindexed.length > 0) {
              toReindexed[toReindexed.length - 1] = { ...toReindexed[toReindexed.length - 1], distanceToNextKm: null };
            }
            updateDayStops(toDay.dayNumber, toReindexed);
          }
        }
      } else if (action.type === 'remove_stop' && action.params.stopName) {
        const matchName = action.params.stopName.toLowerCase();
        const allStops = pendingReel.days.flatMap((d) => d.stops);
        const matchingStop = allStops.find(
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

  // Add a trip place as a stop (from map overlay or detour suggestion)
  const handleAddPlaceAsStop = async (place: TripPlace, dayId?: string) => {
    if (!itinerary) return;
    const targetDayId = dayId || itinerary.days[0]?.id;
    if (!targetDayId) return;

    try {
      const result = await addStop(itinerary.id, {
        dayId: targetDayId,
        placeId: place.location.placeId,
        name: place.location.name,
        lat: place.location.lat,
        lng: place.location.lng,
        category: place.location.category,
        city: place.location.city ?? undefined,
        country: place.location.country ?? undefined,
      });
      if (!result.error) {
        await silentRefetch(itinerary.id);
      }
    } catch {
      // Silently fail
    }
  };

  const handleAddDetourSuggestion = (suggestion: DetourSuggestion) => {
    setPendingSuggestion(suggestion);
  };

  const handleConfirmAddSuggestion = async () => {
    if (!pendingSuggestion) return;
    setAddingPlace(true);
    try {
      await handleAddPlaceAsStop(pendingSuggestion.place, pendingSuggestion.bestDayId);
      setPendingSuggestion(null);
    } catch {
      Alert.alert('Error', 'Failed to add stop');
    } finally {
      setAddingPlace(false);
    }
  };

  const handleAddPlaceFromMap = (place: TripPlace, dayId?: string) => {
    // Try to find this place in detour suggestions for context
    const matchingSuggestion = detourSuggestions.find((s) => s.place.locationId === place.locationId);
    if (matchingSuggestion) {
      setPendingSuggestion(matchingSuggestion);
    } else {
      // Build a lightweight suggestion without neighbor context
      const targetDayId = dayId || itinerary?.days[0]?.id;
      const targetDay = itinerary?.days.find((d) => d.id === targetDayId);
      const lastStop = targetDay?.stops[targetDay.stops.length - 1];
      setPendingSuggestion({
        place,
        detourKm: 0,
        insertAfterStopIndex: lastStop?.orderIndex ?? 0,
        bestDayId: targetDayId,
        bestDayNumber: targetDay?.dayNumber,
        insertAfterStopName: lastStop?.location.name ?? '',
        insertBeforeStopName: undefined,
      });
    }
  };

  // Creation mode: confirm and persist with days[]
  const handleConfirmCreation = async (customName?: string) => {
    if (!pendingReel || !user) return;

    setShowConfirmModal(false);
    setConfirming(true);

    // Build days array with only checked stops
    const days = pendingReel.days.map((day) => {
      const checkedStops = day.stops
        .filter((s) => creationCheckedStops.has(s.tempId))
        .map((s, i) => ({
          locationId: s.locationId,
          orderIndex: i,
          userNotes: s.userNotes,
        }));

      return {
        dayNumber: day.dayNumber,
        name: day.name,
        plannedDate: day.plannedDate,
        stops: checkedStops,
      };
    }).filter((d) => d.stops.length > 0); // Remove empty days

    if (days.length === 0) {
      Alert.alert('Error', 'Select at least one stop');
      setConfirming(false);
      return;
    }

    const finalName = customName || pendingReel.itineraryName;

    const response = await api.confirmNewItinerary({
      tripId: pendingReel.tripId,
      reelId: pendingReel.reelId,
      itineraryName: finalName,
      days,
    });

    setConfirming(false);

    if (response.error || !response.data) {
      Alert.alert('Error', response.error || 'Failed to create itinerary');
      return;
    }

    clearPending();
    if (pendingReel.tripId) {
      router.replace({
        pathname: '/trip/[id]',
        params: { id: pendingReel.tripId },
      });
    } else {
      router.back();
    }
  };

  // Edit mode functions
  const enterEditMode = () => {
    if (!itinerary) return;
    const stopsMap = new Map<string, ItineraryStop[]>();
    const allStopIds: string[] = [];
    for (const day of itinerary.days) {
      stopsMap.set(day.id, [...day.stops]);
      day.stops.forEach((s) => allStopIds.push(s.id));
    }
    setEditStopsMap(stopsMap);
    setEditCheckedStops(new Set(allStopIds));
    setEditActiveDayId(itinerary.days[0]?.id ?? null);
    setEditMode(true);
  };

  const cancelEditMode = () => {
    setEditStopsMap(new Map());
    setEditCheckedStops(new Set());
    setEditActiveDayId(null);
    setEditMode(false);
  };

  const handleEditReorder = ({ data }: { data: ItineraryStop[] }) => {
    if (!editActiveDayId) return;
    setEditStopsMap((prev) => {
      const next = new Map(prev);
      next.set(editActiveDayId, data.map((s, i) => ({ ...s, orderIndex: i })));
      return next;
    });
  };

  const handleAddPlace = async (place: { description: string; placeId: string }) => {
    if (!itinerary || !editActiveDayId) return;

    try {
      const apiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
      if (!apiKey) {
        throw new Error('Google Places API key not configured');
      }

      const detailsResponse = await fetch(
        `https://places.googleapis.com/v1/places/${place.placeId}?fields=displayName,location,types,addressComponents`,
        {
          headers: {
            ...googlePlacesHeaders(apiKey),
            'X-Goog-FieldMask': 'displayName,location,types,addressComponents',
          },
        }
      );

      if (!detailsResponse.ok) {
        throw new Error('Failed to fetch place details');
      }

      const details = await detailsResponse.json();

      const result = await addStop(itinerary.id, {
        dayId: editActiveDayId,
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
        setEditStopsMap((prev) => {
          const next = new Map(prev);
          const dayStops = next.get(editActiveDayId) ?? [];
          next.set(editActiveDayId, [...dayStops, result.stop!]);
          return next;
        });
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
      // Process each day: remove unchecked stops and reorder checked ones
      for (const day of itinerary.days) {
        const dayStops = editStopsMap.get(day.id) ?? day.stops;

        const uncheckedIds = dayStops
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

        const checkedStopIds = dayStops
          .filter((s) => editCheckedStops.has(s.id))
          .map((s) => s.id);

        if (checkedStopIds.length > 0) {
          const reorderResult = await reorderStops(itinerary.id, day.id, checkedStopIds);
          if (reorderResult.error) {
            Alert.alert('Error', reorderResult.error);
            setSaving(false);
            return;
          }
        }
      }

      await fetchItinerary(itinerary.id);
      setEditMode(false);
      setEditStopsMap(new Map());
      setEditCheckedStops(new Set());
      setEditActiveDayId(null);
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

  // ---- Add Stop inline flow ----
  const handleOpenAddStop = useCallback((targetDayId: string, targetDayNumber: number, dayStops: ItineraryStop[]) => {
    setAddStopContext({ dayId: targetDayId, dayNumber: targetDayNumber, stops: dayStops });
    setShowSearchModal(true);
  }, []);

  const handleConfirmAddStop = async (params: ConfirmAddParams) => {
    const { placeDetails, dayId: targetDayId, dayNumber: targetDayNumber, insertionIndex: targetIndex } = params;

    if (isCreationMode && pendingReel) {
      // Creation mode: in-memory splice
      const targetDay = pendingReel.days.find((d) => d.dayNumber === targetDayNumber);
      if (!targetDay) return;

      const tempId = `inline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const newStop: PendingStop = {
        tempId,
        orderIndex: targetDay.stops.length,
        distanceToNextKm: null,
        userNotes: null,
        locationId: placeDetails.placeId,
        location: {
          id: placeDetails.placeId,
          name: placeDetails.name,
          lat: placeDetails.lat,
          lng: placeDetails.lng,
          placeId: placeDetails.placeId,
          category: placeDetails.category,
          city: placeDetails.city ?? null,
          country: placeDetails.country ?? null,
        },
      };

      const newStops = [...targetDay.stops];
      newStops.splice(targetIndex, 0, newStop);
      const reindexed = newStops.map((s, i) => ({ ...s, orderIndex: i }));

      for (let i = 0; i < reindexed.length - 1; i++) {
        reindexed[i] = {
          ...reindexed[i],
          distanceToNextKm: haversineDistance(reindexed[i].location, reindexed[i + 1].location),
        };
      }
      if (reindexed.length > 0) {
        reindexed[reindexed.length - 1] = { ...reindexed[reindexed.length - 1], distanceToNextKm: null };
      }

      updateDayStops(targetDay.dayNumber, reindexed);
      setCreationCheckedStops((prev) => new Set([...prev, tempId]));
    } else if (itinerary) {
      // View mode: addStop + reorderStops for correct position
      const result = await addStop(itinerary.id, {
        dayId: targetDayId,
        placeId: placeDetails.placeId,
        name: placeDetails.name,
        lat: placeDetails.lat,
        lng: placeDetails.lng,
        category: placeDetails.category,
        city: placeDetails.city,
        country: placeDetails.country,
      });

      if (result.error) {
        throw new Error(result.error);
      }

      // If not appended at end, reorder to correct position
      if (result.stop) {
        const day = itinerary.days.find((d) => d.id === targetDayId);
        if (day) {
          const currentStopIds = day.stops.map((s) => s.id);
          // Insert new stop at targetIndex position
          const newOrder = [...currentStopIds];
          newOrder.splice(targetIndex, 0, result.stop.id);
          await reorderStops(itinerary.id, targetDayId, newOrder);
        }
      }

      await silentRefetch(itinerary.id);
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
  if (isCreationMode && !pendingReel) {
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

  const displayName = isCreationMode ? pendingReel!.itineraryName : itinerary!.name;
  const totalStopCount = allStopsFlat.length;
  const checkedCount = isCreationMode
    ? allStopsFlat.filter((s) => creationCheckedStops.has(s.id)).length
    : editMode
      ? Array.from(editStopsMap.values()).flat().filter((s) => editCheckedStops.has(s.id)).length
      : totalStopCount;
  const daysCount = isCreationMode
    ? (pendingReel?.days?.length ?? 1)
    : (itinerary?.days?.length ?? 1);
  const coverImageUri = tripCoverImage || undefined;
  const googleMapsDisabled = activeStopsForMaps.length === 0 || activeStopsForMaps.length > GOOGLE_MAPS_MAX_STOPS;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <GestureHandlerRootView style={[styles.container, { backgroundColor: c.background }]}>
        {/* Animated Sticky Header */}
        <ReAnimated.View style={[styles.stickyHeader, { paddingTop: insets.top + spacing[2] }, headerBgStyle]}>
          <TouchableOpacity
            style={[styles.circleButton, { backgroundColor: c.card }]}
            onPress={handleBack}
          >
            <ArrowLeft size={20} color={c.foreground} />
          </TouchableOpacity>
          <View style={styles.headerActions}>
            {!isCreationMode && !editMode && (
              <TouchableOpacity
                onPress={enterEditMode}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={gradientSunset.colors as [string, string, ...string[]]}
                  start={gradientSunset.start}
                  end={gradientSunset.end}
                  style={styles.circleButton}
                >
                  <Edit2 size={18} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
        </ReAnimated.View>

        <ReAnimated.ScrollView
          ref={scrollRef as any}
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
        >
          {/* Hero Cover Photo */}
          <View style={styles.heroContainer}>
            {coverImageUri ? (
              <Image source={{ uri: coverImageUri }} style={styles.heroCoverImage} />
            ) : (
              <LinearGradient
                colors={gradientSunset.colors as [string, string, ...string[]]}
                start={gradientSunset.start}
                end={gradientSunset.end}
                style={styles.heroCoverImage}
              />
            )}
            <LinearGradient
              colors={['transparent', c.background]}
              style={styles.heroGradientOverlay}
            />
            <View style={[styles.heroContent, { paddingTop: insets.top + 56 }]}>
              <Text style={[styles.titleText, coverImageUri ? styles.titleTextOnImage : { color: c.foreground }]}>
                {displayName}
              </Text>
            </View>
          </View>

          {/* Stats Bar */}
          <View style={styles.statsSection}>
            <ItineraryStatsBar days={daysCount} totalStops={totalStopCount} foodStops={foodStopsCount} />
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

          {/* Content */}
          {viewMode === 'timeline' ? (
            editMode ? (
              /* Edit mode: CollapsibleDayCard with checkboxes for multi-day, DraggableFlatList for single-day */
              isMultiDay ? (
                <View style={styles.listContent}>
                  {(itinerary?.days ?? []).map((day, dayIndex) => {
                    const dayStops = editStopsMap.get(day.id) ?? day.stops;
                    return (
                      <CollapsibleDayCard
                        key={day.id}
                        dayNumber={day.dayNumber}
                        itineraryName={day.name || `Day ${day.dayNumber}`}
                        stops={dayStops}
                        initialExpanded={dayIndex === 0}
                        showCheckboxes
                        isDayChecked={dayStops.some((s) => editCheckedStops.has(s.id))}
                        onToggleDay={handleToggleEditDay}
                        checkedStopIds={editCheckedStops}
                        onToggleStop={(stopId) => handleToggleEditStop(stopId)}
                      />
                    );
                  })}
                </View>
              ) : (
                <DraggableFlatList
                  data={editActiveDayId ? (editStopsMap.get(editActiveDayId) ?? []) : []}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item, drag, isActive, getIndex }) => {
                    const dayStops = editActiveDayId ? (editStopsMap.get(editActiveDayId) ?? []) : [];
                    const index = getIndex() ?? 0;
                    const isChecked = editCheckedStops.has(item.id);
                    return (
                      <ScaleDecorator>
                        <View style={[styles.editRow, !isChecked && styles.uncheckedRow]}>
                          <View style={{ flex: 1 }}>
                            <StopCard
                              stop={item}
                              isLast={index === dayStops.length - 1}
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
              )
            ) : isCreationMode ? (
              /* Creation mode: CollapsibleDayCard for multi-day, direct stops for single */
              isMultiDay ? (
                <View style={styles.listContent}>
                  {pendingReel!.days.map((day, dayIndex) => {
                    const dayStopsAsItinerary: ItineraryStop[] = day.stops.map((s) => ({
                      id: s.tempId,
                      orderIndex: s.orderIndex,
                      distanceToNextKm: s.distanceToNextKm,
                      userNotes: s.userNotes,
                      location: s.location,
                    }));
                    return (
                      <CollapsibleDayCard
                        key={day.dayNumber}
                        dayNumber={day.dayNumber}
                        itineraryName={day.name || `Day ${day.dayNumber}`}
                        stops={day.stops}
                        initialExpanded={dayIndex === 0}
                        showCheckboxes
                        isDayChecked={day.stops.some((s) => creationCheckedStops.has(s.tempId))}
                        onToggleDay={handleToggleDay}
                        checkedStopIds={creationCheckedStops}
                        onToggleStop={(stopId) => handleToggleCreationStop(stopId)}
                        onAddStop={() => handleOpenAddStop(
                          `creation-day-${day.dayNumber}`,
                          day.dayNumber,
                          dayStopsAsItinerary,
                        )}
                      />
                    );
                  })}
                </View>
              ) : (
                <View style={styles.listContent}>
                  {(pendingReel!.days[0]?.stops ?? []).map((stop, index, arr) => {
                    const asItineraryStop: ItineraryStop = {
                      id: stop.tempId,
                      orderIndex: stop.orderIndex,
                      distanceToNextKm: stop.distanceToNextKm,
                      userNotes: stop.userNotes,
                      location: stop.location,
                    };
                    return (
                      <StopCard
                        key={stop.tempId}
                        stop={asItineraryStop}
                        isLast={index === arr.length - 1}
                        checked={creationCheckedStops.has(stop.tempId)}
                        onToggle={handleToggleCreationStop}
                      />
                    );
                  })}
                  {pendingReel!.days[0] && (
                    <AddStopButton
                      onPress={() => {
                        const day = pendingReel!.days[0];
                        const stopsAsItinerary: ItineraryStop[] = day.stops.map((s) => ({
                          id: s.tempId,
                          orderIndex: s.orderIndex,
                          distanceToNextKm: s.distanceToNextKm,
                          userNotes: s.userNotes,
                          location: s.location,
                        }));
                        handleOpenAddStop(`creation-day-${day.dayNumber}`, day.dayNumber, stopsAsItinerary);
                      }}
                    />
                  )}
                </View>
              )
            ) : (
              /* View mode: CollapsibleDayCard for multi-day, direct stops for single */
              <>
                {/* Detour suggestions (view mode only) */}
                {detourSuggestions.length > 0 && (
                  <DetourSuggestionsCard
                    suggestions={detourSuggestions}
                    onPressSuggestion={handleAddDetourSuggestion}
                  />
                )}
                {isMultiDay ? (
                  <View style={styles.listContent}>
                    {(itinerary?.days ?? []).map((day, dayIndex) => (
                      <CollapsibleDayCard
                        key={day.id}
                        dayNumber={day.dayNumber}
                        itineraryName={day.name || `Day ${day.dayNumber}`}
                        stops={day.stops}
                        initialExpanded={dayIndex === 0}
                        onAddStop={() => handleOpenAddStop(day.id, day.dayNumber, day.stops)}
                      />
                    ))}
                  </View>
                ) : (
                  <View style={styles.listContent}>
                    {(itinerary?.days[0]?.stops ?? []).map((stop, index, arr) => (
                      <StopCard
                        key={stop.id}
                        stop={stop}
                        isLast={index === arr.length - 1}
                      />
                    ))}
                    {itinerary?.days[0] && (
                      <AddStopButton
                        onPress={() => handleOpenAddStop(
                          itinerary.days[0].id,
                          itinerary.days[0].dayNumber,
                          itinerary.days[0].stops,
                        )}
                      />
                    )}
                  </View>
                )}
              </>
            )
          ) : (
            <ItineraryMapView
              stops={activeStopsForMaps}
              style={styles.mapContainer}
              dayGroups={mapDayGroups}
              onToggleDayVisibility={isMultiDay ? handleToggleMapDayVisibility : undefined}
              tripPlaces={!isCreationMode && !editMode ? tripPlaces : undefined}
              onAddPlaceAsStop={!isCreationMode && !editMode ? handleAddPlaceFromMap : undefined}
            />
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
                      {checkedCount} of {totalStopCount} stops ready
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

          {/* Google Maps limit warning (creation mode, timeline only) */}
          {isCreationMode && viewMode === 'timeline' && googleMapsDisabled && activeStopsForMaps.length > GOOGLE_MAPS_MAX_STOPS && (
            <ReAnimated.View style={[styles.mapsWarning, shakeStyle]}>
              <Text style={[styles.mapsWarningText, { color: c.destructive }]}>
                Google Maps supports a maximum of {GOOGLE_MAPS_MAX_STOPS} stops. Uncheck some stops to enable Maps navigation.
              </Text>
            </ReAnimated.View>
          )}

        </ReAnimated.ScrollView>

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
            onScoutPress={() => {
              if (!hasAIConsent) { showAIConsentModal(); return; }
              setScoutState('open');
            }}
            onDisabledMapsPress={triggerShake}
            disabled={googleMapsDisabled}
          />
        )}

        {/* Scout Minimized Pill */}
        {!editMode && scoutState === 'minimized' && (
          <ScoutMinimizedPill
            onPress={() => {
              if (!hasAIConsent) { showAIConsentModal(); return; }
              setScoutState('open');
            }}
            messageCount={chat.messages.length}
          />
        )}

        {/* Scout Chat Drawer */}
        <ScoutChatDrawer
          visible={scoutState === 'open'}
          onClose={() => setScoutState('closed')}
          onMinimize={() => setScoutState('minimized')}
          chat={chat}
          onActionConfirmed={() => id && id !== 'new' && silentRefetch(id)}
          isCreationMode={isCreationMode}
          onCreationAction={handleCreationAction}
        />

        {/* Search Location Modal */}
        <SearchLocationModal
          visible={showSearchModal}
          onClose={() => {
            setShowSearchModal(false);
            setAddStopContext(null);
          }}
          onAdd={async () => {}}
          onAddPlace={addStopContext ? undefined : handleAddPlace}
          mode={addStopContext ? 'with-position' : 'simple'}
          dayId={addStopContext?.dayId}
          dayNumber={addStopContext?.dayNumber}
          existingStops={addStopContext?.stops}
          isMultiDay={isMultiDay}
          onConfirmAdd={addStopContext ? handleConfirmAddStop : undefined}
        />

        {/* Add Place Confirm Modal (detour suggestion / map callout) */}
        <AddPlaceConfirmModal
          visible={!!pendingSuggestion}
          suggestion={pendingSuggestion}
          loading={addingPlace}
          onConfirm={handleConfirmAddSuggestion}
          onCancel={() => setPendingSuggestion(null)}
        />

        {/* Confirm Itinerary Modal (creation mode) */}
        <ConfirmItineraryModal
          visible={showConfirmModal}
          onConfirm={(name) => handleConfirmCreation(name)}
          onSkip={() => handleConfirmCreation()}
          defaultName={pendingReel?.itineraryName}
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
  heroContainer: {
    height: 220,
    position: 'relative',
  },
  heroCoverImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  heroGradientOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  heroContent: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[4],
  },
  titleText: {
    ...textStyles.h2,
    marginBottom: spacing[2],
  },
  titleTextOnImage: {
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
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
  // List content
  listContent: {
    paddingTop: spacing[2],
    paddingBottom: spacing[4],
  },
  // Map container
  mapContainer: {
    height: 400,
    marginBottom: spacing[5],
    marginHorizontal: spacing[4],
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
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
