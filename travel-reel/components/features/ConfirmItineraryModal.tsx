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
  Keyboard,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { LinearGradient } from 'expo-linear-gradient';
import { Sparkles } from 'lucide-react-native';
import {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
  gradientSunset,
} from '@/constants';

interface ConfirmItineraryModalProps {
  visible: boolean;
  onConfirm: (name: string, date: Date) => void;
  onSkip: () => void;
  defaultName?: string;
  dayNumber?: number;
  minimumDate?: Date;
}

export function ConfirmItineraryModal({
  visible,
  onConfirm,
  onSkip,
  defaultName,
  dayNumber = 1,
  minimumDate,
}: ConfirmItineraryModalProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const isDark = systemColorScheme === 'dark';
  const c = colors[systemColorScheme];

  const placeholder = `e.g. Day ${dayNumber}, Day ${dayNumber+1}...`;
  const minDate = minimumDate ?? new Date();

  const [name, setName] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date>(minDate);

  useEffect(() => {
    if (visible) {
      setName('');
      setSelectedDate(minDate > new Date() ? minDate : new Date());
    }
  }, [visible]);

  const handleConfirm = () => {
    onConfirm(name || placeholder, selectedDate);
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
          onPress={() => Keyboard.dismiss()}
        >
          {/* Gradient Header */}
          <LinearGradient
            colors={gradientSunset.colors as [string, string, ...string[]]}
            start={gradientSunset.start}
            end={gradientSunset.end}
            style={styles.gradientHeader}
          >
            <Sparkles size={24} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.headerTitle}>Itinerary ready!</Text>
            <Text style={styles.headerSubtitle}>
              Customize it or skip for now
            </Text>
          </LinearGradient>

          {/* Name Input */}
          <View style={styles.inputSection}>
            <Text
              style={[
                styles.label,
                { color: c.mutedForeground },
              ]}
            >
              Itinerary name
            </Text>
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
              placeholder={placeholder}
              placeholderTextColor={c.mutedForeground}
            />
          </View>

          {/* Date Picker */}
          <View style={styles.dateSection}>
            <Text
              style={[
                styles.label,
                { color: c.mutedForeground },
              ]}
            >
              Planned date
            </Text>
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display="spinner"
              onChange={(_, date) => {
                if (date) setSelectedDate(date);
              }}
              minimumDate={minDate}
              textColor={c.foreground}
              themeVariant={isDark ? 'dark' : 'light'}
            />
          </View>

          {/* Buttons */}
          <View style={styles.buttonsRow}>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: c.muted }]}
              onPress={onSkip}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.buttonText,
                  { color: c.mutedForeground },
                ]}
              >
                Skip for now
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleConfirm}
              activeOpacity={0.8}
              style={{ flex: 1 }}
            >
              <LinearGradient
                colors={gradientSunset.colors as [string, string, ...string[]]}
                start={gradientSunset.start}
                end={gradientSunset.end}
                style={[styles.button, styles.confirmButton]}
              >
                <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>
                  Confirm Itinerary
                </Text>
              </LinearGradient>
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
    overflow: 'hidden',
  },
  gradientHeader: {
    alignItems: 'center',
    paddingVertical: spacing[5],
    paddingHorizontal: spacing[6],
    gap: spacing[1],
  },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.bold,
    fontSize: 20,
    marginTop: spacing[2],
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontFamily: typography.fontFamily.regular,
    fontSize: 14,
  },
  inputSection: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[5],
    gap: spacing[2],
  },
  label: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  nameInput: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    fontSize: 16,
    fontFamily: typography.fontFamily.regular,
  },
  dateSection: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[4],
    gap: spacing[2],
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[5],
  },
  button: {
    flex: 1,
    paddingVertical: spacing[3],
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButton: {
    // flex already from parent
  },
  buttonText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
  },
});
