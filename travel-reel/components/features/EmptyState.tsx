import React, { useEffect } from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import { Plane, LucideIcon } from 'lucide-react-native';
import { Button } from '../common/Button';
import { colors, spacing, typography } from '@/constants';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: LucideIcon;
  buttonIcon?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon: Icon = Plane,
  buttonIcon,
}: EmptyStateProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(20);
  const iconTranslateY = useSharedValue(0);

  useEffect(() => {
    // Fade in animation on mount
    opacity.value = withTiming(1, { duration: 400, easing: Easing.out(Easing.ease) });
    translateY.value = withTiming(0, { duration: 400, easing: Easing.out(Easing.ease) });

    // Floating icon animation (continuous)
    iconTranslateY.value = withRepeat(
      withSequence(
        withTiming(-10, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, []);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: iconTranslateY.value }],
  }));

  return (
    <Animated.View style={[styles.container, containerAnimatedStyle]}>
      <Animated.View
        style={[
          styles.iconContainer,
          { backgroundColor: c.muted },
          iconAnimatedStyle,
        ]}
      >
        <Icon size={40} color={c.mutedForeground} strokeWidth={1.5} />
      </Animated.View>

      <Text style={[styles.title, { color: c.foreground }]}>{title}</Text>
      <Text style={[styles.description, { color: c.mutedForeground }]}>
        {description}
      </Text>

      {actionLabel && onAction && (
        <Button
          variant="outline"
          onPress={onAction}
          fullWidth
          leftIcon={buttonIcon}
          style={styles.actionButton}
        >
          {actionLabel}
        </Button>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing[6],
  },
  title: {
    ...typography.textStyles.h3,
    textAlign: 'center',
    marginBottom: spacing[3],
    paddingHorizontal: spacing[6],
  },
  description: {
    ...typography.textStyles.body,
    textAlign: 'center',
    marginBottom: spacing[8],
    paddingHorizontal: spacing[6],
  },
  actionButton: {
    marginTop: spacing[4],
  },
});
