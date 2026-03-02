import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import {
  Landmark,
  UtensilsCrossed,
  Trees,
  Wine,
  ShoppingBag,
  Theater,
  Compass,
  MapPin,
} from 'lucide-react-native';
import { colors, borderRadius } from '@/constants';
import { AppCategory } from '../../utils/categories';

export type Category = AppCategory;
export type BadgeSize = 'sm' | 'default';

interface CategoryBadgeProps {
  category: Category;
  size?: BadgeSize;
  style?: ViewStyle;
}

const CATEGORY_ICONS: Record<Category, React.ComponentType<{ size: number; color: string }>> = {
  gastronomy: UtensilsCrossed,
  landmarks: Landmark,
  culture: Theater,
  activities: Compass,
  shopping: ShoppingBag,
  nightlife: Wine,
  nature: Trees,
  destination: MapPin,
};

export function CategoryBadge({
  category,
  size = 'default',
  style,
}: CategoryBadgeProps) {
  const categoryColors = colors.categories[category];
  const Icon = CATEGORY_ICONS[category];
  const circleSize = size === 'sm' ? 28 : 32;
  const iconSize = size === 'sm' ? 14 : 16;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: categoryColors.background,
          width: circleSize,
          height: circleSize,
          borderRadius: circleSize / 2,
        },
        style,
      ]}
    >
      <Icon size={iconSize} color={categoryColors.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
