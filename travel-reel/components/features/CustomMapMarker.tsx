import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '@/constants';

interface CustomMapMarkerProps {
  orderIndex: number;
  category: string;
  color?: string;
  isSelected?: boolean;
}

const CATEGORY_COLORS: Record<string, string> = {
  gastronomy: colors.categories.gastronomy.base,
  landmarks: colors.categories.landmarks.base,
  culture: colors.categories.culture.base,
  activities: colors.categories.activities.base,
  shopping: colors.categories.shopping.base,
  nightlife: colors.categories.nightlife.base,
  nature: colors.categories.nature.base,
};

export function CustomMapMarker({ orderIndex, category, color, isSelected }: CustomMapMarkerProps) {
  const markerColor = color || CATEGORY_COLORS[category] || CATEGORY_COLORS.activities;
  const size = isSelected ? 32 : 28;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: markerColor,
          borderWidth: isSelected ? 3 : 2,
        },
      ]}
    >
      <Text style={[styles.text, { fontSize: isSelected ? 13 : 12 }]}>
        {orderIndex + 1}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: colors.white,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  text: {
    color: colors.white,
    fontWeight: '700',
  },
});
