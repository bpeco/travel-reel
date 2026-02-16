import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme } from 'react-native';
import { Plus } from 'lucide-react-native';
import { colors, spacing, borderRadius, typography } from '@/constants';

interface AddStopButtonProps {
  onPress: () => void;
}

export function AddStopButton({ onPress }: AddStopButtonProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  return (
    <View style={styles.wrapper}>
      {/* Timeline column: dashed circle */}
      <View style={styles.timelineColumn}>
        <View style={[styles.dashedCircle, { borderColor: c.mutedForeground }]}>
          <Plus size={14} color={c.mutedForeground} strokeWidth={2.5} />
        </View>
      </View>

      {/* Dashed card */}
      <TouchableOpacity
        style={[styles.card, { borderColor: c.mutedForeground }]}
        onPress={onPress}
        activeOpacity={0.7}
      >
        <Plus size={16} color={c.mutedForeground} strokeWidth={2} />
        <Text style={[styles.text, { color: c.mutedForeground }]}>Add Stop</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    paddingHorizontal: spacing[4],
    marginTop: spacing[1],
    marginBottom: spacing[2],
  },
  timelineColumn: {
    width: 40,
    alignItems: 'center',
  },
  dashedCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing[3],
    paddingVertical: spacing[3],
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    gap: spacing[2],
  },
  text: {
    fontSize: 14,
    fontFamily: typography.fontFamily.semiBold,
  },
});
