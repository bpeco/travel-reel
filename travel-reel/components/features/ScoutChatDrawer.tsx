import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  useColorScheme,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useAudioPlayer } from 'expo-audio';
import { usePostHog } from 'posthog-react-native';
import {
  Sparkles,
  ChevronDown,
  X,
  Send,
  MapPin,
  Utensils,
  Clock,
  Route,
} from 'lucide-react-native';
import {
  colors,
  spacing,
  borderRadius,
  shadows,
  typography,
  textStyles,
  gradientSunset,
} from '@/constants';
import { useChat } from '../../hooks/useChat';
import { ChatMessage, PendingAction } from '../../types/chat.types';
import { ActionCard, ResolvedState } from './ActionCard';

interface ScoutChatDrawerProps {
  visible: boolean;
  onClose: () => void;
  onMinimize: () => void;
  chat: ReturnType<typeof useChat>;
  onActionConfirmed?: (actions?: PendingAction[]) => void;
  isCreationMode?: boolean;
  onCreationAction?: (actions: PendingAction[], confirmed: boolean) => Promise<void>;
}

const QUICK_PROMPTS = [
  { icon: MapPin, label: 'Add a museum' },
  { icon: Utensils, label: 'Find lunch spots' },
  { icon: Clock, label: '2 extra hours' },
  { icon: Route, label: 'Optimize route' },
];

export function ScoutChatDrawer({
  visible,
  onClose,
  onMinimize,
  chat,
  onActionConfirmed,
  isCreationMode,
  onCreationAction,
}: ScoutChatDrawerProps) {
  const scheme = useColorScheme() ?? 'light';
  const c = colors[scheme];
  const posthog = usePostHog();
  const [inputText, setInputText] = useState('');
  const flatListRef = useRef<FlatList>(null);
  const sendSound = useAudioPlayer(require('../../assets/sounds/send_message.mp3'));

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || chat.loading) return;
    posthog?.capture('scout_used_itinerary');
    sendSound.seekTo(0);
    sendSound.play();
    setInputText('');
    await chat.sendMessage(text);
  };

  const handleQuickPrompt = (label: string) => {
    posthog?.capture('scout_used_itinerary');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    chat.sendMessage(label);
  };

  const handleConfirmInline = async (actions: PendingAction[]) => {
    if (isCreationMode && onCreationAction) {
      // Execute local creation actions + backend confirm in parallel
      // Backend generates a language-matched LLM response; local actions update draft UI
      await Promise.all([
        onCreationAction(actions, true),
        chat.confirmActions(true),
      ]);
    } else {
      await chat.confirmActions(true);
      onActionConfirmed?.(actions);
    }
  };

  const handleCancelInline = async (actions: PendingAction[]) => {
    if (isCreationMode && onCreationAction) {
      await Promise.all([
        onCreationAction(actions, false),
        chat.confirmActions(false),
      ]);
    } else {
      await chat.confirmActions(false);
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';

    const resolvedState: ResolvedState | undefined =
      item.actionState === 'confirmed' ? 'confirmed' :
      item.actionState === 'cancelled' ? 'cancelled' :
      undefined;

    return (
      <View>
        {item.content.trim() !== '' && (
          <View
            style={[
              styles.bubble,
              isUser
                ? [styles.userBubble, { backgroundColor: c.primary }]
                : [styles.assistantBubble, { backgroundColor: c.muted }],
            ]}
          >
            <Text
              style={[
                styles.bubbleText,
                { color: isUser ? '#FFFFFF' : c.foreground },
              ]}
            >
              {item.content}
            </Text>
          </View>
        )}
        {item.pendingActions?.length ? (
          <ActionCard
            actions={item.pendingActions}
            onConfirm={() => handleConfirmInline(item.pendingActions!)}
            onCancel={() => handleCancelInline(item.pendingActions!)}
            loading={chat.loading}
            resolvedState={resolvedState}
          />
        ) : null}
      </View>
    );
  };

  const showQuickPrompts = chat.messages.length <= 1;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onMinimize}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalRoot}
      >
        <Pressable style={styles.backdrop} onPress={onMinimize} />

        <View
          style={[
            styles.sheet,
            { backgroundColor: c.card },
          ]}
        >
          {/* Drag handle */}
          <View style={styles.handleRow}>
            <View style={[styles.handle, { backgroundColor: c.border }]} />
          </View>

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

            <TouchableOpacity
              onPress={onMinimize}
              style={styles.headerButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <ChevronDown size={22} color={c.mutedForeground} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onClose}
              style={styles.headerButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={22} color={c.mutedForeground} />
            </TouchableOpacity>
          </View>

          {/* Messages */}
          <FlatList
            style={{ flex: 1 }}
            ref={flatListRef}
            data={chat.messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => {
              flatListRef.current?.scrollToEnd({ animated: true });
            }}
          />

          {/* Typing Indicator */}
          {chat.loading && !chat.pendingActions.length && (
            <View style={styles.typingContainer}>
              <View style={[styles.typingBubble, { backgroundColor: c.muted }]}>
                <Text style={[styles.typingText, { color: c.mutedForeground }]}>...</Text>
              </View>
            </View>
          )}

          {/* Quick prompts */}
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
              editable={!chat.loading}
              multiline
              textAlignVertical="top"
            />
            <TouchableOpacity
              onPress={handleSend}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={!inputText.trim() || chat.loading}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={
                  (inputText.trim() && !chat.loading
                    ? gradientSunset.colors
                    : [c.muted, c.muted]) as [string, string, ...string[]]
                }
                start={gradientSunset.start}
                end={gradientSunset.end}
                style={styles.sendButton}
              >
                <Send
                  size={18}
                  color={inputText.trim() && !chat.loading ? '#FFFFFF' : c.mutedForeground}
                  strokeWidth={2}
                />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// --- Minimized Pill ---

interface ScoutMinimizedPillProps {
  onPress: () => void;
  messageCount: number;
}

export function ScoutMinimizedPill({ onPress, messageCount }: ScoutMinimizedPillProps) {
  const scheme = useColorScheme() ?? 'light';
  const c = colors[scheme];

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      activeOpacity={0.8}
      style={[styles.minimizedPill, { backgroundColor: c.card }, shadows.lg]}
    >
      <Sparkles size={18} color={c.primary} strokeWidth={2} />
      <Text style={[styles.minimizedText, { color: c.foreground }]}>Scout</Text>
      {messageCount > 1 && (
        <View style={[styles.badge, { backgroundColor: c.primary }]}>
          <Text style={styles.badgeText}>{messageCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  sheet: {
    height: '80%',
    borderTopLeftRadius: borderRadius['3xl'],
    borderTopRightRadius: borderRadius['3xl'],
  },
  handleRow: {
    alignItems: 'center',
    paddingTop: spacing[2],
    paddingBottom: spacing[1],
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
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
  headerButton: {
    padding: spacing[1],
  },
  messageList: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    gap: spacing[2],
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: borderRadius.xl,
    marginBottom: spacing[2],
  },
  userBubble: {
    alignSelf: 'flex-end',
  },
  assistantBubble: {
    alignSelf: 'flex-start',
  },
  bubbleText: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
  },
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
    minHeight: 46,  // 1 line: 22 + 12 + 12
    maxHeight: 90,  // 3 lines: 22*3 + 12 + 12
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Minimized pill
  minimizedPill: {
    position: 'absolute',
    bottom: spacing[8],
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[3],
    gap: spacing[2],
  },
  minimizedText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 15,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 11,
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
