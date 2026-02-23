import { renderHook, act } from '@testing-library/react-native';
import { useProcessReel } from '../hooks/useProcessReel';
import { api } from '../services/api';

jest.mock('../services/api');

const mockShowAIConsentModal = jest.fn();
jest.mock('../contexts/AuthContext', () => ({
  useAuth: jest.fn(() => ({
    hasAIConsent: true,
    showAIConsentModal: mockShowAIConsentModal,
  })),
}));

const mockApi = api as jest.Mocked<typeof api>;

describe('useProcessReel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('submitReel', () => {
    it('returns jobId on success', async () => {
      mockApi.processReel.mockResolvedValue({
        data: { jobId: 'job-123' },
        error: null,
        status: 202,
      });

      const { result } = renderHook(() => useProcessReel());

      let jobId: string | null = null;
      await act(async () => {
        jobId = await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(jobId).toBe('job-123');
      expect(result.current.jobId).toBe('job-123');
      expect(result.current.submitError).toBeNull();
      expect(result.current.isSubmitting).toBe(false);
    });

    it('sets user-friendly error for 422 (rejected URL)', async () => {
      mockApi.processReel.mockResolvedValue({
        data: null,
        error: 'This URL was previously rejected',
        status: 422,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.submitError).toBe(
        'This reel was previously rejected as non-travel content'
      );
      expect(result.current.jobId).toBeNull();
    });

    it('sets user-friendly error for 429 (rate limit)', async () => {
      mockApi.processReel.mockResolvedValue({
        data: null,
        error: 'Monthly reel limit reached',
        status: 429,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.submitError).toBe('Monthly reel limit reached');
    });

    it('sets user-friendly error for 409 (duplicate)', async () => {
      mockApi.processReel.mockResolvedValue({
        data: null,
        error: 'Already in trip',
        status: 409,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.submitError).toBe('This reel is already in your trip');
    });

    it('sets user-friendly error for 403 (access denied)', async () => {
      mockApi.processReel.mockResolvedValue({
        data: null,
        error: 'Access denied',
        status: 403,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.submitError).toBe(
        'Access denied - trip not found or not yours'
      );
    });

    it('sets network error for status 0', async () => {
      mockApi.processReel.mockResolvedValue({
        data: null,
        error: 'Network request failed',
        status: 0,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.submitError).toBe(
        'Unable to connect to server. Please check your connection'
      );
    });

    it('sets isSubmitting during request', async () => {
      let resolveRequest: (value: any) => void;
      mockApi.processReel.mockReturnValue(
        new Promise((resolve) => {
          resolveRequest = resolve;
        })
      );

      const { result } = renderHook(() => useProcessReel());

      let submitPromise: Promise<string | null>;
      act(() => {
        submitPromise = result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.isSubmitting).toBe(true);

      await act(async () => {
        resolveRequest!({ data: { jobId: 'job-1' }, error: null, status: 202 });
        await submitPromise!;
      });

      expect(result.current.isSubmitting).toBe(false);
    });
  });

  describe('polling', () => {
    it('polls and updates jobStatus on completed', async () => {
      mockApi.getJobStatus.mockResolvedValue({
        data: {
          status: 'completed',
          result: {
            reelId: 'reel-1',
            transcript: 'test',
            isTravelReel: true,
            reelType: 'single-day',
            locations: [],
          },
        },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        result.current.startPolling('job-123');
      });

      expect(result.current.jobStatus?.status).toBe('completed');
      expect(result.current.isPolling).toBe(false);
    });

    it('polls and updates jobStatus on failed', async () => {
      mockApi.getJobStatus.mockResolvedValue({
        data: {
          status: 'failed',
          error: 'Not a travel reel',
        },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        result.current.startPolling('job-123');
      });

      expect(result.current.jobStatus?.status).toBe('failed');
      expect(result.current.jobStatus?.error).toBe('Not a travel reel');
      expect(result.current.isPolling).toBe(false);
    });

    it('continues polling while processing', async () => {
      let callCount = 0;
      mockApi.getJobStatus.mockImplementation(async () => {
        callCount++;
        if (callCount >= 3) {
          return {
            data: { status: 'completed' as const, result: { reelId: 'r1', transcript: 't', reelType: 'single-day', locations: [] } },
            error: null,
            status: 200,
          };
        }
        return {
          data: { status: 'processing' as const, progress: { step: 'Working...', percent: 50 } },
          error: null,
          status: 200,
        };
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        result.current.startPolling('job-123');
      });

      // First call was immediate
      expect(callCount).toBe(1);
      expect(result.current.jobStatus?.status).toBe('processing');

      // Advance timer to trigger more polls
      await act(async () => {
        jest.advanceTimersByTime(2500);
      });
      expect(callCount).toBe(2);

      await act(async () => {
        jest.advanceTimersByTime(2500);
      });
      expect(callCount).toBe(3);
      expect(result.current.jobStatus?.status).toBe('completed');
      expect(result.current.isPolling).toBe(false);
    });

    it('stopPolling clears interval', async () => {
      mockApi.getJobStatus.mockResolvedValue({
        data: { status: 'processing' as const, progress: { step: 'Working...', percent: 50 } },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        result.current.startPolling('job-123');
      });

      act(() => {
        result.current.stopPolling();
      });

      expect(result.current.isPolling).toBe(false);

      const callsBefore = mockApi.getJobStatus.mock.calls.length;

      await act(async () => {
        jest.advanceTimersByTime(5000);
      });

      // No more calls after stopping
      expect(mockApi.getJobStatus.mock.calls.length).toBe(callsBefore);
    });

  });

  describe('consent gating', () => {
    it('returns null and shows consent modal when no AI consent', async () => {
      const { useAuth } = require('../contexts/AuthContext');
      (useAuth as jest.Mock).mockReturnValue({
        hasAIConsent: false,
        showAIConsentModal: mockShowAIConsentModal,
      });

      const { result } = renderHook(() => useProcessReel());

      let jobId: string | null = null;
      await act(async () => {
        jobId = await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(jobId).toBeNull();
      expect(mockShowAIConsentModal).toHaveBeenCalled();
      expect(mockApi.processReel).not.toHaveBeenCalled();

      // Restore
      (useAuth as jest.Mock).mockReturnValue({
        hasAIConsent: true,
        showAIConsentModal: mockShowAIConsentModal,
      });
    });

    it('shows consent-specific error for 403 CONSENT_REQUIRED from backend', async () => {
      mockApi.processReel.mockResolvedValue({
        data: null,
        error: 'CONSENT_REQUIRED',
        status: 403,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.submitError).toBe(
        'Please accept AI data sharing to process reels'
      );
    });
  });

  describe('reset', () => {
    it('clears all state and stops polling', async () => {
      mockApi.processReel.mockResolvedValue({
        data: { jobId: 'job-1' },
        error: null,
        status: 202,
      });

      const { result } = renderHook(() => useProcessReel());

      await act(async () => {
        await result.current.submitReel('https://vm.tiktok.com/test/', 'trip-1', 'user-1');
      });

      expect(result.current.jobId).toBe('job-1');

      act(() => {
        result.current.reset();
      });

      expect(result.current.jobId).toBeNull();
      expect(result.current.jobStatus).toBeNull();
      expect(result.current.submitError).toBeNull();
      expect(result.current.isSubmitting).toBe(false);
      expect(result.current.isPolling).toBe(false);
    });
  });
});
