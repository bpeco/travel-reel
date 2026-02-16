import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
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
import { useVideoPlayer, VideoView } from 'expo-video';
import { MapPin, Clapperboard } from 'lucide-react-native';

import { shadowFloat } from '@/constants/shadows';
import { fontFamily, fontSize } from '@/constants/typography';
import { colors } from '@/constants/colors';

const splashVideo = require('../../assets/splash-video.mp4');

export interface AnimatedSplashProps {
  onAnimationComplete: () => void;
}

export const AnimatedSplash: React.FC<AnimatedSplashProps> = ({
  onAnimationComplete,
}) => {
  // Video player
  const player = useVideoPlayer(splashVideo, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  // Logo animations
  const logoOpacity = useSharedValue(0);

  // App icon phase
  const appIconOpacity = useSharedValue(1);
  const appIconScale = useSharedValue(1);

  // Icon slide-through animations
  const reelOpacity = useSharedValue(0);
  const reelTranslateX = useSharedValue(0);
  const pinTranslateX = useSharedValue(96);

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

  // Fade out
  const fadeOut = useSharedValue(1);

  useEffect(() => {
    // t=0ms: Logo fades in
    logoOpacity.value = withTiming(1, { duration: 400 });

    // t=500ms: Title fades in + slides up
    titleOpacity.value = withDelay(500, withTiming(1, { duration: 400 }));
    titleTranslateY.value = withDelay(500, withTiming(0, { duration: 400 }));

    // t=1100ms: App icon fades out
    appIconOpacity.value = withDelay(1100,
      withTiming(0, { duration: 300, easing: Easing.out(Easing.ease) })
    );
    appIconScale.value = withDelay(1100,
      withTiming(0.85, { duration: 300, easing: Easing.out(Easing.ease) })
    );

    // t=1400ms: Clapperboard fades in
    reelOpacity.value = withDelay(1400,
      withTiming(1, { duration: 250 })
    );

    // t=1800ms: Slide — Clapperboard exits left, MapPin enters from right
    reelTranslateX.value = withDelay(1800,
      withTiming(-96, { duration: 350, easing: Easing.in(Easing.ease) })
    );
    pinTranslateX.value = withDelay(1800,
      withSpring(0, { damping: 20, stiffness: 150 })
    );

    // t=1800ms: Tagline fades in
    taglineOpacity.value = withDelay(1800, withTiming(1, { duration: 400 }));

    // t=2100ms: Loading dots appear + wave pulse begins
    dotsOpacity.value = withDelay(2100, withTiming(1, { duration: 300 }));

    dot1Opacity.value = withDelay(
      2100,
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
      2300,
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
      2500,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 400 }),
          withTiming(0.3, { duration: 400 })
        ),
        -1,
        true
      )
    );

    // t=4800ms: Entire overlay fades out
    const timeout = setTimeout(() => {
      fadeOut.value = withTiming(0, { duration: 300 }, () => {
        runOnJS(onAnimationComplete)();
      });
    }, 4800);

    return () => clearTimeout(timeout);
  }, []);

  // Animated styles
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: fadeOut.value,
  }));

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
  }));

  const appIconStyle = useAnimatedStyle(() => ({
    opacity: appIconOpacity.value,
    transform: [{ scale: appIconScale.value }],
  }));

  const reelStyle = useAnimatedStyle(() => ({
    opacity: reelOpacity.value,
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

  return (
    <Animated.View style={[styles.overlay, overlayStyle]}>
      {/* Background video */}
      <VideoView
        player={player}
        style={StyleSheet.absoluteFillObject}
        nativeControls={false}
        contentFit="cover"
      />

      {/* Dark overlay for text readability */}
      <View style={styles.darkOverlay} />

      {/* Centered content */}
      <View style={styles.content}>
        {/* Logo */}
        <Animated.View style={[styles.logoContainer, logoStyle]}>
          <View style={[styles.logoBox, shadowFloat]}>
            <Animated.View style={[styles.iconAbsolute, appIconStyle]}>
              <Image
                source={require('../../assets/icon.png')}
                style={styles.appIcon}
              />
            </Animated.View>
            <Animated.View style={[styles.iconAbsolute, reelStyle]}>
              <Clapperboard size={48} color={colors.light.primary} />
            </Animated.View>
            <Animated.View style={[styles.iconAbsolute, pinStyle]}>
              <MapPin size={48} color={colors.light.primary} />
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
            <Text style={styles.taglineBold}>Scroll.</Text> <Text style={styles.taglineBold}>Plan.</Text> <Text style={styles.taglineBold}>Travel.</Text>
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
  darkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  content: {
    alignItems: 'center',
  },
  logoContainer: {
    marginBottom: 24,
  },
  logoBox: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  iconAbsolute: {
    position: 'absolute',
  },
  appIcon: {
    width: 96,
    height: 96,
    resizeMode: 'contain',
  },
  title: {
    fontFamily: fontFamily.extraBold,
    fontSize: 40,
    color: '#FFFFFF',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  tagline: {
    fontFamily: fontFamily.regular,
    fontSize: 20,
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
});

export default AnimatedSplash;
