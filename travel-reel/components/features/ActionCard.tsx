import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { colors, spacing, borderRadius, fontFamily, fontSize, shadows } from '@/constants';
import { Button } from '../common';
import { PendingAction } from '../../types/chat.types';

interface ActionCardProps {
  action: PendingAction;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export function ActionCard({ action, onConfirm, onCancel, loading }: ActionCardProps) {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.header}>
          <AlertTriangle size={18} color={colors.light.accent} strokeWidth={2} />
          <Text style={styles.title}>Confirm Action</Text>
        </View>
        <Text style={styles.description}>{action.description}</Text>
        <View style={styles.buttons}>
          <Button
            variant="outline"
            size="sm"
            onPress={onCancel}
            disabled={loading}
            style={styles.button}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            size="sm"
            onPress={onConfirm}
            loading={loading}
            style={styles.button}
          >
            Confirm
          </Button>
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
    backgroundColor: colors.light.card,
    borderRadius: borderRadius.xl,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.light.border,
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
    color: colors.light.foreground,
  },
  description: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.sm,
    color: colors.light.mutedForeground,
    marginBottom: spacing[3],
    lineHeight: 20,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  button: {
    flex: 1,
  },
});
