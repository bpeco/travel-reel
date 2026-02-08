import React, { useState, useEffect } from 'react';
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  TextInputProps,
  ViewStyle,
  TextStyle,
  TouchableOpacity,
  useColorScheme,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  colors,
  spacing,
  semanticBorderRadius,
  typography,
} from '@/constants';

interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
  labelStyle?: TextStyle;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const AnimatedView = Animated.createAnimatedComponent(View);

export function Input({
  label,
  error,
  containerStyle,
  inputStyle,
  labelStyle,
  secureTextEntry,
  leftIcon,
  rightIcon,
  ...props
}: InputProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const borderColorProgress = useSharedValue(0);

  const showPasswordToggle = secureTextEntry !== undefined;

  useEffect(() => {
    borderColorProgress.value = withTiming(isFocused ? 1 : 0, { duration: 200 });
  }, [isFocused]);

  const animatedBorderStyle = useAnimatedStyle(() => {
    const borderColor = error
      ? c.destructive
      : isFocused
      ? c.ring
      : c.border;

    return {
      borderColor,
    };
  });

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={[styles.label, { color: c.foreground }, labelStyle]}>{label}</Text>
      )}
      <AnimatedView style={[styles.inputWrapper, animatedBorderStyle]}>
        {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
        <TextInput
          style={[
            styles.input,
            { color: c.foreground, backgroundColor: c.background },
            leftIcon ? styles.inputWithLeftIcon : undefined,
            (showPasswordToggle || rightIcon) ? styles.inputWithRightIcon : undefined,
            inputStyle,
          ]}
          placeholderTextColor={c.mutedForeground}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          secureTextEntry={secureTextEntry && !isPasswordVisible}
          {...props}
        />
        {showPasswordToggle && (
          <TouchableOpacity
            style={styles.toggleButton}
            onPress={() => setIsPasswordVisible(!isPasswordVisible)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={[styles.toggleText, { color: c.primary }]}>
              {isPasswordVisible ? 'Hide' : 'Show'}
            </Text>
          </TouchableOpacity>
        )}
        {!showPasswordToggle && rightIcon && (
          <View style={styles.rightIcon}>{rightIcon}</View>
        )}
      </AnimatedView>
      {error && (
        <Text style={[styles.error, { color: c.destructive }]}>{error}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing[4],
  },
  label: {
    ...typography.textStyles.label,
    marginBottom: spacing[2],
  },
  inputWrapper: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: semanticBorderRadius.input,
    overflow: 'hidden',
  },
  input: {
    flex: 1,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    fontFamily: typography.textStyles.input.fontFamily,
    fontSize: typography.textStyles.input.fontSize,
    // lineHeight intentionally omitted — causes descender clipping on focused TextInput
    minHeight: 48,
  },
  inputWithLeftIcon: {
    paddingLeft: spacing[0],
  },
  inputWithRightIcon: {
    paddingRight: spacing[12],
  },
  leftIcon: {
    marginLeft: spacing[4],
    marginRight: spacing[2],
  },
  rightIcon: {
    position: 'absolute',
    right: spacing[4],
  },
  toggleButton: {
    position: 'absolute',
    right: spacing[4],
    paddingVertical: spacing[2],
  },
  toggleText: {
    ...typography.textStyles.label,
  },
  error: {
    ...typography.textStyles.caption,
    marginTop: spacing[2],
  },
});
