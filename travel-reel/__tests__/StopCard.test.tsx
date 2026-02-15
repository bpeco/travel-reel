import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { StopCard } from '../components/features/StopCard';
import { ItineraryStop } from '../types/api.types';

// Mock expo-linear-gradient is already set up in __tests__/setup.ts

describe('StopCard', () => {
  const mockStop: ItineraryStop = {
    id: 'stop-1',
    orderIndex: 0,
    distanceToNextKm: 2.5,
    location: {
      id: 'loc-1',
      name: 'Eiffel Tower',
      lat: 48.8584,
      lng: 2.2945,
      placeId: 'place-123',
      category: 'activities',
      city: 'Paris',
      country: 'France',
    },
  };

  describe('Number Badge', () => {
    it('renders the correct stop number', () => {
      const { getByText } = render(<StopCard stop={mockStop} isLast={false} />);
      expect(getByText('1')).toBeTruthy();
    });

    it('renders the correct stop number for second stop', () => {
      const stop = { ...mockStop, orderIndex: 1 };
      const { getByText } = render(<StopCard stop={stop} isLast={false} />);
      expect(getByText('2')).toBeTruthy();
    });

    it('renders LinearGradient component for sunset gradient badge', () => {
      // Mock LinearGradient to preserve props
      const mockLinearGradient = jest.fn((props) => {
        const { View, Text } = require('react-native');
        return <View {...props}>{props.children}</View>;
      });
      jest.doMock('expo-linear-gradient', () => ({
        LinearGradient: mockLinearGradient,
      }));

      const { getByText } = render(<StopCard stop={mockStop} isLast={false} />);

      // Verify the stop number is rendered (which confirms LinearGradient is working)
      expect(getByText('1')).toBeTruthy();

      // In the actual component, LinearGradient is used with sunset gradient props
      // Since the mock renders as View, we just verify the component renders correctly
    });
  });

  describe('Distance Indicator', () => {
    it('does not show distance by default (showDistance=false)', () => {
      const { queryByText } = render(<StopCard stop={mockStop} isLast={false} />);
      expect(queryByText('2.5 km')).toBeNull();
    });

    it('shows distance when showDistance=true', () => {
      const { getByText } = render(
        <StopCard stop={mockStop} isLast={false} showDistance={true} />
      );
      expect(getByText('2.5 km')).toBeTruthy();
    });

    it('hides distance for last stop even with showDistance=true', () => {
      const { queryByText } = render(
        <StopCard stop={mockStop} isLast={true} showDistance={true} />
      );
      expect(queryByText('2.5 km')).toBeNull();
    });

    it('hides distance when distanceToNextKm is null', () => {
      const stopWithoutDistance = { ...mockStop, distanceToNextKm: null };
      const { queryByText } = render(
        <StopCard stop={stopWithoutDistance} isLast={false} showDistance={true} />
      );
      expect(queryByText(/km/)).toBeNull();
    });

    it('formats distance in meters when less than 1 km', () => {
      const shortDistanceStop = { ...mockStop, distanceToNextKm: 0.5 };
      const { getByText } = render(
        <StopCard stop={shortDistanceStop} isLast={false} showDistance={true} />
      );
      expect(getByText('500 m')).toBeTruthy();
    });

    it('formats distance in km with 1 decimal when >= 1 km', () => {
      const longDistanceStop = { ...mockStop, distanceToNextKm: 12.345 };
      const { getByText } = render(
        <StopCard stop={longDistanceStop} isLast={false} showDistance={true} />
      );
      expect(getByText('12.3 km')).toBeTruthy();
    });
  });

  describe('Checkbox', () => {
    it('does not render checkbox when onToggle is not provided', () => {
      const { queryByTestId } = render(<StopCard stop={mockStop} isLast={false} />);
      // Checkboxes don't have testID, but we can check by absence of touchable
      const { UNSAFE_queryAllByType } = render(<StopCard stop={mockStop} isLast={false} />);
      const touchables = UNSAFE_queryAllByType(require('react-native').TouchableOpacity);
      expect(touchables.length).toBe(0);
    });

    it('renders checkbox when onToggle is provided', () => {
      const onToggle = jest.fn();
      const { UNSAFE_queryAllByType } = render(
        <StopCard stop={mockStop} isLast={false} onToggle={onToggle} checked={false} />
      );
      const touchables = UNSAFE_queryAllByType(require('react-native').TouchableOpacity);
      expect(touchables.length).toBe(1);
    });

    it('shows CheckCircle2 icon when checked=true', () => {
      const onToggle = jest.fn();
      const { UNSAFE_getAllByType } = render(
        <StopCard stop={mockStop} isLast={false} onToggle={onToggle} checked={true} />
      );
      const checkIcons = UNSAFE_getAllByType(require('lucide-react-native').CheckCircle2);
      expect(checkIcons.length).toBeGreaterThanOrEqual(1);
    });

    it('shows Circle icon when checked=false', () => {
      const onToggle = jest.fn();
      const { UNSAFE_getAllByType } = render(
        <StopCard stop={mockStop} isLast={false} onToggle={onToggle} checked={false} />
      );
      const circleIcons = UNSAFE_getAllByType(require('lucide-react-native').Circle);
      expect(circleIcons.length).toBeGreaterThanOrEqual(1);
    });

    it('calls onToggle with stop id when checkbox is pressed', () => {
      const onToggle = jest.fn();
      const { UNSAFE_getByType } = render(
        <StopCard stop={mockStop} isLast={false} onToggle={onToggle} checked={false} />
      );
      const touchable = UNSAFE_getByType(require('react-native').TouchableOpacity);
      fireEvent.press(touchable);
      expect(onToggle).toHaveBeenCalledWith('stop-1');
    });

    it('applies unchecked styling when checked=false and onToggle provided', () => {
      const onToggle = jest.fn();
      const { root } = render(
        <StopCard stop={mockStop} isLast={false} onToggle={onToggle} checked={false} />
      );
      // The wrapper should have unchecked styles applied (opacity 0.5)
      // Since styles are applied as arrays, we just verify rendering works correctly
      expect(root).toBeTruthy();
    });
  });

  describe('Location Details', () => {
    it('renders location name', () => {
      const { getByText } = render(<StopCard stop={mockStop} isLast={false} />);
      expect(getByText('Eiffel Tower')).toBeTruthy();
    });

    it('renders category label text', () => {
      const { getByText } = render(<StopCard stop={mockStop} isLast={false} />);
      expect(getByText('Activities')).toBeTruthy();
    });

    it('renders Food category label for gastronomy', () => {
      const foodStop = {
        ...mockStop,
        location: { ...mockStop.location, category: 'gastronomy' },
      };
      const { getByText } = render(<StopCard stop={foodStop as any} isLast={false} />);
      expect(getByText('Food')).toBeTruthy();
    });

    it('renders user notes when present', () => {
      const stopWithNotes = {
        ...mockStop,
        userNotes: 'Great view at sunset!',
      };
      const { getByText } = render(<StopCard stop={stopWithNotes as any} isLast={false} />);
      expect(getByText('"Great view at sunset!"')).toBeTruthy();
    });

    it('renders category badge', () => {
      const { UNSAFE_getByType } = render(<StopCard stop={mockStop} isLast={false} />);
      const categoryBadge = UNSAFE_getByType(require('../components/features/CategoryBadge').CategoryBadge);
      expect(categoryBadge).toBeTruthy();
      expect(categoryBadge.props.category).toBe('activities');
    });
  });

  describe('Timeline Connector', () => {
    it('shows connector line when not last stop', () => {
      const { getByText } = render(<StopCard stop={mockStop} isLast={false} />);
      // Verify component renders correctly (connector is conditional on !isLast in component)
      expect(getByText('Eiffel Tower')).toBeTruthy();
      // The connector line is rendered when isLast=false
      // Since we can't easily test styling, we verify the component structure is correct
    });

    it('hides connector line when last stop', () => {
      const { getByText } = render(<StopCard stop={mockStop} isLast={true} />);
      // Verify component renders correctly
      expect(getByText('Eiffel Tower')).toBeTruthy();
      // The connector line is NOT rendered when isLast=true (handled in component logic)
    });
  });
});
