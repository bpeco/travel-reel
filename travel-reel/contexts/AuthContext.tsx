import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Session, User, AuthError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { supabase } from '../services/supabase';
import { Profile } from '../types/database.types';

WebBrowser.maybeCompleteAuthSession();

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  initialized: boolean;
  actionLoading: boolean;
}

interface AuthActions {
  signUp: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | Error | null }>;
  resetPasswordForEmail: (email: string) => Promise<{ error: AuthError | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: AuthError | null }>;
  refreshProfile: () => Promise<void>;
  isPasswordRecovery: boolean;
}

export type UseAuthReturn = AuthState & AuthActions;

const AuthContext = createContext<UseAuthReturn | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    profile: null,
    initialized: false,
    actionLoading: false,
  });
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  // Counter to invalidate stale profile fetches during rapid auth events
  const authEventCounter = useRef(0);

  const fetchProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) {
      console.error('Error fetching profile:', error);
      return null;
    }

    return data;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!state.user) return;

    const profile = await fetchProfile(state.user.id);
    setState((prev) => ({ ...prev, profile }));
  }, [state.user, fetchProfile]);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      let profile: Profile | null = null;
      if (session?.user) {
        profile = await fetchProfile(session.user.id);
      }

      setState((prev) => ({
        ...prev,
        user: session?.user ?? null,
        session,
        profile,
        initialized: true,
      }));
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      // Increment counter to invalidate any in-flight profile fetches
      const eventId = ++authEventCounter.current;

      // Update auth state immediately (non-blocking) so UI can respond
      setState((prev) => ({
        ...prev,
        user: session?.user ?? null,
        session,
        // Clear profile immediately when user signs out to prevent stale data
        profile: session?.user ? prev.profile : null,
        actionLoading: false,
      }));

      // Fetch profile separately (non-blocking) - UI updates again when ready
      if (session?.user) {
        const profile = await fetchProfile(session.user.id);
        // Only apply if this is still the latest auth event
        if (authEventCounter.current === eventId) {
          setState((prev) => ({ ...prev, profile }));
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signUp = useCallback(
    async (email: string, password: string): Promise<{ error: AuthError | null }> => {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      // Always clear actionLoading. Auth state updates come from onAuthStateChange.
      setState((prev) => ({ ...prev, actionLoading: false }));
      return { error };
    },
    []
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: AuthError | null }> => {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      // Always clear actionLoading. Auth state updates come from onAuthStateChange.
      setState((prev) => ({ ...prev, actionLoading: false }));
      return { error };
    },
    []
  );

  const signOut = useCallback(async (): Promise<{ error: AuthError | null }> => {
    setState((prev) => ({ ...prev, actionLoading: true }));

    const { error } = await supabase.auth.signOut();

    // Always clear actionLoading. Auth state updates come from onAuthStateChange.
    setState((prev) => ({ ...prev, actionLoading: false }));
    return { error };
  }, []);

  const resetPasswordForEmail = useCallback(
    async (email: string): Promise<{ error: AuthError | null }> => {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const { error } = await supabase.auth.resetPasswordForEmail(email);

      setState((prev) => ({ ...prev, actionLoading: false }));
      return { error };
    },
    []
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<{ error: AuthError | null }> => {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const { data, error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      setState((prev) => ({ ...prev, actionLoading: false }));

      if (!error) {
        setIsPasswordRecovery(false);
      }

      return { error };
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<{
    error: AuthError | Error | null;
  }> => {
    try {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const redirectUrl = makeRedirectUri();

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: true,
        },
      });

      if (error) {
        setState((prev) => ({ ...prev, actionLoading: false }));
        return { error };
      }

      if (data?.url) {
        const result = await WebBrowser.openAuthSessionAsync(
          data.url,
          redirectUrl
        );

        if (result.type === 'success') {
          const url = result.url;

          let accessToken: string | null = null;
          let refreshToken: string | null = null;

          const hashIndex = url.indexOf('#');
          if (hashIndex !== -1) {
            const hashParams = new URLSearchParams(url.substring(hashIndex + 1));
            accessToken = hashParams.get('access_token');
            refreshToken = hashParams.get('refresh_token');
          }

          if (!accessToken || !refreshToken) {
            const queryIndex = url.indexOf('?');
            if (queryIndex !== -1) {
              const queryParams = new URLSearchParams(url.substring(queryIndex + 1).split('#')[0]);
              accessToken = accessToken || queryParams.get('access_token');
              refreshToken = refreshToken || queryParams.get('refresh_token');
            }
          }

          if (accessToken && refreshToken) {
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            // onAuthStateChange will clear actionLoading
          } else {
            setState((prev) => ({ ...prev, actionLoading: false }));
          }
        } else {
          setState((prev) => ({ ...prev, actionLoading: false }));
        }
      }

      return { error: null };
    } catch (e) {
      setState((prev) => ({ ...prev, actionLoading: false }));
      return { error: e instanceof Error ? e : new Error('Unknown error') };
    }
  }, []);

  const value: UseAuthReturn = {
    ...state,
    signUp,
    signIn,
    signOut,
    signInWithGoogle,
    resetPasswordForEmail,
    updatePassword,
    refreshProfile,
    isPasswordRecovery,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): UseAuthReturn {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
