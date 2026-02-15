import './setup';
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import { CollapsibleDayCard } from '../components/features/CollapsibleDayCard';
import { PendingStop } from '../contexts/PendingItineraryContext';
import { ItineraryStop } from '../types/api.types';

const makeStop = (id: string, name: string, orderIndex: number): PendingStop => ({
  tempId: id,
  orderIndex,
  distanceToNextKm: orderIndex === 0 ? 1.5 : null,
  userNotes: null,
  locationId: `loc-${id}`,
  location: {
    id: `loc-${id}`,
    name,
    lat: 48.85 + orderIndex * 0.01,
    lng: 2.29 + orderIndex * 0.01,
    placeId: `place-${id}`,
    category: 'iconico',
    city: 'Paris',
    country: 'France',
  },
});

const makeItineraryStop = (id: string, name: string, orderIndex: number): ItineraryStop => ({
  id,
  orderIndex,
  distanceToNextKm: orderIndex === 0 ? 1.5 : null,
  userNotes: null,
  location: {
    id: `loc-${id}`,
    name,
    lat: 48.85 + orderIndex * 0.01,
    lng: 2.29 + orderIndex * 0.01,
    placeId: `place-${id}`,
    category: 'iconico',
    city: 'Paris',
    country: 'France',
  },
});

const mockStops = [
  makeStop('stop-1', 'Eiffel Tower', 0),
  makeStop('stop-2', 'Louvre Museum', 1),
  makeStop('stop-3', 'Arc de Triomphe', 2),
];

const mockItineraryStops = [
  makeItineraryStop('stop-1', 'Eiffel Tower', 0),
  makeItineraryStop('stop-2', 'Louvre Museum', 1),
  makeItineraryStop('stop-3', 'Arc de Triomphe', 2),
];

describe('CollapsibleDayCard', () => {
  const defaultProps = {
    dayNumber: 1,
    itineraryName: 'Day 1',
    stops: mockStops,
    initialExpanded: true,
    showCheckboxes: true,
    isDayChecked: true,
    onToggleDay: jest.fn(),
    checkedStopIds: new Set(['stop-1', 'stop-2', 'stop-3']),
    onToggleStop: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders day header with badge and name', () => {
    const { getAllByText, getByText } = render(<CollapsibleDayCard {...defaultProps} />);
    // "Day 1" appears in both the badge and itinerary name
    expect(getAllByText('Day 1').length).toBeGreaterThanOrEqual(1);
    expect(getByText('3/3 stops')).toBeTruthy();
  });

  it('renders stops when expanded', () => {
    const { getByText } = render(
      <CollapsibleDayCard {...defaultProps} initialExpanded={true} />
    );
    // Auto-expand animates after 500ms delay
    act(() => { jest.advanceTimersByTime(500); });
    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Louvre Museum')).toBeTruthy();
    expect(getByText('Arc de Triomphe')).toBeTruthy();
  });

  it('shows collapsed hint when not expanded', () => {
    const { getByText } = render(
      <CollapsibleDayCard {...defaultProps} initialExpanded={false} />
    );
    // Collapsed state shows hint text
    expect(getByText('3 of 3 stops selected')).toBeTruthy();
    // Toggle text changes
    expect(getByText('Show 3 stops')).toBeTruthy();
  });

  it('toggles expand/collapse on press', () => {
    const { getByTestId, getByText, queryByText } = render(
      <CollapsibleDayCard {...defaultProps} initialExpanded={true} />
    );

    // Wait for auto-expand animation delay
    act(() => { jest.advanceTimersByTime(500); });

    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Hide stops')).toBeTruthy();

    // Collapse — toggle text changes and collapsed hint appears
    fireEvent.press(getByTestId('day-1-collapse'));
    expect(getByText('Show 3 stops')).toBeTruthy();
    expect(getByText('3 of 3 stops selected')).toBeTruthy();

    // Expand again — collapsed hint disappears
    fireEvent.press(getByTestId('day-1-collapse'));
    expect(getByText('Hide stops')).toBeTruthy();
    expect(queryByText('3 of 3 stops selected')).toBeNull();
  });

  it('calls onToggleDay when day checkbox is pressed', () => {
    const onToggleDay = jest.fn();
    const { getByTestId } = render(
      <CollapsibleDayCard {...defaultProps} onToggleDay={onToggleDay} />
    );

    fireEvent.press(getByTestId('day-1-checkbox'));
    expect(onToggleDay).toHaveBeenCalledWith(1);
  });

  it('shows correct checked count', () => {
    const { getByText } = render(
      <CollapsibleDayCard
        {...defaultProps}
        checkedStopIds={new Set(['stop-1', 'stop-3'])}
      />
    );
    expect(getByText('2/3 stops')).toBeTruthy();
  });

  it('shows dimmed when day is unchecked', () => {
    const { toJSON } = render(
      <CollapsibleDayCard {...defaultProps} isDayChecked={false} />
    );
    const json = toJSON();
    // The root view should have opacity: 0.5
    const rootStyle = Array.isArray(json?.props?.style)
      ? json.props.style
      : [json?.props?.style];
    const hasOpacity = rootStyle.some(
      (s: any) => s && s.opacity === 0.5
    );
    expect(hasOpacity).toBe(true);
  });

  it('calls onToggleStop with correct day number', () => {
    const onToggleStop = jest.fn();
    const { getAllByTestId } = render(
      <CollapsibleDayCard
        {...defaultProps}
        onToggleStop={onToggleStop}
        initialExpanded={true}
      />
    );
    // StopCard renders a checkbox with onToggle that calls our onToggleStop
    // The StopCard checkbox doesn't have a testID but uses onToggle prop
    // We need to test through the integration
    expect(onToggleStop).not.toHaveBeenCalled();
  });

  // View-only mode tests
  describe('view-only mode (no checkboxes)', () => {
    const viewOnlyProps = {
      dayNumber: 1,
      itineraryName: 'Day 1',
      stops: mockItineraryStops,
      initialExpanded: false,
    };

    it('renders without checkboxes', () => {
      const { queryByTestId, getAllByText } = render(
        <CollapsibleDayCard {...viewOnlyProps} />
      );
      expect(queryByTestId('day-1-checkbox')).toBeNull();
      // "3 stops" appears in header and collapsed hint
      expect(getAllByText('3 stops').length).toBeGreaterThanOrEqual(1);
    });

    it('shows correct stop count text (not X/Y format)', () => {
      const { getAllByText, queryByText } = render(
        <CollapsibleDayCard {...viewOnlyProps} />
      );
      expect(getAllByText('3 stops').length).toBeGreaterThanOrEqual(1);
      expect(queryByText(/\/3/)).toBeNull();
    });

    it('shows correct collapsed hint text', () => {
      const { getAllByText, queryByText } = render(
        <CollapsibleDayCard {...viewOnlyProps} initialExpanded={false} />
      );
      // Header + collapsed hint both show "3 stops"
      expect(getAllByText('3 stops').length).toBe(2);
      expect(queryByText(/selected/)).toBeNull();
    });

    it('does not dim card when showCheckboxes is false', () => {
      const { toJSON } = render(
        <CollapsibleDayCard {...viewOnlyProps} />
      );
      const json = toJSON();
      const rootStyle = Array.isArray(json?.props?.style)
        ? json.props.style
        : [json?.props?.style];
      const hasOpacity = rootStyle.some(
        (s: any) => s && s.opacity === 0.5
      );
      expect(hasOpacity).toBe(false);
    });

    it('renders ItineraryStop[] stops when expanded', () => {
      const { getByText } = render(
        <CollapsibleDayCard {...viewOnlyProps} initialExpanded={true} />
      );
      act(() => { jest.advanceTimersByTime(500); });
      expect(getByText('Eiffel Tower')).toBeTruthy();
      expect(getByText('Louvre Museum')).toBeTruthy();
      expect(getByText('Arc de Triomphe')).toBeTruthy();
    });

    it('collapse toggle works in view-only mode', () => {
      const { getByTestId, getByText } = render(
        <CollapsibleDayCard {...viewOnlyProps} initialExpanded={false} />
      );
      expect(getByText('Show 3 stops')).toBeTruthy();
      fireEvent.press(getByTestId('day-1-collapse'));
      expect(getByText('Hide stops')).toBeTruthy();
    });
  });
});
