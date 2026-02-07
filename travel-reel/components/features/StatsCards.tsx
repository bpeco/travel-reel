import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import {
  colors,
  borderRadius,
  spacing,
  shadows,
  textStyles,
} from '@/constants';

interface StatsCardsProps {
  totalStops: number;
  foodStops: number;
}

export function StatsCards({ totalStops, foodStops }: StatsCardsProps) {
  const scheme = useColorScheme() ?? 'light';
  const c = colors[scheme];

  return (
    <View style={styles.container}>
      <View style={[styles.card, { backgroundColor: c.card }]}>
        <Text style={[styles.value, { color: c.foreground }]}>{totalStops}</Text>
        <Text style={[styles.label, { color: c.mutedForeground }]}>Stops</Text>
      </View>

      <View style={[styles.card, { backgroundColor: c.card }]}>
        <Text style={[styles.value, { color: c.foreground }]}>{foodStops}</Text>
        <Text style={[styles.label, { color: c.mutedForeground }]}>Food</Text>
      </View>

      <View style={[styles.card, { backgroundColor: c.card }]}>
        <Text style={[styles.value, { color: c.foreground }]}>?</Text>
        <Text style={[styles.label, { color: c.mutedForeground }]}>Coming Soon</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
  },
  card: {
    flex: 1,
    borderRadius: borderRadius.xl,
    padding: spacing[4],
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  value: {
    ...textStyles.h3,
    marginBottom: spacing[1],
  },
  label: {
    ...textStyles.caption,
  },
});
