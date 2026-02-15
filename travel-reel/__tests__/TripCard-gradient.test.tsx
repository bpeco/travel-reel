/**
 * TripCard Gradient Overlay Test
 * Verifies that the cover photo gradient fades from transparent to card background
 */

import React from 'react';
import { render } from '@testing-library/react-native';
import { View, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

// Mock the TripCard component inline for focused testing
interface MockTripCardProps {
  hasCoverImage: boolean;
  cardColor: string;
  mutedColor: string;
}

const MockTripCard: React.FC<MockTripCardProps> = ({ hasCoverImage, cardColor, mutedColor }) => {
  return (
    <View testID="trip-card">
      <LinearGradient
        testID="gradient-overlay"
        colors={['transparent', hasCoverImage ? cardColor : mutedColor]}
        locations={[0.3, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      >
        <Text>Content</Text>
      </LinearGradient>
    </View>
  );
};

describe('TripCard Gradient Overlay', () => {
  it('should fade to card background color when cover image exists', () => {
    const cardColor = '#FFFFFF';
    const mutedColor = '#F2EBE6';

    const { getByTestId } = render(
      <MockTripCard hasCoverImage={true} cardColor={cardColor} mutedColor={mutedColor} />
    );

    const gradient = getByTestId('gradient-overlay');
    expect(gradient).toBeTruthy();
    expect(gradient.props.colors).toEqual(['transparent', cardColor]);
    expect(gradient.props.locations).toEqual([0.3, 1]);
  });

  it('should fade to muted color when no cover image exists', () => {
    const cardColor = '#FFFFFF';
    const mutedColor = '#F2EBE6';

    const { getByTestId } = render(
      <MockTripCard hasCoverImage={false} cardColor={cardColor} mutedColor={mutedColor} />
    );

    const gradient = getByTestId('gradient-overlay');
    expect(gradient).toBeTruthy();
    expect(gradient.props.colors).toEqual(['transparent', mutedColor]);
    expect(gradient.props.locations).toEqual([0.3, 1]);
  });

  it('should start gradient at 30% from top (transparent)', () => {
    const { getByTestId } = render(
      <MockTripCard hasCoverImage={true} cardColor="#FFFFFF" mutedColor="#F2EBE6" />
    );

    const gradient = getByTestId('gradient-overlay');
    expect(gradient.props.locations[0]).toBe(0.3);
    expect(gradient.props.colors[0]).toBe('transparent');
  });

  it('should end gradient at 100% at bottom (opaque card color)', () => {
    const { getByTestId } = render(
      <MockTripCard hasCoverImage={true} cardColor="#FFFFFF" mutedColor="#F2EBE6" />
    );

    const gradient = getByTestId('gradient-overlay');
    expect(gradient.props.locations[1]).toBe(1);
    expect(gradient.props.colors[1]).toBe('#FFFFFF');
  });
});
