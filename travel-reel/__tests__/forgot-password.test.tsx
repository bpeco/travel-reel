import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

// Import setup first
import './setup';

// Mock expo-router
const mockRouter = {
  replace: jest.fn(),
  push: jest.fn(),
};

jest.mock('expo-router', () => {
  const mockReact = require('react');
  return {
    useRouter: () => mockRouter,
    useSegments: () => ['(auth)'],
    Link: ({ children, href, asChild }: { children: React.ReactNode; href: string; asChild?: boolean }) => {
      if (asChild && mockReact.isValidElement(children)) {
        return mockReact.cloneElement(children as React.ReactElement<{ onPress?: () => void }>, {
          onPress: () => mockRouter.push(href),
        });
      }
      return children;
    },
    Stack: ({ children }: { children: React.ReactNode }) => children,
  };
});

// Mock useAuth with controllable state
const mockUseAuth = {
  user: null,
  session: null,
  profile: null,
  actionLoading: false,
  initialized: true,
  isPasswordRecovery: false,
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
  signInWithGoogle: jest.fn(),
  resetPasswordForEmail: jest.fn(),
  updatePassword: jest.fn(),
  refreshProfile: jest.fn(),
};

jest.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Import screens after mocks
import ForgotPasswordScreen from '../app/(auth)/forgot-password';
import ResetPasswordScreen from '../app/(auth)/reset-password';
import LoginScreen from '../app/(auth)/login';

// Spy on Alert
jest.spyOn(Alert, 'alert');

describe('Forgot Password Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.actionLoading = false;
    mockUseAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
    mockUseAuth.updatePassword.mockResolvedValue({ error: null });
  });

  describe('LoginScreen - Forgot Password Link', () => {
    it('should render Forgot Password link', () => {
      const { getByText } = render(<LoginScreen />);

      expect(getByText('Forgot Password?')).toBeTruthy();
    });

    it('should navigate to forgot-password screen when link is pressed', () => {
      const { getByText } = render(<LoginScreen />);

      fireEvent.press(getByText('Forgot Password?'));

      expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/forgot-password');
    });
  });

  describe('ForgotPasswordScreen', () => {
    it('should render the forgot password form', () => {
      const { getByText, getByPlaceholderText } = render(<ForgotPasswordScreen />);

      expect(getByText('Reset Password')).toBeTruthy();
      expect(getByPlaceholderText('your@email.com')).toBeTruthy();
      expect(getByText('Send Reset Link')).toBeTruthy();
    });

    it('should show validation error for empty email', async () => {
      const { getByText } = render(<ForgotPasswordScreen />);

      fireEvent.press(getByText('Send Reset Link'));

      await waitFor(() => {
        expect(getByText('Email is required')).toBeTruthy();
      });

      expect(mockUseAuth.resetPasswordForEmail).not.toHaveBeenCalled();
    });

    it('should show validation error for invalid email', async () => {
      const { getByText, getByPlaceholderText } = render(<ForgotPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'invalid-email');
      fireEvent.press(getByText('Send Reset Link'));

      await waitFor(() => {
        expect(getByText('Please enter a valid email')).toBeTruthy();
      });

      expect(mockUseAuth.resetPasswordForEmail).not.toHaveBeenCalled();
    });

    it('should call resetPasswordForEmail with valid email', async () => {
      const { getByText, getByPlaceholderText } = render(<ForgotPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.press(getByText('Send Reset Link'));

      await waitFor(() => {
        expect(mockUseAuth.resetPasswordForEmail).toHaveBeenCalledWith('test@example.com');
      });
    });

    it('should show success state after sending reset email', async () => {
      const { getByText, getByPlaceholderText } = render(<ForgotPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.press(getByText('Send Reset Link'));

      await waitFor(() => {
        expect(getByText('Check Your Email')).toBeTruthy();
        expect(getByText(/test@example.com/)).toBeTruthy();
        expect(getByText('Back to Login')).toBeTruthy();
      });
    });

    it('should show alert on error', async () => {
      mockUseAuth.resetPasswordForEmail.mockResolvedValueOnce({
        error: { message: 'Rate limit exceeded' },
      });

      const { getByText, getByPlaceholderText } = render(<ForgotPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.press(getByText('Send Reset Link'));

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith('Error', 'Rate limit exceeded');
      });
    });

    it('should navigate back to login from success state', async () => {
      const { getByText, getByPlaceholderText } = render(<ForgotPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.press(getByText('Send Reset Link'));

      await waitFor(() => {
        expect(getByText('Back to Login')).toBeTruthy();
      });

      fireEvent.press(getByText('Back to Login'));

      expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/login');
    });

    it('should navigate back to login from Sign In link', () => {
      const { getByText } = render(<ForgotPasswordScreen />);

      fireEvent.press(getByText('Sign In'));

      expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/login');
    });
  });

  describe('ResetPasswordScreen', () => {
    it('should render the reset password form', () => {
      const { getAllByText, getByPlaceholderText } = render(<ResetPasswordScreen />);

      // "New Password" appears as both screen title and input label
      expect(getAllByText('New Password').length).toBeGreaterThanOrEqual(1);
      expect(getByPlaceholderText('At least 8 characters')).toBeTruthy();
      expect(getByPlaceholderText('Re-enter your password')).toBeTruthy();
      expect(getAllByText('Update Password').length).toBe(1);
    });

    it('should show validation error for empty password', async () => {
      const { getByText } = render(<ResetPasswordScreen />);

      fireEvent.press(getByText('Update Password'));

      await waitFor(() => {
        expect(getByText('Password is required')).toBeTruthy();
        expect(getByText('Please confirm your password')).toBeTruthy();
      });

      expect(mockUseAuth.updatePassword).not.toHaveBeenCalled();
    });

    it('should show validation error for short password', async () => {
      const { getByText, getByPlaceholderText } = render(<ResetPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'short');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'short');
      fireEvent.press(getByText('Update Password'));

      await waitFor(() => {
        expect(getByText('Password must be at least 8 characters')).toBeTruthy();
      });

      expect(mockUseAuth.updatePassword).not.toHaveBeenCalled();
    });

    it('should show validation error when passwords do not match', async () => {
      const { getByText, getByPlaceholderText } = render(<ResetPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'password123');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'different');
      fireEvent.press(getByText('Update Password'));

      await waitFor(() => {
        expect(getByText('Passwords do not match')).toBeTruthy();
      });

      expect(mockUseAuth.updatePassword).not.toHaveBeenCalled();
    });

    it('should call updatePassword with valid matching passwords', async () => {
      const { getByText, getByPlaceholderText } = render(<ResetPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'newpassword123');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'newpassword123');
      fireEvent.press(getByText('Update Password'));

      await waitFor(() => {
        expect(mockUseAuth.updatePassword).toHaveBeenCalledWith('newpassword123');
      });
    });

    it('should show success alert after password update', async () => {
      const { getByText, getByPlaceholderText } = render(<ResetPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'newpassword123');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'newpassword123');
      fireEvent.press(getByText('Update Password'));

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith(
          'Password Updated',
          'Your password has been reset successfully.',
          expect.arrayContaining([
            expect.objectContaining({ text: 'OK' }),
          ])
        );
      });
    });

    it('should show alert on error', async () => {
      mockUseAuth.updatePassword.mockResolvedValueOnce({
        error: { message: 'Password too weak' },
      });

      const { getByText, getByPlaceholderText } = render(<ResetPasswordScreen />);

      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'newpassword123');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'newpassword123');
      fireEvent.press(getByText('Update Password'));

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith('Error', 'Password too weak');
      });
    });
  });
});
