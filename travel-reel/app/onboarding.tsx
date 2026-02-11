import React, { useRef, useState, useCallback } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Dimensions,
  Pressable,
  Text,
  ImageSourcePropType,
  ViewToken,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { ArrowRight } from 'lucide-react-native';
import { Button } from '@/components/common/Button';
import { OnboardingSlide, TitlePart } from '@/components/features/OnboardingSlide';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/typography';
import { spacing } from '@/constants/spacing';
import { springs } from '@/constants/animations';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const ONBOARDING_KEY = '@reelify_has_seen_onboarding';

interface OnboardingSlideData {
  id: string;
  titleParts: TitlePart[];
  description: string;
  image: ImageSourcePropType;
  buttonLabel: string;
  buttonIcon?: 'arrow-right';
  showSkip: boolean;
}

const slides: OnboardingSlideData[] = [
  {
    id: '1',
    titleParts: [
      { text: 'See it. ' },
      { text: 'Plan it.', styled: true },
    ],
    description:
      'Turn travel reels into real-life itineraries. Paste a link and let Reelify do the rest.',
    image: require('../assets/onboarding/onboarding-1.png'),
    buttonLabel: 'Next',
    showSkip: true,
  },
  {
    id: '2',
    titleParts: [
      { text: 'Spotted a\n' },
      { text: 'Dream Trip?', styled: true },
    ],
    description:
      'Share any travel reel directly to Reelify from TikTok or Instagram.',
    image: require('../assets/onboarding/onboarding-2.png'),
    buttonLabel: 'Next',
    showSkip: true,
  },
  {
    id: '3',
    titleParts: [
      { text: 'Copy, Paste, ' },
      { text: 'Plan.', styled: true },
    ],
    description:
      'Just paste the reel URL and we\'ll extract every location, automatically.',
    image: require('../assets/onboarding/onboarding-3.png'),
    buttonLabel: 'Next',
    showSkip: true,
  },
  {
    id: '4',
    titleParts: [
      { text: 'Meet ' },
      { text: 'Scout', styled: true },
      { text: ',\n' },
      { text: 'Your ' },
      { text: 'AI-Guide', styled: true },
    ],
    description:
      'Ask Scout to add stops, plan routes, or discover hidden gems near your itinerary.',
    image: require('../assets/onboarding/onboarding-4.png'),
    buttonLabel: 'Next',
    showSkip: true,
  },
  {
    id: '5',
    titleParts: [
      { text: 'Your Trip,\n' },
      { text: 'AI-Perfected.', styled: true },
    ],
    description:
      'Review, reorder, and customize every stop. Your perfect day is one tap away.',
    image: require('../assets/onboarding/onboarding-5.png'),
    buttonLabel: 'Start Planning',
    buttonIcon: 'arrow-right',
    showSkip: true,
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList<OnboardingSlideData>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);

  const handleComplete = useCallback(async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    router.replace('/(auth)/login');
  }, [router]);

  const handleNext = useCallback(() => {
    if (activeIndexRef.current === slides.length - 1) {
      handleComplete();
    } else {
      flatListRef.current?.scrollToIndex({
        index: activeIndexRef.current + 1,
        animated: true,
      });
    }
  }, [handleComplete]);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index != null) {
        const next = viewableItems[0].index;
        if (next !== activeIndexRef.current) {
          activeIndexRef.current = next;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        setActiveIndex(next);
      }
    }
  ).current;

  const viewabilityConfig = useRef({
    viewAreaCoveragePercentThreshold: 50,
  }).current;

  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: SCREEN_WIDTH,
      offset: SCREEN_WIDTH * index,
      index,
    }),
    []
  );

  const renderSlide = useCallback(
    ({ item, index }: { item: OnboardingSlideData; index: number }) => (
      <OnboardingSlide
        titleParts={item.titleParts}
        description={item.description}
        image={item.image}
        width={SCREEN_WIDTH}
        isActive={index === activeIndex}
      />
    ),
    [activeIndex]
  );

  const currentSlide = slides[activeIndex];
  const buttonIcon =
    currentSlide.buttonIcon === 'arrow-right' ? (
      <ArrowRight size={18} color={colors.white} />
    ) : undefined;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {currentSlide.showSkip && (
        <Pressable
          style={styles.skipButton}
          onPress={handleComplete}
          testID="skip-button"
        >
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      )}

      <FlatList
        ref={flatListRef}
        data={slides}
        renderItem={renderSlide}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        getItemLayout={getItemLayout}
        style={styles.flatList}
      />

      <View style={[styles.bottomSection, { paddingBottom: insets.bottom + spacing[6] }]}>
        <View style={styles.pagination}>
          {slides.map((_, index) => (
            <PaginationDot key={index} isActive={index === activeIndex} />
          ))}
        </View>

        <Button
          variant="sunset"
          size="lg"
          fullWidth
          onPress={handleNext}
          rightIcon={buttonIcon}
          testID="onboarding-cta"
        >
          {currentSlide.buttonLabel}
        </Button>
      </View>
    </View>
  );
}

function PaginationDot({ isActive }: { isActive: boolean }) {
  const width = useSharedValue(isActive ? 24 : 8);

  React.useEffect(() => {
    width.value = withSpring(isActive ? 24 : 8, springs.bouncy);
  }, [isActive]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: width.value,
  }));

  return (
    <Animated.View
      style={[
        styles.dot,
        isActive ? styles.dotActive : styles.dotInactive,
        animatedStyle,
      ]}
      testID={isActive ? 'dot-active' : 'dot-inactive'}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.light.background,
  },
  skipButton: {
    position: 'absolute',
    top: 0,
    right: spacing[6],
    zIndex: 10,
    padding: spacing[3],
    marginTop: spacing[1],
  },
  skipText: {
    ...textStyles.label,
    color: colors.light.mutedForeground,
  },
  flatList: {
    flex: 1,
  },
  bottomSection: {
    paddingHorizontal: spacing[6],
    gap: spacing[6],
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing[2],
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    backgroundColor: colors.light.primary,
  },
  dotInactive: {
    backgroundColor: colors.light.border,
  },
});
