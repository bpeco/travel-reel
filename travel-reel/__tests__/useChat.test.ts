import { renderHook, act } from '@testing-library/react-native';
import { useChat } from '../hooks/useChat';
import { api } from '../services/api';

// Mock expo-audio
jest.mock('expo-audio', () => ({
  useAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(),
  })),
}));

// Mock the API
jest.mock('../services/api', () => ({
  api: {
    sendChatMessage: jest.fn(),
  },
}));

const mockShowAIConsentModal = jest.fn();
jest.mock('../contexts/AuthContext', () => ({
  useAuth: jest.fn(() => ({
    hasAIConsent: true,
    showAIConsentModal: mockShowAIConsentModal,
  })),
}));

const mockApi = api as jest.Mocked<typeof api>;

describe('useChat', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should initialize with empty state', () => {
    const { result } = renderHook(() => useChat());

    expect(result.current.messages).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(result.current.sessionId).toBeNull();
    expect(result.current.pendingActions).toEqual([]);
    expect(result.current.tripContext).toBeNull();
  });

  it('should add user message optimistically when sending', async () => {
    mockApi.sendChatMessage.mockResolvedValue({
      data: { response: 'Hello!', sessionId: 'session-1' },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('Hi there');
    });

    // Should have user message + assistant response
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[0].role).toBe('user');
    expect(result.current.messages[0].content).toBe('Hi there');
    expect(result.current.messages[1].role).toBe('assistant');
    expect(result.current.messages[1].content).toBe('Hello!');
  });

  it('should set sessionId from response', async () => {
    mockApi.sendChatMessage.mockResolvedValue({
      data: { response: 'Hello!', sessionId: 'session-123' },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('Hi');
    });

    expect(result.current.sessionId).toBe('session-123');
  });

  it('should handle API errors gracefully', async () => {
    mockApi.sendChatMessage.mockResolvedValue({
      data: null,
      error: 'Something went wrong',
      status: 500,
    });

    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('Hi');
    });

    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[1].role).toBe('assistant');
    expect(result.current.messages[1].content).toBe('Something went wrong');
  });

  it('should not send empty messages', async () => {
    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('');
    });

    expect(mockApi.sendChatMessage).not.toHaveBeenCalled();
    expect(result.current.messages).toEqual([]);
  });

  it('should not send whitespace-only messages', async () => {
    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('   ');
    });

    expect(mockApi.sendChatMessage).not.toHaveBeenCalled();
  });

  it('should set pending actions from response', async () => {
    const pendingActions = [{
      type: 'add_stop' as const,
      description: 'Add Trattoria Mario',
      params: { itineraryId: 'itin-1', placeName: 'Trattoria Mario', placeId: 'xyz' },
    }];

    mockApi.sendChatMessage.mockResolvedValue({
      data: { response: 'Would you like to add this?', sessionId: 'session-1', pendingActions },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('Add Trattoria Mario');
    });

    expect(result.current.pendingActions).toEqual(pendingActions);
  });

  it('should handle confirm actions', async () => {
    const pendingActions = [{
      type: 'add_stop' as const,
      description: 'Add Trattoria Mario',
      params: { itineraryId: 'itin-1', placeName: 'Trattoria Mario', placeId: 'xyz' },
    }];

    // First message sets up session and pending actions
    mockApi.sendChatMessage.mockResolvedValueOnce({
      data: { response: 'Would you like to add this?', sessionId: 'session-1', pendingActions },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('Add Trattoria Mario');
    });

    // Confirm the actions
    mockApi.sendChatMessage.mockResolvedValueOnce({
      data: { response: 'Added successfully!', sessionId: 'session-1' },
      error: null,
      status: 200,
    });

    await act(async () => {
      await result.current.confirmActions(true);
    });

    // Should have 3 messages: user, assistant w/ action, assistant result (no user confirm message)
    expect(result.current.messages).toHaveLength(3);
    expect(result.current.pendingActions).toEqual([]);
  });

  it('should clear chat', async () => {
    mockApi.sendChatMessage.mockResolvedValue({
      data: { response: 'Hello!', sessionId: 'session-1' },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useChat());

    await act(async () => {
      await result.current.sendMessage('Hi');
    });

    expect(result.current.messages).toHaveLength(2);

    act(() => {
      result.current.clearChat();
    });

    expect(result.current.messages).toEqual([]);
    expect(result.current.sessionId).toBeNull();
    expect(result.current.pendingActions).toEqual([]);
  });

  it('should set trip context', () => {
    const { result } = renderHook(() => useChat());
    const ctx = { tripId: 'trip-1', tripName: 'Florence' };

    act(() => {
      result.current.setTripContext(ctx);
    });

    expect(result.current.tripContext).toEqual(ctx);
  });

  it('should pass trip context when sending messages', async () => {
    mockApi.sendChatMessage.mockResolvedValue({
      data: { response: 'Hello!', sessionId: 'session-1' },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useChat());

    act(() => {
      result.current.setTripContext({ tripId: 'trip-1', tripName: 'Florence' });
    });

    await act(async () => {
      await result.current.sendMessage('Show my itineraries');
    });

    expect(mockApi.sendChatMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        tripContext: { tripId: 'trip-1', tripName: 'Florence' },
      })
    );
  });

  describe('consent gating', () => {
    it('should not send message and show consent modal when no AI consent', async () => {
      const { useAuth } = require('../contexts/AuthContext');
      (useAuth as jest.Mock).mockReturnValue({
        hasAIConsent: false,
        showAIConsentModal: mockShowAIConsentModal,
      });

      const { result } = renderHook(() => useChat());

      await act(async () => {
        await result.current.sendMessage('Hello');
      });

      expect(mockShowAIConsentModal).toHaveBeenCalled();
      expect(mockApi.sendChatMessage).not.toHaveBeenCalled();
      expect(result.current.messages).toEqual([]);

      // Restore
      (useAuth as jest.Mock).mockReturnValue({
        hasAIConsent: true,
        showAIConsentModal: mockShowAIConsentModal,
      });
    });
  });
});
