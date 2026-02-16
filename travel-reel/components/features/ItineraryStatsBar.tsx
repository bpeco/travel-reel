import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { Calendar, MapPin, UtensilsCrossed } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography } from '@/constants';
import { addOpacity } from '@/constants/colors';

const BORDER_WIDTH = 1.5;

interface ItineraryStatsBarProps {
  days: number;
  totalStops: number;
  foodStops: number;
}

export function ItineraryStatsBar({ days, totalStops, foodStops }: ItineraryStatsBarProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  return (
    <LinearGradient
      colors={[addOpacity('#FF9F6C', 0.45), addOpacity('#FF9F6C', 0.08), addOpacity('#E85D3F', 0.45)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      locations={[0, 0.5, 1]}
      style={styles.gradientBorder}
    >
      <View style={[styles.inner, { backgroundColor: c.card }]}>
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
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradientBorder: {
    marginHorizontal: spacing[4],
    borderRadius: borderRadius.xl,
    padding: BORDER_WIDTH,
  },
  inner: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    borderRadius: borderRadius.xl - BORDER_WIDTH,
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
