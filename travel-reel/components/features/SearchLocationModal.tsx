import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useColorScheme,
  FlatList,
  ActivityIndicator,
  Keyboard,
  Alert,
  ScrollView,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { X, MapPin, Search, ArrowDown, Check } from 'lucide-react-native';
import { colors, typography, spacing, borderRadius, shadows, addOpacity } from '@/constants';
import { CategoryBadge, Category } from './CategoryBadge';
import { isValidCategory } from '../../utils/categories';
import { fetchPlaceDetails, PlaceDetails } from '../../utils/place-details';
import { findOptimalInsertionIndex } from '../../utils/routing';
import { ItineraryStop } from '../../types/api.types';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.75;
const WHEEL_ITEM_HEIGHT = 44;
const WHEEL_VISIBLE_ITEMS = 3;
const WHEEL_HEIGHT = WHEEL_ITEM_HEIGHT * WHEEL_VISIBLE_ITEMS;

export interface ConfirmAddParams {
  placeDetails: PlaceDetails;
  dayId: string;
  dayNumber: number;
  insertionIndex: number;
}

interface AvailableDay {
  id: string;
  dayNumber: number;
  name: string | null;
  stops: ItineraryStop[];
}

interface SearchLocationModalProps {
  visible: boolean;
  onClose: () => void;
  onAdd: (name: string) => Promise<void>;
  onAddPlace?: (place: { description: string; placeId: string }) => Promise<void>;
  // 'with-position' mode props
  mode?: 'simple' | 'with-position';
  dayId?: string;
  dayNumber?: number;
  existingStops?: ItineraryStop[];
  isMultiDay?: boolean;
  availableDays?: AvailableDay[];
  onConfirmAdd?: (params: ConfirmAddParams) => Promise<void>;
}

interface PlaceSuggestion {
  description: string;
  placeId: string;
}

export const SearchLocationModal: React.FC<SearchLocationModalProps> = ({
  visible,
  onClose,
  onAdd,
  onAddPlace,
  mode = 'simple',
  dayId,
  dayNumber,
  existingStops,
  isMultiDay,
  availableDays,
  onConfirmAdd,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [successState, setSuccessState] = useState(false);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);

  // State 2: Confirm phase (with-position mode)
  const [selectedPlace, setSelectedPlace] = useState<PlaceDetails | null>(null);
  const [insertionIndex, setInsertionIndex] = useState(0);
  const [confirmDayId, setConfirmDayId] = useState<string>('');
  const [confirmDayNumber, setConfirmDayNumber] = useState<number>(1);
  const [confirmStops, setConfirmStops] = useState<ItineraryStop[]>([]);
  const [fetchingDetails, setFetchingDetails] = useState(false);

  const isConfirmPhase = mode === 'with-position' && selectedPlace !== null;

  // Audio + haptics
  const successSound = useAudioPlayer(require('../../assets/sounds/success.mp3'));

  // Slide-up animation
  const slideY = useSharedValue(SHEET_HEIGHT);
  const checkScale = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      slideY.value = withSpring(0, { damping: 20, stiffness: 200 });
    } else {
      slideY.value = SHEET_HEIGHT;
    }
  }, [visible]);

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: slideY.value }],
  }));

  const checkAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  // Wheel picker position labels
  const positionLabels = useMemo(() => {
    if (confirmStops.length === 0) return [{ label: 'First stop', index: 0 }];
    const items: { label: string; index: number }[] = [];
    items.push({ label: `Before ${confirmStops[0]?.location.name ?? 'first stop'}`, index: 0 });
    for (let i = 0; i < confirmStops.length; i++) {
      const stopName = confirmStops[i]?.location.name ?? `Stop ${i + 1}`;
      if (i === confirmStops.length - 1) {
        items.push({ label: `After ${stopName}`, index: i + 1 });
      } else {
        items.push({ label: `After ${stopName}`, index: i + 1 });
      }
    }
    return items;
  }, [confirmStops]);

  const wheelRef = useRef<FlatList>(null);
  const wheelScrolledByUser = useRef(false);

  // Reset all state when modal closes
  const resetState = useCallback(() => {
    setQuery('');
    setSuggestions([]);
    setSelectedPlace(null);
    setInsertionIndex(0);
    setFetchingDetails(false);
    setAdding(false);
    setSuccessState(false);
    checkScale.value = 0;
    wheelScrolledByUser.current = false;
  }, []);

  const fetchSuggestions = async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }

    setLoading(true);
    try {
      const apiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
      if (!apiKey) {
        Alert.alert('Error', 'Google Places API key not configured');
        return;
      }

      const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
        },
        body: JSON.stringify({
          input: searchQuery,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.warn('Google Places API error:', data.error?.message ?? response.status);
        Alert.alert('Error', 'Failed to search locations. Please try again.');
      } else if (data.suggestions && data.suggestions.length > 0) {
        const results: PlaceSuggestion[] = data.suggestions
          .filter((s: any) => s.placePrediction)
          .map((s: any) => ({
            description: s.placePrediction.text.text,
            placeId: s.placePrediction.placeId,
          }));
        setSuggestions(results);
      } else {
        setSuggestions([]);
      }
    } catch (error) {
      console.warn('Google Places API network error:', error);
      Alert.alert('Error', 'Network error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeText = (text: string) => {
    setQuery(text);

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      fetchSuggestions(text);
    }, 300);
  };

  const handleSelectSuggestion = async (suggestion: PlaceSuggestion) => {
    Keyboard.dismiss();

    if (mode === 'with-position') {
      // Enter confirm phase: fetch details and compute insertion
      setFetchingDetails(true);
      try {
        const details = await fetchPlaceDetails(suggestion.placeId);
        setSelectedPlace(details);

        // Set day context
        const targetDayId = dayId ?? availableDays?.[0]?.id ?? '';
        const targetDayNumber = dayNumber ?? availableDays?.[0]?.dayNumber ?? 1;
        const targetStops = existingStops ?? availableDays?.find((d) => d.id === targetDayId)?.stops ?? [];

        setConfirmDayId(targetDayId);
        setConfirmDayNumber(targetDayNumber);
        setConfirmStops(targetStops);

        // Compute optimal position
        const routableStops = targetStops.map((s) => ({
          id: s.id,
          lat: s.location.lat,
          lng: s.location.lng,
        }));
        const optimalIndex = findOptimalInsertionIndex(routableStops, { lat: details.lat, lng: details.lng });
        setInsertionIndex(optimalIndex);
        wheelScrolledByUser.current = false;
      } catch {
        Alert.alert('Error', 'Failed to fetch place details');
      } finally {
        setFetchingDetails(false);
      }
      return;
    }

    // Simple mode: existing behavior
    setAdding(true);
    try {
      if (onAddPlace) {
        await onAddPlace({
          description: suggestion.description,
          placeId: suggestion.placeId,
        });
      } else {
        await onAdd(suggestion.description);
      }
      resetState();
      onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add location';
      Alert.alert('Error', message);
    } finally {
      setAdding(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedPlace || !onConfirmAdd) return;
    setAdding(true);
    try {
      await onConfirmAdd({
        placeDetails: selectedPlace,
        dayId: confirmDayId,
        dayNumber: confirmDayNumber,
        insertionIndex,
      });

      // Success sequence
      setSuccessState(true);
      checkScale.value = withSpring(1, { damping: 10, stiffness: 200 });
      successSound.seekTo(0);
      successSound.play();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Wait then close
      await new Promise((resolve) => setTimeout(resolve, 1500));
      resetState();
      onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add stop';
      Alert.alert('Error', message);
      setAdding(false);
      setSuccessState(false);
    }
  };

  const handleBackToSearch = () => {
    setSelectedPlace(null);
    setSuccessState(false);
    checkScale.value = 0;
  };

  const handleClose = () => {
    slideY.value = withTiming(SHEET_HEIGHT, { duration: 200 }, (finished) => {
      if (finished) {
        runOnJS(resetState)();
        runOnJS(onClose)();
      }
    });
  };

  // Get prev/next stop names for insertion context
  const prevStopName = insertionIndex > 0 ? confirmStops[insertionIndex - 1]?.location.name : null;
  const nextStopName = insertionIndex < confirmStops.length ? confirmStops[insertionIndex]?.location.name : null;

  // Wheel picker scroll handler
  const onWheelScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetY = event.nativeEvent.contentOffset.y;
      const index = Math.round(offsetY / WHEEL_ITEM_HEIGHT);
      const clampedIndex = Math.max(0, Math.min(index, positionLabels.length - 1));
      if (clampedIndex !== insertionIndex) {
        setInsertionIndex(positionLabels[clampedIndex]?.index ?? clampedIndex);
      }
    },
    [positionLabels, insertionIndex],
  );

  // Scroll wheel to optimal index when entering confirm phase
  useEffect(() => {
    if (isConfirmPhase && positionLabels.length > 0 && !wheelScrolledByUser.current) {
      const wheelIndex = positionLabels.findIndex((p) => p.index === insertionIndex);
      if (wheelIndex >= 0) {
        setTimeout(() => {
          wheelRef.current?.scrollToOffset({
            offset: wheelIndex * WHEEL_ITEM_HEIGHT,
            animated: false,
          });
        }, 100);
      }
    }
  }, [isConfirmPhase, insertionIndex, positionLabels]);

  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  // Reset state when modal becomes hidden
  useEffect(() => {
    if (!visible) {
      resetState();
    }
  }, [visible, resetState]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <Pressable style={styles.overlay} onPress={handleClose}>
        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: c.background },
            sheetAnimStyle,
          ]}
        >
          <Pressable style={styles.sheetInner} onPress={Keyboard.dismiss}>
            {/* Drag handle */}
            <View style={styles.handleContainer}>
              <View style={[styles.handle, { backgroundColor: c.muted }]} />
            </View>

            {isConfirmPhase ? (
              /* ===== CONFIRM PHASE ===== */
              <>
                {/* Header */}
                <View style={[styles.header, { borderBottomColor: c.border }]}>
                  <TouchableOpacity
                    style={styles.backButton}
                    onPress={handleBackToSearch}
                    hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
                  >
                    <Text style={[styles.backText, { color: c.primary }]}>Back</Text>
                  </TouchableOpacity>
                  <Text style={[styles.headerTitle, { color: c.foreground }]}>Add Stop</Text>
                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={handleClose}
                    hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
                  >
                    <X size={24} color={c.foreground} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.confirmContent}
                  contentContainerStyle={styles.confirmContentInner}
                  keyboardDismissMode="on-drag"
                >
                  {/* Place Info */}
                  <View style={styles.placeInfoSection}>
                    <View style={styles.placeRow}>
                      <CategoryBadge
                        category={(isValidCategory(selectedPlace!.category) ? selectedPlace!.category : 'activities') as Category}
                        size="sm"
                      />
                      <View style={styles.placeTextCol}>
                        <Text style={[styles.placeName, { color: c.foreground }]} numberOfLines={1}>
                          {selectedPlace!.name}
                        </Text>
                        {(selectedPlace!.city || selectedPlace!.country) && (
                          <Text style={[styles.placeSubtitle, { color: c.mutedForeground }]} numberOfLines={1}>
                            {[selectedPlace!.city, selectedPlace!.country].filter(Boolean).join(', ')}
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>

                  {/* Position Section */}
                  <View style={[styles.positionSection, { backgroundColor: addOpacity(colors.tripPlaces, 0.06) }]}>
                    {isMultiDay && (
                      <View style={styles.dayBadge}>
                        <Text style={styles.dayBadgeText}>Day {confirmDayNumber}</Text>
                      </View>
                    )}

                    <Text style={[styles.positionLabel, { color: c.mutedForeground }]}>
                      Insert position
                    </Text>

                    {/* Context flow */}
                    <View style={styles.contextFlow}>
                      {prevStopName && (
                        <Text style={[styles.contextStop, { color: c.foreground }]} numberOfLines={1}>
                          {prevStopName}
                        </Text>
                      )}
                      {prevStopName && (
                        <ArrowDown size={14} color={colors.tripPlaces} strokeWidth={2} />
                      )}
                      <View style={[styles.contextHighlight, { backgroundColor: addOpacity(colors.tripPlaces, 0.12) }]}>
                        <Text style={styles.contextNew} numberOfLines={1}>
                          {selectedPlace!.name}
                        </Text>
                      </View>
                      {nextStopName && (
                        <ArrowDown size={14} color={colors.tripPlaces} strokeWidth={2} />
                      )}
                      {nextStopName && (
                        <Text style={[styles.contextStop, { color: c.foreground }]} numberOfLines={1}>
                          {nextStopName}
                        </Text>
                      )}

                      {!prevStopName && !nextStopName && (
                        <Text style={[styles.contextHint, { color: c.mutedForeground }]}>
                          First stop in this day
                        </Text>
                      )}
                    </View>

                    {/* Scroll wheel position picker */}
                    {confirmStops.length > 0 && (
                      <View style={styles.wheelContainer}>
                        {/* Selection highlight band */}
                        <View
                          style={[
                            styles.wheelHighlight,
                            { backgroundColor: addOpacity(colors.tripPlaces, 0.10), borderColor: addOpacity(colors.tripPlaces, 0.25) },
                          ]}
                          pointerEvents="none"
                        />
                        {/* Fade gradients */}
                        <View style={[styles.wheelFadeTop, { backgroundColor: c.background }]} pointerEvents="none" />
                        <View style={[styles.wheelFadeBottom, { backgroundColor: c.background }]} pointerEvents="none" />
                        <FlatList
                          ref={wheelRef}
                          data={positionLabels}
                          keyExtractor={(_, i) => `pos-${i}`}
                          showsVerticalScrollIndicator={false}
                          snapToInterval={WHEEL_ITEM_HEIGHT}
                          decelerationRate="fast"
                          onMomentumScrollEnd={(e) => {
                            wheelScrolledByUser.current = true;
                            onWheelScroll(e);
                          }}
                          contentContainerStyle={{
                            paddingTop: WHEEL_ITEM_HEIGHT,
                            paddingBottom: WHEEL_ITEM_HEIGHT,
                          }}
                          getItemLayout={(_, index) => ({
                            length: WHEEL_ITEM_HEIGHT,
                            offset: WHEEL_ITEM_HEIGHT * index,
                            index,
                          })}
                          renderItem={({ item, index }) => {
                            const isSelected = item.index === insertionIndex;
                            return (
                              <View style={styles.wheelItem}>
                                <Text
                                  style={[
                                    styles.wheelItemText,
                                    { color: isSelected ? colors.tripPlaces : c.mutedForeground },
                                    isSelected && styles.wheelItemTextSelected,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {item.label}
                                </Text>
                              </View>
                            );
                          }}
                        />
                      </View>
                    )}
                  </View>
                </ScrollView>

                {/* Confirm Button */}
                <View style={[styles.confirmFooter, { borderTopColor: c.border }]}>
                  <TouchableOpacity
                    style={[
                      styles.confirmButton,
                      { backgroundColor: successState ? '#10B981' : colors.tripPlaces },
                    ]}
                    onPress={handleConfirm}
                    activeOpacity={0.8}
                    disabled={adding || successState}
                  >
                    {successState ? (
                      <Animated.View style={checkAnimStyle}>
                        <Check size={24} color="#FFFFFF" strokeWidth={3} />
                      </Animated.View>
                    ) : adding ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.confirmButtonText}>Add Stop</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              /* ===== SEARCH PHASE ===== */
              <>
                {/* Header */}
                <View style={[styles.header, { borderBottomColor: c.border }]}>
                  <Text style={[styles.headerTitle, { color: c.foreground }]}>Add Location</Text>
                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={handleClose}
                    hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
                  >
                    <X size={24} color={c.foreground} />
                  </TouchableOpacity>
                </View>

                {/* Search Input */}
                <View style={styles.searchContainer}>
                  <View style={[styles.inputContainer, { backgroundColor: c.card, borderColor: c.border }]}>
                    <View style={styles.iconLeft}>
                      <Search size={20} color={c.mutedForeground} />
                    </View>
                    <TextInput
                      value={query}
                      onChangeText={handleChangeText}
                      placeholder="Search for a place"
                      placeholderTextColor={c.mutedForeground}
                      style={[styles.input, { color: c.foreground }]}
                      autoCapitalize="words"
                      autoCorrect={false}
                      autoFocus
                    />
                    {loading && (
                      <View style={styles.loadingIndicator}>
                        <ActivityIndicator size="small" color={c.mutedForeground} />
                      </View>
                    )}
                  </View>
                </View>

                {/* Results */}
                {query.trim() === '' ? (
                  <View style={styles.emptyState}>
                    <MapPin size={48} color={c.mutedForeground} strokeWidth={1.5} />
                    <Text style={[styles.emptyStateText, { color: c.mutedForeground }]}>
                      Start typing to search for locations
                    </Text>
                  </View>
                ) : suggestions.length === 0 && !loading ? (
                  <View style={styles.emptyState}>
                    <Text style={[styles.emptyStateText, { color: c.mutedForeground }]}>
                      No results found
                    </Text>
                    <Text style={[styles.emptyStateSubtext, { color: c.mutedForeground }]}>
                      Try a different search term
                    </Text>
                  </View>
                ) : (
                  <FlatList
                    data={suggestions}
                    keyExtractor={(item) => item.placeId}
                    keyboardDismissMode="on-drag"
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={[styles.suggestionItem, { borderBottomColor: c.border }]}
                        onPress={() => handleSelectSuggestion(item)}
                        activeOpacity={0.7}
                        disabled={adding || fetchingDetails}
                      >
                        <MapPin size={20} color={c.primary} style={styles.suggestionIcon} />
                        <Text style={[styles.suggestionText, { color: c.foreground }]} numberOfLines={2}>
                          {item.description}
                        </Text>
                      </TouchableOpacity>
                    )}
                    contentContainerStyle={styles.listContent}
                  />
                )}

                {/* Loading overlay */}
                {(adding || fetchingDetails) && (
                  <View style={[styles.loadingOverlay, { backgroundColor: addOpacity(c.background, 0.8) }]}>
                    <ActivityIndicator size="large" color={c.primary} />
                    <Text style={[styles.loadingText, { color: c.foreground }]}>
                      {fetchingDetails ? 'Fetching details...' : 'Adding location...'}
                    </Text>
                  </View>
                )}
              </>
            )}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    height: SHEET_HEIGHT,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    overflow: 'hidden',
    ...shadows.lg,
  },
  sheetInner: {
    flex: 1,
  },
  handleContainer: {
    alignItems: 'center',
    paddingTop: spacing[2],
    paddingBottom: spacing[1],
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: typography.fontFamily.semiBold,
  },
  closeButton: {
    position: 'absolute',
    right: spacing[6],
    padding: spacing[1],
  },
  backButton: {
    position: 'absolute',
    left: spacing[6],
    padding: spacing[1],
  },
  backText: {
    fontSize: 16,
    fontFamily: typography.fontFamily.medium,
  },
  searchContainer: {
    padding: spacing[4],
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: spacing[4],
    borderRadius: borderRadius['2xl'],
    borderWidth: 1,
  },
  iconLeft: {
    marginRight: spacing[2],
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  loadingIndicator: {
    marginLeft: spacing[2],
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[8],
  },
  emptyStateText: {
    fontSize: 16,
    fontFamily: typography.fontFamily.semiBold,
    marginTop: spacing[4],
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    marginTop: spacing[1],
    textAlign: 'center',
  },
  listContent: {
    paddingBottom: spacing[8],
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  suggestionIcon: {
    marginRight: spacing[4],
  },
  suggestionText: {
    flex: 1,
    fontSize: 16,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: spacing[4],
    fontSize: 16,
    fontFamily: typography.fontFamily.semiBold,
  },
  // Confirm phase styles
  confirmContent: {
    flex: 1,
  },
  confirmContentInner: {
    paddingTop: spacing[4],
  },
  placeInfoSection: {
    paddingHorizontal: spacing[5],
    marginBottom: spacing[4],
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  placeTextCol: {
    flex: 1,
    minWidth: 0,
  },
  placeName: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 18,
  },
  placeSubtitle: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 14,
    marginTop: 2,
  },
  positionSection: {
    marginHorizontal: spacing[5],
    borderRadius: borderRadius.xl,
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[4],
  },
  dayBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.tripPlaces,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
    marginBottom: spacing[2],
  },
  dayBadgeText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 11,
  },
  positionLabel: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 13,
    marginBottom: spacing[3],
  },
  contextFlow: {
    alignItems: 'center',
    gap: spacing[1],
  },
  contextStop: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 13,
  },
  contextHighlight: {
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  contextNew: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
    color: colors.tripPlaces,
  },
  contextHint: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 13,
    fontStyle: 'italic',
  },
  // Wheel picker
  wheelContainer: {
    height: WHEEL_HEIGHT,
    marginTop: spacing[4],
    overflow: 'hidden',
    position: 'relative',
  },
  wheelHighlight: {
    position: 'absolute',
    top: WHEEL_ITEM_HEIGHT,
    left: 0,
    right: 0,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    zIndex: 1,
  },
  wheelFadeTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: WHEEL_ITEM_HEIGHT * 0.6,
    opacity: 0.7,
    zIndex: 2,
  },
  wheelFadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: WHEEL_ITEM_HEIGHT * 0.6,
    opacity: 0.7,
    zIndex: 2,
  },
  wheelItem: {
    height: WHEEL_ITEM_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
  },
  wheelItemText: {
    fontSize: 15,
    fontFamily: typography.fontFamily.regular,
  },
  wheelItemTextSelected: {
    fontFamily: typography.fontFamily.semiBold,
  },
  confirmFooter: {
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
    borderTopWidth: 1,
  },
  confirmButton: {
    height: 48,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 16,
  },
});
