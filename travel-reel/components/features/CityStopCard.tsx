import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  useColorScheme,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { MapPin, Calendar, X, CheckCircle2, Circle } from 'lucide-react-native';
import {
  colors,
  spacing,
  borderRadius,
  typography,
  shadows,
} from '@/constants';
import { PendingStop } from '../../contexts/PendingItineraryContext';

interface CityStopCardProps {
  stop: PendingStop;
  index: number;
  isLast: boolean;
  onRemove?: (tempId: string) => void;
  canRemove?: boolean;
  checked?: boolean;
  onToggle?: (tempId: string) => void;
}

export const CityStopCard: React.FC<CityStopCardProps> = ({
  stop,
  index,
  isLast,
  onRemove,
  canRemove,
  checked,
  onToggle,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isCheckboxMode = onToggle !== undefined;
  const isUnchecked = isCheckboxMode && checked === false;

  const cityName = stop.location.name;
  const country = stop.location.country;
  const suggestedDays = stop.suggestedDays;
  const highlights = stop.highlights ?? [];

  return (
    <View style={[styles.wrapper, isUnchecked && styles.unchecked]}>
      {/* Checkbox column */}
      {isCheckboxMode && (
        <TouchableOpacity
          style={styles.checkboxColumn}
          onPress={() => onToggle(stop.tempId)}
          activeOpacity={0.6}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          testID="city-stop-checkbox"
        >
          {checked ? (
            <CheckCircle2 size={22} color="#10B981" strokeWidth={2} />
          ) : (
            <Circle size={22} color={c.mutedForeground} strokeWidth={2} />
          )}
        </TouchableOpacity>
      )}

      {/* Timeline connector */}
      <View style={styles.timelineColumn}>
        <View style={[styles.indexCircle, { backgroundColor: c.primary }]}>
          <Text style={[styles.indexText, { color: '#FFFFFF' }]}>
            {index + 1}
          </Text>
        </View>
        {!isLast && <View style={[styles.connector, { backgroundColor: c.border }]} />}
      </View>

      {/* Card content */}
      <View
        style={[
          styles.card,
          { backgroundColor: c.card },
          systemColorScheme === 'light' && shadows.sm,
        ]}
      >
        {/* Remove button (hidden in checkbox mode) */}
        {!isCheckboxMode && onRemove && canRemove !== false && (
          <TouchableOpacity
            onPress={() => onRemove(stop.tempId)}
            style={styles.removeButton}
            activeOpacity={0.6}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            testID="remove-city-stop"
          >
            <X size={16} color={c.destructive} strokeWidth={2.5} />
          </TouchableOpacity>
        )}

        {/* City name + country */}
        <View style={styles.headerRow}>
          <MapPin size={18} color={c.primary} strokeWidth={2} />
          <View style={styles.headerText}>
            <Text
              style={[styles.cityName, { color: c.foreground }]}
              numberOfLines={1}
            >
              {cityName}
            </Text>
            {country && (
              <Text style={[styles.countryText, { color: c.mutedForeground }]}>
                {country}
              </Text>
            )}
          </View>
        </View>

        {/* Suggested days pill */}
        {suggestedDays != null && suggestedDays > 0 && (
          <View style={[styles.daysPill, { backgroundColor: c.primary + '15' }]}>
            <Calendar size={14} color={c.primary} strokeWidth={2} />
            <Text style={[styles.daysText, { color: c.primary }]}>
              {suggestedDays} {suggestedDays === 1 ? 'day' : 'days'} suggested
            </Text>
          </View>
        )}

        {/* Highlights chips */}
        {highlights.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.highlightsRow}
            contentContainerStyle={styles.highlightsContent}
          >
            {highlights.map((highlight, i) => (
              <View
                key={i}
                style={[styles.highlightChip, { backgroundColor: c.muted }]}
              >
                <Text
                  style={[styles.highlightText, { color: c.foreground }]}
                  numberOfLines={1}
                >
                  {highlight}
                </Text>
              </View>
            ))}
          </ScrollView>
        )}

        {/* Creator tip / notes */}
        {stop.userNotes && (
          <Text
            style={[styles.tipText, { color: c.mutedForeground }]}
            numberOfLines={2}
          >
            {stop.userNotes}
          </Text>
        )}

        {/* Distance to next */}
        {stop.distanceToNextKm != null && !isLast && (
          <Text style={[styles.distanceText, { color: c.mutedForeground }]}>
            {stop.distanceToNextKm < 1
              ? `${Math.round(stop.distanceToNextKm * 1000)}m to next`
              : `${stop.distanceToNextKm.toFixed(1)}km to next`}
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    marginBottom: spacing[3],
  },
  unchecked: {
    opacity: 0.5,
  },
  checkboxColumn: {
    justifyContent: 'flex-start',
    paddingTop: 3,
    marginRight: spacing[2],
  },
  timelineColumn: {
    width: 40,
    alignItems: 'center',
  },
  indexCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  indexText: {
    ...typography.textStyles.caption,
    fontFamily: typography.fontFamily.bold,
  },
  connector: {
    width: 2,
    flex: 1,
    marginTop: spacing[1],
    marginBottom: -spacing[3],
  },
  card: {
    flex: 1,
    borderRadius: borderRadius.xl,
    padding: spacing[4],
    marginLeft: spacing[2],
    position: 'relative',
  },
  removeButton: {
    position: 'absolute',
    top: spacing[3],
    right: spacing[3],
    zIndex: 1,
    padding: spacing[1],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
  },
  headerText: {
    flex: 1,
  },
  cityName: {
    ...typography.textStyles.h5,
    fontFamily: typography.fontFamily.bold,
  },
  countryText: {
    ...typography.textStyles.bodySmall,
    marginTop: 2,
  },
  daysPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    marginTop: spacing[3],
    gap: spacing[1],
  },
  daysText: {
    ...typography.textStyles.caption,
    fontFamily: typography.fontFamily.semiBold,
  },
  highlightsRow: {
    marginTop: spacing[3],
  },
  highlightsContent: {
    gap: spacing[2],
  },
  highlightChip: {
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  highlightText: {
    ...typography.textStyles.caption,
  },
  tipText: {
    ...typography.textStyles.bodySmall,
    marginTop: spacing[2],
    fontStyle: 'italic',
  },
  distanceText: {
    ...typography.textStyles.caption,
    marginTop: spacing[2],
  },
});
