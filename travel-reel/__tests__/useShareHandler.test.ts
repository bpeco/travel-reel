import { renderHook, act } from '@testing-library/react-native';
import { useShareHandler } from '../hooks/useShareHandler';

// Mock expo-share-intent
const mockResetShareIntent = jest.fn();
let mockShareIntent: { text: string | null; type: string | null } = { text: null, type: null };
let mockError: string | null = null;

jest.mock('expo-share-intent', () => ({
  useShareIntent: () => ({
    shareIntent: mockShareIntent,
    resetShareIntent: mockResetShareIntent,
    error: mockError,
  }),
}));

describe('useShareHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockShareIntent = { text: null, type: null };
    mockError = null;
  });

  it('returns default state when no share intent', () => {
    const { result } = renderHook(() => useShareHandler());

    expect(result.current.pendingUrl).toBeNull();
    expect(result.current.hasPendingShare).toBe(false);
    expect(result.current.shareError).toBeNull();
  });

  it('sets pendingUrl when valid TikTok URL is shared', () => {
    mockShareIntent = {
      text: 'https://vm.tiktok.com/ZMN12345/',
      type: 'text',
    };

    const { result } = renderHook(() => useShareHandler());

    expect(result.current.pendingUrl).toBe('https://vm.tiktok.com/ZMN12345/');
    expect(result.current.hasPendingShare).toBe(true);
    expect(result.current.shareError).toBeNull();
  });

  it('sets pendingUrl when valid Instagram URL is shared', () => {
    mockShareIntent = {
      text: 'https://www.instagram.com/reel/ABC123/',
      type: 'text',
    };

    const { result } = renderHook(() => useShareHandler());

    expect(result.current.pendingUrl).toBe('https://www.instagram.com/reel/ABC123/');
    expect(result.current.hasPendingShare).toBe(true);
    expect(result.current.shareError).toBeNull();
  });

  it('sets shareError when invalid URL is shared', () => {
    mockShareIntent = {
      text: 'https://youtube.com/watch?v=123',
      type: 'text',
    };

    const { result } = renderHook(() => useShareHandler());

    expect(result.current.pendingUrl).toBeNull();
    expect(result.current.hasPendingShare).toBe(false);
    expect(result.current.shareError).toBe("This URL isn't from TikTok or Instagram");
  });

  it('clears state on clearPendingShare', () => {
    mockShareIntent = {
      text: 'https://vm.tiktok.com/ZMN12345/',
      type: 'text',
    };

    const { result, rerender } = renderHook(() => useShareHandler());

    expect(result.current.pendingUrl).toBe('https://vm.tiktok.com/ZMN12345/');

    act(() => {
      result.current.clearPendingShare();
    });

    expect(result.current.pendingUrl).toBeNull();
    expect(result.current.hasPendingShare).toBe(false);
    expect(result.current.shareError).toBeNull();
    expect(mockResetShareIntent).toHaveBeenCalled();
  });

  it('handles expo-share-intent errors', () => {
    mockError = 'Share intent failed';

    const { result } = renderHook(() => useShareHandler());

    expect(result.current.shareError).toBe('Failed to process shared content');
    expect(result.current.pendingUrl).toBeNull();
  });

  it('handles share intent with whitespace around URL', () => {
    mockShareIntent = {
      text: '  https://vm.tiktok.com/ZMN12345/  ',
      type: 'text',
    };

    const { result } = renderHook(() => useShareHandler());

    expect(result.current.pendingUrl).toBe('https://vm.tiktok.com/ZMN12345/');
    expect(result.current.hasPendingShare).toBe(true);
  });

  it('clears state when share intent is reset externally', () => {
    mockShareIntent = {
      text: 'https://vm.tiktok.com/ZMN12345/',
      type: 'text',
    };

    const { result, rerender } = renderHook(() => useShareHandler());

    expect(result.current.pendingUrl).toBe('https://vm.tiktok.com/ZMN12345/');

    // Simulate external reset
    mockShareIntent = { text: null, type: null };
    rerender({});

    expect(result.current.pendingUrl).toBeNull();
    expect(result.current.shareError).toBeNull();
  });
});
