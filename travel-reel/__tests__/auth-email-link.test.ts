import React from 'react';
import { Alert } from 'react-native';
import * as Linking from 'expo-linking';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { mockSupabaseAuth } from './setup';
import { useAuth, AuthProvider } from '../contexts/AuthContext';

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(AuthProvider, null, children);

const link = (type: string) => `reelify://#access_token=access&refresh_token=refresh&type=${type}`;
const networkError = Object.assign(new Error('Network request failed'), { name: 'AuthRetryableFetchError' });
const mockLaunchUrl = Linking.getLinkingURL as jest.Mock;

describe('links from emails', () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSupabaseAuth.setSession.mockReset();
    mockSupabaseAuth.getSession.mockResolvedValue({ data: { session: null } });
    mockSupabaseAuth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
    });
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    mockLaunchUrl.mockReturnValue(null);
    (Linking.getInitialURL as jest.Mock).mockResolvedValue(null);
    jest.restoreAllMocks();
  });

  it('logs the user in once when the link opens the app', async () => {
    mockLaunchUrl.mockReturnValue(link('signup'));
    (Linking.getInitialURL as jest.Mock).mockResolvedValue(link('signup'));
    mockSupabaseAuth.setSession.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.initialized).toBe(true));

    expect(mockSupabaseAuth.setSession).toHaveBeenCalledTimes(1);
    expect(mockSupabaseAuth.setSession).toHaveBeenCalledWith({ access_token: 'access', refresh_token: 'refresh' });
    expect(alert).not.toHaveBeenCalled();
  });

  it('tries again when the connection fails', async () => {
    mockLaunchUrl.mockReturnValue(link('signup'));
    mockSupabaseAuth.setSession.mockResolvedValueOnce({ error: networkError }).mockResolvedValue({ error: null });

    renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(mockSupabaseAuth.setSession).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(alert).not.toHaveBeenCalled();
  });

  it('tells the user to log in when the session cannot be started', async () => {
    mockLaunchUrl.mockReturnValue(link('signup'));
    mockSupabaseAuth.setSession.mockResolvedValue({ error: new Error('invalid') });

    renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Email Confirmed', expect.any(String)));
  });

  it('does not leave the user on the new password screen when a recovery link fails', async () => {
    mockLaunchUrl.mockReturnValue(link('recovery'));
    mockSupabaseAuth.setSession.mockResolvedValue({ error: new Error('invalid') });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Something Went Wrong', expect.any(String)));
    expect(result.current.isPasswordRecovery).toBe(false);
  });

  it('explains when a link opened with the app running has expired', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.initialized).toBe(true));

    const onUrl = (Linking.addEventListener as jest.Mock).mock.calls[0][1];
    await act(async () => onUrl({ url: 'reelify://#error=access_denied&error_code=otp_expired' }));

    expect(alert).toHaveBeenCalledWith('Link Expired', expect.any(String));
    expect(mockSupabaseAuth.setSession).not.toHaveBeenCalled();
  });
});
