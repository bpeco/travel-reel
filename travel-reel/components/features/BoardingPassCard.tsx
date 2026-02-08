import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Plane } from 'lucide-react-native';
import { colors, typography, spacing, shadows, borderRadius, gradients, addOpacity } from '@/constants';

interface BoardingPassCardProps {
  firstName: string;
  tripsCount: number;
  itinerariesCount: number;
  reelsCount: number;
  nextTripName: string | null;
}

export const BoardingPassCard: React.FC<BoardingPassCardProps> = ({
  firstName,
  tripsCount,
  itinerariesCount,
  reelsCount,
  nextTripName,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  return (
    <View style={styles.container}>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, shadows.card]}>
        {/* Gradient Header Strip */}
        <LinearGradient
          colors={gradients.sunset.colors as unknown as [string, string, ...string[]]}
          start={gradients.sunset.start}
          end={gradients.sunset.end}
          style={styles.header}
        >
          <View style={styles.headerLeft}>
            <Plane size={16} color={colors.white} strokeWidth={2} />
            <Text style={styles.headerTitle}>BOARDING PASS</Text>
          </View>
          <Text style={styles.headerName}>{firstName.toUpperCase()}</Text>
        </LinearGradient>

        {/* Main Stats Row */}
        <View style={styles.statsRow}>
          <View style={styles.statBlock}>
            <Text style={[styles.statValue, { color: c.foreground }]}>{tripsCount}</Text>
            <Text style={[styles.statLabel, { color: c.mutedForeground }]}>Trips</Text>
          </View>

          {/* Flight path visual */}
          <View style={styles.flightPath}>
            <View style={[styles.dashedLine, { borderColor: c.border }]} />
            <View style={[styles.planeCircle, { backgroundColor: addOpacity(c.primary, 0.1) }]}>
              <Plane size={14} color={c.primary} strokeWidth={2} style={{ transform: [{ rotate: '45deg' }] }} />
            </View>
            <View style={[styles.dashedLine, { borderColor: c.border }]} />
          </View>

          <View style={styles.statBlock}>
            <Text style={[styles.statValue, { color: c.foreground }]}>{itinerariesCount}</Text>
            <Text style={[styles.statLabel, { color: c.mutedForeground }]}>Itineraries</Text>
          </View>
        </View>

        {/* Tear Line */}
        <View style={styles.tearLine}>
          <View style={[styles.cutoutLeft, { backgroundColor: c.background }]} />
          <View style={[styles.dashedBorder, { borderColor: c.border }]} />
          <View style={[styles.cutoutRight, { backgroundColor: c.background }]} />
        </View>

        {/* Bottom Section */}
        <View style={styles.bottomSection}>
          <View style={styles.bottomItemCentered}>
            <Text style={[styles.bottomLabel, { color: c.mutedForeground }]}>REELS ADDED</Text>
            <Text style={[styles.bottomValue, { color: c.primary }]}>{reelsCount}</Text>
          </View>
          <View style={styles.bottomItem}>
            <Text style={[styles.bottomLabel, { color: c.mutedForeground }]}>NEXT TRIP</Text>
            <Text
              style={[styles.bottomValueSmall, { color: nextTripName ? c.foreground : c.mutedForeground }]}
              numberOfLines={1}
            >
              {nextTripName ?? 'Plan one!'}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing[6],
    marginHorizontal: spacing[4],
  },
  card: {
    borderRadius: borderRadius['3xl'],
    overflow: 'hidden',
    borderWidth: 1,
  },
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  headerTitle: {
    ...typography.textStyles.captionBold,
    color: colors.white,
    letterSpacing: typography.letterSpacing.wider,
  },
  headerName: {
    ...typography.textStyles.captionBold,
    color: colors.white,
    letterSpacing: typography.letterSpacing.wide,
  },
  // Stats Row
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  statBlock: {
    alignItems: 'center',
    minWidth: 70,
  },
  statValue: {
    ...typography.textStyles.h4,
    marginBottom: spacing[0.5],
  },
  statLabel: {
    ...typography.textStyles.caption,
  },
  // Flight path
  flightPath: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing[3],
  },
  dashedLine: {
    flex: 1,
    height: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
  },
  planeCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: spacing[1],
  },
  // Tear line
  tearLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 0,
  },
  cutoutLeft: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
  },
  cutoutRight: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginRight: -7,
  },
  dashedBorder: {
    flex: 1,
    height: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
  },
  // Bottom Section
  bottomSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  bottomItemCentered: {
    gap: spacing[1],
    alignItems: 'center',
  },
  bottomItem: {
    gap: spacing[1],
  },
  bottomLabel: {
    ...typography.textStyles.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  bottomValue: {
    ...typography.textStyles.h5,
  },
  bottomValueSmall: {
    ...typography.textStyles.labelLarge,
  },
});
