import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { usePostHog } from 'posthog-react-native';
import { mockSupabaseAuth, mockSupabaseFrom } from './setup';

// Import setup to ensure mocks are registered
import './setup';

// Import from contexts directly to test the actual hook
import { useAuth, AuthProvider } from '../contexts/AuthContext';

// Wrapper component to provide AuthContext
const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(AuthProvider, null, children);

describe('useAuth hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Reset default mock implementations
    mockSupabaseAuth.getSession.mockResolvedValue({ data: { session: null } });
    mockSupabaseAuth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
    });
  });

  describe('initialization', () => {
    it('should initialize with uninitialized state', () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      expect(result.current.initialized).toBe(false);
      expect(result.current.actionLoading).toBe(false);
      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();
    });

    it('should complete initialization when no session exists', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      expect(result.current.user).toBeNull();
    });

    it('should load existing session on mount', async () => {
      const mockSession = {
        user: { id: 'test-user-id', email: 'test@example.com' },
        access_token: 'test-token',
      };

      mockSupabaseAuth.getSession.mockResolvedValueOnce({
        data: { session: mockSession },
      });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      expect(result.current.user).toEqual(mockSession.user);
      expect(result.current.session).toEqual(mockSession);
    });
  });

  describe('signUp', () => {
    it('should call supabase signUp with email and password', async () => {
      mockSupabaseAuth.signUp.mockResolvedValueOnce({ error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.signUp('test@example.com', 'password123');
        expect(error).toBeNull();
      });

      expect(mockSupabaseAuth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'test@example.com',
          password: 'password123',
        })
      );
    });

    it('should return error when signUp fails', async () => {
      const mockError = { message: 'Email already registered' };
      mockSupabaseAuth.signUp.mockResolvedValueOnce({ error: mockError });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.signUp('test@example.com', 'password123');
        expect(error).toEqual(mockError);
      });
    });
  });

  describe('signIn', () => {
    it('should call supabase signInWithPassword', async () => {
      mockSupabaseAuth.signInWithPassword.mockResolvedValueOnce({ error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.signIn('test@example.com', 'password123');
        expect(error).toBeNull();
      });

      expect(mockSupabaseAuth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });
    });

    it('should return error when signIn fails', async () => {
      const mockError = { message: 'Invalid credentials' };
      mockSupabaseAuth.signInWithPassword.mockResolvedValueOnce({ error: mockError });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.signIn('test@example.com', 'wrongpassword');
        expect(error).toEqual(mockError);
      });
    });
  });

  describe('signOut', () => {
    it('should call supabase signOut', async () => {
      const mockSession = {
        user: { id: 'test-user-id', email: 'test@example.com' },
        access_token: 'test-token',
      };

      mockSupabaseAuth.getSession.mockResolvedValueOnce({
        data: { session: mockSession },
      });
      mockSupabaseAuth.signOut.mockResolvedValueOnce({ error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.signOut();
        expect(error).toBeNull();
      });

      expect(mockSupabaseAuth.signOut).toHaveBeenCalled();
      // actionLoading should be cleared after signOut completes
      expect(result.current.actionLoading).toBe(false);
    });
  });

  describe('signInWithGoogle', () => {
    it('should initiate OAuth flow', async () => {
      mockSupabaseAuth.signInWithOAuth.mockResolvedValueOnce({
        data: { url: 'https://accounts.google.com/oauth' },
        error: null,
      });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        await result.current.signInWithGoogle();
      });

      expect(mockSupabaseAuth.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: expect.objectContaining({
          skipBrowserRedirect: true,
        }),
      });
    });

    it('should return error when OAuth fails', async () => {
      const mockError = { message: 'OAuth error' };
      mockSupabaseAuth.signInWithOAuth.mockResolvedValueOnce({
        data: null,
        error: mockError,
      });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.signInWithGoogle();
        expect(error).toEqual(mockError);
      });
    });
  });

  describe('resetPasswordForEmail', () => {
    it('should call supabase resetPasswordForEmail', async () => {
      mockSupabaseAuth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.resetPasswordForEmail('test@example.com');
        expect(error).toBeNull();
      });

      expect(mockSupabaseAuth.resetPasswordForEmail).toHaveBeenCalledWith(
        'test@example.com',
        expect.objectContaining({})
      );
    });

    it('should return error when resetPasswordForEmail fails', async () => {
      const mockError = { message: 'Rate limit exceeded' };
      mockSupabaseAuth.resetPasswordForEmail.mockResolvedValueOnce({ error: mockError });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.resetPasswordForEmail('test@example.com');
        expect(error).toEqual(mockError);
      });
    });

    it('should manage actionLoading during resetPasswordForEmail', async () => {
      mockSupabaseAuth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        await result.current.resetPasswordForEmail('test@example.com');
      });

      expect(result.current.actionLoading).toBe(false);
    });
  });

  describe('updatePassword', () => {
    it('should call supabase updateUser with new password', async () => {
      mockSupabaseAuth.updateUser.mockResolvedValueOnce({ data: {}, error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.updatePassword('newpassword123');
        expect(error).toBeNull();
      });

      expect(mockSupabaseAuth.updateUser).toHaveBeenCalledWith({
        password: 'newpassword123',
      });
    });

    it('should return error when updatePassword fails', async () => {
      const mockError = { message: 'Password too weak' };
      mockSupabaseAuth.updateUser.mockResolvedValueOnce({ data: null, error: mockError });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      await act(async () => {
        const { error } = await result.current.updatePassword('weak');
        expect(error).toEqual(mockError);
      });
    });

    it('should clear isPasswordRecovery after successful update', async () => {
      let authChangeCallback: ((event: string, session: unknown) => void) | null = null;

      mockSupabaseAuth.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
        authChangeCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      });

      mockSupabaseAuth.updateUser.mockResolvedValueOnce({ data: {}, error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      // Trigger PASSWORD_RECOVERY
      await act(async () => {
        authChangeCallback?.('PASSWORD_RECOVERY', {
          user: { id: 'user-1', email: 'test@example.com' },
          access_token: 'recovery-token',
        });
      });

      expect(result.current.isPasswordRecovery).toBe(true);

      // Now update password
      await act(async () => {
        await result.current.updatePassword('newpassword123');
      });

      expect(result.current.isPasswordRecovery).toBe(false);
    });
  });

  describe('PASSWORD_RECOVERY event', () => {
    it('should set isPasswordRecovery when PASSWORD_RECOVERY event fires', async () => {
      let authChangeCallback: ((event: string, session: unknown) => void) | null = null;

      mockSupabaseAuth.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
        authChangeCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      expect(result.current.isPasswordRecovery).toBe(false);

      await act(async () => {
        authChangeCallback?.('PASSWORD_RECOVERY', {
          user: { id: 'user-1', email: 'test@example.com' },
          access_token: 'recovery-token',
        });
      });

      expect(result.current.isPasswordRecovery).toBe(true);
    });
  });

  describe('login loop regression', () => {
    it('should not get stuck in loading state after signIn (race condition fix)', async () => {
      // Simulate: signIn succeeds but onAuthStateChange fires asynchronously
      let authChangeCallback: ((event: string, session: unknown) => void) | null = null;

      mockSupabaseAuth.onAuthStateChange.mockReturnValue({
        data: {
          subscription: { unsubscribe: jest.fn() },
        },
      });
      mockSupabaseAuth.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
        authChangeCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      });

      mockSupabaseAuth.signInWithPassword.mockResolvedValueOnce({
        data: {
          session: {
            user: { id: 'user-1', email: 'test@example.com' },
            access_token: 'token',
          },
        },
        error: null,
      });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      // signIn should set actionLoading=true then back to false
      await act(async () => {
        await result.current.signIn('test@example.com', 'password123');
      });

      // actionLoading must be false after signIn returns - no infinite spinner
      expect(result.current.actionLoading).toBe(false);

      // Simulate onAuthStateChange firing (which sets user/session)
      await act(async () => {
        authChangeCallback?.('SIGNED_IN', {
          user: { id: 'user-1', email: 'test@example.com' },
          access_token: 'token',
        });
      });

      // actionLoading should still be false after onAuthStateChange
      expect(result.current.actionLoading).toBe(false);
      expect(result.current.user).toEqual({ id: 'user-1', email: 'test@example.com' });
    });

    it('should not get stuck after signIn -> signOut -> signIn cycle', async () => {
      mockSupabaseAuth.signInWithPassword.mockResolvedValue({
        data: { session: null },
        error: null,
      });
      mockSupabaseAuth.signOut.mockResolvedValue({ error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      // First signIn
      await act(async () => {
        await result.current.signIn('test@example.com', 'password123');
      });
      expect(result.current.actionLoading).toBe(false);

      // signOut
      await act(async () => {
        await result.current.signOut();
      });
      expect(result.current.actionLoading).toBe(false);

      // Second signIn - should not be stuck
      await act(async () => {
        await result.current.signIn('test@example.com', 'password123');
      });
      expect(result.current.actionLoading).toBe(false);
    });

    it('should handle full login -> logout -> login flow with onAuthStateChange events', async () => {
      let authChangeCallback: ((event: string, session: unknown) => void) | null = null;

      mockSupabaseAuth.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
        authChangeCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      });

      mockSupabaseAuth.signInWithPassword.mockResolvedValue({ error: null });
      mockSupabaseAuth.signOut.mockResolvedValue({ error: null });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      // Step 1: First login
      await act(async () => {
        await result.current.signIn('test@example.com', 'password123');
      });
      expect(result.current.actionLoading).toBe(false);

      // Simulate SIGNED_IN event
      await act(async () => {
        authChangeCallback?.('SIGNED_IN', {
          user: { id: 'user-1', email: 'test@example.com' },
          access_token: 'token-1',
        });
      });
      expect(result.current.user).toEqual({ id: 'user-1', email: 'test@example.com' });
      expect(result.current.actionLoading).toBe(false);

      // Step 2: Logout
      await act(async () => {
        await result.current.signOut();
      });
      expect(result.current.actionLoading).toBe(false);

      // Simulate SIGNED_OUT event
      await act(async () => {
        authChangeCallback?.('SIGNED_OUT', null);
      });
      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();
      expect(result.current.profile).toBeNull();
      expect(result.current.actionLoading).toBe(false);

      // Step 3: Second login - this is where the spinner bug would appear
      await act(async () => {
        await result.current.signIn('test@example.com', 'password123');
      });
      expect(result.current.actionLoading).toBe(false);

      // Simulate SIGNED_IN event for second login
      await act(async () => {
        authChangeCallback?.('SIGNED_IN', {
          user: { id: 'user-1', email: 'test@example.com' },
          access_token: 'token-2',
        });
      });

      // User should be set, no spinner, initialized should still be true
      expect(result.current.user).toEqual({ id: 'user-1', email: 'test@example.com' });
      expect(result.current.actionLoading).toBe(false);
      expect(result.current.initialized).toBe(true);
    });

    it('should not let stale SIGNED_OUT profile clear overwrite fresh SIGNED_IN state', async () => {
      let authChangeCallback: ((event: string, session: unknown) => void) | null = null;

      mockSupabaseAuth.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
        authChangeCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      });

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      // Rapid SIGNED_OUT followed by SIGNED_IN (e.g., during logout then immediate re-login)
      // Fire SIGNED_OUT
      await act(async () => {
        authChangeCallback?.('SIGNED_OUT', null);
      });
      expect(result.current.user).toBeNull();
      expect(result.current.profile).toBeNull();

      // Fire SIGNED_IN immediately after
      await act(async () => {
        authChangeCallback?.('SIGNED_IN', {
          user: { id: 'user-1', email: 'test@example.com' },
          access_token: 'token',
        });
      });

      // User should be set from SIGNED_IN, not cleared by stale SIGNED_OUT
      expect(result.current.user).toEqual({ id: 'user-1', email: 'test@example.com' });
      expect(result.current.actionLoading).toBe(false);
      expect(result.current.initialized).toBe(true);
    });
  });

  describe('privacy', () => {
    const session = {
      user: { id: 'user-1', email: 'test@example.com' },
      access_token: 'token-1',
    };

    it('identifies the user in analytics without the email', async () => {
      const identify = jest.fn();
      (usePostHog as jest.Mock).mockReturnValue({ capture: jest.fn(), identify, reset: jest.fn() });
      let authChangeCallback: ((event: string, session: unknown) => void) | null = null;
      mockSupabaseAuth.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
        authChangeCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      });
      mockSupabaseAuth.getSession.mockResolvedValue({ data: { session } });

      const { result } = renderHook(() => useAuth(), { wrapper });
      await waitFor(() => expect(result.current.initialized).toBe(true));
      await act(async () => {
        authChangeCallback?.('SIGNED_IN', session);
      });

      expect(identify.mock.calls).toEqual([['user-1'], ['user-1']]);
    });

    describe('revokeAIConsent', () => {
      let consentAt: string | null;
      let updateError: Error | null;
      const update = jest.fn();

      beforeEach(() => {
        consentAt = '2026-01-01T00:00:00Z';
        updateError = null;
        mockSupabaseAuth.getSession.mockResolvedValue({ data: { session } });
        update.mockImplementation((values: { ai_data_consent_at: string | null }) => ({
          eq: jest.fn(async () => {
            if (!updateError) consentAt = values.ai_data_consent_at;
            return { error: updateError };
          }),
        }));
        mockSupabaseFrom.mockImplementation(() => ({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn(async () => ({ data: { id: 'user-1', ai_data_consent_at: consentAt }, error: null })),
          update,
        }));
      });

      it('clears the consent date and turns the permission off', async () => {
        const { result } = renderHook(() => useAuth(), { wrapper });
        await waitFor(() => expect(result.current.hasAIConsent).toBe(true));

        await act(async () => {
          await result.current.revokeAIConsent();
        });

        expect(update).toHaveBeenCalledWith({ ai_data_consent_at: null });
        expect(result.current.hasAIConsent).toBe(false);
      });

      it('keeps the permission on and throws when saving fails', async () => {
        updateError = new Error('network');
        const { result } = renderHook(() => useAuth(), { wrapper });
        await waitFor(() => expect(result.current.hasAIConsent).toBe(true));

        await act(async () => {
          await expect(result.current.revokeAIConsent()).rejects.toThrow('network');
        });

        expect(result.current.hasAIConsent).toBe(true);
      });
    });
  });
});
