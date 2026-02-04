import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, useColorScheme, Modal, Pressable } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar } from 'lucide-react-native';
import { colors, typography, spacing, borderRadius, shadows, addOpacity } from '@/constants';

export interface DatePickerProps {
  value?: Date;
  onChange: (date: Date) => void;
  placeholder?: string;
  label?: string;
  minDate?: Date;
  maxDate?: Date;
  disabled?: boolean;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value, onChange, placeholder = 'Select date', label, minDate, maxDate, disabled = false,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const [showPicker, setShowPicker] = useState(false);
  const [tempDate, setTempDate] = useState<Date | undefined>(value);

  const handlePress = () => { if (!disabled) { setTempDate(value || new Date()); setShowPicker(true); } };
  const handleIOSChange = (_event: DateTimePickerEvent, selectedDate?: Date) => { if (selectedDate) setTempDate(selectedDate); };
  const handleAndroidChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowPicker(false);
    if (event.type === 'set' && selectedDate) onChange(selectedDate);
  };
  const handleConfirm = () => { if (tempDate) onChange(tempDate); setShowPicker(false); };
  const handleCancel = () => { setTempDate(value); setShowPicker(false); };
  const formatDate = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <View style={styles.container}>
      {label && <Text style={[styles.label, { color: c.foreground }, disabled && styles.disabledText]}>{label}</Text>}
      <TouchableOpacity onPress={handlePress} disabled={disabled}
        style={[styles.inputContainer, { backgroundColor: c.background, borderColor: c.input }, disabled && styles.disabled]}
        accessibilityLabel={label || placeholder} accessibilityRole="button">
        <View style={styles.iconLeft}><Calendar size={20} color={c.mutedForeground} /></View>
        <Text style={[styles.text, { color: value ? c.foreground : c.mutedForeground }]}>
          {value ? formatDate(value) : placeholder}
        </Text>
      </TouchableOpacity>
      {Platform.OS === 'ios' ? (
        <Modal visible={showPicker} transparent animationType="fade" onRequestClose={handleCancel}>
          <Pressable style={styles.modalOverlay} onPress={handleCancel}>
            <Pressable style={[styles.pickerSheet, { backgroundColor: c.card, ...shadows.modal }]} onPress={(e) => e.stopPropagation()}>
              <View style={styles.pickerHeader}>
                <TouchableOpacity onPress={handleCancel} style={styles.headerButton}>
                  <Text style={[styles.cancelText, { color: c.mutedForeground }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleConfirm} style={styles.headerButton}>
                  <Text style={[styles.confirmText, { color: c.primary }]}>Confirm</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker value={tempDate || new Date()} mode="date" display="spinner"
                onChange={handleIOSChange} minimumDate={minDate} maximumDate={maxDate}
                textColor={c.foreground} themeVariant={systemColorScheme} />
            </Pressable>
          </Pressable>
        </Modal>
      ) : (
        showPicker && <DateTimePicker value={value || new Date()} mode="date" display="default"
          onChange={handleAndroidChange} minimumDate={minDate} maximumDate={maxDate}
          textColor={c.foreground} themeVariant={systemColorScheme} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width: '100%' },
  label: {
    ...typography.textStyles.label,
    marginBottom: spacing[2],
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: spacing[4],
    borderRadius: borderRadius['2xl'],
    borderWidth: 1,
  },
  disabled: {
    opacity: 0.5,
  },
  disabledText: {
    opacity: 0.5,
  },
  iconLeft: {
    marginRight: spacing[3],
  },
  text: {
    flex: 1,
    ...typography.textStyles.body,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: addOpacity('#000000', 0.5),
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    borderTopLeftRadius: borderRadius['3xl'],
    borderTopRightRadius: borderRadius['3xl'],
    paddingBottom: spacing[6],
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: addOpacity('#000000', 0.1),
  },
  headerButton: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
  },
  cancelText: {
    ...typography.textStyles.body,
  },
  confirmText: {
    ...typography.textStyles.body,
    fontFamily: typography.fontFamily.semiBold,
  },
});
