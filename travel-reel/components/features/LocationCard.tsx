import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme, Linking } from 'react-native';
import { CheckCircle2, Circle, Trash2, MapPin } from 'lucide-react-native';
import { colors, spacing, borderRadius, textStyles, shadows } from '@/constants';
import { CategoryBadge, Category } from './CategoryBadge';
import { LocationExtractionWithLocation } from '../../hooks/useLocations';

interface LocationCardProps {
  extraction: LocationExtractionWithLocation;
  onConfirm: (id: string) => void;
  onRemove: (id: string) => void;
  isHighlighted?: boolean;
}

const isValidCategory = (category: string): category is Category => {
  return ['cultura', 'gastronomia', 'naturaleza', 'iconico', 'compras'].includes(category);
};

export const LocationCard: React.FC<LocationCardProps> = ({
  extraction,
  onConfirm,
  onRemove,
  isHighlighted,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const name = extraction.resolvedLocation?.name || extraction.rawText;
  const category = extraction.resolvedLocation?.category;
  const subtitle =
    extraction.resolvedLocation?.city && extraction.resolvedLocation?.country
      ? `${extraction.resolvedLocation.city}, ${extraction.resolvedLocation.country}`
      : undefined;

  const isGeocoded = !!extraction.resolvedLocation;
  const categoryType: Category = category && isValidCategory(category) ? category : 'iconico';

  return (
    <TouchableOpacity
      style={[
        styles.container,
        {
          backgroundColor: c.card,
          borderColor: isHighlighted ? c.primary : 'transparent',
          borderWidth: isHighlighted ? 2 : 0,
        },
        systemColorScheme === 'light' ? shadows.sm : undefined,
      ]}
      onPress={() => onConfirm(extraction.id)}
      activeOpacity={0.7}
    >
      <View style={styles.row}>
        {/* Checkbox Icon */}
        <View style={styles.checkboxContainer}>
          {extraction.userConfirmed ? (
            <CheckCircle2 size={24} color="#10B981" strokeWidth={2} />
          ) : (
            <Circle size={24} color={c.mutedForeground} strokeWidth={2} />
          )}
        </View>

        {/* Name and Details */}
        <View style={styles.contentContainer}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: c.foreground }]} numberOfLines={1}>
              {name}
            </Text>
          </View>

          <View style={styles.metaRow}>
            {isGeocoded ? (
              <>
                <CategoryBadge category={categoryType} size="sm" />
                {subtitle && (
                  <Text style={[styles.subtitle, { color: c.mutedForeground }]} numberOfLines={1}>
                    {subtitle}
                  </Text>
                )}
              </>
            ) : (
              <View style={[styles.badge, { backgroundColor: c.accent + '20' }]}>
                <Text style={[styles.badgeText, { color: c.accent }]}>Not geocoded</Text>
              </View>
            )}
          </View>
        </View>

        {/* Open in Maps Button */}
        {extraction.resolvedLocation && (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => {
              const { lat, lng } = extraction.resolvedLocation!;
              Linking.openURL(`https://maps.google.com/?q=${lat},${lng}`);
            }}
            hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
          >
            <MapPin size={20} color={c.primary} strokeWidth={2} />
          </TouchableOpacity>
        )}

        {/* Delete Button */}
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => onRemove(extraction.id)}
          hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
        >
          <Trash2 size={20} color={c.destructive} strokeWidth={2} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: spacing[4],
    marginVertical: spacing[1],
    borderRadius: borderRadius.lg,
    padding: spacing[4],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkboxContainer: {
    marginRight: spacing[4],
  },
  contentContainer: {
    flex: 1,
    marginRight: spacing[2],
  },
  nameRow: {
    marginBottom: spacing[1],
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  subtitle: {
    fontSize: 14,
    flex: 1,
  },
  badge: {
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1] / 2,
    borderRadius: borderRadius.sm,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionButton: {
    padding: spacing[1],
    marginLeft: spacing[2],
  },
});
