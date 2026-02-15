import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import { MapPin, ArrowDown } from 'lucide-react-native';
import { CategoryBadge, Category } from './CategoryBadge';
import { DetourSuggestion } from '../../hooks/useDetourSuggestions';
import {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
} from '@/constants';
import { addOpacity } from '@/constants/colors';

interface AddPlaceConfirmModalProps {
  visible: boolean;
  suggestion: DetourSuggestion | null;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AddPlaceConfirmModal({
  visible,
  suggestion,
  loading = false,
  onConfirm,
  onCancel,
}: AddPlaceConfirmModalProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  if (!suggestion) return null;

  const { place, insertAfterStopName, insertBeforeStopName, bestDayNumber, detourKm } = suggestion;
  const placeName = place.location.name;
  const city = place.location.city;
  const country = place.location.country;
  const subtitle = [city, country].filter(Boolean).join(', ');
  const isMultiDay = bestDayNumber != null && bestDayNumber > 0;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.overlay} onPress={loading ? undefined : onCancel}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: c.card,
              borderRadius: borderRadius['2xl'],
              ...shadows.lg,
            },
          ]}
          onPress={() => {}}
        >
          {/* Teal Header */}
          <View style={styles.tealHeader}>
            <MapPin size={22} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.headerTitle}>Add to itinerary</Text>
          </View>

          {/* Place Info */}
          <View style={styles.placeSection}>
            <View style={styles.placeRow}>
              <CategoryBadge category={place.location.category as Category} size="sm" />
              <View style={styles.placeTextCol}>
                <Text style={[styles.placeName, { color: c.foreground }]} numberOfLines={1}>
                  {placeName}
                </Text>
                {subtitle ? (
                  <Text style={[styles.placeSubtitle, { color: c.mutedForeground }]} numberOfLines={1}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          {/* Insertion Context */}
          <View style={[styles.contextSection, { backgroundColor: addOpacity(colors.tripPlaces, 0.06) }]}>
            {isMultiDay && (
              <View style={styles.dayBadge}>
                <Text style={styles.dayBadgeText}>Day {bestDayNumber}</Text>
              </View>
            )}
            <View style={styles.contextFlow}>
              <Text style={[styles.contextStop, { color: c.foreground }]} numberOfLines={1}>
                {insertAfterStopName}
              </Text>
              <ArrowDown size={14} color={colors.tripPlaces} strokeWidth={2} />
              <View style={[styles.contextHighlight, { backgroundColor: addOpacity(colors.tripPlaces, 0.12) }]}>
                <Text style={styles.contextNew} numberOfLines={1}>
                  {placeName}
                </Text>
              </View>
              {insertBeforeStopName && (
                <>
                  <ArrowDown size={14} color={colors.tripPlaces} strokeWidth={2} />
                  <Text style={[styles.contextStop, { color: c.foreground }]} numberOfLines={1}>
                    {insertBeforeStopName}
                  </Text>
                </>
              )}
            </View>
          </View>

          {/* Detour Badge */}
          <View style={styles.detourRow}>
            <View style={styles.detourPill}>
              <Text style={styles.detourText}>
                +{detourKm < 0.01 ? '0' : detourKm.toFixed(1)}km detour
              </Text>
            </View>
          </View>

          {/* Buttons */}
          <View style={styles.buttonsRow}>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: c.muted }, loading && { opacity: 0.5 }]}
              onPress={onCancel}
              activeOpacity={0.7}
              disabled={loading}
              testID="cancel-add-place"
            >
              <Text style={[styles.buttonText, { color: c.mutedForeground }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.confirmButton]}
              onPress={onConfirm}
              activeOpacity={0.8}
              disabled={loading}
              testID="confirm-add-place"
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" testID="add-place-loading" />
              ) : (
                <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>
                  Add Stop
                </Text>
              )}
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
  tealHeader: {
    backgroundColor: colors.tripPlaces,
    alignItems: 'center',
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[6],
    gap: spacing[1],
  },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.bold,
    fontSize: 18,
    marginTop: spacing[1],
  },
  placeSection: {
    paddingHorizontal: spacing[5],
    paddingTop: spacing[4],
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  placeTextCol: {
    flex: 1,
    minWidth: 0,
  },
  placeName: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 16,
  },
  placeSubtitle: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 13,
    marginTop: 2,
  },
  contextSection: {
    marginHorizontal: spacing[5],
    marginTop: spacing[4],
    borderRadius: borderRadius.lg,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
  },
  dayBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.tripPlaces,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
    marginBottom: spacing[2],
  },
  dayBadgeText: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 11,
  },
  contextFlow: {
    alignItems: 'center',
    gap: spacing[1],
  },
  contextStop: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 13,
  },
  contextHighlight: {
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  contextNew: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
    color: colors.tripPlaces,
  },
  detourRow: {
    alignItems: 'center',
    paddingTop: spacing[3],
  },
  detourPill: {
    backgroundColor: addOpacity(colors.tripPlaces, 0.1),
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  detourText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 12,
    color: colors.tripPlaces,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: spacing[3],
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
  },
  button: {
    flex: 1,
    paddingVertical: spacing[3],
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButton: {
    backgroundColor: colors.tripPlaces,
  },
  buttonText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
  },
});
