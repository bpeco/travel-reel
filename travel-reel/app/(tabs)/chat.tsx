/**
 * ChatScreen
 * AI-powered chat interface for TravelReel assistant
 *
 * Features:
 * - Real-time messaging with AI assistant
 * - Auto-scroll to latest messages
 * - Empty state with suggestions
 * - Loading states with typing indicator
 * - Action confirmation cards
 * - Keyboard-aware layout
 *
 * Design System:
 * - Colors: Light mode palette
 * - Spacing: Semantic spacing tokens
 * - Typography: Plus Jakarta Sans font family
 * - Shadows: Soft shadows for input
 *
 * Navigation:
 * - Part of bottom tab navigation (chat tab)
 */

import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MessageCircle } from 'lucide-react-native';
import { colors, spacing, fontFamily, fontSize, borderRadius } from '@/constants';
import { BottomNav } from '../../components/navigation/BottomNav';
import { ChatBubble } from '../../components/features/ChatBubble';
import { ActionCard } from '../../components/features/ActionCard';
import { ChatInput } from '../../components/features/ChatInput';
import { useChat } from '../../hooks/useChat';
import { ChatMessage } from '../../types/chat.types';

export default function ChatScreen() {
  const {
    messages,
    loading,
    pendingAction,
    sendMessage,
    confirmAction,
  } = useChat();

  const flatListRef = useRef<FlatList<ChatMessage>>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  const renderItem = ({ item }: { item: ChatMessage }) => {
    return <ChatBubble message={item} />;
  };

  const renderFooter = () => {
    if (pendingAction) {
      return (
        <ActionCard
          action={pendingAction}
          onConfirm={() => confirmAction(true)}
          onCancel={() => confirmAction(false)}
          loading={loading}
        />
      );
    }

    if (loading) {
      return (
        <View style={styles.typingContainer}>
          <View style={styles.typingBubble}>
            <View style={styles.typingDots}>
              <View style={[styles.dot, styles.dot1]} />
              <View style={[styles.dot, styles.dot2]} />
              <View style={[styles.dot, styles.dot3]} />
            </View>
          </View>
        </View>
      );
    }

    return null;
  };

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconContainer}>
        <MessageCircle size={48} color={colors.light.mutedForeground} strokeWidth={1.5} />
      </View>
      <Text style={styles.emptyTitle}>TravelReel Assistant</Text>
      <Text style={styles.emptySubtitle}>
        Ask me about your trips, search for places, or get travel recommendations!
      </Text>
      <View style={styles.suggestions}>
        <Text style={styles.suggestionsTitle}>Try asking:</Text>
        <Text style={styles.suggestion}>"What trips do I have?"</Text>
        <Text style={styles.suggestion}>"Find restaurants near the Colosseum"</Text>
        <Text style={styles.suggestion}>"What should I pack for Tokyo in spring?"</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Chat</Text>
        </View>

        {/* Messages */}
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={renderFooter}
          contentContainerStyle={[
            styles.messageList,
            messages.length === 0 && styles.emptyList,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode="interactive"
        />

        {/* Input */}
        <View style={styles.inputWrapper}>
          <ChatInput onSend={sendMessage} loading={loading} />
        </View>
      </KeyboardAvoidingView>

      <BottomNav currentRoute="chat" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.light.background,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.light.border,
  },
  headerTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize['2xl'],
    color: colors.light.foreground,
  },
  messageList: {
    paddingVertical: spacing[2],
    paddingBottom: spacing[4],
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  inputWrapper: {
    paddingBottom: 90,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingHorizontal: spacing[8],
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.light.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[4],
  },
  emptyTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.xl,
    color: colors.light.foreground,
    marginBottom: spacing[2],
  },
  emptySubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    color: colors.light.mutedForeground,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing[6],
  },
  suggestions: {
    alignSelf: 'stretch',
    backgroundColor: colors.light.card,
    borderRadius: borderRadius.xl,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.light.border,
  },
  suggestionsTitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.xs,
    color: colors.light.mutedForeground,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[2],
  },
  suggestion: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    color: colors.light.primary,
    paddingVertical: spacing[1],
  },
  typingContainer: {
    paddingHorizontal: spacing[4],
    marginVertical: spacing[1],
    alignItems: 'flex-start',
  },
  typingBubble: {
    backgroundColor: colors.light.card,
    borderRadius: borderRadius.xl,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: colors.light.border,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  typingDots: {
    flexDirection: 'row',
    gap: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.light.mutedForeground,
    opacity: 0.4,
  },
  dot1: {
    opacity: 0.4,
  },
  dot2: {
    opacity: 0.6,
  },
  dot3: {
    opacity: 0.8,
  },
});
