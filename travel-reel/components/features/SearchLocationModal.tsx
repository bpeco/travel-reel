import React, { useState, useRef, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  FlatList,
  ActivityIndicator,
  Keyboard,
  Alert,
} from 'react-native';
import { X, MapPin, Search } from 'lucide-react-native';
import { colors, typography, spacing, borderRadius, shadows, addOpacity } from '@/constants';

interface SearchLocationModalProps {
  visible: boolean;
  onClose: () => void;
  onAdd: (name: string) => Promise<void>;
  onAddPlace?: (place: { description: string; placeId: string }) => Promise<void>;
}

interface PlaceSuggestion {
  description: string;
  placeId: string;
}

export const SearchLocationModal: React.FC<SearchLocationModalProps> = ({
  visible,
  onClose,
  onAdd,
  onAddPlace,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);

  const fetchSuggestions = async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }

    setLoading(true);
    try {
      const apiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
      if (!apiKey) {
        Alert.alert('Error', 'Google Places API key not configured');
        return;
      }

      const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
        },
        body: JSON.stringify({
          input: searchQuery,
          // Don't filter by type - we want all place types
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.warn('Google Places API error:', data.error?.message ?? response.status);
        Alert.alert('Error', 'Failed to search locations. Please try again.');
      } else if (data.suggestions && data.suggestions.length > 0) {
        const results: PlaceSuggestion[] = data.suggestions
          .filter((s: any) => s.placePrediction)
          .map((s: any) => ({
            description: s.placePrediction.text.text,
            placeId: s.placePrediction.placeId,
          }));
        setSuggestions(results);
      } else {
        setSuggestions([]);
      }
    } catch (error) {
      console.warn('Google Places API network error:', error);
      Alert.alert('Error', 'Network error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeText = (text: string) => {
    setQuery(text);

    // Debounce API calls
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      fetchSuggestions(text);
    }, 300);
  };

  const handleSelectSuggestion = async (suggestion: PlaceSuggestion) => {
    setAdding(true);
    Keyboard.dismiss();

    try {
      // Prefer onAddPlace if provided, otherwise use onAdd
      if (onAddPlace) {
        await onAddPlace({
          description: suggestion.description,
          placeId: suggestion.placeId,
        });
      } else {
        await onAdd(suggestion.description);
      }
      // Reset state and close on success
      setQuery('');
      setSuggestions([]);
      onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add location';
      Alert.alert('Error', message);
    } finally {
      setAdding(false);
    }
  };

  const handleClose = () => {
    setQuery('');
    setSuggestions([]);
    onClose();
  };

  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <View style={[styles.container, { backgroundColor: c.background }]}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <Text style={[styles.headerTitle, { color: c.foreground }]}>Add Location</Text>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={handleClose}
            hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
          >
            <X size={24} color={c.foreground} />
          </TouchableOpacity>
        </View>

        {/* Search Input */}
        <View style={styles.searchContainer}>
          <View style={[styles.inputContainer, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={styles.iconLeft}>
              <Search size={20} color={c.mutedForeground} />
            </View>
            <TextInput
              value={query}
              onChangeText={handleChangeText}
              placeholder="Search for a place"
              placeholderTextColor={c.mutedForeground}
              style={[styles.input, { color: c.foreground }]}
              autoCapitalize="words"
              autoCorrect={false}
              autoFocus
            />
            {loading && (
              <View style={styles.loadingIndicator}>
                <ActivityIndicator size="small" color={c.mutedForeground} />
              </View>
            )}
          </View>
        </View>

        {/* Results */}
        {query.trim() === '' ? (
          <View style={styles.emptyState}>
            <MapPin size={48} color={c.mutedForeground} strokeWidth={1.5} />
            <Text style={[styles.emptyStateText, { color: c.mutedForeground }]}>
              Start typing to search for locations
            </Text>
          </View>
        ) : suggestions.length === 0 && !loading ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyStateText, { color: c.mutedForeground }]}>
              No results found
            </Text>
            <Text style={[styles.emptyStateSubtext, { color: c.mutedForeground }]}>
              Try a different search term
            </Text>
          </View>
        ) : (
          <FlatList
            data={suggestions}
            keyExtractor={(item) => item.placeId}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.suggestionItem, { borderBottomColor: c.border }]}
                onPress={() => handleSelectSuggestion(item)}
                activeOpacity={0.7}
                disabled={adding}
              >
                <MapPin size={20} color={c.primary} style={styles.suggestionIcon} />
                <Text style={[styles.suggestionText, { color: c.foreground }]} numberOfLines={2}>
                  {item.description}
                </Text>
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.listContent}
          />
        )}

        {/* Loading overlay */}
        {adding && (
          <View style={[styles.loadingOverlay, { backgroundColor: addOpacity(c.background, 0.8) }]}>
            <ActivityIndicator size="large" color={c.primary} />
            <Text style={[styles.loadingText, { color: c.foreground }]}>Adding location...</Text>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  closeButton: {
    position: 'absolute',
    right: spacing[6],
    padding: spacing[1],
  },
  searchContainer: {
    padding: spacing[4],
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
    marginRight: spacing[2],
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  loadingIndicator: {
    marginLeft: spacing[2],
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[8],
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: spacing[4],
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    marginTop: spacing[1],
    textAlign: 'center',
  },
  listContent: {
    paddingBottom: spacing[8],
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  suggestionIcon: {
    marginRight: spacing[4],
  },
  suggestionText: {
    flex: 1,
    fontSize: 16,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: spacing[4],
    fontSize: 16,
    fontWeight: '600',
  },
});
