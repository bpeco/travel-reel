import React from 'react';
import { Platform, Pressable, StyleSheet, useColorScheme } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, shadows, borderRadius } from '@/constants';

interface AppleIconButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

function AppleLogo({ isDark }: { isDark: boolean }) {
  const logoColor = isDark ? '#FFFFFF' : '#000000';
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        fill={logoColor}
        d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.36.44-3.3-.42C3.16 15.72 3.76 8.22 8.48 7.88c1.34.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.58-.58zM12.05 7.82c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
      />
    </Svg>
  );
}

export function AppleIconButton({ onPress, disabled = false }: AppleIconButtonProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isDark = systemColorScheme === 'dark';

  if (Platform.OS !== 'ios') {
    return null;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: c.card,
          borderColor: c.border,
        },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
      accessibilityRole="button"
      accessibilityLabel="Continue with Apple"
      testID="apple-icon-button"
    >
      <AppleLogo isDark={isDark} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    ...shadows.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
});

AppleIconButton.displayName = 'AppleIconButton';
