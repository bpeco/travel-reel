import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';

// Import setup first
import './setup';

// Mock expo-router
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSegments: () => ['(tabs)'],
}));

// Mock useAuth with controllable state
const mockUpdateDisplayName = jest.fn();
const mockShowAIConsentModal = jest.fn();
const mockRevokeAIConsent = jest.fn();

const mockUseAuth = {
  user: { id: 'user-1', email: 'test@example.com' } as any,
  session: {} as any,
  profile: {
    id: 'user-1',
    email: 'test@example.com',
    display_name: null,
    google_id: null,
    reels_processed_this_month: 3,
    subscription_tier: 'free' as const,
    created_at: '2024-01-01',
    updated_at: '2024-01-01',
    deleted_at: null,
    avatar_url: null,
  },
  actionLoading: false,
  initialized: true,
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
  signInWithGoogle: jest.fn(),
  resetPasswordForEmail: jest.fn(),
  updatePassword: jest.fn(),
  updateDisplayName: mockUpdateDisplayName,
  refreshProfile: jest.fn(),
  deleteAccount: jest.fn(),
  isPasswordRecovery: false,
  hasAIConsent: false,
  showAIConsentModal: mockShowAIConsentModal,
  revokeAIConsent: mockRevokeAIConsent,
};

jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import ProfileScreen from '../app/(tabs)/profile';

describe('ProfileScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.profile = {
      id: 'user-1',
      email: 'test@example.com',
      display_name: null,
      google_id: null,
      reels_processed_this_month: 3,
      subscription_tier: 'free' as const,
      created_at: '2024-01-01',
      updated_at: '2024-01-01',
      deleted_at: null,
      avatar_url: null,
    };
    mockUseAuth.user = { id: 'user-1', email: 'test@example.com' } as any;
    mockUpdateDisplayName.mockResolvedValue({ error: null });
  });

  it('shows display_name when set in profile', () => {
    mockUseAuth.profile!.display_name = 'Jane Doe';
    const { getByText } = render(<ProfileScreen />);
    expect(getByText('Jane Doe')).toBeTruthy();
  });

  it('falls back to email prefix when display_name is null', () => {
    mockUseAuth.profile!.display_name = null;
    const { getByText } = render(<ProfileScreen />);
    expect(getByText('test')).toBeTruthy();
  });

  it('falls back to "Traveler" when no email or display_name', () => {
    mockUseAuth.profile!.display_name = null;
    mockUseAuth.user = { id: 'user-1' } as any;
    const { getByText } = render(<ProfileScreen />);
    expect(getByText('Traveler')).toBeTruthy();
  });

  it('avatar initial reflects display name', () => {
    mockUseAuth.profile!.display_name = 'Marco';
    const { getByText } = render(<ProfileScreen />);
    // The avatar shows the first letter uppercased
    expect(getByText('M')).toBeTruthy();
  });

  it('avatar initial uses email prefix when no display name', () => {
    mockUseAuth.profile!.display_name = null;
    const { getByText } = render(<ProfileScreen />);
    // email is test@example.com → prefix "test" → initial "T"
    expect(getByText('T')).toBeTruthy();
  });

  it('tapping pencil enters edit mode with pre-filled value', () => {
    mockUseAuth.profile!.display_name = 'Jane';
    const { getByTestId } = render(<ProfileScreen />);

    fireEvent.press(getByTestId('edit-name-btn'));

    const input = getByTestId('name-input');
    expect(input.props.value).toBe('Jane');
    expect(getByTestId('save-name-btn')).toBeTruthy();
    expect(getByTestId('cancel-edit-btn')).toBeTruthy();
  });

  it('edit mode input is empty when display_name is null', () => {
    mockUseAuth.profile!.display_name = null;
    const { getByTestId } = render(<ProfileScreen />);

    fireEvent.press(getByTestId('edit-name-btn'));

    const input = getByTestId('name-input');
    expect(input.props.value).toBe('');
  });

  it('cancel exits edit mode without calling update', () => {
    mockUseAuth.profile!.display_name = 'Jane';
    const { getByTestId, queryByTestId } = render(<ProfileScreen />);

    fireEvent.press(getByTestId('edit-name-btn'));
    fireEvent.changeText(getByTestId('name-input'), 'New Name');
    fireEvent.press(getByTestId('cancel-edit-btn'));

    expect(mockUpdateDisplayName).not.toHaveBeenCalled();
    expect(queryByTestId('name-input')).toBeNull();
    // Back to display mode
    expect(getByTestId('edit-name-btn')).toBeTruthy();
  });

  it('save calls updateDisplayName and exits edit mode on success', async () => {
    mockUseAuth.profile!.display_name = 'Jane';
    const { getByTestId, queryByTestId } = render(<ProfileScreen />);

    fireEvent.press(getByTestId('edit-name-btn'));
    fireEvent.changeText(getByTestId('name-input'), 'New Name');
    fireEvent.press(getByTestId('save-name-btn'));

    await waitFor(() => {
      expect(mockUpdateDisplayName).toHaveBeenCalledWith('New Name');
    });

    await waitFor(() => {
      expect(queryByTestId('name-input')).toBeNull();
    });
  });

  it('shows error if save fails', async () => {
    mockUpdateDisplayName.mockResolvedValue({
      error: new Error('Database error'),
    });

    mockUseAuth.profile!.display_name = 'Jane';
    const { getByTestId } = render(<ProfileScreen />);

    fireEvent.press(getByTestId('edit-name-btn'));
    fireEvent.changeText(getByTestId('name-input'), 'New Name');
    fireEvent.press(getByTestId('save-name-btn'));

    await waitFor(() => {
      expect(getByTestId('edit-error')).toBeTruthy();
      // Still in edit mode
      expect(getByTestId('name-input')).toBeTruthy();
    });
  });

  it('empty name shows validation error without calling update', async () => {
    mockUseAuth.profile!.display_name = 'Jane';
    const { getByTestId, getByText } = render(<ProfileScreen />);

    fireEvent.press(getByTestId('edit-name-btn'));
    fireEvent.changeText(getByTestId('name-input'), '   ');
    fireEvent.press(getByTestId('save-name-btn'));

    await waitFor(() => {
      expect(getByText('Name cannot be empty')).toBeTruthy();
    });

    expect(mockUpdateDisplayName).not.toHaveBeenCalled();
  });

  it('shows other profile info correctly', () => {
    const { getByText } = render(<ProfileScreen />);
    expect(getByText('test@example.com')).toBeTruthy();
    expect(getByText('Free')).toBeTruthy();
    expect(getByText('3 / 10')).toBeTruthy();
  });

  describe('AI data sharing switch', () => {
    let alertSpy: jest.SpyInstance;

    const pressAlertButton = async (label: string) => {
      const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => unknown }[];
      await act(async () => {
        await buttons.find((button) => button.text === label)?.onPress?.();
      });
    };

    beforeEach(() => {
      alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      mockRevokeAIConsent.mockResolvedValue(undefined);
    });

    afterEach(() => {
      alertSpy.mockRestore();
      mockUseAuth.hasAIConsent = false;
    });

    it('asks for permission when turned on', () => {
      const { getByTestId } = render(<ProfileScreen />);
      expect(getByTestId('ai-consent-switch').props.value).toBe(false);

      fireEvent(getByTestId('ai-consent-switch'), 'valueChange', true);

      expect(mockShowAIConsentModal).toHaveBeenCalledTimes(1);
      expect(mockRevokeAIConsent).not.toHaveBeenCalled();
    });

    it('withdraws permission only after confirming', async () => {
      mockUseAuth.hasAIConsent = true;
      const { getByTestId } = render(<ProfileScreen />);
      expect(getByTestId('ai-consent-switch').props.value).toBe(true);

      fireEvent(getByTestId('ai-consent-switch'), 'valueChange', false);
      expect(mockRevokeAIConsent).not.toHaveBeenCalled();

      await pressAlertButton('Turn Off');
      expect(mockRevokeAIConsent).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    it('tells the user when it could not be turned off', async () => {
      mockUseAuth.hasAIConsent = true;
      mockRevokeAIConsent.mockRejectedValue(new Error('network'));
      const { getByTestId } = render(<ProfileScreen />);

      fireEvent(getByTestId('ai-consent-switch'), 'valueChange', false);
      await pressAlertButton('Turn Off');

      expect(alertSpy).toHaveBeenLastCalledWith('Error', expect.any(String));
    });
  });
});
