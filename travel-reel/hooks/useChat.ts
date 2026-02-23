import { useState, useCallback, useRef } from 'react';
import { useAudioPlayer } from 'expo-audio';
import { ChatMessage, PendingAction, ActionState, TripContext, ChatResponse } from '../types/chat.types';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';

interface UseChatReturn {
  messages: ChatMessage[];
  loading: boolean;
  sessionId: string | null;
  pendingAction: PendingAction | null;
  tripContext: TripContext | null;
  sendMessage: (text: string) => Promise<void>;
  confirmAction: (confirmed: boolean) => Promise<void>;
  dismissPendingAction: () => void;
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
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [tripContext, setTripContext] = useState<TripContext | null>(null);
  const pendingActionRef = useRef<PendingAction | null>(null);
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
      setPendingAction(null);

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
          pendingAction: data.pendingAction,
          actionState: data.pendingAction ? 'pending' : undefined,
          timestamp: new Date(),
        };

        setMessages((prev) => [...prev, assistantMessage]);
        receiveSound.seekTo(0);
        receiveSound.play();

        if (data.pendingAction) {
          setPendingAction(data.pendingAction);
          pendingActionRef.current = data.pendingAction;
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

  const confirmAction = useCallback(
    async (confirmed: boolean) => {
      const action = pendingActionRef.current;
      if (!action || !sessionId) return;

      if (!hasAIConsent) {
        showAIConsentModal();
        return;
      }

      const newState: ActionState = confirmed ? 'confirmed' : 'cancelled';

      // Optimistically update the actionState on the message that has this pendingAction
      setMessages((prev) =>
        prev.map((msg) =>
          msg.pendingAction === action ? { ...msg, actionState: newState } : msg
        )
      );

      setLoading(true);
      setPendingAction(null);
      pendingActionRef.current = null;

      try {
        const result = await api.sendChatMessage({
          message: confirmed ? 'confirmed' : 'cancelled',
          sessionId,
          confirmAction: { confirmed, action },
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

  const dismissPendingAction = useCallback(() => {
    setPendingAction(null);
    pendingActionRef.current = null;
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
    setPendingAction(null);
    pendingActionRef.current = null;
  }, []);

  return {
    messages,
    loading,
    sessionId,
    pendingAction,
    tripContext,
    sendMessage,
    confirmAction,
    dismissPendingAction,
    addAssistantMessage,
    setTripContext,
    clearChat,
  };
}
