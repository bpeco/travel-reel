import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  useColorScheme,
  ActivityIndicator,
  Alert,
  LayoutChangeEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, Circle, Star, X, Plus, Minus } from 'lucide-react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { CategoryBadge, Category } from '../components/features/CategoryBadge';
import { Button } from '../components/common/Button';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { ExtractedPlace } from '../types/api.types';
import { getPendingPlaces, clearPendingPlaces } from '../utils/pending-places';
import { isValidCategory } from '../utils/categories';
import { colors, gradients, shadows, spacing, borderRadius, typography, textStyles } from '@/constants';

interface SelectablPlace extends ExtractedPlace {
  selected: boolean;
  alreadySaved: boolean;
}

const COLLAPSED_TIP_HEIGHT = 32;
const ANIM_CONFIG = { duration: 350, easing: Easing.bezier(0.4, 0, 0.2, 1) };

function ExpandableTip({ tip, isDark, mutedForeground }: {
  tip: string;
  isDark: boolean;
  mutedForeground: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [fullHeight, setFullHeight] = useState(0);
  const tipHeight = useSharedValue(COLLAPSED_TIP_HEIGHT);
  const animStyle = useAnimatedStyle(() => ({
    height: tipHeight.value,
    overflow: 'hidden' as const,
  }));

  const isClamped = fullHeight > COLLAPSED_TIP_HEIGHT;

  const handleMeasure = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > COLLAPSED_TIP_HEIGHT && fullHeight === 0) {
      setFullHeight(h);
    }
  }, [fullHeight]);

  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = !expanded;
    tipHeight.value = withTiming(next ? fullHeight : COLLAPSED_TIP_HEIGHT, ANIM_CONFIG);
    setExpanded(next);
  };

  return (
    <View>
      {/* Hidden measurement text */}
      <Text
        style={[styles.tipText, styles.measureText]}
        onLayout={handleMeasure}
      >
        {tip}
      </Text>
      {/* Animated visible text */}
      <Animated.View style={animStyle}>
        <Text style={[styles.tipText, { color: mutedForeground }]}>
          {tip}
        </Text>
      </Animated.View>
      {isClamped && (
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            toggle();
          }}
          style={[
            styles.expandButton,
            { backgroundColor: isDark ? 'rgba(60,60,60,0.7)' : 'rgba(220,220,220,0.7)' },
            !expanded && styles.expandButtonCollapsed,
          ]}
          hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
        >
          {expanded ? (
            <Minus size={10} color={mutedForeground} strokeWidth={2.5} />
          ) : (
            <Plus size={10} color={mutedForeground} strokeWidth={2.5} />
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function SavePlacesScreen() {
  const { tripId, tripName } = useLocalSearchParams<{ tripId: string; tripName?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isDark = systemColorScheme === 'dark';

  const [places, setPlaces] = useState<SelectablPlace[]>([]);
  const [reelId, setReelId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedLocationIds, setSavedLocationIds] = useState<Set<string>>(new Set());
  const [loadingSaved, setLoadingSaved] = useState(true);

  useEffect(() => {
    if (!user || !tripId) {
      setLoadingSaved(false);
      return;
    }
    api.getTripPlaces(tripId).then((response) => {
      if (!response.error && response.data) {
        // The API sends snake_case rows, unlike the TripPlace type
        const rows = response.data.places as unknown as Record<string, unknown>[];
        const ids = new Set(rows.map((p) => (p.location_id ?? p.locationId) as string));
        setSavedLocationIds(ids);
      }
      setLoadingSaved(false);
    });
  }, [tripId, user]);

  useEffect(() => {
    if (loadingSaved) return;
    const pending = getPendingPlaces();
    if (!pending) {
      router.back();
      return;
    }
    setReelId(pending.reelId);
    setPlaces(
      pending.places.map((p) => {
        const locId = p.resolvedLocation?.locationId;
        const alreadySaved = !!locId && savedLocationIds.has(locId);
        return {
          ...p,
          selected: alreadySaved ? false : !!p.resolvedLocation,
          alreadySaved,
        };
      })
    );
  }, [loadingSaved]);

  const togglePlace = useCallback((index: number) => {
    const item = places[index];
    if (!item || item.alreadySaved) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPlaces((prev) =>
      prev.map((p, i) => (i === index ? { ...p, selected: !p.selected } : p))
    );
  }, [places]);

  const selectedCount = places.filter((p) => p.selected && p.resolvedLocation).length;
  const alreadySavedCount = places.filter((p) => p.alreadySaved).length;

  const handleSave = useCallback(async () => {
    if (!user || !tripId || !reelId) return;

    const toSave = places.filter((p) => p.selected && p.resolvedLocation);
    if (toSave.length === 0) {
      Alert.alert('No places selected', 'Select at least one place to save.');
      return;
    }

    setSaving(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const response = await api.saveTripPlaces(tripId, {
      reelId,
      places: toSave.map((p) => ({
        locationId: p.resolvedLocation!.locationId!,
        category: p.category,
        creatorTip: p.creatorTip,
      })),
    });

    setSaving(false);

    if (response.error) {
      Alert.alert('Error', response.error);
      return;
    }

    clearPendingPlaces();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace({
      pathname: '/trip/[id]',
      params: { id: tripId },
    });
  }, [user, tripId, reelId, places, router]);

  const handleBack = () => {
    clearPendingPlaces();
    router.replace({
      pathname: '/trip/[id]',
      params: { id: tripId },
    });
  };

  const renderItem = ({ item, index }: { item: SelectablPlace; index: number }) => {
    const resolved = item.resolvedLocation;
    const name = resolved?.name || item.rawText;
    const locationText = [resolved?.city, resolved?.country].filter(Boolean).join(', ');
    const category: Category = isValidCategory(item.category) ? item.category : 'activities';
    const dimmed = !item.selected;


    return (
      <TouchableOpacity
        style={[
          styles.card,
          { backgroundColor: c.card, opacity: item.alreadySaved ? 0.7 : dimmed ? 0.5 : 1 },
          isDark ? shadows.cardDark : shadows.card,
        ]}
        onPress={() => togglePlace(index)}
        activeOpacity={item.alreadySaved ? 1 : 0.85}
        disabled={item.alreadySaved}
      >
        {/* Photo */}
        <View style={styles.photoContainer}>
          {resolved?.photoUrl ? (
            <Image
              source={{ uri: resolved.photoUrl }}
              style={styles.photo}
              resizeMode="cover"
            />
          ) : (
            <LinearGradient
              colors={gradients.ocean.colors as [string, string]}
              start={gradients.ocean.start}
              end={gradients.ocean.end}
              style={styles.photo}
            >
              <View style={styles.placeholderIcon}>
                <CategoryBadge category={category} />
              </View>
            </LinearGradient>
          )}

          {/* Already-saved overlay + ribbon */}
          {item.alreadySaved && (
            <>
              <View style={styles.savedOverlay} />
              <View style={styles.ribbonClip}>
                <View style={styles.ribbonBar}>
                  <Text style={styles.ribbonText}>ALREADY SAVED</Text>
                </View>
              </View>
            </>
          )}

          {/* Selection indicator */}
          {!item.alreadySaved && (
            <View style={styles.selectIndicator}>
              {item.selected ? (
                <View style={styles.selectedCircle}>
                  <Check size={14} color={colors.white} strokeWidth={3} />
                </View>
              ) : (
                <Circle size={22} color={colors.white} strokeWidth={2} />
              )}
            </View>
          )}
        </View>

        {/* Content */}
        <View style={styles.cardContent}>
          <Text style={[styles.cardName, { color: c.foreground }]} numberOfLines={1}>
            {name}
          </Text>

          <View style={styles.metaRow}>
            <CategoryBadge category={category} size="sm" />
            {locationText ? (
              <Text style={[styles.locationText, { color: c.mutedForeground }]} numberOfLines={1}>
                {locationText}
              </Text>
            ) : null}
          </View>

          {(resolved?.rating || resolved?.priceLevel) && (
            <View style={styles.ratingRow}>
              {resolved?.rating ? (
                <View style={styles.ratingContainer}>
                  <Star size={12} color={c.accent} fill={c.accent} />
                  <Text style={[styles.ratingText, { color: c.foreground }]}>
                    {resolved.rating.toFixed(1)}
                  </Text>
                </View>
              ) : null}
              {resolved?.priceLevel ? (
                <Text style={[styles.priceText, { color: c.mutedForeground }]}>
                  {'$'.repeat(resolved.priceLevel)}
                </Text>
              ) : null}
            </View>
          )}

          {item.creatorTip ? (
            <ExpandableTip
              tip={item.creatorTip}
              isDark={isDark}
              mutedForeground={c.mutedForeground}
            />
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.container, { backgroundColor: c.background }]}>
        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top + spacing[2] }]}>
          <TouchableOpacity
            onPress={handleBack}
            style={[styles.backCircle, { backgroundColor: c.muted }]}
            activeOpacity={0.7}
          >
            <ArrowLeft size={20} color={c.foreground} strokeWidth={2} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: c.foreground }]}>Save Places</Text>
            <Text style={[styles.headerSubtitle, { color: c.mutedForeground }]}>
              {tripName || 'Trip'}
            </Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>

        {/* Subtitle */}
        <Text style={[styles.subtitle, { color: c.mutedForeground }]}>
          {alreadySavedCount > 0
            ? `${places.length} places found. ${alreadySavedCount} already saved.`
            : `${places.length} places found. Deselect any you don't want to save.`}
        </Text>

        {/* Grid */}
        {loadingSaved && places.length === 0 ? (
          <ActivityIndicator
            style={styles.loadingIndicator}
            size="large"
            color={c.accent}
          />
        ) : (
          <FlatList
            data={places}
            keyExtractor={(_, i) => String(i)}
            renderItem={renderItem}
            numColumns={2}
            columnWrapperStyle={styles.columnWrapper}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Bottom Bar */}
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: c.background, paddingBottom: insets.bottom + spacing[2] },
          ]}
        >
          <Button
            variant="sunset"
            size="lg"
            fullWidth
            onPress={handleSave}
            disabled={selectedCount === 0 || saving}
          >
            {saving ? 'Saving...' : `Save ${selectedCount} place${selectedCount !== 1 ? 's' : ''}`}
          </Button>
        </View>
      </View>
    </>
  );
}

const PHOTO_HEIGHT = 120;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[2],
  },
  backCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    ...typography.textStyles.h4,
  },
  headerSubtitle: {
    ...typography.textStyles.bodySmall,
  },
  headerSpacer: {
    width: 40,
  },
  subtitle: {
    ...typography.textStyles.bodySmall,
    textAlign: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[2],
  },
  gridContent: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[24],
  },
  columnWrapper: {
    justifyContent: 'space-between',
    gap: spacing[3],
  },
  card: {
    flex: 1,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    marginBottom: spacing[3],
    maxWidth: '48.5%',
  },
  photoContainer: {
    height: PHOTO_HEIGHT,
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  placeholderIcon: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectIndicator: {
    position: 'absolute',
    top: spacing[2],
    right: spacing[2],
  },
  selectedCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardContent: {
    padding: spacing[3],
  },
  cardName: {
    ...typography.textStyles.body,
    fontFamily: typography.fontFamily.bold,
    marginBottom: spacing[1],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing[1],
  },
  locationText: {
    ...typography.textStyles.bodySmall,
    fontSize: 12,
    marginLeft: spacing[2],
    flex: 1,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing[1],
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing[2],
  },
  ratingText: {
    ...typography.textStyles.bodySmall,
    fontSize: 12,
    fontFamily: typography.fontFamily.semiBold,
    marginLeft: spacing[1],
  },
  priceText: {
    ...typography.textStyles.bodySmall,
    fontSize: 12,
    fontFamily: typography.fontFamily.semiBold,
  },
  measureText: {
    position: 'absolute' as const,
    opacity: 0,
    left: 0,
    right: 0,
  },
  tipText: {
    ...typography.textStyles.bodySmall,
    fontSize: 12,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  expandButton: {
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: 2,
  },
  expandButtonCollapsed: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    marginTop: 0,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  loadingIndicator: {
    flex: 1,
    alignSelf: 'center',
    marginTop: spacing[12],
  },
  savedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  ribbonClip: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 105,
    height: 105,
    overflow: 'hidden',
    zIndex: 2,
  },
  ribbonBar: {
    position: 'absolute',
    top: 14,
    left: -24,
    width: 130,
    backgroundColor: colors.coral,
    paddingVertical: 3,
    alignItems: 'center',
    paddingRight: 8,
    transform: [{ rotate: '-40deg' }],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
  ribbonText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontFamily: typography.fontFamily.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
});
