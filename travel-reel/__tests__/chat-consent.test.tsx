import React from 'react';
import { render } from '@testing-library/react-native';

import './setup';

let mockFocused = true;
const mockShowAIConsentModal = jest.fn();
const mockAuth = { hasAIConsent: true, showAIConsentModal: mockShowAIConsentModal };

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = require('react');
    useEffect(() => {
      if (mockFocused) effect();
    }, [effect, mockFocused]);
  },
}));

jest.mock('expo-audio', () => ({
  useAudioPlayer: () => ({ play: jest.fn(), seekTo: jest.fn() }),
}));

jest.mock('../contexts/AuthContext', () => ({ useAuth: () => mockAuth }));

jest.mock('../hooks/useChat', () => ({
  useChat: () => ({
    messages: [],
    loading: false,
    error: null,
    pendingActions: [],
    sendMessage: jest.fn(),
    confirmActions: jest.fn(),
  }),
}));

import ChatScreen from '../app/(tabs)/chat';

describe('ChatScreen AI consent', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFocused = true;
    mockAuth.hasAIConsent = true;
  });

  it('asks for consent when the tab is open without it', () => {
    mockAuth.hasAIConsent = false;
    render(<ChatScreen />);
    expect(mockShowAIConsentModal).toHaveBeenCalledTimes(1);
  });

  it('waits until the tab is opened again after consent is turned off elsewhere', () => {
    const { rerender } = render(<ChatScreen />);

    mockFocused = false;
    mockAuth.hasAIConsent = false;
    rerender(<ChatScreen />);
    expect(mockShowAIConsentModal).not.toHaveBeenCalled();

    mockFocused = true;
    rerender(<ChatScreen />);
    expect(mockShowAIConsentModal).toHaveBeenCalledTimes(1);
  });
});
