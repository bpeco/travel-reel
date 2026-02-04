import React from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  StyleSheet,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { ChevronRight } from 'lucide-react-native';
import { colors, spacing, borderRadius, typography, shadows, textStyles, semanticBorderRadius } from '@/constants';
import { Trip } from '../../types/database.types';

interface TripCardProps {
  trip: Trip;
  onPress: () => void;
  onLongPress: () => void;
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function TripCard({ trip, onPress, onLongPress }: TripCardProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.98);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1);
  };

  return (
    <Animated.View style={animatedStyle}>
      <TouchableOpacity
        style={styles.container}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={1}
        delayLongPress={500}
      >
        <View style={styles.content}>
          <View style={styles.textContainer}>
            <Text style={styles.name} numberOfLines={1}>
              {trip.name}
            </Text>
            {trip.description && (
              <Text style={styles.description} numberOfLines={2}>
                {trip.description}
              </Text>
            )}
            <Text style={styles.date}>
              Created {trip.created_at ? formatDate(trip.created_at) : 'Unknown'}
            </Text>
          </View>
          <View style={styles.chevronContainer}>
            <ChevronRight size={20} color={colors.light.mutedForeground} />
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.light.card,
    borderRadius: semanticBorderRadius.card,
    marginHorizontal: spacing[4],
    marginVertical: spacing[1],
    ...shadows.card,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[4],
  },
  textContainer: {
    flex: 1,
    marginRight: spacing[2],
  },
  name: {
    ...textStyles.h5,
    color: colors.light.foreground,
    marginBottom: spacing[1],
  },
  description: {
    ...textStyles.bodySmall,
    color: colors.light.mutedForeground,
    marginBottom: spacing[1],
  },
  date: {
    ...textStyles.caption,
    color: colors.light.mutedForeground,
  },
  chevronContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 24,
  },
});
