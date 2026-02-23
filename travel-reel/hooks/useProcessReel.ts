import { useState, useRef, useCallback } from 'react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { JobStatusResponse } from '../types/api.types';

interface UseProcessReelState {
  jobId: string | null;
  jobStatus: JobStatusResponse | null;
  submitError: string | null;
  isSubmitting: boolean;
  isPolling: boolean;
}

function getUserFriendlyError(status: number, errorMessage: string): string {
  switch (status) {
    case 422:
      return 'This reel was previously rejected as non-travel content';
    case 429:
      return 'Monthly reel limit reached';
    case 409:
      return 'This reel is already in your trip';
    case 403:
      if (errorMessage === 'CONSENT_REQUIRED') {
        return 'Please accept AI data sharing to process reels';
      }
      return 'Access denied - trip not found or not yours';
    case 400:
      return 'Invalid URL. Please check and try again';
    case 0:
      return 'Unable to connect to server. Please check your connection';
    default:
      return errorMessage || 'Something went wrong. Please try again';
  }
}

export function useProcessReel() {
  const { hasAIConsent, showAIConsentModal } = useAuth();

  const [state, setState] = useState<UseProcessReelState>({
    jobId: null,
    jobStatus: null,
    submitError: null,
    isSubmitting: false,
    isPolling: false,
  });

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setState((prev) => ({ ...prev, isPolling: false }));
  }, []);

  const startPolling = useCallback(
    (jobId: string) => {
      // Clear any existing interval
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }

      setState((prev) => ({ ...prev, isPolling: true }));

      const poll = async () => {
        const { data, error } = await api.getJobStatus(jobId);

        if (error || !data) {
          // Keep polling on transient errors
          return;
        }

        setState((prev) => ({ ...prev, jobStatus: data }));

        if (data.status === 'completed' || data.status === 'failed') {
          stopPolling();
        }
      };

      // Poll immediately, then every 2.5s
      poll();
      intervalRef.current = setInterval(poll, 2500);
    },
    [stopPolling]
  );

  const submitReel = useCallback(
    async (
      url: string,
      tripId: string,
      userId: string
    ): Promise<string | null> => {
      if (!hasAIConsent) {
        showAIConsentModal();
        return null;
      }

      setState((prev) => ({
        ...prev,
        isSubmitting: true,
        submitError: null,
        jobStatus: null,
      }));

      const { data, error, status } = await api.processReel({
        url,
        tripId,
        userId,
      });

      if (error || !data) {
        setState((prev) => ({
          ...prev,
          isSubmitting: false,
          submitError: getUserFriendlyError(status, error || 'Unknown error'),
        }));
        return null;
      }

      setState((prev) => ({
        ...prev,
        isSubmitting: false,
        jobId: data.jobId,
      }));

      return data.jobId;
    },
    [hasAIConsent, showAIConsentModal]
  );

  const reset = useCallback(() => {
    stopPolling();
    setState({
      jobId: null,
      jobStatus: null,
      submitError: null,
      isSubmitting: false,
      isPolling: false,
    });
  }, [stopPolling]);

  return {
    ...state,
    submitReel,
    startPolling,
    stopPolling,
    reset,
  };
}
