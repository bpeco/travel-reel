import React, { useCallback } from 'react';
import { StyleSheet, ViewStyle, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Plus } from 'lucide-react-native';
import { spacing, shadows, gradients, springs } from '@/constants';

interface FloatingActionButtonProps {
  onPress: () => void;
  style?: ViewStyle;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FloatingActionButton({
  onPress,
  style,
  testID,
}: FloatingActionButtonProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    scale.value = withSpring(0.9, springs.bouncy);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handlePressOut = useCallback(() => {
    scale.value = withSpring(1, springs.bouncy);
  }, []);

  const handlePress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onPress();
  }, [onPress]);

  return (
    <AnimatedPressable
      style={[styles.button, animatedStyle, style]}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Add new item"
    >
      <LinearGradient
        colors={gradients.sunset.colors as [string, string, ...string[]]}
        start={gradients.sunset.start}
        end={gradients.sunset.end}
        style={styles.gradient}
      >
        <Plus size={28} color="#FFFFFF" strokeWidth={2.5} />
      </LinearGradient>
    </AnimatedPressable>
  );
}

const BUTTON_SIZE = 56;

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    bottom: 100,
    right: spacing[6],
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    overflow: 'hidden',
    ...shadows.float,
  },
  gradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    height: '100%',
  },
});
