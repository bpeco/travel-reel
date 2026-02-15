import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  useColorScheme,
  Linking,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Star, X, Plus, Minus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { TripPlace } from '../../types/api.types';
import { CategoryBadge, Category } from './CategoryBadge';
import { colors, gradients, shadows, spacing, borderRadius, typography } from '@/constants';

interface PlaceCardProps {
  place: TripPlace;
  onPress: (place: TripPlace) => void;
  onDelete?: (placeId: string) => void;
}

export function PlaceCard({ place, onPress, onDelete }: PlaceCardProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isDark = systemColorScheme === 'dark';

  const [tipExpanded, setTipExpanded] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  // Shimmer pulse animation
  const shimmerOpacity = useSharedValue(0.3);

  useEffect(() => {
    if (!imageLoaded && place.location.photoUrl) {
      shimmerOpacity.value = withRepeat(
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    }
  }, [imageLoaded, place.location.photoUrl]);

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: shimmerOpacity.value,
  }));

  // At ~fontSize 12 in a half-width card, 2 lines hold roughly 50-60 chars
  const isTipClamped = !!place.creatorTip && place.creatorTip.length > 55;

  // Animate tip container maxHeight: 32px = 2 lines (lineHeight 16)
  const COLLAPSED_HEIGHT = 32;
  const EXPANDED_HEIGHT = 300;
  const tipHeight = useSharedValue(COLLAPSED_HEIGHT);
  const tipAnimStyle = useAnimatedStyle(() => ({
    maxHeight: tipHeight.value,
    overflow: 'hidden' as const,
  }));

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { name } = place.location;
    const { placeId } = place.location;
    const url = placeId
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${placeId}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
    Linking.openURL(url);
    onPress(place);
  };

  const handleDelete = () => {
    if (!onDelete) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onDelete(place.id);
  };

  const toggleTipExpand = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = !tipExpanded;
    tipHeight.value = withTiming(next ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT, {
      duration: 400,
      easing: Easing.inOut(Easing.ease),
    });
    setTipExpanded(next);
  };

  const renderPriceLevel = () => {
    if (!place.location.priceLevel) return null;
    return (
      <Text style={[styles.priceLevelText, { color: c.mutedForeground }]}>
        {'$'.repeat(place.location.priceLevel)}
      </Text>
    );
  };

  const locationText = [place.location.city, place.location.country]
    .filter(Boolean)
    .join(', ');

  return (
    <TouchableOpacity
      style={[
        styles.card,
        { backgroundColor: c.card },
        isDark ? shadows.cardDark : shadows.card,
      ]}
      onPress={handlePress}
      activeOpacity={0.85}
    >
      {/* Photo or Gradient Placeholder */}
      <View style={styles.photoContainer}>
        {place.location.photoUrl ? (
          <>
            {!imageLoaded && (
              <Animated.View
                style={[
                  styles.shimmerContainer,
                  { backgroundColor: isDark ? '#2a2a2a' : '#e8e8e8' },
                ]}
              >
                <Animated.View
                  style={[
                    styles.shimmerHighlight,
                    { backgroundColor: isDark ? '#3a3a3a' : '#f5f5f5' },
                    shimmerStyle,
                  ]}
                />
              </Animated.View>
            )}
            <Image
              source={{ uri: place.location.photoUrl }}
              style={[styles.photo, !imageLoaded && { opacity: 0 }]}
              resizeMode="cover"
              onLoad={() => setImageLoaded(true)}
            />
          </>
        ) : (
          <LinearGradient
            colors={gradients.ocean.colors as [string, string]}
            start={gradients.ocean.start}
            end={gradients.ocean.end}
            style={styles.photo}
          >
            <View style={styles.placeholderIconContainer}>
              <CategoryBadge category={place.category as Category} size="default" />
            </View>
          </LinearGradient>
        )}

        {/* Delete Button */}
        {onDelete && (
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
            activeOpacity={0.7}
          >
            <X size={14} color={colors.white} strokeWidth={2.5} />
          </TouchableOpacity>
        )}
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text
          style={[styles.name, { color: c.foreground }]}
          numberOfLines={1}
        >
          {place.location.name}
        </Text>

        <View style={styles.metaRow}>
          <CategoryBadge category={place.category as Category} size="sm" />
          {locationText && (
            <Text
              style={[styles.locationText, { color: c.mutedForeground }]}
              numberOfLines={1}
            >
              {locationText}
            </Text>
          )}
        </View>

        {(place.location.rating || place.location.priceLevel) && (
          <View style={styles.ratingRow}>
            {place.location.rating && (
              <View style={styles.ratingContainer}>
                <Star size={12} color={c.accent} fill={c.accent} />
                <Text style={[styles.ratingText, { color: c.foreground }]}>
                  {place.location.rating.toFixed(1)}
                </Text>
              </View>
            )}
            {renderPriceLevel()}
          </View>
        )}

        {place.creatorTip && (
          <Animated.View style={tipAnimStyle}>
            <Text
              style={[styles.tipText, { color: c.mutedForeground }]}
            >
              {place.creatorTip}
            </Text>
            {isTipClamped && (
              <TouchableOpacity
                onPress={toggleTipExpand}
                style={[
                  styles.expandButton,
                  { backgroundColor: isDark ? 'rgba(60,60,60,0.7)' : 'rgba(220,220,220,0.7)' },
                  !tipExpanded && styles.expandButtonCollapsed,
                ]}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                {tipExpanded ? (
                  <Minus size={10} color={c.mutedForeground} strokeWidth={2.5} />
                ) : (
                  <Plus size={10} color={c.mutedForeground} strokeWidth={2.5} />
                )}
              </TouchableOpacity>
            )}
          </Animated.View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const PHOTO_HEIGHT = 120;

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    marginBottom: spacing[3],
  },
  photoContainer: {
    height: PHOTO_HEIGHT,
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  shimmerContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  shimmerHighlight: {
    width: '100%',
    height: '100%',
    borderRadius: borderRadius.lg,
  },
  placeholderIconContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButton: {
    position: 'absolute',
    top: spacing[2],
    right: spacing[2],
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: spacing[3],
  },
  name: {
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
  priceLevelText: {
    ...typography.textStyles.bodySmall,
    fontSize: 12,
    fontFamily: typography.fontFamily.semiBold,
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
});
