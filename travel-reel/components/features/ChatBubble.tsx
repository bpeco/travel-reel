import React from 'react';
import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { colors, spacing, borderRadius, typography } from '@/constants';
import { ChatMessage } from '../../types/chat.types';
import { ActionCard, ResolvedState } from './ActionCard';

interface ChatBubbleProps {
  message: ChatMessage;
  onConfirmAction?: () => void;
  onCancelAction?: () => void;
  actionLoading?: boolean;
}

export function ChatBubble({ message, onConfirmAction, onCancelAction, actionLoading }: ChatBubbleProps) {
  const scheme = useColorScheme() ?? 'light';
  const c = colors[scheme];
  const isUser = message.role === 'user';

  const resolvedState: ResolvedState | undefined =
    message.actionState === 'confirmed' ? 'confirmed' :
    message.actionState === 'cancelled' ? 'cancelled' :
    undefined;

  return (
    <View>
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
          {message.content}
        </Text>
      </View>
      {message.pendingActions?.length ? (
        <ActionCard
          actions={message.pendingActions}
          onConfirm={onConfirmAction ?? (() => {})}
          onCancel={onCancelAction ?? (() => {})}
          loading={actionLoading}
          resolvedState={resolvedState}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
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
});
