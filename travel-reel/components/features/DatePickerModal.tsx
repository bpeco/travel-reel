import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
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
  onConfirm: (date: Date) => void;
  onSkip: () => void;
  title?: string;
  subtitle?: string;
}

export function DatePickerModal({
  visible,
  currentDate,
  onConfirm,
  onSkip,
  title = 'Set Date',
  subtitle = 'When do you want to explore?',
}: DatePickerModalProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const isDark = systemColorScheme === 'dark';
  const c = colors[systemColorScheme];

  const [selectedDate, setSelectedDate] = useState<Date>(
    currentDate || new Date()
  );

  // Reset selected date when modal opens
  useEffect(() => {
    if (visible) {
      setSelectedDate(currentDate || new Date());
    }
  }, [visible, currentDate]);

  const handleConfirm = () => {
    onConfirm(selectedDate);
  };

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
              {title}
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
              {subtitle}
            </Text>
          </View>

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
              minimumDate={new Date()}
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
});
