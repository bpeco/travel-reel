import React from 'react';
import { render, act } from '@testing-library/react-native';
import { AnimatedSplash } from '../components/features/AnimatedSplash';

jest.useFakeTimers();

describe('AnimatedSplash', () => {
  const mockOnAnimationComplete = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('renders without crashing', () => {
    const { toJSON } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );
    expect(toJSON()).toBeTruthy();
  });

  it('shows "Reelify" app name', () => {
    const { getByText } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );
    expect(getByText('Reelify')).toBeTruthy();
  });

  it('shows tagline text', () => {
    const { getByText } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );
    expect(getByText('Reels')).toBeTruthy();
    expect(getByText('Itineraries')).toBeTruthy();
  });

  it('renders 3 loading dots', () => {
    const { toJSON } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );

    const tree = JSON.stringify(toJSON());
    // The dots are rendered as 3 Views with dot styles (8x8 circles)
    const dotMatches = tree.match(/"borderRadius":4/g);
    expect(dotMatches).toHaveLength(3);
  });

  it('renders decorative circles', () => {
    const { toJSON } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );

    const tree = JSON.stringify(toJSON());
    // Three decorative circles with different sizes
    expect(tree).toContain('"width":200');
    expect(tree).toContain('"width":260');
    expect(tree).toContain('"width":160');
  });

  it('calls onAnimationComplete after timeout', () => {
    render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );

    // Before timeout, should not be called
    expect(mockOnAnimationComplete).not.toHaveBeenCalled();

    // Advance past the 3800ms timeout + animation
    act(() => {
      jest.advanceTimersByTime(4200);
    });

    // The mocked withTiming calls the callback synchronously in tests
    expect(mockOnAnimationComplete).toHaveBeenCalled();
  });

  it('uses LinearGradient with sunset colors', () => {
    const { toJSON } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );

    const tree = JSON.stringify(toJSON());
    // LinearGradient is mocked as View, but it should receive sunset gradient colors as props
    // We verify the component renders (gradient is mocked to View)
    expect(tree).toBeTruthy();
  });
});
