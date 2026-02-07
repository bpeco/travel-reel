import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  useColorScheme,
} from 'react-native';
import { Calendar, Edit2 } from 'lucide-react-native';
import {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
  staggerDelays,
  durations,
} from '@/constants';
import { CategoryBadge, Category } from './CategoryBadge';
import { ItinerarySummary } from '../../types/api.types';

interface ItineraryCardProps {
  itinerary: ItinerarySummary;
  index: number;
  onPress: () => void;
  onEditDate: () => void;
}

const formatPlannedDate = (dateString: string | null): string => {
  if (!dateString) return 'Not scheduled yet';
  const date = new Date(dateString + 'T00:00:00'); // Treat as local
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
};

export function ItineraryCard({
  itinerary,
  index,
  onPress,
  onEditDate,
}: ItineraryCardProps) {
  const systemColorScheme = useColorScheme() || 'light';
  const c = colors[systemColorScheme];
  const animatedValue = useRef(new Animated.Value(0)).current;

  // Stagger animation on mount
  useEffect(() => {
    Animated.timing(animatedValue, {
      toValue: 1,
      duration: durations.normal,
      delay: index * staggerDelays.normal,
      useNativeDriver: true,
    }).start();
  }, [index, animatedValue]);

  // Filter categories to only include valid Category type values
  const validCategories: Category[] = [
    'cultura',
    'gastronomia',
    'naturaleza',
    'iconico',
    'compras',
  ];
  const uniqueCategories = [...new Set(itinerary.categories)]
    .filter((cat): cat is Category => validCategories.includes(cat as Category));

  const opacity = animatedValue;
  const translateY = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 0],
  });

  const hasPreviousDate = !!itinerary.plannedDate;

  return (
    <Animated.View
      style={[
        styles.card,
        {
          backgroundColor: c.card,
          opacity,
          transform: [{ translateY }],
        },
        systemColorScheme === 'light' && shadows.sm,
      ]}
    >
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.7}
        style={styles.pressableArea}
      >
        {/* Top section: Name + Edit button */}
        <View style={styles.header}>
          <Text
            style={[
              styles.name,
              { color: c.foreground },
              typography.textStyles.h5,
            ]}
            numberOfLines={2}
          >
            {itinerary.name}
          </Text>
          <TouchableOpacity
            onPress={onEditDate}
            style={styles.editButton}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Edit2
              size={18}
              color={c.mutedForeground}
            />
          </TouchableOpacity>
        </View>

        {/* Middle: Date line */}
        <View style={styles.dateRow}>
          <Calendar
            size={16}
            color={hasPreviousDate ? c.foreground : c.mutedForeground}
          />
          <Text
            style={[
              styles.dateText,
              {
                color: hasPreviousDate ? c.foreground : c.mutedForeground,
              },
            ]}
          >
            {formatPlannedDate(itinerary.plannedDate)}
          </Text>
        </View>

        {/* Bottom: Category badges */}
        {uniqueCategories.length > 0 && (
          <View style={styles.categoriesRow}>
            {uniqueCategories.map((cat) => (
              <CategoryBadge
                key={cat}
                category={cat}
                size="sm"
                style={styles.categoryBadge}
              />
            ))}
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: borderRadius.xl,
    marginBottom: spacing[4],
    overflow: 'hidden',
  },
  pressableArea: {
    padding: spacing[5],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing[3],
  },
  name: {
    flex: 1,
    marginRight: spacing[3],
  },
  editButton: {
    padding: spacing[1],
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing[3],
  },
  dateText: {
    ...typography.textStyles.bodySmall,
    marginLeft: spacing[2],
  },
  categoriesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  categoryBadge: {
    marginBottom: spacing[1],
  },
});
