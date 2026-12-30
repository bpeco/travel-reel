import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  FlatList,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { MapPin } from 'lucide-react-native';
import { colors, typography, spacing, borderRadius, shadows, addOpacity } from '@/constants';
import { googlePlacesHeaders } from '../../utils/google-headers';

export interface DestinationSuggestion {
  description: string;
  placeId: string;
}

export interface DestinationInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (destination: DestinationSuggestion) => void;
  placeholder?: string;
  label?: string;
}

const POPULAR_DESTINATIONS: DestinationSuggestion[] = [
  { description: 'Paris, France', placeId: 'fallback-paris' },
  { description: 'Tokyo, Japan', placeId: 'fallback-tokyo' },
  { description: 'New York, NY, USA', placeId: 'fallback-newyork' },
  { description: 'London, UK', placeId: 'fallback-london' },
  { description: 'Barcelona, Spain', placeId: 'fallback-barcelona' },
  { description: 'Rome, Italy', placeId: 'fallback-rome' },
  { description: 'Bali, Indonesia', placeId: 'fallback-bali' },
  { description: 'Dubai, United Arab Emirates', placeId: 'fallback-dubai' },
  { description: 'Bangkok, Thailand', placeId: 'fallback-bangkok' },
  { description: 'Sydney, Australia', placeId: 'fallback-sydney' },
];

function filterFallbackDestinations(query: string): DestinationSuggestion[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  return POPULAR_DESTINATIONS.filter((d) =>
    d.description.toLowerCase().includes(q)
  );
}

export const DestinationInput: React.FC<DestinationInputProps> = ({
  value,
  onChange,
  onSelect,
  placeholder = 'Enter destination',
  label,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const [suggestions, setSuggestions] = useState<DestinationSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyFallback = (query: string, errorMsg: string) => {
    setApiError(errorMsg);
    const fallback = filterFallbackDestinations(query);
    setSuggestions(fallback);
    setShowSuggestions(fallback.length > 0);
  };

  const fetchSuggestions = async (query: string) => {
    if (!query.trim()) {
      setSuggestions([]);
      setShowSuggestions(false);
      setApiError(null);
      return;
    }

    setLoading(true);
    try {
      const apiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
      if (!apiKey) {
        applyFallback(query, 'Google Places API key not configured. Showing popular destinations.');
        return;
      }

      const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...googlePlacesHeaders(apiKey),
        },
        body: JSON.stringify({
          input: query,
          includedPrimaryTypes: ['country'],
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.warn('Google Places API error:', data.error?.message ?? response.status);
        applyFallback(query, 'Places API unavailable. Showing popular destinations.');
      } else if (data.suggestions && data.suggestions.length > 0) {
        setApiError(null);
        const results: DestinationSuggestion[] = data.suggestions
          .filter((s: any) => s.placePrediction)
          .map((s: any) => ({
            description: s.placePrediction.text.text,
            placeId: s.placePrediction.placeId,
          }));
        setSuggestions(results);
        setShowSuggestions(results.length > 0);
      } else {
        setApiError(null);
        setSuggestions([]);
        setShowSuggestions(false);
      }
    } catch (error) {
      console.warn('Google Places API network error:', error);
      applyFallback(query, 'Network error. Showing popular destinations.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeText = (text: string) => {
    onChange(text);

    // Debounce API calls
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      fetchSuggestions(text);
    }, 300);
  };

  const handleSelectSuggestion = (suggestion: DestinationSuggestion) => {
    onChange(suggestion.description);
    setShowSuggestions(false);
    setSuggestions([]);
    Keyboard.dismiss();
    onSelect?.(suggestion);
  };

  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  return (
    <View style={styles.container}>
      {label && <Text style={[styles.label, { color: c.foreground }]}>{label}</Text>}
      <View style={[styles.inputContainer, { backgroundColor: c.background, borderColor: c.input }]}>
        <View style={styles.iconLeft}>
          <MapPin size={20} color={c.mutedForeground} />
        </View>
        <TextInput
          value={value}
          onChangeText={handleChangeText}
          placeholder={placeholder}
          placeholderTextColor={c.mutedForeground}
          style={[styles.input, { color: c.foreground }]}
          autoCapitalize="words"
          autoCorrect={false}
        />
        {loading && (
          <View style={styles.loadingIndicator}>
            <ActivityIndicator size="small" color={c.mutedForeground} />
          </View>
        )}
      </View>

      {apiError && (
        <Text style={[styles.apiErrorText, { color: c.mutedForeground }]}>{apiError}</Text>
      )}

      {showSuggestions && suggestions.length > 0 && (
        <View style={[styles.suggestionsContainer, { backgroundColor: c.card, ...shadows.dropdown }]}>
          <FlatList
            data={suggestions}
            keyExtractor={(item) => item.placeId}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.suggestionItem, { borderBottomColor: addOpacity(c.border, 0.5) }]}
                onPress={() => handleSelectSuggestion(item)}
                activeOpacity={0.7}
              >
                <MapPin size={16} color={c.mutedForeground} style={styles.suggestionIcon} />
                <Text style={[styles.suggestionText, { color: c.foreground }]} numberOfLines={1}>
                  {item.description}
                </Text>
              </TouchableOpacity>
            )}
            scrollEnabled={suggestions.length > 5}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    ...typography.textStyles.label,
    marginBottom: spacing[2],
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: spacing[4],
    borderRadius: borderRadius['2xl'],
    borderWidth: 1,
  },
  iconLeft: {
    marginRight: spacing[3],
  },
  input: {
    flex: 1,
    ...typography.textStyles.body,
    paddingVertical: 0,
  },
  loadingIndicator: {
    marginLeft: spacing[2],
  },
  suggestionsContainer: {
    marginTop: spacing[2],
    borderRadius: borderRadius['2xl'],
    maxHeight: 240,
    overflow: 'hidden',
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: 1,
  },
  suggestionIcon: {
    marginRight: spacing[3],
  },
  suggestionText: {
    flex: 1,
    ...typography.textStyles.body,
  },
  apiErrorText: {
    ...typography.textStyles.caption,
    marginTop: spacing[1],
    paddingHorizontal: spacing[4],
  },
});
