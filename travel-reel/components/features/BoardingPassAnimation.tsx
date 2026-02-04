/**
 * BoardingPassAnimation Component
 *
 * A celebratory "boarding pass" style animation shown after creating a trip.
 * Replicates the animation from travel-reel-ui-enhanced using react-native-reanimated.
 *
 * Design System Compliant:
 * - Uses Warm Sunset theme colors and gradients
 * - Uses defined shadow, typography, and animation tokens
 * - Supports dark mode
 * - 6 second total duration
 */

import React, { useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withDelay,
  withSequence,
  runOnJS,
  Easing,
  SharedValue,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { MapPin, Stamp, Plane, Globe, MapPinned, Star, Backpack, Clapperboard } from 'lucide-react-native';

import { colors, addOpacity, gradients, spacing, typography, borderRadius, shadows, durations, springs } from '@/constants';

export interface BoardingPassAnimationProps {
  tripName: string;
  destination: string;
  startDate?: string;
  onAnimationComplete: () => void;
}

// Particle icons for celebration (using Lucide for consistency)
const PARTICLE_ICONS = [Plane, Clapperboard, Globe, MapPinned, Star, Backpack];
const PARTICLE_COUNT = 12;

// Generate random barcode widths (called once outside component)
const BARCODE_BARS = Array.from({ length: 30 }, () => ({
  width: Math.random() > 0.5 ? 2 : 3,
  height: 24 + Math.random() * 8,
}));

// Pre-generate particle target values (static, doesn't need to be in component)
const PARTICLE_TARGETS = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
  targetY: -200 - Math.random() * 200,
  targetX: (i - 6) * 30 + (Math.random() - 0.5) * 100,
  targetRotate: Math.random() * 360,
  initialX: (i - 6) * 30,
}));

// Single particle component to properly use hooks
interface ParticleProps {
  index: number;
  translateY: SharedValue<number>;
  translateX: SharedValue<number>;
  opacity: SharedValue<number>;
  scale: SharedValue<number>;
  rotate: SharedValue<number>;
}

const Particle: React.FC<ParticleProps> = ({
  index,
  translateY,
  translateX,
  opacity,
  scale,
  rotate,
}) => {
  const ParticleIcon = PARTICLE_ICONS[index % PARTICLE_ICONS.length];

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value },
      { translateX: translateX.value },
      { scale: scale.value },
      { rotate: `${rotate.value}deg` },
    ],
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[styles.particle, animatedStyle]}>
      <ParticleIcon
        size={24}
        color={gradients.sunset.colors[index % 3]}
      />
    </Animated.View>
  );
};

export const BoardingPassAnimation: React.FC<BoardingPassAnimationProps> = ({
  tripName,
  destination,
  startDate,
  onAnimationComplete,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isDark = systemColorScheme === 'dark';

  // Animation shared values - all at top level
  const overlayOpacity = useSharedValue(0);
  const pulseScale = useSharedValue(0);
  const pulseOpacity = useSharedValue(0);
  const cardTranslateY = useSharedValue(300);
  const cardOpacity = useSharedValue(0);
  const mapPinScale = useSharedValue(0);
  const tripNameOpacity = useSharedValue(0);
  const tripNameTranslateX = useSharedValue(-20);
  const destinationOpacity = useSharedValue(0);
  const dateOpacity = useSharedValue(0);
  const stampScale = useSharedValue(3);
  const stampOpacity = useSharedValue(0);
  const stampRotate = useSharedValue(-20);
  const barcodeOpacity = useSharedValue(0);
  const successTextOpacity = useSharedValue(0);
  const successTextTranslateY = useSharedValue(20);

  // Particle shared values - all created at top level (not in useMemo or map)
  const p0TranslateY = useSharedValue(100);
  const p0TranslateX = useSharedValue(PARTICLE_TARGETS[0].initialX);
  const p0Opacity = useSharedValue(0);
  const p0Scale = useSharedValue(0);
  const p0Rotate = useSharedValue(0);

  const p1TranslateY = useSharedValue(100);
  const p1TranslateX = useSharedValue(PARTICLE_TARGETS[1].initialX);
  const p1Opacity = useSharedValue(0);
  const p1Scale = useSharedValue(0);
  const p1Rotate = useSharedValue(0);

  const p2TranslateY = useSharedValue(100);
  const p2TranslateX = useSharedValue(PARTICLE_TARGETS[2].initialX);
  const p2Opacity = useSharedValue(0);
  const p2Scale = useSharedValue(0);
  const p2Rotate = useSharedValue(0);

  const p3TranslateY = useSharedValue(100);
  const p3TranslateX = useSharedValue(PARTICLE_TARGETS[3].initialX);
  const p3Opacity = useSharedValue(0);
  const p3Scale = useSharedValue(0);
  const p3Rotate = useSharedValue(0);

  const p4TranslateY = useSharedValue(100);
  const p4TranslateX = useSharedValue(PARTICLE_TARGETS[4].initialX);
  const p4Opacity = useSharedValue(0);
  const p4Scale = useSharedValue(0);
  const p4Rotate = useSharedValue(0);

  const p5TranslateY = useSharedValue(100);
  const p5TranslateX = useSharedValue(PARTICLE_TARGETS[5].initialX);
  const p5Opacity = useSharedValue(0);
  const p5Scale = useSharedValue(0);
  const p5Rotate = useSharedValue(0);

  const p6TranslateY = useSharedValue(100);
  const p6TranslateX = useSharedValue(PARTICLE_TARGETS[6].initialX);
  const p6Opacity = useSharedValue(0);
  const p6Scale = useSharedValue(0);
  const p6Rotate = useSharedValue(0);

  const p7TranslateY = useSharedValue(100);
  const p7TranslateX = useSharedValue(PARTICLE_TARGETS[7].initialX);
  const p7Opacity = useSharedValue(0);
  const p7Scale = useSharedValue(0);
  const p7Rotate = useSharedValue(0);

  const p8TranslateY = useSharedValue(100);
  const p8TranslateX = useSharedValue(PARTICLE_TARGETS[8].initialX);
  const p8Opacity = useSharedValue(0);
  const p8Scale = useSharedValue(0);
  const p8Rotate = useSharedValue(0);

  const p9TranslateY = useSharedValue(100);
  const p9TranslateX = useSharedValue(PARTICLE_TARGETS[9].initialX);
  const p9Opacity = useSharedValue(0);
  const p9Scale = useSharedValue(0);
  const p9Rotate = useSharedValue(0);

  const p10TranslateY = useSharedValue(100);
  const p10TranslateX = useSharedValue(PARTICLE_TARGETS[10].initialX);
  const p10Opacity = useSharedValue(0);
  const p10Scale = useSharedValue(0);
  const p10Rotate = useSharedValue(0);

  const p11TranslateY = useSharedValue(100);
  const p11TranslateX = useSharedValue(PARTICLE_TARGETS[11].initialX);
  const p11Opacity = useSharedValue(0);
  const p11Scale = useSharedValue(0);
  const p11Rotate = useSharedValue(0);

  // Group particle values for easier iteration
  const particleValues = useMemo(() => [
    { translateY: p0TranslateY, translateX: p0TranslateX, opacity: p0Opacity, scale: p0Scale, rotate: p0Rotate },
    { translateY: p1TranslateY, translateX: p1TranslateX, opacity: p1Opacity, scale: p1Scale, rotate: p1Rotate },
    { translateY: p2TranslateY, translateX: p2TranslateX, opacity: p2Opacity, scale: p2Scale, rotate: p2Rotate },
    { translateY: p3TranslateY, translateX: p3TranslateX, opacity: p3Opacity, scale: p3Scale, rotate: p3Rotate },
    { translateY: p4TranslateY, translateX: p4TranslateX, opacity: p4Opacity, scale: p4Scale, rotate: p4Rotate },
    { translateY: p5TranslateY, translateX: p5TranslateX, opacity: p5Opacity, scale: p5Scale, rotate: p5Rotate },
    { translateY: p6TranslateY, translateX: p6TranslateX, opacity: p6Opacity, scale: p6Scale, rotate: p6Rotate },
    { translateY: p7TranslateY, translateX: p7TranslateX, opacity: p7Opacity, scale: p7Scale, rotate: p7Rotate },
    { translateY: p8TranslateY, translateX: p8TranslateX, opacity: p8Opacity, scale: p8Scale, rotate: p8Rotate },
    { translateY: p9TranslateY, translateX: p9TranslateX, opacity: p9Opacity, scale: p9Scale, rotate: p9Rotate },
    { translateY: p10TranslateY, translateX: p10TranslateX, opacity: p10Opacity, scale: p10Scale, rotate: p10Rotate },
    { translateY: p11TranslateY, translateX: p11TranslateX, opacity: p11Opacity, scale: p11Scale, rotate: p11Rotate },
  ], []);

  // Format date for display
  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Anytime';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  useEffect(() => {
    // 1. Fade in overlay (0-300ms)
    overlayOpacity.value = withTiming(1, { duration: 300 });

    // 2. Background pulse (0-2000ms)
    pulseScale.value = withTiming(3, {
      duration: durations.pulse,
      easing: Easing.out(Easing.ease),
    });
    pulseOpacity.value = withSequence(
      withTiming(0.3, { duration: 800 }),
      withTiming(0, { duration: 1200 })
    );

    // 3. Card slides up (200ms delay) with spring
    cardTranslateY.value = withDelay(200,
      withSpring(0, { ...springs.gentle })
    );
    cardOpacity.value = withDelay(200,
      withTiming(1, { duration: 400 })
    );

    // 4. Trip name slides in (800ms)
    tripNameOpacity.value = withDelay(800,
      withTiming(1, { duration: 300 })
    );
    tripNameTranslateX.value = withDelay(800,
      withTiming(0, { duration: 300 })
    );

    // 5. Destination fades in (1000ms)
    destinationOpacity.value = withDelay(1000,
      withTiming(1, { duration: 300 })
    );

    // 6. Date fades in (1100ms)
    dateOpacity.value = withDelay(1100,
      withTiming(1, { duration: 300 })
    );

    // 7. MapPin icon pops in (1200ms)
    mapPinScale.value = withDelay(1200,
      withSpring(1, { damping: 12, stiffness: 200 })
    );

    // 8. Barcode fades in (1300ms)
    barcodeOpacity.value = withDelay(1300,
      withTiming(1, { duration: 300 })
    );

    // 9. APPROVED stamp slams in (1500ms)
    stampOpacity.value = withDelay(1500,
      withTiming(1, { duration: 150 })
    );
    stampScale.value = withDelay(1500,
      withSpring(1, { ...springs.snappy })
    );
    stampRotate.value = withDelay(1500,
      withSpring(-12, { ...springs.snappy })
    );

    // 10. Particles burst (1800ms+)
    particleValues.forEach((particle, index) => {
      const delay = 1800 + index * 50;
      const target = PARTICLE_TARGETS[index];

      particle.translateY.value = withDelay(delay,
        withTiming(target.targetY, { duration: 1500, easing: Easing.out(Easing.ease) })
      );
      particle.translateX.value = withDelay(delay,
        withTiming(target.targetX, { duration: 1500, easing: Easing.out(Easing.ease) })
      );
      particle.opacity.value = withDelay(delay,
        withSequence(
          withTiming(1, { duration: 200 }),
          withDelay(1200, withTiming(0, { duration: 300 }))
        )
      );
      particle.scale.value = withDelay(delay,
        withSequence(
          withTiming(1, { duration: 200 }),
          withTiming(0.5, { duration: 1500 })
        )
      );
      particle.rotate.value = withDelay(delay,
        withTiming(target.targetRotate, { duration: 1700 })
      );
    });

    // 11. Success text fades in (2500ms)
    successTextOpacity.value = withDelay(2500,
      withTiming(1, { duration: 300 })
    );
    successTextTranslateY.value = withDelay(2500,
      withTiming(0, { duration: 300 })
    );

    // 12. Complete and navigate (6000ms - 6 seconds total)
    const timeout = setTimeout(() => {
      overlayOpacity.value = withTiming(0, { duration: 300 }, () => {
        runOnJS(onAnimationComplete)();
      });
    }, 6000);

    return () => clearTimeout(timeout);
  }, []);

  // Animated styles
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: cardTranslateY.value }],
    opacity: cardOpacity.value,
  }));

  const mapPinStyle = useAnimatedStyle(() => ({
    transform: [{ scale: mapPinScale.value }],
  }));

  const tripNameStyle = useAnimatedStyle(() => ({
    opacity: tripNameOpacity.value,
    transform: [{ translateX: tripNameTranslateX.value }],
  }));

  const destinationStyle = useAnimatedStyle(() => ({
    opacity: destinationOpacity.value,
  }));

  const dateStyle = useAnimatedStyle(() => ({
    opacity: dateOpacity.value,
  }));

  const stampStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: stampScale.value },
      { rotate: `${stampRotate.value}deg` },
    ],
    opacity: stampOpacity.value,
  }));

  const barcodeStyle = useAnimatedStyle(() => ({
    opacity: barcodeOpacity.value,
  }));

  const successTextStyle = useAnimatedStyle(() => ({
    opacity: successTextOpacity.value,
    transform: [{ translateY: successTextTranslateY.value }],
  }));

  // Stamp green color from design system (naturaleza category)
  const stampGreen = colors.categories.naturaleza.base;
  const stampGreenBg = addOpacity(stampGreen, 0.1);

  return (
    <Animated.View style={[styles.overlay, overlayStyle]}>
      {/* Background */}
      <View style={[styles.background, { backgroundColor: c.background }]} />

      {/* Background gradient pulse */}
      <Animated.View style={[styles.pulse, pulseStyle]}>
        <LinearGradient
          colors={[
            addOpacity(gradients.sunset.colors[0], 0.4),
            addOpacity(gradients.sunset.colors[2], 0.4),
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.pulseGradient}
        />
      </Animated.View>

      {/* Floating particles - using Particle component for proper hook usage */}
      {particleValues.map((particle, index) => (
        <Particle
          key={index}
          index={index}
          translateY={particle.translateY}
          translateX={particle.translateX}
          opacity={particle.opacity}
          scale={particle.scale}
          rotate={particle.rotate}
        />
      ))}

      {/* Boarding Pass Card */}
      <Animated.View
        style={[
          styles.card,
          {
            backgroundColor: c.card,
            borderColor: c.border,
          },
          isDark ? shadows.floatDark : shadows.float,
          cardStyle,
        ]}
      >
        {/* Card Header */}
        <LinearGradient
          colors={gradients.sunset.colors as [string, string, string]}
          start={gradients.sunset.start}
          end={gradients.sunset.end}
          locations={gradients.sunset.locations as [number, number, number]}
          style={styles.cardHeader}
        >
          <View style={styles.headerRow}>
            <Text style={styles.boardingPassLabel}>Boarding Pass</Text>
            <Animated.View style={mapPinStyle}>
              <MapPin size={20} color={colors.white} />
            </Animated.View>
          </View>
          <Animated.Text
            style={[styles.tripNameText, tripNameStyle]}
            numberOfLines={1}
          >
            {tripName || 'New Adventure'}
          </Animated.Text>
        </LinearGradient>

        {/* Perforation line */}
        <View style={[styles.perforationContainer, { backgroundColor: c.card }]}>
          <View style={[styles.perforationHole, styles.perforationLeft, { backgroundColor: c.background }]} />
          <View style={[styles.perforationHole, styles.perforationRight, { backgroundColor: c.background }]} />
          <View style={[styles.dashedLine, { borderColor: addOpacity(c.mutedForeground, 0.3) }]} />
        </View>

        {/* Card Body */}
        <View style={styles.cardBody}>
          <View style={styles.infoRow}>
            <View style={styles.infoColumn}>
              <Text style={[styles.infoLabel, { color: c.mutedForeground }]}>Destination</Text>
              <Animated.Text
                style={[styles.infoValue, { color: c.foreground }, destinationStyle]}
                numberOfLines={1}
              >
                {destination || 'Anywhere'}
              </Animated.Text>
            </View>
            <View style={[styles.infoColumn, styles.infoColumnRight]}>
              <Text style={[styles.infoLabel, { color: c.mutedForeground }]}>Date</Text>
              <Animated.Text
                style={[styles.dateValue, { color: c.foreground }, dateStyle]}
                numberOfLines={1}
              >
                {formatDate(startDate)}
              </Animated.Text>
            </View>
          </View>

          {/* Barcode */}
          <Animated.View style={[styles.barcodeContainer, barcodeStyle]}>
            {BARCODE_BARS.map((bar, index) => (
              <View
                key={index}
                style={[
                  styles.barcodeBar,
                  {
                    width: bar.width,
                    height: bar.height,
                    backgroundColor: addOpacity(c.foreground, 0.8),
                  },
                ]}
              />
            ))}
          </Animated.View>

          {/* APPROVED Stamp - positioned in bottom right, not overlapping text */}
          <Animated.View style={[styles.stampContainer, stampStyle]}>
            <View style={[styles.stampCircle, { borderColor: stampGreen, backgroundColor: stampGreenBg }]}>
              <Stamp size={24} color={stampGreen} style={styles.stampIcon} />
              <Text style={[styles.stampText, { color: stampGreen }]}>Approved</Text>
            </View>
          </Animated.View>
        </View>
      </Animated.View>

      {/* Success text below card */}
      <Animated.View style={[styles.successTextContainer, successTextStyle]}>
        <Text style={[styles.successTitle, { color: c.foreground }]}>Trip Created!</Text>
        <Text style={[styles.successSubtitle, { color: c.mutedForeground }]}>Pack your bags</Text>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 50,
  },
  background: {
    ...StyleSheet.absoluteFillObject,
  },
  pulse: {
    position: 'absolute',
    width: 256,
    height: 256,
    borderRadius: 128,
    overflow: 'hidden',
  },
  pulseGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 128,
  },
  particle: {
    position: 'absolute',
    bottom: '33%',
  },
  card: {
    width: 320,
    borderRadius: borderRadius['2xl'],
    overflow: 'hidden',
    borderWidth: 1,
  },
  cardHeader: {
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  boardingPassLabel: {
    fontSize: typography.fontSize.xs,
    fontFamily: typography.fontFamily.semiBold,
    color: 'rgba(255, 255, 255, 0.7)',
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wider,
  },
  tripNameText: {
    ...typography.textStyles.h4,
    color: colors.white,
    marginTop: spacing[1],
  },
  perforationContainer: {
    height: 16,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  perforationHole: {
    position: 'absolute',
    width: 16,
    height: 32,
    top: -8,
  },
  perforationLeft: {
    left: 0,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
  },
  perforationRight: {
    right: 0,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  dashedLine: {
    flex: 1,
    marginHorizontal: 32,
    borderTopWidth: 2,
    borderStyle: 'dashed',
  },
  cardBody: {
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
    paddingBottom: spacing[6],
    minHeight: 140,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  infoColumn: {
    flex: 1,
  },
  infoColumnRight: {
    alignItems: 'flex-end',
  },
  infoLabel: {
    fontSize: typography.fontSize.xs,
    fontFamily: typography.fontFamily.regular,
    textTransform: 'uppercase',
    marginBottom: spacing[1],
  },
  infoValue: {
    ...typography.textStyles.body,
    fontFamily: typography.fontFamily.semiBold,
  },
  dateValue: {
    ...typography.textStyles.bodySmall,
    fontFamily: typography.fontFamily.medium,
  },
  stampContainer: {
    position: 'absolute',
    bottom: 8,
    right: 12,
  },
  stampCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampIcon: {
    marginBottom: 2,
  },
  stampText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    textTransform: 'uppercase',
  },
  barcodeContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 1,
    marginTop: spacing[4],
  },
  barcodeBar: {
    borderRadius: 1,
  },
  successTextContainer: {
    position: 'absolute',
    bottom: 80,
    alignItems: 'center',
  },
  successTitle: {
    ...typography.textStyles.body,
    fontFamily: typography.fontFamily.semiBold,
    marginBottom: spacing[1],
  },
  successSubtitle: {
    ...typography.textStyles.bodySmall,
  },
});

export default BoardingPassAnimation;
