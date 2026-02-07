import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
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
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.value}>{totalStops}</Text>
        <Text style={styles.label}>Stops</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.value}>{foodStops}</Text>
        <Text style={styles.label}>Food</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.value}>?</Text>
        <Text style={styles.label}>Coming Soon</Text>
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
    backgroundColor: colors.light.card,
    borderRadius: borderRadius.xl,
    padding: spacing[4],
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  value: {
    ...textStyles.h3,
    color: colors.light.foreground,
    marginBottom: spacing[1],
  },
  label: {
    ...textStyles.caption,
    color: colors.light.mutedForeground,
  },
});
