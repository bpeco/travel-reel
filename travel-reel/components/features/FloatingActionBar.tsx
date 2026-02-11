import React, { useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { Navigation, MessageCircle } from 'lucide-react-native';
import {
  colors,
  spacing,
  borderRadius,
  shadows,
  typography,
  gradientSunset,
} from '@/constants';

interface FloatingActionBarProps {
  onMapsPress: () => void;
  onScoutPress: () => void;
  onDisabledMapsPress?: () => void;
  disabled?: boolean;
}

export function FloatingActionBar({
  onMapsPress,
  onScoutPress,
  onDisabledMapsPress,
  disabled,
}: FloatingActionBarProps) {
  const scheme = useColorScheme() ?? 'light';
  const c = colors[scheme];

  const translateY = useSharedValue(40);
  const opacity = useSharedValue(0);

  useEffect(() => {
    translateY.value = withSpring(0, { damping: 18, stiffness: 120 });
    opacity.value = withSpring(1, { damping: 18, stiffness: 120 });
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  const handleMapsPress = () => {
    if (disabled) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      onDisabledMapsPress?.();
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onMapsPress();
  };

  const handleScoutPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onScoutPress();
  };

  return (
    <Animated.View style={[styles.wrapper, animatedStyle]}>
      <View style={[styles.pill, { backgroundColor: c.card }, shadows.lg]}>
        <TouchableOpacity
          onPress={handleMapsPress}
          activeOpacity={0.8}
          style={{ opacity: disabled ? 0.5 : 1 }}
        >
          <LinearGradient
            colors={gradientSunset.colors as [string, string, ...string[]]}
            start={gradientSunset.start}
            end={gradientSunset.end}
            style={styles.mapsButton}
          >
            <Navigation size={18} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.mapsText}>Maps</Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        <TouchableOpacity
          onPress={handleScoutPress}
          activeOpacity={0.7}
          style={styles.scoutButton}
        >
          <MessageCircle size={18} color={c.primary} strokeWidth={2} />
          <Text style={[styles.scoutText, { color: c.foreground }]}>Scout AI</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    bottom: spacing[8],
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[1],
    paddingVertical: spacing[1],
    gap: spacing[1],
  },
  mapsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[3],
    gap: spacing[2],
  },
  mapsText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 15,
  },
  divider: {
    width: 1,
    height: 32,
    opacity: 0.5,
  },
  scoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[3],
    gap: spacing[2],
  },
  scoutText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 15,
  },
});
