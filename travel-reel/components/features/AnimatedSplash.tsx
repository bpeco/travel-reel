import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withDelay,
  withRepeat,
  withSequence,
  runOnJS,
  Easing,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { MapPin, Clapperboard } from 'lucide-react-native';

import { gradientSunset } from '@/constants/gradients';
import { springs } from '@/constants/animations';
import { shadowFloat } from '@/constants/shadows';
import { fontFamily, fontSize } from '@/constants/typography';
import { colors } from '@/constants/colors';

export interface AnimatedSplashProps {
  onAnimationComplete: () => void;
}

export const AnimatedSplash: React.FC<AnimatedSplashProps> = ({
  onAnimationComplete,
}) => {
  // Logo animations
  const logoScale = useSharedValue(0);
  const logoRotate = useSharedValue(-180);

  // Icon slide-through animations
  const reelTranslateX = useSharedValue(0);
  const pinTranslateX = useSharedValue(80);

  // Title animations
  const titleOpacity = useSharedValue(0);
  const titleTranslateY = useSharedValue(20);

  // Tagline animations
  const taglineOpacity = useSharedValue(0);

  // Loading dots
  const dotsOpacity = useSharedValue(0);
  const dot1Opacity = useSharedValue(0.3);
  const dot2Opacity = useSharedValue(0.3);
  const dot3Opacity = useSharedValue(0.3);

  // Decorative circles
  const circle1Scale = useSharedValue(1);
  const circle2Scale = useSharedValue(1);
  const circle3Scale = useSharedValue(1);

  // Fade out
  const fadeOut = useSharedValue(1);

  useEffect(() => {
    // t=0ms: Logo springs in
    logoScale.value = withSpring(1, springs.bouncy);
    logoRotate.value = withSpring(0, springs.bouncy);

    // t=0ms: Decorative circles start pulsing
    circle1Scale.value = withRepeat(
      withSequence(
        withTiming(1.15, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    circle2Scale.value = withDelay(
      300,
      withRepeat(
        withSequence(
          withTiming(1.1, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 2500, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      )
    );
    circle3Scale.value = withDelay(
      600,
      withRepeat(
        withSequence(
          withTiming(1.2, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      )
    );

    // t=800ms: Slide — Clapperboard exits left, MapPin enters from right
    reelTranslateX.value = withDelay(800,
      withTiming(-80, { duration: 350, easing: Easing.in(Easing.ease) })
    );
    pinTranslateX.value = withDelay(800,
      withSpring(0, { damping: 20, stiffness: 150 })
    );

    // t=500ms: Title fades in + slides up
    titleOpacity.value = withDelay(500, withTiming(1, { duration: 400 }));
    titleTranslateY.value = withDelay(500, withTiming(0, { duration: 400 }));

    // t=800ms: Tagline fades in
    taglineOpacity.value = withDelay(800, withTiming(1, { duration: 400 }));

    // t=1200ms: Loading dots appear + wave pulse begins
    dotsOpacity.value = withDelay(1200, withTiming(1, { duration: 300 }));

    dot1Opacity.value = withDelay(
      1200,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 400 }),
          withTiming(0.3, { duration: 400 })
        ),
        -1,
        true
      )
    );
    dot2Opacity.value = withDelay(
      1400,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 400 }),
          withTiming(0.3, { duration: 400 })
        ),
        -1,
        true
      )
    );
    dot3Opacity.value = withDelay(
      1600,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 400 }),
          withTiming(0.3, { duration: 400 })
        ),
        -1,
        true
      )
    );

    // t=3800: Entire overlay fades out (3800ms)
    const timeout = setTimeout(() => {
      fadeOut.value = withTiming(0, { duration: 300 }, () => {
        runOnJS(onAnimationComplete)();
      });
    }, 3800);

    return () => clearTimeout(timeout);
  }, []);

  // Animated styles
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: fadeOut.value,
  }));

  const logoStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: logoScale.value },
      { rotate: `${logoRotate.value}deg` },
    ],
  }));

  const reelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: reelTranslateX.value }],
  }));
  const pinStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pinTranslateX.value }],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const taglineStyle = useAnimatedStyle(() => ({
    opacity: taglineOpacity.value,
  }));

  const dotsContainerStyle = useAnimatedStyle(() => ({
    opacity: dotsOpacity.value,
  }));

  const dot1Style = useAnimatedStyle(() => ({
    opacity: dot1Opacity.value,
  }));

  const dot2Style = useAnimatedStyle(() => ({
    opacity: dot2Opacity.value,
  }));

  const dot3Style = useAnimatedStyle(() => ({
    opacity: dot3Opacity.value,
  }));

  const circle1Style = useAnimatedStyle(() => ({
    transform: [{ scale: circle1Scale.value }],
  }));

  const circle2Style = useAnimatedStyle(() => ({
    transform: [{ scale: circle2Scale.value }],
  }));

  const circle3Style = useAnimatedStyle(() => ({
    transform: [{ scale: circle3Scale.value }],
  }));

  return (
    <Animated.View style={[styles.overlay, overlayStyle]}>
      {/* Background gradient */}
      <LinearGradient
        colors={gradientSunset.colors as [string, string, string]}
        start={gradientSunset.start}
        end={gradientSunset.end}
        locations={gradientSunset.locations as [number, number, number]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Decorative pulsing circles */}
      <Animated.View style={[styles.circle1, circle1Style]} />
      <Animated.View style={[styles.circle2, circle2Style]} />
      <Animated.View style={[styles.circle3, circle3Style]} />

      {/* Centered content */}
      <View style={styles.content}>
        {/* Logo */}
        <Animated.View style={[styles.logoContainer, logoStyle]}>
          <View style={[styles.logoBox, shadowFloat]}>
            <Animated.View style={[styles.iconAbsolute, reelStyle]}>
              <Clapperboard size={40} color={colors.light.primary} />
            </Animated.View>
            <Animated.View style={[styles.iconAbsolute, pinStyle]}>
              <MapPin size={40} color={colors.light.primary} />
            </Animated.View>
          </View>
        </Animated.View>

        {/* App name */}
        <Animated.Text style={[styles.title, titleStyle]}>
          Reelify
        </Animated.Text>

        {/* Tagline */}
        <Animated.View style={taglineStyle}>
          <Text style={styles.tagline}>
            From <Text style={styles.taglineBold}>Reels</Text> to <Text style={styles.taglineBold}>Itineraries</Text>
          </Text>
        </Animated.View>
      </View>

      {/* Loading dots */}
      <Animated.View style={[styles.dotsContainer, dotsContainerStyle]}>
        <Animated.View style={[styles.dot, dot1Style]} />
        <Animated.View style={[styles.dot, dot2Style]} />
        <Animated.View style={[styles.dot, dot3Style]} />
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
  },
  logoContainer: {
    marginBottom: 24,
  },
  logoBox: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  iconAbsolute: {
    position: 'absolute',
  },
  title: {
    fontFamily: fontFamily.extraBold,
    fontSize: fontSize['4xl'],
    color: '#FFFFFF',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  tagline: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.lg,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  taglineBold: {
    fontFamily: fontFamily.bold,
  },
  dotsContainer: {
    position: 'absolute',
    bottom: 120,
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  // Decorative circles
  circle1: {
    position: 'absolute',
    top: '15%',
    right: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  circle2: {
    position: 'absolute',
    bottom: '20%',
    left: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  circle3: {
    position: 'absolute',
    top: '45%',
    left: '60%',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
});

export default AnimatedSplash;
