import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, useColorScheme } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Download,
  Mic,
  Sparkles,
  MapPin,
  CheckCircle2,
  Eye,
  FileText,
} from 'lucide-react-native';
import { colors, spacing, typography, gradients, borderRadius } from '@/constants';

export type ProcessingStage =
  | 'submitting'
  | 'downloading'
  | 'transcribing'
  | 'generating'
  | 'geocoding'
  | 'reusing'
  | 'reading_visual'
  | 'analyzing'
  | 'success';

interface ProcessingAnimationProps {
  stage: ProcessingStage;
  message?: string;
  percent?: number;
}

const CIRCLE_SIZE = 120;
const ICON_SIZE = 48;
const PROGRESS_HEIGHT = 6;

export function ProcessingAnimation({
  stage,
  message,
  percent,
}: ProcessingAnimationProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const rotateAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const dot1Opacity = useRef(new Animated.Value(0.3)).current;
  const dot2Opacity = useRef(new Animated.Value(0.3)).current;
  const dot3Opacity = useRef(new Animated.Value(0.3)).current;
  const progressWidth = useRef(new Animated.Value(0)).current;

  const isSuccess = stage === 'success';

  // Animate progress bar when percent changes
  useEffect(() => {
    if (percent != null) {
      Animated.timing(progressWidth, {
        toValue: percent,
        duration: 800,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      }).start();
    }
  }, [percent, progressWidth]);

  useEffect(() => {
    // Reset animations on stage change
    scaleAnim.setValue(0);
    opacityAnim.setValue(0);

    // Entrance animation: scale and fade in
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();

    if (isSuccess) {
      // Success bounce animation
      Animated.sequence([
        Animated.spring(scaleAnim, {
          toValue: 1.2,
          tension: 100,
          friction: 3,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [stage]);

  useEffect(() => {
    if (!isSuccess) {
      // Continuous rotation for processing stages
      const rotation = Animated.loop(
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 8000,
          useNativeDriver: true,
        })
      );
      rotation.start();

      // Pulsing dots animation (staggered)
      const createDotAnimation = (animValue: Animated.Value, delay: number) => {
        return Animated.loop(
          Animated.sequence([
            Animated.delay(delay),
            Animated.timing(animValue, {
              toValue: 1,
              duration: 600,
              useNativeDriver: true,
            }),
            Animated.timing(animValue, {
              toValue: 0.3,
              duration: 600,
              useNativeDriver: true,
            }),
          ])
        );
      };

      const dotsAnimation = Animated.parallel([
        createDotAnimation(dot1Opacity, 0),
        createDotAnimation(dot2Opacity, 200),
        createDotAnimation(dot3Opacity, 400),
      ]);

      dotsAnimation.start();

      return () => {
        rotation.stop();
        dotsAnimation.stop();
      };
    }
  }, [isSuccess]);

  const rotate = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const { icon: Icon, label } = getStageConfig(stage);

  const showProgress = percent != null && !isSuccess;

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.circleContainer,
          {
            transform: [{ scale: scaleAnim }, { rotate: isSuccess ? '0deg' : rotate }],
            opacity: opacityAnim,
          },
        ]}
      >
        {isSuccess ? (
          <View
            style={[
              styles.circle,
              { backgroundColor: '#10B981' }, // Success green
            ]}
          >
            <Icon size={ICON_SIZE} color="#FFFFFF" strokeWidth={2} />
          </View>
        ) : (
          <LinearGradient
            colors={gradients.sunset.colors as [string, string, ...string[]]}
            start={gradients.sunset.start}
            end={gradients.sunset.end}
            style={styles.circle}
          >
            <Icon size={ICON_SIZE} color="#FFFFFF" strokeWidth={2} />
          </LinearGradient>
        )}
      </Animated.View>

      <Text style={[styles.label, { color: c.foreground }]}>{label}</Text>

      {message && (
        <Text style={[styles.message, { color: c.mutedForeground }]}>
          {message}
        </Text>
      )}

      {!isSuccess && (
        <View style={styles.dotsContainer}>
          <Animated.View
            style={[
              styles.dot,
              { backgroundColor: colors.coral, opacity: dot1Opacity },
            ]}
          />
          <Animated.View
            style={[
              styles.dot,
              { backgroundColor: colors.coral, opacity: dot2Opacity },
            ]}
          />
          <Animated.View
            style={[
              styles.dot,
              { backgroundColor: colors.coral, opacity: dot3Opacity },
            ]}
          />
        </View>
      )}

      {/* Progress Bar */}
      {showProgress && (
        <View style={styles.progressSection}>
          <View style={[styles.progressTrack, { backgroundColor: c.muted }]}>
            <Animated.View
              style={[
                styles.progressFillContainer,
                {
                  width: progressWidth.interpolate({
                    inputRange: [0, 100],
                    outputRange: ['0%', '100%'],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            >
              <LinearGradient
                colors={gradients.sunset.colors as [string, string, ...string[]]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.progressFill}
              />
            </Animated.View>
          </View>
          <Text style={[styles.percentText, { color: c.mutedForeground }]}>
            {Math.round(percent)}%
          </Text>
        </View>
      )}
    </View>
  );
}

function getStageConfig(stage: ProcessingStage): {
  icon: typeof Download;
  label: string;
} {
  const config = {
    submitting: {
      icon: Sparkles,
      label: 'Submitting reel...',
    },
    downloading: {
      icon: Download,
      label: 'Downloading video...',
    },
    transcribing: {
      icon: Mic,
      label: 'Transcribing audio...',
    },
    generating: {
      icon: Sparkles,
      label: 'Extracting locations...',
    },
    geocoding: {
      icon: MapPin,
      label: 'Finding places...',
    },
    reusing: {
      icon: Sparkles,
      label: "Reusing a fellow traveler's data!",
    },
    reading_visual: {
      icon: Eye,
      label: 'Reading visual content...',
    },
    analyzing: {
      icon: FileText,
      label: 'Analyzing description...',
    },
    success: {
      icon: CheckCircle2,
      label: 'Complete!',
    },
  };

  return config[stage];
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[6],
  },
  circleContainer: {
    marginBottom: spacing[8],
  },
  circle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {
    ...typography.textStyles.h4,
    textAlign: 'center',
    marginBottom: spacing[2],
  },
  message: {
    ...typography.textStyles.body,
    textAlign: 'center',
    marginBottom: spacing[4],
  },
  dotsContainer: {
    flexDirection: 'row',
    gap: spacing[2],
    marginTop: spacing[6],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },

  // Progress bar
  progressSection: {
    width: '100%',
    marginTop: spacing[8],
    alignItems: 'center',
  },
  progressTrack: {
    width: '100%',
    height: PROGRESS_HEIGHT,
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },
  progressFillContainer: {
    height: '100%',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },
  progressFill: {
    flex: 1,
  },
  percentText: {
    ...typography.textStyles.caption,
    marginTop: spacing[2],
  },
});
