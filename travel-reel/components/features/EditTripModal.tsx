import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trip, TripUpdate } from '../../types/database.types';
import { Input } from '../common/Input';
import { DestinationInput } from '../ui/DestinationInput';
import { DatePicker } from '../ui/DatePicker';
import {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
  addOpacity,
} from '@/constants';

interface EditTripModalProps {
  visible: boolean;
  trip: Trip;
  onSave: (updates: TripUpdate) => Promise<void>;
  onClose: () => void;
}

export function EditTripModal({
  visible,
  trip,
  onSave,
  onClose,
}: EditTripModalProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const [name, setName] = useState(trip.name);
  const [destination, setDestination] = useState(trip.destination || '');
  const [startDate, setStartDate] = useState<Date | undefined>(
    trip.start_date ? new Date(trip.start_date + 'T00:00:00') : undefined
  );
  const [endDate, setEndDate] = useState<Date | undefined>(
    trip.end_date ? new Date(trip.end_date + 'T00:00:00') : undefined
  );
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState('');

  // Reset state when modal opens
  useEffect(() => {
    if (visible) {
      setName(trip.name);
      setDestination(trip.destination || '');
      setStartDate(
        trip.start_date ? new Date(trip.start_date + 'T00:00:00') : undefined
      );
      setEndDate(
        trip.end_date ? new Date(trip.end_date + 'T00:00:00') : undefined
      );
      setNameError('');
      setSaving(false);
    }
  }, [visible, trip]);

  const handleSave = async () => {
    if (!name.trim()) {
      setNameError('Trip name is required');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setSaving(true);
    try {
      const updates: TripUpdate = {
        name: name.trim(),
        destination: destination.trim() || null,
        start_date: startDate
          ? startDate.toISOString().split('T')[0]
          : null,
        end_date: endDate
          ? endDate.toISOString().split('T')[0]
          : null,
      };
      await onSave(updates);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <Pressable style={styles.overlay} onPress={onClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}
        >
          <Pressable
            style={[
              styles.sheet,
              {
                backgroundColor: c.card,
                ...shadows.modal,
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Drag Handle */}
            <View style={styles.dragHandleContainer}>
              <View
                style={[
                  styles.dragHandle,
                  { backgroundColor: c.border },
                ]}
              />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollContent}
            >
              {/* Title */}
              <Text
                style={[
                  typography.textStyles.h4,
                  { color: c.foreground, marginBottom: spacing[5] },
                ]}
              >
                Edit Trip
              </Text>

              {/* Trip Name */}
              <Input
                label="Trip Name"
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  if (nameError) setNameError('');
                }}
                placeholder="Summer in Europe"
                error={nameError}
                autoCapitalize="words"
                returnKeyType="next"
              />

              {/* Destination */}
              <View style={styles.formSection}>
                <DestinationInput
                  label="Destination"
                  value={destination}
                  onChange={setDestination}
                  placeholder="Paris, France"
                />
              </View>

              {/* Dates */}
              <View style={styles.formSection}>
                <View style={styles.dateRow}>
                  <View style={styles.dateColumn}>
                    <DatePicker
                      label="Start Date"
                      value={startDate}
                      onChange={setStartDate}
                      placeholder="Select date"
                    />
                  </View>
                  <View style={styles.dateColumn}>
                    <DatePicker
                      label="End Date"
                      value={endDate}
                      onChange={setEndDate}
                      placeholder="Select date"
                      minDate={startDate}
                    />
                  </View>
                </View>
              </View>

              {/* Buttons */}
              <View style={styles.buttonRow}>
                <TouchableOpacity
                  style={[
                    styles.button,
                    { backgroundColor: c.muted },
                  ]}
                  onPress={onClose}
                  activeOpacity={0.7}
                  disabled={saving}
                >
                  <Text
                    style={[
                      typography.textStyles.button,
                      {
                        color: c.mutedForeground,
                        fontFamily: typography.fontFamily.semiBold,
                      },
                    ]}
                  >
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.button,
                    { backgroundColor: c.primary },
                  ]}
                  onPress={handleSave}
                  activeOpacity={0.7}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={colors.white} />
                  ) : (
                    <Text
                      style={[
                        typography.textStyles.button,
                        {
                          color: colors.white,
                          fontFamily: typography.fontFamily.semiBold,
                        },
                      ]}
                    >
                      Save
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: addOpacity('#000000', 0.5),
    justifyContent: 'flex-end',
  },
  keyboardView: {
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: borderRadius['3xl'],
    borderTopRightRadius: borderRadius['3xl'],
    maxHeight: '90%',
  },
  dragHandleContainer: {
    alignItems: 'center',
    paddingTop: spacing[3],
    paddingBottom: spacing[2],
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  scrollContent: {
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[8],
  },
  formSection: {
    marginTop: spacing[1],
  },
  dateRow: {
    flexDirection: 'row',
    gap: spacing[3],
  },
  dateColumn: {
    flex: 1,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing[3],
    marginTop: spacing[6],
  },
  button: {
    flex: 1,
    paddingVertical: spacing[3],
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
});
