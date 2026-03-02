import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, useColorScheme } from 'react-native';
import { AlertTriangle, Check, X } from 'lucide-react-native';
import { useAudioPlayer } from 'expo-audio';
import { colors, spacing, borderRadius, fontFamily, fontSize, shadows } from '@/constants';
import { Button } from '../common';
import { PendingAction } from '../../types/chat.types';

export type ResolvedState = 'idle' | 'confirmed' | 'cancelled';

const CONFIRM_COLOR = '#6B9E5B';
const CANCEL_COLOR = '#EF4444';
const ANIMATION_DURATION = 300;

interface ActionCardProps {
  actions: PendingAction[];
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
  /** When set externally, renders in resolved state immediately (no animation). */
  resolvedState?: ResolvedState;
}

export function ActionCard({ actions, onConfirm, onCancel, loading, resolvedState }: ActionCardProps) {
  const scheme = useColorScheme() ?? 'light';
  const c = colors[scheme];
  const confirmSound = useAudioPlayer(require('../../assets/sounds/confirm_edit.mp3'));
  const rejectSound = useAudioPlayer(require('../../assets/sounds/reject_edit.mp3'));

  const [resolved, setResolved] = useState<ResolvedState>(resolvedState ?? 'idle');
  const expandAnim = useRef(new Animated.Value(resolvedState && resolvedState !== 'idle' ? 1 : 0)).current;
  const fadeAnim = useRef(new Animated.Value(resolvedState && resolvedState !== 'idle' ? 0 : 1)).current;
  const callbackFired = useRef(false);

  useEffect(() => {
    if (resolved === 'idle' || callbackFired.current) return;

    Animated.parallel([
      Animated.timing(expandAnim, {
        toValue: 1,
        duration: ANIMATION_DURATION,
        useNativeDriver: false,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: ANIMATION_DURATION * 0.6,
        useNativeDriver: false,
      }),
    ]).start();
  }, [resolved]);

  // Sync with external resolvedState changes
  useEffect(() => {
    if (resolvedState && resolvedState !== 'idle' && resolved === 'idle') {
      setResolved(resolvedState);
    }
  }, [resolvedState]);

  const handleConfirm = () => {
    if (resolved !== 'idle' || loading) return;
    confirmSound.seekTo(0);
    confirmSound.play();
    setResolved('confirmed');
    onConfirm();
  };

  const handleCancel = () => {
    if (resolved !== 'idle' || loading) return;
    rejectSound.seekTo(0);
    rejectSound.play();
    setResolved('cancelled');
    onCancel();
  };

  const isResolved = resolved !== 'idle';
  const isConfirmed = resolved === 'confirmed';
  const badgeColor = isConfirmed ? CONFIRM_COLOR : CANCEL_COLOR;
  const Icon = isConfirmed ? Check : X;
  const label = isConfirmed ? 'Confirmed' : 'Cancelled';

  const chosenWidth = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['50%', '100%'],
  });

  return (
    <View style={styles.container}>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={styles.header}>
          <AlertTriangle size={18} color={c.accent} strokeWidth={2} />
          <Text style={[styles.title, { color: c.foreground }]}>
            {actions.length === 1 ? 'Confirm Action' : 'Confirm Actions'}
          </Text>
        </View>
        {actions.length === 1 ? (
          <Text style={[styles.description, { color: c.mutedForeground }]}>
            {actions[0].description}
          </Text>
        ) : (
          <View style={styles.descriptionList}>
            {actions.map((a, i) => (
              <View key={i} style={styles.actionItem}>
                <Text style={[styles.actionBullet, { color: c.mutedForeground }]}>{i + 1}.</Text>
                <Text style={[styles.actionDescription, { color: c.mutedForeground }]}>{a.description}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={styles.buttons}>
          {isResolved ? (
            <>
              {/* The non-chosen button fades out */}
              <Animated.View style={[styles.button, { opacity: fadeAnim }]}>
                <Button
                  variant={isConfirmed ? 'outline' : 'default'}
                  size="sm"
                  disabled
                  style={styles.button}
                >
                  {isConfirmed ? 'Cancel' : 'Confirm'}
                </Button>
              </Animated.View>

              {/* The chosen button expands */}
              <Animated.View style={{ width: chosenWidth }}>
                <View
                  style={[styles.resolvedButton, { backgroundColor: badgeColor }]}
                >
                  <Icon size={16} color="#FFFFFF" strokeWidth={2.5} />
                  <Text style={styles.resolvedButtonText}>{label}</Text>
                </View>
              </Animated.View>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onPress={handleCancel}
                disabled={loading}
                style={styles.button}
              >
                Cancel
              </Button>
              <Button
                variant="default"
                size="sm"
                onPress={handleConfirm}
                loading={loading}
                style={styles.button}
              >
                Confirm
              </Button>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing[4],
    marginVertical: spacing[2],
    alignItems: 'flex-start',
  },
  card: {
    maxWidth: '85%',
    borderRadius: borderRadius.xl,
    padding: spacing[4],
    borderWidth: 1,
    ...shadows.soft,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginBottom: spacing[2],
  },
  title: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.sm,
  },
  description: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    marginBottom: spacing[3],
    lineHeight: 20,
  },
  descriptionList: {
    marginBottom: spacing[3],
    gap: spacing[1],
  },
  actionItem: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  actionBullet: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  actionDescription: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    lineHeight: 20,
    flex: 1,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  button: {
    flex: 1,
  },
  resolvedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    borderRadius: borderRadius.lg,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
  },
  resolvedButtonText: {
    color: '#FFFFFF',
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.sm,
  },
});
