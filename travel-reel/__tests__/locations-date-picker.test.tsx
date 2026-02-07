import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import LocationsScreen from '../app/locations';

// Mock modules
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ children }: any) => children,
  },
  useLocalSearchParams: jest.fn(),
  useRouter: jest.fn(),
}));

jest.mock('../hooks/useAuth');
jest.mock('../hooks/useLocations');
jest.mock('../services/api');

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../hooks/useAuth';
import { useLocations } from '../hooks/useLocations';
import { api } from '../services/api';

describe('LocationsScreen - Date Picker', () => {
  const mockRouter = {
    replace: jest.fn(),
    push: jest.fn(),
    back: jest.fn(),
  };

  const mockUser = {
    id: 'user-123',
    email: 'test@example.com',
    created_at: '2024-01-01',
  };

  const mockLocations = [
    {
      id: 'extraction-1',
      rawText: 'Eiffel Tower',
      confidence: 'high' as const,
      userConfirmed: false,
      userRemoved: false,
      resolvedLocation: {
        id: 'location-1',
        name: 'Eiffel Tower',
        lat: 48.8584,
        lng: 2.2945,
        placeId: 'place-1',
        category: 'landmark',
      },
    },
    {
      id: 'extraction-2',
      rawText: 'Louvre Museum',
      confidence: 'high' as const,
      userConfirmed: false,
      userRemoved: false,
      resolvedLocation: {
        id: 'location-2',
        name: 'Louvre Museum',
        lat: 48.8606,
        lng: 2.3376,
        placeId: 'place-2',
        category: 'museum',
      },
    },
  ];

  const mockUseLocations = {
    locations: mockLocations,
    loading: false,
    error: null,
    fetchLocations: jest.fn(),
    confirmLocation: jest.fn(),
    removeLocation: jest.fn(),
    addLocation: jest.fn(),
    confirmAll: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    (useLocalSearchParams as jest.Mock).mockReturnValue({
      reelId: 'reel-123',
      tripId: 'trip-123',
      tripName: 'Paris Trip',
    });

    (useRouter as jest.Mock).mockReturnValue(mockRouter);

    (useAuth as jest.Mock).mockReturnValue({
      user: mockUser,
      session: null,
      profile: null,
      initialized: true,
      actionLoading: false,
      signUp: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(),
      signInWithGoogle: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      updatePassword: jest.fn(),
      refreshProfile: jest.fn(),
      isPasswordRecovery: false,
    });

    (useLocations as jest.Mock).mockReturnValue(mockUseLocations);

    // Spy on Alert.alert
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should NOT show DatePickerModal initially', () => {
    render(<LocationsScreen />);

    // DatePickerModal should not be visible
    // We can't directly check visibility, but we can check that the date picker component exists
    // and verify it's not interactable (modal is closed)
    const datePickerElement = screen.queryByText('When are you planning this?');
    expect(datePickerElement).toBeNull();
  });

  it('should show DatePickerModal after successful confirmAll', async () => {
    mockUseLocations.confirmAll.mockResolvedValue({
      error: null,
      itineraryId: 'itinerary-123',
    });

    render(<LocationsScreen />);

    // Find and press the confirm button
    const confirmButton = screen.getByText('Confirm All & Continue');
    fireEvent.press(confirmButton);

    // Wait for confirmAll to complete
    await waitFor(() => {
      expect(mockUseLocations.confirmAll).toHaveBeenCalledWith('reel-123', 'trip-123');
    });

    // DatePickerModal should now be visible
    await waitFor(() => {
      expect(screen.getByText('When are you planning this?')).toBeTruthy();
    });

    // Router should NOT have been called yet
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('should call updateItineraryDate and navigate when date is confirmed', async () => {
    mockUseLocations.confirmAll.mockResolvedValue({
      error: null,
      itineraryId: 'itinerary-123',
    });

    (api.updateItineraryDate as jest.Mock).mockResolvedValue({
      data: { itinerary: { id: 'itinerary-123', plannedDate: '2024-06-15' } },
      error: null,
      status: 200,
    });

    render(<LocationsScreen />);

    // Press confirm all
    const confirmButton = screen.getByText('Confirm All & Continue');
    fireEvent.press(confirmButton);

    // Wait for modal to appear
    await waitFor(() => {
      expect(screen.getByText('When are you planning this?')).toBeTruthy();
    });

    // Press the Confirm button in the date picker modal
    const dateConfirmButton = screen.getByText('Confirm');
    fireEvent.press(dateConfirmButton);

    // Wait for API call and navigation
    await waitFor(() => {
      expect(api.updateItineraryDate).toHaveBeenCalledWith(
        'itinerary-123',
        'user-123',
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) // Date format YYYY-MM-DD
      );
    });

    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/itinerary/[id]',
        params: { id: 'itinerary-123' },
      });
    });
  });

  it('should navigate without calling updateItineraryDate when date is skipped', async () => {
    mockUseLocations.confirmAll.mockResolvedValue({
      error: null,
      itineraryId: 'itinerary-123',
    });

    render(<LocationsScreen />);

    // Press confirm all
    const confirmButton = screen.getByText('Confirm All & Continue');
    fireEvent.press(confirmButton);

    // Wait for modal to appear
    await waitFor(() => {
      expect(screen.getByText('When are you planning this?')).toBeTruthy();
    });

    // Press the Skip button in the date picker modal
    const skipButton = screen.getByText('Skip');
    fireEvent.press(skipButton);

    // API should NOT be called
    expect(api.updateItineraryDate).not.toHaveBeenCalled();

    // Should navigate immediately
    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/itinerary/[id]',
        params: { id: 'itinerary-123' },
      });
    });
  });

  it('should NOT show DatePickerModal if confirmAll fails', async () => {
    mockUseLocations.confirmAll.mockResolvedValue({
      error: 'Failed to create itinerary',
      itineraryId: null,
    });

    render(<LocationsScreen />);

    // Press confirm all
    const confirmButton = screen.getByText('Confirm All & Continue');
    fireEvent.press(confirmButton);

    // Wait for confirmAll to complete
    await waitFor(() => {
      expect(mockUseLocations.confirmAll).toHaveBeenCalledWith('reel-123', 'trip-123');
    });

    // Alert should be shown
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Failed to create itinerary');

    // DatePickerModal should NOT be visible
    const datePickerTitle = screen.queryByText('When are you planning this?');
    expect(datePickerTitle).toBeNull();

    // Router should NOT have been called
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('should still navigate even if updateItineraryDate fails', async () => {
    mockUseLocations.confirmAll.mockResolvedValue({
      error: null,
      itineraryId: 'itinerary-123',
    });

    (api.updateItineraryDate as jest.Mock).mockResolvedValue({
      data: null,
      error: 'Failed to update date',
      status: 500,
    });

    render(<LocationsScreen />);

    // Press confirm all
    const confirmButton = screen.getByText('Confirm All & Continue');
    fireEvent.press(confirmButton);

    // Wait for modal to appear
    await waitFor(() => {
      expect(screen.getByText('When are you planning this?')).toBeTruthy();
    });

    // Press the Confirm button in the date picker modal
    const dateConfirmButton = screen.getByText('Confirm');
    fireEvent.press(dateConfirmButton);

    // Wait for API call
    await waitFor(() => {
      expect(api.updateItineraryDate).toHaveBeenCalled();
    });

    // Alert should be shown
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'Failed to set date. Continuing anyway.');
    });

    // Should still navigate even though API failed
    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/itinerary/[id]',
        params: { id: 'itinerary-123' },
      });
    });
  });

  it('should fallback to trip detail if confirmAll returns no itineraryId', async () => {
    mockUseLocations.confirmAll.mockResolvedValue({
      error: null,
      itineraryId: null,
    });

    render(<LocationsScreen />);

    // Press confirm all
    const confirmButton = screen.getByText('Confirm All & Continue');
    fireEvent.press(confirmButton);

    // Wait for confirmAll to complete
    await waitFor(() => {
      expect(mockUseLocations.confirmAll).toHaveBeenCalledWith('reel-123', 'trip-123');
    });

    // DatePickerModal should NOT be visible (no itineraryId returned)
    const datePickerTitle = screen.queryByText('When are you planning this?');
    expect(datePickerTitle).toBeNull();

    // Should navigate to trip detail
    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/trip/[id]',
        params: { id: 'trip-123' },
      });
    });
  });
});
