import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import {
  colors,
  borderRadius,
  typography,
  semanticSpacing,
} from '@/constants';

export type Category = 'cultura' | 'gastronomia' | 'naturaleza' | 'iconico' | 'compras';
export type BadgeSize = 'sm' | 'default';

interface CategoryBadgeProps {
  category: Category;
  size?: BadgeSize;
  style?: ViewStyle;
}

export function CategoryBadge({
  category,
  size = 'default',
  style,
}: CategoryBadgeProps) {
  const categoryColors = colors.categories[category];
  const sizeStyles = size === 'sm' ? styles.small : styles.default;

  return (
    <View
      style={[
        styles.badge,
        sizeStyles,
        { backgroundColor: categoryColors.background },
        style,
      ]}
    >
      <Text style={[styles.text, { color: categoryColors.text }]}>
        {getCategoryLabel(category)}
      </Text>
    </View>
  );
}

function getCategoryLabel(category: Category): string {
  const labels: Record<Category, string> = {
    cultura: 'Cultura',
    gastronomia: 'Gastronomía',
    naturaleza: 'Naturaleza',
    iconico: 'Icónico',
    compras: 'Compras',
  };
  return labels[category];
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: borderRadius.full,
    alignSelf: 'flex-start',
  },
  default: {
    paddingHorizontal: semanticSpacing.badgePaddingHorizontal,
    paddingVertical: semanticSpacing.badgePaddingVertical,
  },
  small: {
    paddingHorizontal: semanticSpacing.badgePaddingHorizontal * 0.8,
    paddingVertical: semanticSpacing.badgePaddingVertical * 0.8,
  },
  text: {
    ...typography.textStyles.badge,
  },
});
