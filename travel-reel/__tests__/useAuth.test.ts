import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { mockSupabaseAuth } from './setup';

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
    it('should initialize with loading state', () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      expect(result.current.loading).toBe(true);
      expect(result.current.initialized).toBe(false);
      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();
    });

    it('should complete initialization when no session exists', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.initialized).toBe(true);
      });

      expect(result.current.loading).toBe(false);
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

      expect(mockSupabaseAuth.signUp).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });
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
    it('should call supabase signOut and clear user state', async () => {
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
      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();
      expect(result.current.profile).toBeNull();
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
});
