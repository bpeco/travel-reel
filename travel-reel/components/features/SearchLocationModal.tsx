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
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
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

  // Position picker labels
  const positionLabels = useMemo(() => {
    if (confirmStops.length === 0) return [{ label: 'First stop', index: 0 }];
    const items: { label: string; index: number }[] = [];
    items.push({ label: `Before ${confirmStops[0]?.location.name ?? 'first stop'}`, index: 0 });
    for (let i = 0; i < confirmStops.length; i++) {
      const stopName = confirmStops[i]?.location.name ?? `Stop ${i + 1}`;
      items.push({ label: `After ${stopName}`, index: i + 1 });
    }
    return items;
  }, [confirmStops]);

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

  // Get prev/next stop names for insertion context
  const prevStopName = insertionIndex > 0 ? confirmStops[insertionIndex - 1]?.location.name : null;
  const nextStopName = insertionIndex < confirmStops.length ? confirmStops[insertionIndex]?.location.name : null;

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
        <Pressable
          style={[styles.sheet, { backgroundColor: c.background }]}
          onPress={Keyboard.dismiss}
        >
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

                  {/* Position picker: tappable list of positions */}
                  {confirmStops.length > 0 && (
                    <View style={styles.positionPicker}>
                      {positionLabels.map((item) => {
                        const isSelected = item.index === insertionIndex;
                        return (
                          <TouchableOpacity
                            key={`pos-${item.index}`}
                            style={[
                              styles.positionItem,
                              { borderColor: isSelected ? colors.tripPlaces : c.border },
                              isSelected && { backgroundColor: addOpacity(colors.tripPlaces, 0.08) },
                            ]}
                            activeOpacity={0.7}
                            onPress={() => setInsertionIndex(item.index)}
                          >
                            <View style={[
                              styles.positionRadio,
                              { borderColor: isSelected ? colors.tripPlaces : c.mutedForeground },
                            ]}>
                              {isSelected && (
                                <View style={[styles.positionRadioInner, { backgroundColor: colors.tripPlaces }]} />
                              )}
                            </View>
                            <Text
                              style={[
                                styles.positionItemText,
                                { color: isSelected ? colors.tripPlaces : c.foreground },
                                isSelected && styles.positionItemTextSelected,
                              ]}
                              numberOfLines={1}
                            >
                              {item.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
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
            </>
          )}
        </Pressable>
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
    paddingBottom: spacing[4],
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
  // Position picker (radio-style list)
  positionPicker: {
    marginTop: spacing[4],
    gap: spacing[2],
  },
  positionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[3],
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
    gap: spacing[3],
  },
  positionRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  positionItemText: {
    flex: 1,
    fontSize: 14,
    fontFamily: typography.fontFamily.regular,
  },
  positionItemTextSelected: {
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
