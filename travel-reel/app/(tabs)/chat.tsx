/**
 * ChatScreen — Scout AI
 * Full-screen AI chat matching ScoutChatDrawer look & feel
 *
 * Features:
 * - Gradient avatar header (Scout AI branding)
 * - Dark mode support
 * - Quick-prompt chips (generic travel)
 * - Inline multiline input with gradient send button
 * - Typing indicator identical to drawer
 * - Action confirmation cards
 * - Keyboard-aware layout
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  useColorScheme,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useAudioPlayer } from 'expo-audio';
import { Sparkles, Send, Compass, Globe, Lightbulb, MapPin } from 'lucide-react-native';
import { usePostHog } from 'posthog-react-native';
import {
  colors,
  spacing,
  borderRadius,
  typography,
  textStyles,
  gradientSunset,
} from '@/constants';
import { ChatBubble } from '../../components/features/ChatBubble';
import { useChat } from '../../hooks/useChat';
import { useAuth } from '../../contexts/AuthContext';
import { ChatMessage } from '../../types/chat.types';

// ===== QUICK PROMPTS =====

const QUICK_PROMPTS = [
  { icon: Compass, label: 'Help me plan a trip' },
  { icon: Globe, label: 'Suggest destinations' },
  { icon: Lightbulb, label: 'Travel tips' },
  { icon: MapPin, label: 'Find activities' },
];

// ===== MAIN COMPONENT =====

export default function ChatScreen() {
  const scheme = useColorScheme() ?? 'light';
  const c = colors[scheme];

  const {
    messages,
    loading,
    pendingActions,
    sendMessage,
    confirmActions,
  } = useChat();

  const { hasAIConsent, showAIConsentModal } = useAuth();
  const posthog = usePostHog();
  const [inputText, setInputText] = useState('');
  const flatListRef = useRef<FlatList<ChatMessage>>(null);
  const sendSound = useAudioPlayer(require('../../assets/sounds/send_message.mp3'));

  // Show consent modal when the chat tab is open without consent. Tied to focus because
  // the tab stays mounted, and turning consent off in Profile must not reopen the modal.
  useFocusEffect(
    useCallback(() => {
      if (!hasAIConsent) {
        showAIConsentModal();
      }
    }, [hasAIConsent, showAIConsentModal])
  );

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || loading) return;
    posthog?.capture('scout_used_navbar');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sendSound.seekTo(0);
    sendSound.play();
    setInputText('');
    await sendMessage(text);
  };

  const handleQuickPrompt = (label: string) => {
    posthog?.capture('scout_used_navbar');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sendMessage(label);
  };

  // ===== RENDER HELPERS =====

  const renderItem = ({ item }: { item: ChatMessage }) => (
    <ChatBubble
      message={item}
      onConfirmAction={item.pendingActions?.length ? () => confirmActions(true) : undefined}
      onCancelAction={item.pendingActions?.length ? () => confirmActions(false) : undefined}
      actionLoading={loading}
    />
  );

  const renderFooter = () => {
    if (!loading || pendingActions.length) return null;
    return (
      <View style={styles.typingContainer}>
        <View style={[styles.typingBubble, { backgroundColor: c.muted }]}>
          <Text style={[styles.typingText, { color: c.mutedForeground }]}>...</Text>
        </View>
      </View>
    );
  };

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      {/* Gradient avatar */}
      <LinearGradient
        colors={gradientSunset.colors as [string, string, ...string[]]}
        start={gradientSunset.start}
        end={gradientSunset.end}
        style={styles.emptyAvatar}
      >
        <Sparkles size={36} color="#FFFFFF" strokeWidth={1.5} />
      </LinearGradient>

      <Text style={[styles.emptyTitle, { color: c.foreground }]}>Scout AI</Text>
      <Text style={[styles.emptySubtitle, { color: c.mutedForeground }]}>
        Ask me about your trips, search for places, or get travel recommendations!
      </Text>

      <View style={[styles.suggestions, { backgroundColor: c.muted }]}>
        <Text style={[styles.suggestionsTitle, { color: c.mutedForeground }]}>Try asking:</Text>
        <Text style={[styles.suggestion, { color: c.primary }]}>"What trips do I have?"</Text>
        <Text style={[styles.suggestion, { color: c.primary }]}>"Find restaurants near the Colosseum"</Text>
        <Text style={[styles.suggestion, { color: c.primary }]}>"What should I pack for Tokyo in spring?"</Text>
      </View>
    </View>
  );

  const showQuickPrompts = messages.length === 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <LinearGradient
            colors={gradientSunset.colors as [string, string, ...string[]]}
            start={gradientSunset.start}
            end={gradientSunset.end}
            style={styles.avatar}
          >
            <Sparkles size={20} color="#FFFFFF" strokeWidth={2} />
          </LinearGradient>

          <View style={styles.headerText}>
            <Text style={[textStyles.h5, { color: c.foreground }]}>Scout AI</Text>
            <Text style={[textStyles.caption, { color: c.mutedForeground }]}>
              Your travel assistant
            </Text>
          </View>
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

        {/* Quick prompt chips */}
        {showQuickPrompts && (
          <View style={styles.quickPromptsContainer}>
            <FlatList
              data={QUICK_PROMPTS}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item.label}
              contentContainerStyle={styles.quickPromptsContent}
              renderItem={({ item }) => {
                const Icon = item.icon;
                return (
                  <TouchableOpacity
                    style={[styles.chip, { borderColor: c.border }]}
                    onPress={() => handleQuickPrompt(item.label)}
                    activeOpacity={0.7}
                  >
                    <Icon size={14} color={c.primary} strokeWidth={2} />
                    <Text style={[styles.chipText, { color: c.foreground }]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        )}

        {/* Input bar */}
        <View style={[styles.inputBar, { borderTopColor: c.border }]}>
          <TextInput
            style={[
              styles.textInput,
              {
                backgroundColor: c.muted,
                color: c.foreground,
              },
            ]}
            placeholder="Ask Scout anything..."
            placeholderTextColor={c.mutedForeground}
            value={inputText}
            onChangeText={setInputText}
            editable={!loading}
            multiline
            textAlignVertical="top"
          />
          <TouchableOpacity
            onPress={handleSend}
            disabled={!inputText.trim() || loading}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={
                (inputText.trim() && !loading
                  ? gradientSunset.colors
                  : [c.muted, c.muted]) as [string, string, ...string[]]
              }
              start={gradientSunset.start}
              end={gradientSunset.end}
              style={styles.sendButton}
            >
              <Send
                size={18}
                color={inputText.trim() && !loading ? '#FFFFFF' : c.mutedForeground}
                strokeWidth={2}
              />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Bottom spacer for nav bar */}
        <View style={{ height: 90 }} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ===== STYLES =====

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: 1,
    gap: spacing[3],
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  // Messages
  messageList: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    gap: spacing[2],
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  // Empty state
  emptyContainer: {
    alignItems: 'center',
    paddingHorizontal: spacing[8],
  },
  emptyAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[4],
  },
  emptyTitle: {
    fontFamily: typography.fontFamily.bold,
    fontSize: 20,
    marginBottom: spacing[2],
  },
  emptySubtitle: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing[6],
  },
  suggestions: {
    alignSelf: 'stretch',
    borderRadius: borderRadius.xl,
    padding: spacing[4],
  },
  suggestionsTitle: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[2],
  },
  suggestion: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 14,
    paddingVertical: spacing[1],
  },
  // Quick prompts
  quickPromptsContainer: {
    paddingBottom: spacing[2],
  },
  quickPromptsContent: {
    paddingHorizontal: spacing[4],
    gap: spacing[2],
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    gap: spacing[1],
  },
  chipText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 13,
  },
  // Input bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderTopWidth: 1,
    gap: spacing[2],
  },
  textInput: {
    flex: 1,
    borderRadius: borderRadius.xl,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
    fontFamily: typography.fontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
    minHeight: 46,
    maxHeight: 90,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Typing indicator
  typingContainer: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  typingBubble: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: borderRadius.xl,
  },
  typingText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 18,
    letterSpacing: 2,
  },
});
