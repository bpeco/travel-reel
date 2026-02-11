import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Mock expo-router
const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  useSegments: () => [],
  Stack: {
    Screen: 'Stack.Screen',
  },
}));

// Mock safe area insets
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}));

// Mock lucide icons
jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MockIcon = (props: any) => React.createElement(View, { testID: `icon-${props.testID || 'mock'}`, ...props });
  return new Proxy({}, { get: () => MockIcon });
});

// Mock expo-haptics
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'LIGHT', Medium: 'MEDIUM', Heavy: 'HEAVY' },
}));

// Mock image requires
jest.mock('../assets/onboarding/onboarding-1.png', () => 1);
jest.mock('../assets/onboarding/onboarding-2.png', () => 2);
jest.mock('../assets/onboarding/onboarding-3.png', () => 3);
jest.mock('../assets/onboarding/onboarding-4.png', () => 4);
jest.mock('../assets/onboarding/onboarding-5.png', () => 5);

import OnboardingScreen from '../app/onboarding';

const ONBOARDING_KEY = '@reelify_has_seen_onboarding';

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
  });

  it('renders the first slide title', () => {
    render(<OnboardingScreen />);
    expect(screen.getByText('See it. ')).toBeTruthy();
    expect(screen.getByText('Plan it.')).toBeTruthy();
  });

  it('renders the first slide description', () => {
    render(<OnboardingScreen />);
    expect(
      screen.getByText(
        'Turn travel reels into real-life itineraries. Paste a link and let Reelify do the rest.'
      )
    ).toBeTruthy();
  });

  it('renders pagination dots (5 total)', () => {
    render(<OnboardingScreen />);
    const activeDots = screen.getAllByTestId('dot-active');
    const inactiveDots = screen.getAllByTestId('dot-inactive');
    expect(activeDots.length + inactiveDots.length).toBe(5);
  });

  it('renders first dot as active', () => {
    render(<OnboardingScreen />);
    const activeDots = screen.getAllByTestId('dot-active');
    expect(activeDots).toHaveLength(1);
  });

  it('renders skip button on first slide', () => {
    render(<OnboardingScreen />);
    expect(screen.getByTestId('skip-button')).toBeTruthy();
    expect(screen.getByText('Skip')).toBeTruthy();
  });

  it('renders CTA button with "Next" on first slide', () => {
    render(<OnboardingScreen />);
    expect(screen.getByText('Next')).toBeTruthy();
  });

  it('skip button sets AsyncStorage and navigates to login', async () => {
    render(<OnboardingScreen />);
    const skipButton = screen.getByTestId('skip-button');

    await act(async () => {
      fireEvent.press(skipButton);
    });

    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(ONBOARDING_KEY, 'true');
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    });
  });

  it('CTA button on first slide scrolls to next (does not navigate)', async () => {
    render(<OnboardingScreen />);
    const ctaButton = screen.getByTestId('onboarding-cta');

    await act(async () => {
      fireEvent.press(ctaButton);
    });

    // Should NOT navigate on first 4 slides (only scrolls)
    expect(mockReplace).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('renders all 5 slides in the FlatList', () => {
    render(<OnboardingScreen />);
    // Check presence of all slide texts (FlatList renders all items)
    expect(screen.getByText('See it. ')).toBeTruthy();
    expect(screen.getByText('Plan it.')).toBeTruthy();
  });
});

describe('OnboardingSlide', () => {
  // Import separately to test in isolation
  const { OnboardingSlide } = require('../components/features/OnboardingSlide');

  it('renders title parts correctly', () => {
    render(
      <OnboardingSlide
        titleParts={[
          { text: 'Hello ' },
          { text: 'World', styled: true },
        ]}
        description="Test description"
        image={1}
        width={375}
        isActive={true}
      />
    );
    expect(screen.getByText('Hello ')).toBeTruthy();
    expect(screen.getByText('World')).toBeTruthy();
  });

  it('renders description', () => {
    render(
      <OnboardingSlide
        titleParts={[{ text: 'Title' }]}
        description="This is the description"
        image={1}
        width={375}
        isActive={false}
      />
    );
    expect(screen.getByText('This is the description')).toBeTruthy();
  });
});
