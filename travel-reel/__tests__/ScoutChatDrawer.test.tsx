import './setup';
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

// Mock the api
jest.mock('../services/api', () => ({
  api: {},
}));

// Mock useChat (still needed for the import in the component file, but the actual chat instance is passed as prop)
jest.mock('../hooks/useChat', () => ({
  useChat: jest.fn(),
}));

import { ScoutChatDrawer, ScoutMinimizedPill } from '../components/features/ScoutChatDrawer';

function createMockChat(overrides: Record<string, any> = {}) {
  return {
    messages: [] as any[],
    loading: false,
    sessionId: null,
    pendingActions: [] as any[],
    tripContext: null,
    sendMessage: jest.fn(),
    confirmActions: jest.fn(),
    dismissPendingActions: jest.fn(),
    addAssistantMessage: jest.fn(),
    setTripContext: jest.fn(),
    clearChat: jest.fn(),
    ...overrides,
  };
}

describe('ScoutChatDrawer', () => {
  const mockOnClose = jest.fn();
  const mockOnMinimize = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders when visible=true', () => {
    const chat = createMockChat();
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        chat={chat}
      />
    );

    expect(getByText('Scout AI')).toBeTruthy();
    expect(getByText('Your travel assistant')).toBeTruthy();
  });

  it('shows quick prompts when messages <= 1', () => {
    const chat = createMockChat();
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        chat={chat}
      />
    );

    expect(getByText('Add a museum')).toBeTruthy();
    expect(getByText('Find lunch spots')).toBeTruthy();
    expect(getByText('2 extra hours')).toBeTruthy();
    expect(getByText('Optimize route')).toBeTruthy();
  });

  it('hides quick prompts when there are multiple messages', () => {
    const chat = createMockChat({
      messages: [
        { id: '1', role: 'user', content: 'Hello', timestamp: new Date() },
        { id: '2', role: 'assistant', content: 'Hi there!', timestamp: new Date() },
      ],
    });

    const { queryByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        chat={chat}
      />
    );

    expect(queryByText('Add a museum')).toBeNull();
    expect(queryByText('Find lunch spots')).toBeNull();
  });

  it('shows messages in the chat', () => {
    const chat = createMockChat({
      messages: [
        { id: '1', role: 'user', content: 'Show me restaurants', timestamp: new Date() },
        { id: '2', role: 'assistant', content: 'Here are some restaurants nearby', timestamp: new Date() },
      ],
    });

    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        chat={chat}
      />
    );

    expect(getByText('Show me restaurants')).toBeTruthy();
    expect(getByText('Here are some restaurants nearby')).toBeTruthy();
  });

  it('sends messages via input', async () => {
    const chat = createMockChat();
    const { getByPlaceholderText, getByLabelText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        chat={chat}
      />
    );

    fireEvent.changeText(getByPlaceholderText('Ask Scout anything...'), 'Find me a good cafe');
    fireEvent.press(getByLabelText('Send message'));

    await waitFor(() => {
      expect(chat.sendMessage).toHaveBeenCalledWith('Find me a good cafe');
    });
  });

  it('sends quick prompt messages', () => {
    const chat = createMockChat();
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        chat={chat}
      />
    );

    fireEvent.press(getByText('Add a museum'));
    expect(chat.sendMessage).toHaveBeenCalledWith('Add a museum');
  });

  it('renders correctly in creation mode', () => {
    const chat = createMockChat();
    const { getByText } = render(
      <ScoutChatDrawer
        visible={true}
        onClose={mockOnClose}
        onMinimize={mockOnMinimize}
        chat={chat}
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
