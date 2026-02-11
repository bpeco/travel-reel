import React, { useEffect } from 'react';
import { View, Text, Image, StyleSheet, ImageSourcePropType } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  interpolate,
} from 'react-native-reanimated';
import { colors } from '@/constants/colors';
import { textStyles, fontFamily } from '@/constants/typography';
import { spacing } from '@/constants/spacing';

export interface TitlePart {
  text: string;
  styled?: boolean;
}

interface OnboardingSlideProps {
  titleParts: TitlePart[];
  description: string;
  image: ImageSourcePropType;
  width: number;
  isActive: boolean;
}

export function OnboardingSlide({
  titleParts,
  description,
  image,
  width,
  isActive,
}: OnboardingSlideProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (isActive) {
      progress.value = 0;
      progress.value = withDelay(100, withTiming(1, { duration: 600 }));
    } else {
      progress.value = 0;
    }
  }, [isActive]);

  const imageStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1], 'clamp'),
    transform: [
      {
        scale: interpolate(progress.value, [0, 1], [0.92, 1], 'clamp'),
      },
    ],
  }));

  const textContainerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.2, 1], [0, 1], 'clamp'),
    transform: [
      {
        translateY: interpolate(progress.value, [0.2, 1], [24, 0], 'clamp'),
      },
    ],
  }));

  return (
    <View style={[styles.container, { width }]}>
      <Animated.View style={[styles.imageContainer, imageStyle]}>
        <Image source={image} style={styles.image} resizeMode="contain" />
      </Animated.View>

      <Animated.View style={[styles.textContainer, textContainerStyle]}>
        <Text style={styles.title}>
          {titleParts.map((part, index) => (
            <Text
              key={index}
              style={part.styled ? styles.titleStyled : styles.titleNormal}
            >
              {part.text}
            </Text>
          ))}
        </Text>
        <Text style={styles.description}>{description}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: spacing[6],
    paddingTop: spacing[10],
  },
  imageContainer: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    maxHeight: '55%',
  },
  image: {
    width: '85%',
    height: '100%',
  },
  textContainer: {
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    gap: spacing[3],
  },
  title: {
    ...textStyles.h1,
    color: colors.light.foreground,
    textAlign: 'center',
  },
  titleNormal: {
    ...textStyles.h1,
    color: colors.light.foreground,
  },
  titleStyled: {
    ...textStyles.h1,
    fontFamily: fontFamily.extraBoldItalic,
    color: colors.light.primary,
  },
  description: {
    ...textStyles.body,
    color: colors.light.mutedForeground,
    textAlign: 'center',
    lineHeight: 24,
  },
});
