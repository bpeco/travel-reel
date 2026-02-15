import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme } from 'react-native';
import { Route, ChevronDown, ChevronUp, Plus } from 'lucide-react-native';
import { CategoryBadge, Category } from './CategoryBadge';
import { DetourSuggestion } from '../../hooks/useDetourSuggestions';
import { colors, typography, spacing, borderRadius, shadows } from '@/constants';
import { addOpacity } from '@/constants/colors';

interface DetourSuggestionsCardProps {
  suggestions: DetourSuggestion[];
  onPressSuggestion: (suggestion: DetourSuggestion) => void;
}

function getContextText(suggestion: DetourSuggestion, isMultiDay: boolean): string {
  const { insertAfterStopName, insertBeforeStopName, bestDayNumber } = suggestion;
  let text = insertBeforeStopName
    ? `Between ${insertAfterStopName} & ${insertBeforeStopName}`
    : `After ${insertAfterStopName}`;
  if (isMultiDay && bestDayNumber != null) {
    text += ` · Day ${bestDayNumber}`;
  }
  return text;
}

export function DetourSuggestionsCard({ suggestions, onPressSuggestion }: DetourSuggestionsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  if (suggestions.length === 0) return null;

  const isMultiDay = suggestions.some((s) => s.bestDayNumber !== suggestions[0].bestDayNumber);
  const ChevronIcon = expanded ? ChevronUp : ChevronDown;

  return (
    <View style={[styles.container, { backgroundColor: c.card }]}>
      <TouchableOpacity
        style={[styles.header, { backgroundColor: addOpacity(colors.tripPlaces, 0.1) }]}
        onPress={() => setExpanded((v) => !v)}
        activeOpacity={0.7}
        testID="detour-header"
      >
        <View style={styles.headerLeft}>
          <Route size={18} color={colors.tripPlaces} strokeWidth={2} />
          <Text style={[styles.headerText, { color: c.foreground }]}>
            {suggestions.length} saved {suggestions.length === 1 ? 'place' : 'places'} on your way
          </Text>
        </View>
        <ChevronIcon size={18} color={c.mutedForeground} />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.list}>
          {suggestions.map((suggestion) => (
            <View key={suggestion.place.id} style={[styles.row, { borderBottomColor: c.border }]}>
              <CategoryBadge category={suggestion.place.location.category as Category} size="sm" />
              <View style={styles.rowInfo}>
                <Text style={[styles.placeName, { color: c.foreground }]} numberOfLines={1}>
                  {suggestion.place.location.name}
                </Text>
                <Text style={[styles.placeDetail, { color: c.mutedForeground }]} numberOfLines={1}>
                  {getContextText(suggestion, isMultiDay)}
                </Text>
              </View>
              <View style={styles.detourBadge}>
                <Text style={styles.detourText}>
                  +{suggestion.detourKm < 0.01 ? '0' : suggestion.detourKm.toFixed(1)}km
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.addButton, { backgroundColor: addOpacity(colors.tripPlaces, 0.12) }]}
                onPress={() => onPressSuggestion(suggestion)}
                activeOpacity={0.7}
                testID={`add-suggestion-${suggestion.place.id}`}
              >
                <Plus size={16} color={colors.tripPlaces} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: spacing[4],
    marginBottom: spacing[4],
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadows.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  headerText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
  },
  list: {
    paddingHorizontal: spacing[3],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing[2],
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  placeName: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 14,
  },
  placeDetail: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 12,
    marginTop: 1,
  },
  detourBadge: {
    backgroundColor: addOpacity(colors.tripPlaces, 0.1),
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  detourText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 11,
    color: colors.tripPlaces,
  },
  addButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
