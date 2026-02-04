import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle, useColorScheme } from 'react-native';
import {
  colors,
  spacing,
  semanticBorderRadius,
  typography,
  shadows,
} from '@/constants';

export type CardVariant = 'default' | 'elevated' | 'outline';

interface CardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  style?: ViewStyle;
}

interface CardHeaderProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

interface CardTitleProps {
  children: React.ReactNode;
  style?: TextStyle;
}

interface CardDescriptionProps {
  children: React.ReactNode;
  style?: TextStyle;
}

interface CardContentProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

interface CardFooterProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

function CardComponent({ children, variant = 'default', style }: CardProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const variantStyles = getVariantStyles(variant, systemColorScheme);

  return (
    <View style={[styles.card, { backgroundColor: c.card }, variantStyles, style]}>
      {children}
    </View>
  );
}

function CardHeader({ children, style }: CardHeaderProps) {
  return <View style={[styles.header, style]}>{children}</View>;
}

function CardTitle({ children, style }: CardTitleProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  return (
    <Text style={[styles.title, { color: c.foreground }, style]}>
      {children}
    </Text>
  );
}

function CardDescription({ children, style }: CardDescriptionProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  return (
    <Text style={[styles.description, { color: c.mutedForeground }, style]}>
      {children}
    </Text>
  );
}

function CardContent({ children, style }: CardContentProps) {
  return <View style={[styles.content, style]}>{children}</View>;
}

function CardFooter({ children, style }: CardFooterProps) {
  return <View style={[styles.footer, style]}>{children}</View>;
}

function getVariantStyles(
  variant: CardVariant,
  colorScheme: 'light' | 'dark'
): ViewStyle {
  const c = colors[colorScheme];

  const variantMap: Record<CardVariant, ViewStyle> = {
    default: {
      borderWidth: 1,
      borderColor: c.border,
      ...shadows.card,
    },
    elevated: {
      ...shadows.float,
    },
    outline: {
      borderWidth: 2,
      borderColor: c.border,
    },
  };

  return variantMap[variant];
}

const styles = StyleSheet.create({
  card: {
    borderRadius: semanticBorderRadius.card,
    overflow: 'hidden',
  },
  header: {
    paddingTop: spacing[6],
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[4],
    gap: spacing[1.5],
  },
  title: {
    ...typography.textStyles.h3,
  },
  description: {
    ...typography.textStyles.bodySmall,
  },
  content: {
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[6],
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[6],
    gap: spacing[3],
  },
});

export const Card = Object.assign(CardComponent, {
  Header: CardHeader,
  Title: CardTitle,
  Description: CardDescription,
  Content: CardContent,
  Footer: CardFooter,
});
