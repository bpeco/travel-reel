import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useColorScheme,
  LayoutChangeEvent,
} from 'react-native';
import { CheckCircle2, Circle, ChevronDown } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
  gradients,
} from '@/constants';
import { StopCard } from './StopCard';
import { AddStopButton } from './AddStopButton';
import { PendingStop } from '../../contexts/PendingItineraryContext';
import { ItineraryStop } from '../../types/api.types';

const ANIMATION_DURATION = 200;
const TIMING_CONFIG = { duration: ANIMATION_DURATION, easing: Easing.out(Easing.ease) };

interface CollapsibleDayCardProps {
  dayNumber: number;
  itineraryName: string;
  stops: PendingStop[] | ItineraryStop[];
  initialExpanded: boolean;
  // Checkbox props — optional. When omitted (or showCheckboxes=false), renders view-only.
  showCheckboxes?: boolean;
  isDayChecked?: boolean;
  onToggleDay?: (dayNumber: number) => void;
  checkedStopIds?: Set<string>;
  onToggleStop?: (stopId: string, dayNumber: number) => void;
  // Add Stop button — optional. Renders dashed button at bottom of stop list.
  onAddStop?: () => void;
}

export function CollapsibleDayCard({
  dayNumber,
  itineraryName,
  stops,
  initialExpanded,
  showCheckboxes = false,
  isDayChecked,
  onToggleDay,
  checkedStopIds,
  onToggleStop,
  onAddStop,
}: CollapsibleDayCardProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const [isExpanded, setIsExpanded] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);

  const rotation = useSharedValue(0);
  const height = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (initialExpanded) {
      const expandConfig = { duration: 1000, easing: Easing.out(Easing.ease) };
      const timer = setTimeout(() => {
        setIsExpanded(true);
        rotation.value = withTiming(180, expandConfig);
        height.value = withTiming(1, expandConfig);
        opacity.value = withTiming(1, expandConfig);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, []);

  const totalCount = stops.length;

  // Normalize stops to ItineraryStop[] for rendering
  const stopsAsItinerary: ItineraryStop[] = stops.map((s) => {
    if ('tempId' in s) {
      return {
        id: s.tempId,
        orderIndex: s.orderIndex,
        distanceToNextKm: s.distanceToNextKm,
        userNotes: s.userNotes,
        location: s.location,
      };
    }
    return s;
  });

  const checkedCount = showCheckboxes && checkedStopIds
    ? stopsAsItinerary.filter((s) => checkedStopIds.has(s.id)).length
    : totalCount;

  const onContentLayout = useCallback((event: LayoutChangeEvent) => {
    const measuredHeight = event.nativeEvent.layout.height;
    if (measuredHeight > 0 && measuredHeight !== contentHeight) {
      setContentHeight(measuredHeight);
    }
  }, [contentHeight]);

  const toggleExpanded = useCallback(() => {
    const next = !isExpanded;
    setIsExpanded(next);
    rotation.value = withTiming(next ? 180 : 0, TIMING_CONFIG);
    height.value = withTiming(next ? 1 : 0, TIMING_CONFIG);
    opacity.value = withTiming(next ? 1 : 0, TIMING_CONFIG);
  }, [isExpanded, rotation, height, opacity]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    height: contentHeight > 0 ? height.value * contentHeight : undefined,
    opacity: opacity.value,
    overflow: 'hidden' as const,
  }));

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: c.card,
        },
        systemColorScheme === 'light' && shadows.sm,
        showCheckboxes && !isDayChecked && styles.dimmed,
      ]}
    >
      {/* Header: Day badge + Name + Stop count + (optional) Checkbox */}
      <View style={styles.header}>
        <LinearGradient
          colors={gradients.sunset.colors as [string, string, ...string[]]}
          start={gradients.sunset.start}
          end={gradients.sunset.end}
          locations={gradients.sunset.locations as [number, number, ...number[]]}
          style={styles.dayBadge}
        >
          <Text style={styles.dayBadgeText}>Day {dayNumber}</Text>
        </LinearGradient>

        <View style={styles.nameAndCount}>
          <Text
            style={[
              styles.itineraryName,
              { color: c.foreground },
              typography.textStyles.h5,
            ]}
            numberOfLines={1}
          >
            {itineraryName}
          </Text>
          <Text style={[styles.stopCountText, { color: c.mutedForeground }]}>
            {showCheckboxes
              ? `${checkedCount}/${totalCount} ${totalCount === 1 ? 'stop' : 'stops'}`
              : `${totalCount} ${totalCount === 1 ? 'stop' : 'stops'}`}
          </Text>
        </View>

        {showCheckboxes && onToggleDay && (
          <TouchableOpacity
            onPress={() => onToggleDay(dayNumber)}
            activeOpacity={0.6}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.checkbox}
            testID={`day-${dayNumber}-checkbox`}
          >
            {isDayChecked ? (
              <CheckCircle2 size={24} color="#10B981" strokeWidth={2} />
            ) : (
              <Circle size={24} color={c.mutedForeground} strokeWidth={2} />
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Collapse toggle — pill button */}
      <TouchableOpacity
        onPress={toggleExpanded}
        style={[styles.collapseToggle, { backgroundColor: c.primary + '12' }]}
        activeOpacity={0.7}
        testID={`day-${dayNumber}-collapse`}
      >
        <Text style={[styles.collapseText, { color: c.primary }]}>
          {isExpanded ? 'Hide stops' : `Show ${totalCount} ${totalCount === 1 ? 'stop' : 'stops'}`}
        </Text>
        <Animated.View style={chevronStyle}>
          <ChevronDown size={16} color={c.primary} strokeWidth={2.5} />
        </Animated.View>
      </TouchableOpacity>

      {/* Animated stop list */}
      <Animated.View style={contentHeight > 0 ? contentAnimatedStyle : undefined}>
        <View onLayout={onContentLayout} style={styles.stopsList}>
          {stopsAsItinerary.map((stop, index) => (
            <StopCard
              key={stop.id}
              stop={stop}
              isLast={index === stopsAsItinerary.length - 1 && !onAddStop}
              {...(showCheckboxes && checkedStopIds && onToggleStop
                ? {
                    checked: checkedStopIds.has(stop.id),
                    onToggle: (stopId: string) => onToggleStop(stopId, dayNumber),
                  }
                : {})}
            />
          ))}
          {onAddStop && <AddStopButton onPress={onAddStop} />}
        </View>
      </Animated.View>

      {/* Collapsed hint */}
      {!isExpanded && totalCount > 0 && (
        <View style={[styles.collapsedHint, { borderTopColor: c.border }]}>
          <Text style={[styles.collapsedHintText, { color: c.mutedForeground }]}>
            {showCheckboxes
              ? `${checkedCount} of ${totalCount} ${totalCount === 1 ? 'stop' : 'stops'} selected`
              : `${totalCount} ${totalCount === 1 ? 'stop' : 'stops'}`}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: borderRadius.xl,
    marginHorizontal: spacing[4],
    marginBottom: spacing[4],
    overflow: 'hidden',
    padding: spacing[4],
  },
  dimmed: {
    opacity: 0.5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing[3],
  },
  dayBadge: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: borderRadius.full,
    marginRight: spacing[3],
  },
  dayBadgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: typography.fontFamily.bold,
  },
  nameAndCount: {
    flex: 1,
    marginRight: spacing[2],
  },
  itineraryName: {
    marginBottom: 2,
  },
  stopCountText: {
    ...typography.textStyles.caption,
    fontFamily: typography.fontFamily.medium,
  },
  checkbox: {
    padding: spacing[1],
  },
  collapseToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    borderRadius: borderRadius.full,
    alignSelf: 'center',
    gap: spacing[1],
    marginBottom: spacing[1],
  },
  collapseText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.medium,
  },
  stopsList: {
    marginTop: spacing[2],
  },
  collapsedHint: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing[2],
    marginTop: spacing[1],
    alignItems: 'center',
  },
  collapsedHintText: {
    fontSize: 12,
    fontFamily: typography.fontFamily.regular,
  },
});
