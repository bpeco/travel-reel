import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { Calendar, MapPin, UtensilsCrossed } from 'lucide-react-native';
import { colors, spacing, borderRadius, typography } from '@/constants';
import { addOpacity } from '@/constants/colors';

interface ItineraryStatsBarProps {
  days: number;
  totalStops: number;
  foodStops: number;
}

export function ItineraryStatsBar({ days, totalStops, foodStops }: ItineraryStatsBarProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  return (
    <View style={[styles.container, { backgroundColor: addOpacity(c.card, 0.85) }]}>
      {/* Days */}
      <View style={styles.item}>
        <View style={[styles.iconCircle, { backgroundColor: '#ECFDF5' }]}>
          <Calendar size={16} color="#166534" strokeWidth={2} />
        </View>
        <Text style={[styles.value, { color: c.foreground }]}>{days}</Text>
        <Text style={[styles.label, { color: c.mutedForeground }]}>
          {days === 1 ? 'Day' : 'Days'}
        </Text>
      </View>

      {/* Stops */}
      <View style={styles.item}>
        <View style={[styles.iconCircle, { backgroundColor: '#EDE9FE' }]}>
          <MapPin size={16} color="#4338CA" strokeWidth={2} />
        </View>
        <Text style={[styles.value, { color: c.foreground }]}>{totalStops}</Text>
        <Text style={[styles.label, { color: c.mutedForeground }]}>
          {totalStops === 1 ? 'Stop' : 'Stops'}
        </Text>
      </View>

      {/* Food */}
      <View style={styles.item}>
        <View style={[styles.iconCircle, { backgroundColor: '#FFF4E6' }]}>
          <UtensilsCrossed size={16} color="#C2410C" strokeWidth={2} />
        </View>
        <Text style={[styles.value, { color: c.foreground }]}>{foodStops}</Text>
        <Text style={[styles.label, { color: c.mutedForeground }]}>Food</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginHorizontal: spacing[4],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    borderRadius: borderRadius.xl,
  },
  item: {
    alignItems: 'center',
    gap: 2,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing[1],
  },
  value: {
    fontSize: 18,
    fontFamily: typography.fontFamily.bold,
  },
  label: {
    fontSize: 12,
    fontFamily: typography.fontFamily.medium,
  },
});
