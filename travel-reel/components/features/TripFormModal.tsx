import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const MODAL_WIDTH = Math.min(SCREEN_WIDTH * 0.9, 500);
import { colors, spacing, borderRadius, typography } from '../../constants/theme';
import { Button, Input } from '../common';
import { Trip } from '../../types/database.types';
import { TripCreateInput } from '../../hooks/useTrips';

interface TripFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: TripCreateInput) => Promise<void>;
  initialData?: Trip | null;
  loading?: boolean;
}

export function TripFormModal({
  visible,
  onClose,
  onSubmit,
  initialData,
  loading = false,
}: TripFormModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const isEditMode = !!initialData;

  // Reset form when modal opens/closes or initialData changes
  useEffect(() => {
    if (visible) {
      setName(initialData?.name || '');
      setDescription(initialData?.description || '');
      setNameError(null);
    }
  }, [visible, initialData]);

  const handleSubmit = async () => {
    const trimmedName = name.trim();

    if (!trimmedName) {
      setNameError('Trip name is required');
      return;
    }

    setNameError(null);
    await onSubmit({
      name: trimmedName,
      description: description.trim() || undefined,
    });
  };

  const handleClose = () => {
    if (!loading) {
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <TouchableWithoutFeedback onPress={handleClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
              <View style={styles.content}>
                <Text style={styles.title}>
                  {isEditMode ? 'Edit Trip' : 'Create Trip'}
                </Text>

                <View style={styles.form}>
                  <Input
                    label="Trip Name"
                    placeholder="e.g., Japan Spring 2025"
                    value={name}
                    onChangeText={(text) => {
                      setName(text);
                      if (nameError) setNameError(null);
                    }}
                    error={nameError || undefined}
                    autoFocus
                    testID="trip-name-input"
                  />

                  <Input
                    label="Description (optional)"
                    placeholder="Add a description for your trip"
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    numberOfLines={3}
                    inputStyle={styles.descriptionInput}
                    testID="trip-description-input"
                  />
                </View>

                <View style={styles.buttons}>
                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={handleClose}
                    disabled={loading}
                  >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>

                  <Button
                    title={isEditMode ? 'Save' : 'Create'}
                    onPress={handleSubmit}
                    loading={loading}
                    style={styles.submitButton}
                    testID="trip-submit-button"
                  />
                </View>
              </View>
            </KeyboardAvoidingView>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  content: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    width: MODAL_WIDTH,
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  form: {
    marginBottom: spacing.md,
  },
  descriptionInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cancelButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  cancelButtonText: {
    fontSize: typography.fontSize.md,
    color: colors.textSecondary,
    fontWeight: typography.fontWeight.medium,
  },
  submitButton: {
    minWidth: 100,
  },
});
