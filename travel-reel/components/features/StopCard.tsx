import React from 'react';
import { View, Text, StyleSheet, useColorScheme, TouchableOpacity } from 'react-native';
import { Navigation, CheckCircle2, Circle } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows, gradients } from '@/constants';
import { CategoryBadge, Category } from './CategoryBadge';
import { ItineraryStop } from '../../types/api.types';

interface StopCardProps {
  stop: ItineraryStop;
  isLast: boolean;
  checked?: boolean;
  onToggle?: (stopId: string) => void;
  showDistance?: boolean;
}

const isValidCategory = (category: string): category is Category => {
  return ['cultura', 'gastronomia', 'naturaleza', 'iconico', 'compras'].includes(category);
};

const CATEGORY_LABELS: Record<Category, string> = {
  cultura: 'Culture',
  gastronomia: 'Food',
  naturaleza: 'Nature',
  iconico: 'Iconic',
  compras: 'Shopping',
};

export const StopCard: React.FC<StopCardProps> = ({
  stop,
  isLast,
  checked,
  onToggle,
  showDistance = false
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isUnchecked = onToggle !== undefined && checked === false;

  const categoryType: Category =
    stop.location.category && isValidCategory(stop.location.category)
      ? stop.location.category
      : 'iconico';

  return (
    <View style={[styles.wrapper, isUnchecked && styles.unchecked]}>
      {onToggle && (
        <TouchableOpacity
          style={styles.checkboxColumn}
          onPress={() => onToggle(stop.id)}
          activeOpacity={0.6}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {checked ? (
            <CheckCircle2 size={22} color="#10B981" strokeWidth={2} />
          ) : (
            <Circle size={22} color={c.mutedForeground} strokeWidth={2} />
          )}
        </TouchableOpacity>
      )}

      <View style={styles.timelineColumn}>
        {/* Number badge */}
        <LinearGradient
          colors={gradients.sunset.colors as [string, string, ...string[]]}
          start={gradients.sunset.start}
          end={gradients.sunset.end}
          locations={gradients.sunset.locations as [number, number, ...number[]]}
          style={styles.numberBadge}
        >
          <Text style={styles.numberText}>{stop.orderIndex + 1}</Text>
        </LinearGradient>
        {/* Connector line */}
        {!isLast && <View style={[styles.connectorLine, { backgroundColor: c.border }]} />}
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: c.card },
          systemColorScheme === 'light' ? shadows.sm : undefined,
        ]}
      >
        <View style={styles.cardContent}>
          <Text style={[styles.name, { color: c.foreground }]} numberOfLines={1}>
            {stop.location.name}
          </Text>

          <View style={styles.metaRow}>
            <CategoryBadge category={categoryType} size="sm" />
            <Text style={[styles.categoryText, { color: c.mutedForeground }]}>
              {CATEGORY_LABELS[categoryType]}
            </Text>
          </View>

          {stop.userNotes && (
            <Text style={[styles.tipText, { color: c.mutedForeground }]} numberOfLines={2}>
              {`"${stop.userNotes}"`}
            </Text>
          )}
        </View>
      </View>

      {/* Distance indicator */}
      {showDistance && !isLast && stop.distanceToNextKm !== null && (
        <View style={styles.distanceContainer}>
          <Navigation size={12} color={c.mutedForeground} strokeWidth={2} />
          <Text style={[styles.distanceText, { color: c.mutedForeground }]}>
            {formatDistance(stop.distanceToNextKm)}
          </Text>
        </View>
      )}
    </View>
  );
};

function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    paddingHorizontal: spacing[4],
    minHeight: 72,
  },
  unchecked: {
    opacity: 0.5,
  },
  checkboxColumn: {
    justifyContent: 'flex-start',
    paddingTop: 3,
    marginRight: spacing[2],
  },
  timelineColumn: {
    width: 40,
    alignItems: 'center',
  },
  numberBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  numberText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: typography.fontFamily.bold,
  },
  connectorLine: {
    width: 2,
    flex: 1,
    marginTop: 2,
    marginBottom: 2,
  },
  card: {
    flex: 1,
    borderRadius: borderRadius.lg,
    padding: spacing[3],
    marginLeft: spacing[3],
    marginBottom: spacing[2],
  },
  cardContent: {
    gap: spacing[1],
  },
  name: {
    fontSize: 16,
    fontFamily: typography.fontFamily.semiBold,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  categoryText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.medium,
  },
  tipText: {
    fontSize: 13,
    fontFamily: typography.fontFamily.regular,
    fontStyle: 'italic',
    marginTop: spacing[1],
  },
  distanceContainer: {
    position: 'absolute',
    right: spacing[4],
    bottom: spacing[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanceText: {
    fontSize: 12,
    fontFamily: typography.fontFamily.medium,
  },
});
