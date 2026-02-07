import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { LinearGradient } from 'expo-linear-gradient';
import {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
} from '@/constants';

interface DatePickerModalProps {
  visible: boolean;
  currentDate: Date | null;
  onConfirm: (result: { date: Date; name?: string }) => void;
  onSkip: () => void;
  title?: string;
  subtitle?: string;
  minimumDate?: Date;
  mode?: 'date-only' | 'edit-itinerary';
  currentName?: string;
}

export function DatePickerModal({
  visible,
  currentDate,
  onConfirm,
  onSkip,
  title,
  subtitle,
  minimumDate,
  mode = 'date-only',
  currentName,
}: DatePickerModalProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const isDark = systemColorScheme === 'dark';
  const c = colors[systemColorScheme];

  const [selectedDate, setSelectedDate] = useState<Date>(
    currentDate || new Date()
  );
  const [name, setName] = useState(currentName || '');

  // Reset state when modal opens
  useEffect(() => {
    if (visible) {
      setSelectedDate(currentDate || new Date());
      setName(currentName || '');
    }
  }, [visible, currentDate, currentName]);

  const handleConfirm = () => {
    onConfirm({
      date: selectedDate,
      name: mode === 'edit-itinerary' ? name : undefined,
    });
  };

  const defaultTitle = mode === 'edit-itinerary' ? 'Edit Itinerary' : 'Set Date';
  const defaultSubtitle = mode === 'edit-itinerary'
    ? 'Update name and planned date'
    : 'When do you want to explore?';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.overlay} onPress={onSkip}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: c.card,
              borderRadius: borderRadius['2xl'],
              ...shadows.lg,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <View style={{ gap: spacing[2] }}>
            <Text
              style={[
                typography.textStyles.h5,
                {
                  color: c.foreground,
                  fontFamily: typography.fontFamily.semiBold,
                },
              ]}
            >
              {title || defaultTitle}
            </Text>
            <Text
              style={[
                typography.textStyles.bodySmall,
                {
                  color: c.mutedForeground,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
            >
              {subtitle || defaultSubtitle}
            </Text>
          </View>

          {/* Name Input (edit-itinerary mode only) */}
          {mode === 'edit-itinerary' && (
            <View style={{ marginTop: spacing[4] }}>
              <TextInput
                style={[
                  styles.nameInput,
                  {
                    color: c.foreground,
                    backgroundColor: c.muted,
                    borderRadius: borderRadius.lg,
                  },
                ]}
                value={name}
                onChangeText={setName}
                placeholder="Day 1"
                placeholderTextColor={c.mutedForeground}
              />
            </View>
          )}

          {/* Gradient Separator (edit-itinerary mode only) */}
          {mode === 'edit-itinerary' && (
            <LinearGradient
              colors={['transparent', '#E85D3F', 'transparent']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.gradientSeparator}
            />
          )}

          {/* Date Picker */}
          <View style={{ marginVertical: spacing[4] }}>
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display="spinner"
              onChange={(event, date) => {
                if (date) {
                  setSelectedDate(date);
                }
              }}
              minimumDate={minimumDate || new Date()}
              textColor={c.foreground}
              themeVariant={isDark ? 'dark' : 'light'}
            />
          </View>

          {/* Action Buttons */}
          <View
            style={{
              flexDirection: 'row',
              gap: spacing[3],
            }}
          >
            <TouchableOpacity
              style={[
                styles.button,
                {
                  backgroundColor: c.muted,
                },
              ]}
              onPress={onSkip}
              activeOpacity={0.7}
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
                Skip
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.button,
                {
                  backgroundColor: c.primary,
                },
              ]}
              onPress={handleConfirm}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  typography.textStyles.button,
                  {
                    color: colors.white,
                    fontFamily: typography.fontFamily.semiBold,
                  },
                ]}
              >
                Confirm
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '85%',
    maxWidth: 400,
    padding: spacing[6],
  },
  button: {
    flex: 1,
    paddingVertical: spacing[3],
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameInput: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    fontSize: 16,
    fontFamily: typography.fontFamily.regular,
  },
  gradientSeparator: {
    height: 1.5,
    marginVertical: spacing[4],
  },
});
