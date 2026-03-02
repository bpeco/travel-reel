import { useState, useCallback, useRef } from 'react';
import { useAudioPlayer } from 'expo-audio';
import { ChatMessage, PendingAction, ActionState, TripContext, ChatResponse } from '../types/chat.types';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';

interface UseChatReturn {
  messages: ChatMessage[];
  loading: boolean;
  sessionId: string | null;
  pendingActions: PendingAction[];
  tripContext: TripContext | null;
  sendMessage: (text: string) => Promise<void>;
  confirmActions: (confirmed: boolean) => Promise<void>;
  dismissPendingActions: () => void;
  addAssistantMessage: (text: string) => void;
  setTripContext: (ctx: TripContext | null) => void;
  clearChat: () => void;
}

let messageCounter = 0;
function generateId(): string {
  return `msg_${Date.now()}_${++messageCounter}`;
}

export function useChat(): UseChatReturn {
  const { hasAIConsent, showAIConsentModal } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [tripContext, setTripContext] = useState<TripContext | null>(null);
  const pendingActionsRef = useRef<PendingAction[]>([]);
  const receiveSound = useAudioPlayer(require('../assets/sounds/receive_message.mp3'));

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || loading) return;

      if (!hasAIConsent) {
        showAIConsentModal();
        return;
      }

      const userMessage: ChatMessage = {
        id: generateId(),
        role: 'user',
        content: text.trim(),
        timestamp: new Date(),
      };

      // Optimistic insert
      setMessages((prev) => [...prev, userMessage]);
      setLoading(true);
      setPendingActions([]);

      try {
        const result = await api.sendChatMessage({
          message: text.trim(),
          sessionId: sessionId || undefined,
          tripContext: tripContext || undefined,
        });

        if (result.error || !result.data) {
          const errorMessage: ChatMessage = {
            id: generateId(),
            role: 'assistant',
            content: result.error || 'Something went wrong. Please try again.',
            timestamp: new Date(),
          };
          setMessages((prev) => [...prev, errorMessage]);
          return;
        }

        const data = result.data;
        setSessionId(data.sessionId);

        const assistantMessage: ChatMessage = {
          id: generateId(),
          role: 'assistant',
          content: data.response,
          pendingActions: data.pendingActions,
          actionState: data.pendingActions?.length ? 'pending' : undefined,
          timestamp: new Date(),
        };

        setMessages((prev) => [...prev, assistantMessage]);
        receiveSound.seekTo(0);
        receiveSound.play();

        if (data.pendingActions?.length) {
          setPendingActions(data.pendingActions);
          pendingActionsRef.current = data.pendingActions;
        }
      } catch {
        const errorMessage: ChatMessage = {
          id: generateId(),
          role: 'assistant',
          content: 'Network error. Please check your connection and try again.',
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errorMessage]);
      } finally {
        setLoading(false);
      }
    },
    [loading, sessionId, tripContext, hasAIConsent, showAIConsentModal]
  );

  const confirmActions = useCallback(
    async (confirmed: boolean) => {
      const actions = pendingActionsRef.current;
      if (!actions.length || !sessionId) return;

      if (!hasAIConsent) {
        showAIConsentModal();
        return;
      }

      const newState: ActionState = confirmed ? 'confirmed' : 'cancelled';

      // Optimistically update the actionState on the message that has these pendingActions
      setMessages((prev) =>
        prev.map((msg) =>
          msg.pendingActions === actions ? { ...msg, actionState: newState } : msg
        )
      );

      setLoading(true);
      setPendingActions([]);
      pendingActionsRef.current = [];

      try {
        const result = await api.sendChatMessage({
          message: confirmed ? 'confirmed' : 'cancelled',
          sessionId,
          confirmActions: { confirmed, actions },
        });

        if (result.data) {
          const assistantMessage: ChatMessage = {
            id: generateId(),
            role: 'assistant',
            content: result.data.response,
            timestamp: new Date(),
          };
          setMessages((prev) => [...prev, assistantMessage]);
          receiveSound.seekTo(0);
          receiveSound.play();
        }
      } catch {
        const errorMessage: ChatMessage = {
          id: generateId(),
          role: 'assistant',
          content: 'Failed to process your response. Please try again.',
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errorMessage]);
      } finally {
        setLoading(false);
      }
    },
    [sessionId, hasAIConsent, showAIConsentModal]
  );

  const dismissPendingActions = useCallback(() => {
    setPendingActions([]);
    pendingActionsRef.current = [];
  }, []);

  const addAssistantMessage = useCallback((text: string) => {
    const msg: ChatMessage = {
      id: generateId(),
      role: 'assistant',
      content: text,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, msg]);
  }, []);

  const clearChat = useCallback(() => {
    setMessages([]);
    setSessionId(null);
    setPendingActions([]);
    pendingActionsRef.current = [];
  }, []);

  return {
    messages,
    loading,
    sessionId,
    pendingActions,
    tripContext,
    sendMessage,
    confirmActions,
    dismissPendingActions,
    addAssistantMessage,
    setTripContext,
    clearChat,
  };
}
