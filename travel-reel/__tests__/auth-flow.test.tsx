import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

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
    Tabs: ({ children }: { children: React.ReactNode }) => children,
    Redirect: ({ href }: { href: string }) => {
      mockRouter.replace(href);
      return null;
    },
  };
});

// Mock useAuth with controllable state
const mockUseAuth = {
  user: null,
  session: null,
  profile: null,
  actionLoading: false,
  initialized: true,
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
  signInWithGoogle: jest.fn(),
  signInWithApple: jest.fn(),
  refreshProfile: jest.fn(),
};

// Mock both the hooks re-export and the actual context
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Import screens after mocks are set up
import LoginScreen from '../app/(auth)/login';
import SignupScreen from '../app/(auth)/signup';

describe('Auth Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.actionLoading = false;
    mockUseAuth.signIn.mockResolvedValue({ error: null });
    mockUseAuth.signUp.mockResolvedValue({ error: null });
    mockUseAuth.signInWithGoogle.mockResolvedValue({ error: null });
    mockUseAuth.signInWithApple.mockResolvedValue({ error: null });
  });

  describe('LoginScreen', () => {
    it('should render login form', () => {
      const { getByText, getByPlaceholderText, getByTestId } = render(<LoginScreen />);

      expect(getByText('Reelify')).toBeTruthy();
      expect(getByPlaceholderText('your@email.com')).toBeTruthy();
      expect(getByPlaceholderText('Enter your password')).toBeTruthy();
      expect(getByText('Sign In')).toBeTruthy();
      expect(getByTestId('google-icon-button')).toBeTruthy();
    });

    it('should show validation errors for empty fields', async () => {
      const { getByText } = render(<LoginScreen />);

      fireEvent.press(getByText('Sign In'));

      await waitFor(() => {
        expect(getByText('Email is required')).toBeTruthy();
        expect(getByText('Password is required')).toBeTruthy();
      });

      expect(mockUseAuth.signIn).not.toHaveBeenCalled();
    });

    it('should show validation error for invalid email', async () => {
      const { getByText, getByPlaceholderText } = render(<LoginScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'invalid-email');
      fireEvent.changeText(getByPlaceholderText('Enter your password'), 'password123');
      fireEvent.press(getByText('Sign In'));

      await waitFor(() => {
        expect(getByText('Please enter a valid email')).toBeTruthy();
      });

      expect(mockUseAuth.signIn).not.toHaveBeenCalled();
    });

    it('should call signIn with valid credentials', async () => {
      const { getByText, getByPlaceholderText } = render(<LoginScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.changeText(getByPlaceholderText('Enter your password'), 'password123');
      fireEvent.press(getByText('Sign In'));

      await waitFor(() => {
        expect(mockUseAuth.signIn).toHaveBeenCalledWith('test@example.com', 'password123');
      });
    });

    it('should call signInWithGoogle when Google button is pressed', async () => {
      const { getByTestId } = render(<LoginScreen />);

      fireEvent.press(getByTestId('google-icon-button'));

      await waitFor(() => {
        expect(mockUseAuth.signInWithGoogle).toHaveBeenCalled();
      });
    });

    it('should call signInWithApple when Apple button is pressed on iOS', async () => {
      const { getByTestId } = render(<LoginScreen />);

      fireEvent.press(getByTestId('apple-icon-button'));

      await waitFor(() => {
        expect(mockUseAuth.signInWithApple).toHaveBeenCalled();
      });
    });

    it('should navigate to signup when link is pressed', () => {
      const { getByText } = render(<LoginScreen />);

      fireEvent.press(getByText('Sign Up'));

      expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/signup');
    });
  });

  describe('SignupScreen', () => {
    it('should render signup form', () => {
      const { getAllByText, getByPlaceholderText, getByTestId } = render(<SignupScreen />);

      // "Create Account" appears as both title and button
      expect(getAllByText('Create Account').length).toBe(2);
      expect(getByPlaceholderText('your@email.com')).toBeTruthy();
      expect(getByPlaceholderText('At least 8 characters')).toBeTruthy();
      expect(getByPlaceholderText('Re-enter your password')).toBeTruthy();
      expect(getByTestId('google-icon-button')).toBeTruthy();
    });

    it('should show validation errors for empty fields', async () => {
      const { getByText, getAllByText } = render(<SignupScreen />);

      // Find the button (there are two elements with "Create Account" text)
      const buttons = getAllByText('Create Account');
      fireEvent.press(buttons[1]); // The button is the second one

      await waitFor(() => {
        expect(getByText('Email is required')).toBeTruthy();
        expect(getByText('Password is required')).toBeTruthy();
        expect(getByText('Please confirm your password')).toBeTruthy();
      });

      expect(mockUseAuth.signUp).not.toHaveBeenCalled();
    });

    it('should show error when passwords do not match', async () => {
      const { getByText, getByPlaceholderText, getAllByText } = render(<SignupScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'password123');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'different');

      const buttons = getAllByText('Create Account');
      fireEvent.press(buttons[1]);

      await waitFor(() => {
        expect(getByText('Passwords do not match')).toBeTruthy();
      });

      expect(mockUseAuth.signUp).not.toHaveBeenCalled();
    });

    it('should show error for short password', async () => {
      const { getByText, getByPlaceholderText, getAllByText } = render(<SignupScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'short');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'short');

      const buttons = getAllByText('Create Account');
      fireEvent.press(buttons[1]);

      await waitFor(() => {
        expect(getByText('Password must be at least 8 characters')).toBeTruthy();
      });

      expect(mockUseAuth.signUp).not.toHaveBeenCalled();
    });

    it('should call signUp with valid data', async () => {
      const { getByPlaceholderText, getAllByText } = render(<SignupScreen />);

      fireEvent.changeText(getByPlaceholderText('your@email.com'), 'test@example.com');
      fireEvent.changeText(getByPlaceholderText('At least 8 characters'), 'password123');
      fireEvent.changeText(getByPlaceholderText('Re-enter your password'), 'password123');

      const buttons = getAllByText('Create Account');
      fireEvent.press(buttons[1]);

      await waitFor(() => {
        expect(mockUseAuth.signUp).toHaveBeenCalledWith('test@example.com', 'password123');
      });
    });

    it('should navigate to login when link is pressed', () => {
      const { getByText } = render(<SignupScreen />);

      fireEvent.press(getByText('Sign In'));

      expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/login');
    });

    it('should call signInWithApple when Apple button is pressed on iOS', async () => {
      const { getByTestId } = render(<SignupScreen />);

      fireEvent.press(getByTestId('apple-icon-button'));

      await waitFor(() => {
        expect(mockUseAuth.signInWithApple).toHaveBeenCalled();
      });
    });
  });
});
