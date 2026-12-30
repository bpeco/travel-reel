import React, { useState, useRef, useEffect, useCallback } from 'react';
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
  Dimensions,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { X, MapPin, Search, Check, ChevronUp, ChevronDown } from 'lucide-react-native';
import { colors, typography, spacing, borderRadius, shadows, addOpacity } from '@/constants';
import { CategoryBadge, Category } from './CategoryBadge';
import { isValidCategory } from '../../utils/categories';
import { fetchPlaceDetails, PlaceDetails } from '../../utils/place-details';
import { findOptimalInsertionIndex } from '../../utils/routing';
import { ItineraryStop } from '../../types/api.types';
import { googlePlacesHeaders } from '../../utils/google-headers';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.75;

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
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<TextInput>(null);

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

  // Checkmark scale animation
  const checkScale = useSharedValue(0);

  const checkAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  // Arrow handlers for position picker
  const canMoveUp = insertionIndex > 0;
  const canMoveDown = insertionIndex < confirmStops.length;

  const handleMoveUp = useCallback(() => {
    if (insertionIndex > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setInsertionIndex((i) => i - 1);
    }
  }, [insertionIndex]);

  const handleMoveDown = useCallback(() => {
    if (insertionIndex < confirmStops.length) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setInsertionIndex((i) => i + 1);
    }
  }, [insertionIndex, confirmStops.length]);

  // Get the stop at a given offset from the insertion point
  const getWheelStop = useCallback(
    (offset: number): ItineraryStop | null => {
      if (offset < 0) {
        const idx = insertionIndex + offset;
        return idx >= 0 ? confirmStops[idx] : null;
      }
      const idx = insertionIndex + offset - 1;
      return idx < confirmStops.length ? confirmStops[idx] : null;
    },
    [insertionIndex, confirmStops],
  );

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
          ...googlePlacesHeaders(apiKey),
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
    Keyboard.dismiss();
    setAdding(true);
    try {
      await onConfirmAdd({
        placeDetails: selectedPlace,
        dayId: confirmDayId,
        dayNumber: confirmDayNumber,
        insertionIndex,
      });

      // Show success: checkmark + sound + haptic
      setAdding(false);
      setSuccessState(true);
      checkScale.value = withSpring(1, { damping: 10, stiffness: 200 });
      successSound.seekTo(0);
      successSound.play();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Wait so user sees the checkmark, THEN close
      setTimeout(() => {
        resetState();
        onClose();
      }, 1800);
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
    Keyboard.dismiss();
    resetState();
    onClose();
  };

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
      animationType="slide"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable style={styles.overlayTouchArea} onPress={handleClose} />
        <View style={[styles.sheet, { backgroundColor: c.background }]}>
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

              <View style={styles.confirmContent}>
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

                {/* Position Section with Scroll Wheel */}
                <View style={[styles.positionSection, { backgroundColor: addOpacity(colors.tripPlaces, 0.06) }]}>
                  {isMultiDay && (
                    <View style={styles.dayBadge}>
                      <Text style={styles.dayBadgeText}>Day {confirmDayNumber}</Text>
                    </View>
                  )}

                  <Text style={[styles.positionLabel, { color: c.foreground }]}>
                    Where should this stop go?
                  </Text>
                  <Text style={[styles.positionHint, { color: c.mutedForeground }]}>
                    We've placed this stop where it fits best in your day.
                  </Text>

                  {confirmStops.length === 0 ? (
                    <View style={styles.wheelCenter}>
                      <View style={[styles.centerSlot, { backgroundColor: addOpacity(colors.tripPlaces, 0.12) }]}>
                        <Text style={styles.centerSlotText} numberOfLines={1}>
                          {selectedPlace!.name}
                        </Text>
                      </View>
                      <Text style={[styles.wheelHint, { color: c.mutedForeground }]}>
                        First stop in this day
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.wheelContainer}>
                      {/* Up arrow */}
                      <TouchableOpacity
                        onPress={handleMoveUp}
                        disabled={!canMoveUp}
                        style={[styles.arrowButton, !canMoveUp && styles.arrowDisabled]}
                        hitSlop={{ top: 8, bottom: 4, left: 20, right: 20 }}
                      >
                        <ChevronUp size={22} color={canMoveUp ? colors.tripPlaces : c.muted} />
                      </TouchableOpacity>

                      {/* Slot -2 (far before) */}
                      <View style={styles.slotFar}>
                        {getWheelStop(-2) ? (
                          <Text style={[styles.slotText, styles.slotTextFar, { color: c.mutedForeground }]} numberOfLines={1}>
                            {getWheelStop(-2)!.location.name}
                          </Text>
                        ) : (
                          <View style={styles.slotPlaceholder} />
                        )}
                      </View>

                      {/* Slot -1 (near before) */}
                      <View style={styles.slotNear}>
                        {getWheelStop(-1) ? (
                          <Text style={[styles.slotText, styles.slotTextNear, { color: c.foreground }]} numberOfLines={1}>
                            {getWheelStop(-1)!.location.name}
                          </Text>
                        ) : (
                          <View style={styles.slotPlaceholder} />
                        )}
                      </View>

                      {/* Dotted line */}
                      <View style={[styles.dottedLine, { borderColor: addOpacity(colors.tripPlaces, 0.4) }]} />

                      {/* Center: New Place */}
                      <View style={[styles.centerSlot, { backgroundColor: addOpacity(colors.tripPlaces, 0.12) }]}>
                        <Text style={styles.centerSlotText} numberOfLines={1}>
                          {selectedPlace!.name}
                        </Text>
                      </View>

                      {/* Dotted line */}
                      <View style={[styles.dottedLine, { borderColor: addOpacity(colors.tripPlaces, 0.4) }]} />

                      {/* Slot +1 (near after) */}
                      <View style={styles.slotNear}>
                        {getWheelStop(1) ? (
                          <Text style={[styles.slotText, styles.slotTextNear, { color: c.foreground }]} numberOfLines={1}>
                            {getWheelStop(1)!.location.name}
                          </Text>
                        ) : (
                          <View style={styles.slotPlaceholder} />
                        )}
                      </View>

                      {/* Slot +2 (far after) */}
                      <View style={styles.slotFar}>
                        {getWheelStop(2) ? (
                          <Text style={[styles.slotText, styles.slotTextFar, { color: c.mutedForeground }]} numberOfLines={1}>
                            {getWheelStop(2)!.location.name}
                          </Text>
                        ) : (
                          <View style={styles.slotPlaceholder} />
                        )}
                      </View>

                      {/* Down arrow */}
                      <TouchableOpacity
                        onPress={handleMoveDown}
                        disabled={!canMoveDown}
                        style={[styles.arrowButton, !canMoveDown && styles.arrowDisabled]}
                        hitSlop={{ top: 4, bottom: 8, left: 20, right: 20 }}
                      >
                        <ChevronDown size={22} color={canMoveDown ? colors.tripPlaces : c.muted} />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>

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
            /* ===== SEARCH PHASE (Pressable wraps for keyboard dismiss) ===== */
            <Pressable style={styles.searchPhaseWrapper} onPress={Keyboard.dismiss}>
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
                    ref={inputRef}
                    value={query}
                    onChangeText={handleChangeText}
                    placeholder="Search for a place"
                    placeholderTextColor={c.mutedForeground}
                    style={[styles.input, { color: c.foreground }]}
                    autoCapitalize="words"
                    autoCorrect={false}
                    autoFocus={!successState}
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
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  overlayTouchArea: {
    flex: 1,
  },
  sheet: {
    height: SHEET_HEIGHT,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    overflow: 'hidden',
    ...shadows.lg,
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
  searchPhaseWrapper: {
    flex: 1,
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
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
    marginBottom: spacing[1],
  },
  positionHint: {
    fontStyle: 'italic',
    fontSize: 12,
    marginBottom: spacing[3],
  },
  // Position picker
  wheelCenter: {
    alignItems: 'center',
    paddingVertical: spacing[3],
  },
  wheelContainer: {
    alignItems: 'center',
    paddingVertical: spacing[1],
  },
  arrowButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: addOpacity(colors.tripPlaces, 0.1),
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowDisabled: {
    opacity: 0.3,
  },
  slotFar: {
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    opacity: 0.35,
    transform: [{ scale: 0.8 }],
  },
  slotNear: {
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    opacity: 0.7,
    transform: [{ scale: 0.92 }],
  },
  slotPlaceholder: {
    height: '100%',
  },
  slotText: {
    fontFamily: typography.fontFamily.medium,
    textAlign: 'center',
  },
  slotTextFar: {
    fontSize: 12,
  },
  slotTextNear: {
    fontSize: 14,
  },
  dottedLine: {
    width: '55%',
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
    marginVertical: spacing[1],
  },
  centerSlot: {
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    alignSelf: 'center',
  },
  centerSlotText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 15,
    color: colors.tripPlaces,
    textAlign: 'center',
  },
  wheelHint: {
    fontSize: 11,
    fontFamily: typography.fontFamily.regular,
    marginTop: spacing[3],
    textAlign: 'center',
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
