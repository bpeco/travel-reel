import React, { useCallback, useEffect, useRef } from 'react';
import {
  Pressable,
  Text,
  View,
  StyleSheet,
  ViewStyle,
  TextStyle,
  PressableProps,
  useColorScheme,
  Animated as RNAnimated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  colors,
  typography,
  spacing,
  shadows,
  borderRadius,
  gradients,
  springs,
  addOpacity,
} from '@/constants';

const { fontSize } = typography;

export type ButtonVariant =
  | 'default'
  | 'destructive'
  | 'outline'
  | 'secondary'
  | 'ghost'
  | 'link'
  | 'sunset'
  | 'ocean'
  | 'glass'
  | 'fab';

export type ButtonSize = 'sm' | 'default' | 'lg' | 'xl' | 'icon' | 'fab';

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children?: React.ReactNode;
  /** Legacy prop: use children instead for text */
  title?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  haptic?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  variant = 'default',
  size = 'default',
  children,
  title,
  leftIcon,
  rightIcon,
  loading = false,
  fullWidth = false,
  disabled = false,
  style,
  textStyle,
  haptic = true,
  onPressIn,
  onPressOut,
  onPress,
  ...pressableProps
}: ButtonProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const scale = useSharedValue(1);
  const c = colors[systemColorScheme];

  const isGradientVariant = variant === 'sunset' || variant === 'ocean' || variant === 'fab';
  const isDisabled = disabled || loading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(
    (event: any) => {
      if (!isDisabled) {
        scale.value = withSpring(0.98, springs.bouncy);
        if (haptic) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      }
      onPressIn?.(event);
    },
    [isDisabled, haptic, onPressIn]
  );

  const handlePressOut = useCallback(
    (event: any) => {
      if (!isDisabled) {
        scale.value = withSpring(1, springs.bouncy);
      }
      onPressOut?.(event);
    },
    [isDisabled, onPressOut]
  );

  const handlePress = useCallback(
    (event: any) => {
      if (haptic && !isDisabled) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      onPress?.(event);
    },
    [haptic, isDisabled, onPress]
  );

  const variantStyles = getVariantStyles(variant, systemColorScheme);
  const sizeStyles = getSizeStyles(size);

  const containerStyle: ViewStyle[] = [
    baseStyles.base,
    sizeStyles.container,
    variantStyles.container,
    fullWidth && baseStyles.fullWidth,
    isDisabled && baseStyles.disabled,
    style,
  ].filter(Boolean) as ViewStyle[];

  const textStyleCombined: TextStyle[] = [
    baseStyles.text,
    sizeStyles.text,
    variantStyles.text,
    isDisabled && baseStyles.disabledText,
    textStyle,
  ].filter(Boolean) as TextStyle[];

  // Resolve display text: support both `title` prop and `children`
  const displayText = title || children;

  const content = (
    <View style={baseStyles.content}>
      {loading ? (
        <ThreeDotsLoader color={(variantStyles.text.color as string) || c.primaryForeground} />
      ) : (
        <>
          {leftIcon && <View style={baseStyles.iconLeft}>{leftIcon}</View>}
          {typeof displayText === 'string' ? (
            <Text style={textStyleCombined} numberOfLines={1}>
              {displayText}
            </Text>
          ) : (
            displayText
          )}
          {rightIcon && <View style={baseStyles.iconRight}>{rightIcon}</View>}
        </>
      )}
    </View>
  );

  if (isGradientVariant) {
    const gradientConfig = variant === 'fab' ? gradients.sunset : gradients[variant as 'sunset' | 'ocean'];

    return (
      <AnimatedPressable
        style={[animatedStyle, containerStyle]}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        {...pressableProps}
      >
        <LinearGradient
          colors={gradientConfig.colors as [string, string, ...string[]]}
          start={gradientConfig.start}
          end={gradientConfig.end}
          style={[baseStyles.gradient, { borderRadius: sizeStyles.container.borderRadius }]}
        >
          {content}
        </LinearGradient>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      style={[animatedStyle, containerStyle]}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      {...pressableProps}
    >
      {content}
    </AnimatedPressable>
  );
}

function getVariantStyles(variant: ButtonVariant, colorScheme: 'light' | 'dark') {
  const c = colors[colorScheme];

  const variantMap: Record<ButtonVariant, { container: ViewStyle; text: TextStyle }> = {
    default: {
      container: { backgroundColor: c.primary, ...shadows.soft },
      text: { color: c.primaryForeground },
    },
    destructive: {
      container: { backgroundColor: c.destructive },
      text: { color: c.destructiveForeground },
    },
    outline: {
      container: { backgroundColor: c.background, borderWidth: 2, borderColor: addOpacity(c.primary, 0.2) },
      text: { color: c.primary },
    },
    secondary: {
      container: { backgroundColor: c.secondary },
      text: { color: c.secondaryForeground },
    },
    ghost: {
      container: { backgroundColor: 'transparent' },
      text: { color: c.foreground },
    },
    link: {
      container: { backgroundColor: 'transparent', paddingHorizontal: 0 },
      text: { color: c.primary, textDecorationLine: 'underline' },
    },
    sunset: {
      container: { ...shadows.float },
      text: { color: colors.white },
    },
    ocean: {
      container: { ...shadows.card },
      text: { color: colors.white },
    },
    glass: {
      container: {
        backgroundColor: addOpacity(c.background, 0.9),
        borderWidth: 1,
        borderColor: c.border,
        ...shadows.card,
      },
      text: { color: c.foreground },
    },
    fab: {
      container: { ...shadows.float },
      text: { color: colors.white },
    },
  };

  return variantMap[variant];
}

function getSizeStyles(size: ButtonSize) {
  const sizeMap: Record<ButtonSize, { container: ViewStyle; text: TextStyle }> = {
    sm: {
      container: { height: 40, paddingHorizontal: spacing[4], borderRadius: borderRadius.sm },
      text: { ...typography.textStyles.button, fontSize: fontSize.sm },
    },
    default: {
      container: { height: 48, paddingHorizontal: spacing[6], borderRadius: borderRadius.md },
      text: { ...typography.textStyles.button },
    },
    lg: {
      container: { height: 56, paddingHorizontal: spacing[8], borderRadius: borderRadius.lg },
      text: { ...typography.textStyles.buttonLarge },
    },
    xl: {
      container: { height: 64, paddingHorizontal: spacing[10], borderRadius: borderRadius.xl },
      text: { ...typography.textStyles.buttonLarge, fontSize: fontSize.lg },
    },
    icon: {
      container: { height: 48, width: 48, paddingHorizontal: 0, borderRadius: borderRadius['2xl'] },
      text: { fontSize: fontSize.base },
    },
    fab: {
      container: { height: 56, width: 56, paddingHorizontal: 0, borderRadius: 28 },
      text: { fontSize: fontSize.xl },
    },
  };

  return sizeMap[size];
}

const baseStyles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
  },
  text: {
    textAlign: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.5,
  },
  disabledText: {
    opacity: 0.7,
  },
  gradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  iconLeft: {
    marginRight: spacing[1],
  },
  iconRight: {
    marginLeft: spacing[1],
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});

function ThreeDotsLoader({ color }: { color: string }) {
  const dot1 = useRef(new RNAnimated.Value(0.3)).current;
  const dot2 = useRef(new RNAnimated.Value(0.3)).current;
  const dot3 = useRef(new RNAnimated.Value(0.3)).current;

  useEffect(() => {
    const createAnim = (val: RNAnimated.Value, delay: number) =>
      RNAnimated.loop(
        RNAnimated.sequence([
          RNAnimated.delay(delay),
          RNAnimated.timing(val, { toValue: 1, duration: 400, useNativeDriver: true }),
          RNAnimated.timing(val, { toValue: 0.3, duration: 400, useNativeDriver: true }),
        ])
      );

    const anim = RNAnimated.parallel([
      createAnim(dot1, 0),
      createAnim(dot2, 150),
      createAnim(dot3, 300),
    ]);
    anim.start();
    return () => anim.stop();
  }, [dot1, dot2, dot3]);

  return (
    <View style={baseStyles.dots}>
      <RNAnimated.View style={[baseStyles.dot, { backgroundColor: color, opacity: dot1 }]} />
      <RNAnimated.View style={[baseStyles.dot, { backgroundColor: color, opacity: dot2 }]} />
      <RNAnimated.View style={[baseStyles.dot, { backgroundColor: color, opacity: dot3 }]} />
    </View>
  );
}

Button.displayName = 'Button';
