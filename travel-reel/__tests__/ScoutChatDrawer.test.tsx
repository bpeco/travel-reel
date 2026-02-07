import './setup';
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

// Mock useChat
const mockSendMessage = jest.fn();
const mockSetTripContext = jest.fn();
const mockClearChat = jest.fn();
const mockDismissPendingAction = jest.fn();
let mockMessages: any[] = [];

jest.mock('../hooks/useChat', () => ({
  useChat: () => ({
    messages: mockMessages,
    loading: false,
    sessionId: null,
    pendingAction: null,
    tripContext: null,
    sendMessage: mockSendMessage,
    confirmAction: jest.fn(),
    dismissPendingAction: mockDismissPendingAction,
    setTripContext: mockSetTripContext,
    clearChat: mockClearChat,
  }),
}));

// Mock the api
jest.mock('../services/api', () => ({
  api: {},
}));

import { ScoutChatDrawer, ScoutMinimizedPill } from '../components/features/ScoutChatDrawer';

const mockTripContext = {
  tripId: 'trip-1',
  tripName: 'Test Trip',
  itineraryId: 'itin-1',
  itineraryName: 'Test Itinerary',
};

describe('ScoutChatDrawer', () => {
  const mockOnClose = jest.fn();
  const mockOnMinimize = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockMessages = [];
  });

  it('renders when visible=true', () => {
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
      />
    );

    expect(getByText('Scout AI')).toBeTruthy();
    expect(getByText('Your travel assistant')).toBeTruthy();
  });

  it('shows quick prompts when messages <= 1', () => {
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
      />
    );

    expect(getByText('Add a museum')).toBeTruthy();
    expect(getByText('Find lunch spots')).toBeTruthy();
    expect(getByText('2 extra hours')).toBeTruthy();
    expect(getByText('Optimize route')).toBeTruthy();
  });

  it('hides quick prompts when there are multiple messages', () => {
    mockMessages = [
      { id: '1', role: 'user', content: 'Hello', timestamp: new Date() },
      { id: '2', role: 'assistant', content: 'Hi there!', timestamp: new Date() },
    ];

    const { queryByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
      />
    );

    expect(queryByText('Add a museum')).toBeNull();
    expect(queryByText('Find lunch spots')).toBeNull();
  });

  it('shows messages in the chat', () => {
    mockMessages = [
      { id: '1', role: 'user', content: 'Show me restaurants', timestamp: new Date() },
      { id: '2', role: 'assistant', content: 'Here are some restaurants nearby', timestamp: new Date() },
    ];

    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
      />
    );

    expect(getByText('Show me restaurants')).toBeTruthy();
    expect(getByText('Here are some restaurants nearby')).toBeTruthy();
  });

  it('sends messages via input', async () => {
    const { getByPlaceholderText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
      />
    );

    const input = getByPlaceholderText('Ask Scout anything...');
    fireEvent.changeText(input, 'Find me a good cafe');
    fireEvent(input, 'submitEditing');

    await waitFor(() => {
      expect(mockSendMessage).toHaveBeenCalledWith('Find me a good cafe');
    });
  });

  it('sends quick prompt messages', () => {
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
      />
    );

    fireEvent.press(getByText('Add a museum'));
    expect(mockSendMessage).toHaveBeenCalledWith('Add a museum');
  });

  it('calls setTripContext when drawer opens', () => {
    render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
      />
    );

    expect(mockSetTripContext).toHaveBeenCalledWith(mockTripContext);
  });

  it('renders correctly in creation mode', () => {
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        tripContext={mockTripContext}
        isCreationMode={true}
        onCreationAction={jest.fn()}
      />
    );

    expect(getByText('Scout AI')).toBeTruthy();
    expect(getByText('Your travel assistant')).toBeTruthy();
  });
});

describe('ScoutMinimizedPill', () => {
  it('renders with Scout text', () => {
    const { getByText } = render(
      <ScoutMinimizedPill onPress={jest.fn()} messageCount={0} />
    );

    expect(getByText('Scout')).toBeTruthy();
  });

  it('shows badge when messageCount > 1', () => {
    const { getByText } = render(
      <ScoutMinimizedPill onPress={jest.fn()} messageCount={5} />
    );

    expect(getByText('5')).toBeTruthy();
  });

  it('does not show badge when messageCount <= 1', () => {
    const { queryByText } = render(
      <ScoutMinimizedPill onPress={jest.fn()} messageCount={1} />
    );

    // No badge number rendered
    expect(queryByText('1')).toBeNull();
  });

  it('calls onPress when tapped', () => {
    const mockOnPress = jest.fn();
    const { getByText } = render(
      <ScoutMinimizedPill onPress={mockOnPress} messageCount={0} />
    );

    fireEvent.press(getByText('Scout'));
    expect(mockOnPress).toHaveBeenCalledTimes(1);
  });
});
