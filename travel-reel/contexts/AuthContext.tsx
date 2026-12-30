import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import { Session, User, AuthError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePostHog } from 'posthog-react-native';
import { supabase } from '../services/supabase';
import { api } from '../services/api';
import { Profile } from '../types/database.types';

const PASSWORD_RECOVERY_KEY = 'isPasswordRecovery';

WebBrowser.maybeCompleteAuthSession();

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  initialized: boolean;
  actionLoading: boolean;
  aiConsentModalVisible: boolean;
}

interface AuthActions {
  signUp: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | Error | null }>;
  signInWithApple: () => Promise<{ error: AuthError | Error | null }>;
  resetPasswordForEmail: (email: string) => Promise<{ error: AuthError | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: AuthError | null }>;
  updateDisplayName: (name: string) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  isPasswordRecovery: boolean;
  hasAIConsent: boolean;
  showAIConsentModal: () => void;
  hideAIConsentModal: () => void;
  grantAIConsent: () => Promise<void>;
  revokeAIConsent: () => Promise<void>;
}

export type UseAuthReturn = AuthState & AuthActions;

const AuthContext = createContext<UseAuthReturn | null>(null);

/** The first request after the app comes back from the background can fail, so try again. */
async function setSessionWithRetry(accessToken: string, refreshToken: string): Promise<Error | null> {
  for (let attempt = 1; ; attempt++) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (!error) return null;
    if (error.name !== 'AuthRetryableFetchError' || attempt === 3) return error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    profile: null,
    initialized: false,
    actionLoading: false,
    aiConsentModalVisible: false,
  });
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const posthog = usePostHog();
  const posthogRef = useRef(posthog);
  useEffect(() => { posthogRef.current = posthog; }, [posthog]);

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
    // Restore password recovery flag before session so AuthGuard sees it
    AsyncStorage.getItem(PASSWORD_RECOVERY_KEY).then((value) => {
      if (value === 'true') {
        setIsPasswordRecovery(true);
      }
    });

    // Get initial session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      let profile: Profile | null = null;
      if (session?.user) {
        profile = await fetchProfile(session.user.id);
        posthogRef.current?.identify(session.user.id);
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
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        AsyncStorage.setItem(PASSWORD_RECOVERY_KEY, 'true');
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

      // Identify user in PostHog on session change (ID only, never the email)
      if (session?.user) {
        posthogRef.current?.identify(session.user.id);
      }

      // Fetch profile in a detached async call - does NOT block the callback
      // return. This is critical: if we await here, the callback promise blocks
      // _notifyAllSubscribers, which blocks _setSession, which holds the Supabase
      // internal lock. fetchProfile needs getSession() which also needs the lock
      // = deadlock. Detaching breaks the chain.
      if (session?.user) {
        const userId = session.user.id;
        (async () => {
          try {
            const profile = await fetchProfile(userId);
            // Only apply if this is still the latest auth event
            if (authEventCounter.current === eventId) {
              setState((prev) => ({ ...prev, profile }));
            }
          } catch (e) {
            console.error('Error fetching profile after auth change:', e);
          }
        })();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  // Handle incoming deep links with auth tokens (email confirmation, password recovery)
  useEffect(() => {
    let lastUrl: string | null = null;

    const handleAuthUrl = async (url: string) => {
      const hashIndex = url.indexOf('#');
      if (hashIndex === -1 || url === lastUrl) return;
      lastUrl = url;

      const hashParams = new URLSearchParams(url.substring(hashIndex + 1));
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');
      const isRecovery = hashParams.get('type') === 'recovery';

      if (hashParams.get('error_code') === 'otp_expired') {
        Alert.alert(
          'Link Expired',
          'This link has expired or was already used. If you already confirmed your email, just log in.'
        );
        return;
      }

      if (accessToken && refreshToken) {
        if (isRecovery) {
          setIsPasswordRecovery(true);
          AsyncStorage.setItem(PASSWORD_RECOVERY_KEY, 'true');
        }

        const error = await setSessionWithRetry(accessToken, refreshToken);

        if (error) {
          console.error('Error setting session from deep link:', error);
          if (isRecovery) {
            setIsPasswordRecovery(false);
            AsyncStorage.removeItem(PASSWORD_RECOVERY_KEY);
            Alert.alert('Something Went Wrong', 'Please request a new password reset email.');
          } else {
            Alert.alert('Email Confirmed', 'Log in with your email and password to continue.');
          }
        }
      }
    };

    // Cold start: app was opened via the URL
    const launchUrl = Linking.getLinkingURL();
    if (launchUrl) handleAuthUrl(launchUrl);
    Linking.getInitialURL().then((url) => {
      if (url) handleAuthUrl(url);
    });

    // Warm start: app was already open
    const subscription = Linking.addEventListener('url', (event) => {
      handleAuthUrl(event.url);
    });

    return () => subscription.remove();
  }, []);

  const signUp = useCallback(
    async (email: string, password: string): Promise<{ error: AuthError | null }> => {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const redirectUrl = makeRedirectUri();

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
        },
      });

      if (!error) {
        posthogRef.current?.capture('user_signed_up', { method: 'email' });
      }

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

      if (!error) {
        posthogRef.current?.capture('user_signed_in', { method: 'email' });
      }

      // Always clear actionLoading. Auth state updates come from onAuthStateChange.
      setState((prev) => ({ ...prev, actionLoading: false }));
      return { error };
    },
    []
  );

  const signOut = useCallback(async (): Promise<{ error: AuthError | null }> => {
    setState((prev) => ({ ...prev, actionLoading: true }));

    const { error } = await supabase.auth.signOut();

    if (!error) {
      posthogRef.current?.reset();
    }

    // Always clear actionLoading. Auth state updates come from onAuthStateChange.
    setState((prev) => ({ ...prev, actionLoading: false }));
    return { error };
  }, []);

  const resetPasswordForEmail = useCallback(
    async (email: string): Promise<{ error: AuthError | null }> => {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const redirectUrl = makeRedirectUri();

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: redirectUrl,
      });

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
        AsyncStorage.removeItem(PASSWORD_RECOVERY_KEY);
      }

      return { error };
    },
    []
  );

  const updateDisplayName = useCallback(
    async (name: string): Promise<{ error: Error | null }> => {
      if (!state.user) return { error: new Error('Not authenticated') };

      setState((prev) => ({ ...prev, actionLoading: true }));

      const { error } = await supabase
        .from('profiles')
        .update({ display_name: name })
        .eq('id', state.user.id);

      if (!error) {
        await refreshProfile();
      }

      setState((prev) => ({ ...prev, actionLoading: false }));
      return { error };
    },
    [state.user, refreshProfile]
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
            const { error: sessionError } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (sessionError) {
              setState((prev) => ({ ...prev, actionLoading: false }));
              return { error: sessionError };
            }
            posthogRef.current?.capture('user_signed_in', { method: 'google' });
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

  const signInWithApple = useCallback(async (): Promise<{
    error: AuthError | Error | null;
  }> => {
    try {
      setState((prev) => ({ ...prev, actionLoading: true }));

      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      const { identityToken } = credential;

      if (!identityToken) {
        setState((prev) => ({ ...prev, actionLoading: false }));
        return { error: new Error('No identity token returned from Apple') };
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: identityToken,
      });

      if (error) {
        setState((prev) => ({ ...prev, actionLoading: false }));
        return { error };
      }

      // Fire-and-forget: exchange the authorizationCode so the backend can
      // request refresh tokens from Apple (required for account deletion).
      // This must NOT block or fail the sign-in flow.
      if (credential.authorizationCode) {
        api.exchangeAppleToken(credential.authorizationCode).catch(console.error);
      }

      // On first sign-in Apple provides the full name — update user profile
      if (credential.fullName) {
        const { givenName, familyName } = credential.fullName;
        const displayName = [givenName, familyName].filter(Boolean).join(' ');

        if (displayName && data.user) {
          await supabase.auth.updateUser({
            data: { full_name: displayName },
          });

          await supabase
            .from('profiles')
            .update({ display_name: displayName })
            .eq('id', data.user.id);
        }
      }

      posthogRef.current?.capture('user_signed_in', { method: 'apple' });
      // onAuthStateChange will clear actionLoading

      return { error: null };
    } catch (e) {
      // User cancelled the Apple sign-in sheet — handle silently
      if (e instanceof Error && 'code' in e && (e as { code: string }).code === 'ERR_REQUEST_CANCELED') {
        setState((prev) => ({ ...prev, actionLoading: false }));
        return { error: null };
      }

      setState((prev) => ({ ...prev, actionLoading: false }));
      return { error: e instanceof Error ? e : new Error('Unknown error') };
    }
  }, []);

  const deleteAccount = useCallback(async (): Promise<void> => {
    setState((prev) => ({ ...prev, actionLoading: true }));
    try {
      const response = await api.deleteAccount();
      if (response.error) {
        throw new Error(response.error);
      }
      await supabase.auth.signOut();
      // onAuthStateChange will clear actionLoading and update auth state
    } catch (error) {
      setState((prev) => ({ ...prev, actionLoading: false }));
      throw error;
    }
  }, []);

  const hasAIConsent = state.profile?.ai_data_consent_at != null;

  const showAIConsentModal = useCallback(() => {
    setState((prev) => ({ ...prev, aiConsentModalVisible: true }));
  }, []);

  const hideAIConsentModal = useCallback(() => {
    setState((prev) => ({ ...prev, aiConsentModalVisible: false }));
  }, []);

  const grantAIConsent = useCallback(async () => {
    if (!state.user) return;

    const { error } = await supabase
      .from('profiles')
      .update({ ai_data_consent_at: new Date().toISOString() })
      .eq('id', state.user.id);

    if (error) {
      console.error('Error granting AI consent:', error);
      throw error;
    }

    await refreshProfile();
    setState((prev) => ({ ...prev, aiConsentModalVisible: false }));
  }, [state.user, refreshProfile]);

  const revokeAIConsent = useCallback(async () => {
    if (!state.user) return;

    const { error } = await supabase
      .from('profiles')
      .update({ ai_data_consent_at: null })
      .eq('id', state.user.id);

    if (error) {
      console.error('Error revoking AI consent:', error);
      throw error;
    }

    await refreshProfile();
  }, [state.user, refreshProfile]);

  const value: UseAuthReturn = {
    ...state,
    signUp,
    signIn,
    signOut,
    signInWithGoogle,
    signInWithApple,
    resetPasswordForEmail,
    updatePassword,
    updateDisplayName,
    refreshProfile,
    deleteAccount,
    isPasswordRecovery,
    hasAIConsent,
    showAIConsentModal,
    hideAIConsentModal,
    grantAIConsent,
    revokeAIConsent,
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
