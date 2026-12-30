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
    expect(getByText('Scroll.')).toBeTruthy();
    expect(getByText('Plan.')).toBeTruthy();
    expect(getByText('Travel.')).toBeTruthy();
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

  it('renders video background', () => {
    const { getByTestId } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );
    expect(getByTestId('video-view')).toBeTruthy();
  });

  it('renders dark overlay for readability', () => {
    const { toJSON } = render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );
    const tree = JSON.stringify(toJSON());
    expect(tree).toContain('rgba(0, 0, 0, 0.4)');
  });

  it('calls onAnimationComplete after timeout', () => {
    render(
      <AnimatedSplash onAnimationComplete={mockOnAnimationComplete} />
    );

    // Before timeout, should not be called
    expect(mockOnAnimationComplete).not.toHaveBeenCalled();

    // Advance past the 4800ms timeout + animation
    act(() => {
      jest.advanceTimersByTime(5100);
    });

    // The mocked withTiming calls the callback synchronously in tests
    expect(mockOnAnimationComplete).toHaveBeenCalled();
  });
});
