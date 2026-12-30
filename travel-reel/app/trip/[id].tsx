import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  ScrollView,
  FlatList,
  useColorScheme,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  MoreHorizontal,
  MapPin,
  Calendar,
  Plus,
  Route,
  UtensilsCrossed,
  Landmark,
  ShoppingBag,
  Wine,
  Trees,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../services/supabase';
import { api } from '../../services/api';
import { Trip } from '../../types/database.types';
import { ItinerarySummary } from '../../types/api.types';
import { TripPlace } from '../../types/api.types';
import { EmptyState, PlaceCard } from '../../components/features';
import { ItineraryCard } from '../../components/features/ItineraryCard';
import { DatePickerModal } from '../../components/features/DatePickerModal';
import { EditTripModal } from '../../components/features/EditTripModal';
import { Button } from '../../components/common/Button';
import { TripUpdate } from '../../types/database.types';
import { useAuth } from '../../hooks/useAuth';
import { useTripPlaces } from '../../hooks/useTripPlaces';
import { colors, gradients, shadows, spacing, borderRadius, typography } from '@/constants';

type TabKey = 'itineraries' | 'destination' | 'gastronomy' | 'activities' | 'shopping' | 'nightlife' | 'nature';

const TABS: Array<{ key: TabKey; label: string; icon: React.ComponentType<any> }> = [
  { key: 'itineraries', label: 'Itineraries', icon: Route },
  { key: 'destination', label: 'Destinations', icon: MapPin },
  { key: 'gastronomy', label: 'Gastronomy', icon: UtensilsCrossed },
  { key: 'activities', label: 'Activities', icon: Landmark },
  { key: 'shopping', label: 'Shopping', icon: ShoppingBag },
  { key: 'nightlife', label: 'Nightlife', icon: Wine },
  { key: 'nature', label: 'Nature', icon: Trees },
];

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isDark = systemColorScheme === 'dark';

  const { user } = useAuth();
  const { places, loading: placesLoading, fetchPlaces, deletePlace } = useTripPlaces();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [itineraries, setItineraries] = useState<ItinerarySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [itinerariesLoading, setItinerariesLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('itineraries');
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [editingItinerary, setEditingItinerary] = useState<ItinerarySummary | null>(null);
  const [editTripModalVisible, setEditTripModalVisible] = useState(false);
  const [allPlaces, setAllPlaces] = useState<TripPlace[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    async function fetchData() {
      if (!id) {
        setError('Trip ID is required');
        setLoading(false);
        return;
      }

      // Load the itineraries and places while the trip loads, and show each part as it arrives
      if (user) {
        api
          .getItinerariesForTrip(id)
          .then((response) => {
            if (response.data) {
              setItineraries(response.data.itineraries);
            }
          })
          .finally(() => setItinerariesLoading(false));
        fetchPlaces(id);
      }

      try {
        const { data, error: fetchError } = await supabase
          .from('trips')
          .select('*')
          .eq('id', id)
          .is('deleted_at', null)
          .single();

        if (fetchError) {
          setError(fetchError.message);
          return;
        }
        setTrip(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load trip');
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [id, user]);

  useEffect(() => {
    setAllPlaces(places);

    const counts: Record<string, number> = {
      destination: 0,
      gastronomy: 0,
      activities: 0,
      shopping: 0,
      nightlife: 0,
      nature: 0,
    };

    places.forEach((place) => {
      if (counts[place.category] !== undefined) {
        counts[place.category]++;
      }
    });

    setCategoryCounts(counts);
  }, [places]);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  const handleAddReel = () => {
    if (!trip) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/add-reel',
      params: { tripId: id, tripName: trip.name },
    });
  };

  const handleOpenEditTripModal = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditTripModalVisible(true);
  };

  const handleEditTripSave = useCallback(async (updates: TripUpdate) => {
    if (!id) return;
    setTrip((prev) => (prev ? { ...prev, ...updates } : prev));
    await supabase.from('trips').update(updates).eq('id', id);
  }, [id]);

  const handleOpenItinerary = (itineraryId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/itinerary/[id]',
      params: { id: itineraryId, tripCoverImage: trip?.cover_image ?? '' },
    });
  };

  const handleEdit = useCallback((itin: ItinerarySummary) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingItinerary(itin);
    setDatePickerVisible(true);
  }, []);

  const handleEditConfirm = useCallback(async (result: { date: Date; name?: string }) => {
    if (!editingItinerary || !user) return;
    setDatePickerVisible(false);

    setItineraries((prev) =>
      prev.map((itin) =>
        itin.id === editingItinerary.id
          ? {
              ...itin,
              ...(result.name !== undefined ? { name: result.name } : {}),
            }
          : itin
      )
    );
    setEditingItinerary(null);

    if (result.name !== undefined) {
      await api.updateItinerary(editingItinerary.id, { name: result.name });
    }
  }, [editingItinerary, user]);

  const handleDateSkip = useCallback(() => {
    setDatePickerVisible(false);
    setEditingItinerary(null);
  }, []);

  const handleTabPress = (tabKey: TabKey) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveTab(tabKey);
  };

  const handlePlacePress = (place: TripPlace) => {
    // Already opens Google Maps in PlaceCard
  };

  const handleDeletePlace = async (placeId: string) => {
    if (!id) return;
    const result = await deletePlace(id, placeId);
    if (result.error) {
      // Could show a toast here
      console.error('Failed to delete place:', result.error);
    }
  };

  const formatDate = (dateString?: string | null) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  const formatDateRange = () => {
    if (!trip) return '';
    if (!trip.start_date && !trip.end_date) return 'Anytime';
    if (!trip.end_date) return formatDate(trip.start_date);
    if (!trip.start_date) return formatDate(trip.end_date);
    return `${formatDate(trip.start_date)} - ${formatDate(trip.end_date)}`;
  };

  const getCategoryPlaces = (category: TabKey): TripPlace[] => {
    if (category === 'itineraries') return [];
    return allPlaces.filter((place) => place.category === category);
  };

  const renderTabContent = () => {
    if (activeTab === 'itineraries') {
      if (itinerariesLoading) {
        return (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={c.primary} />
          </View>
        );
      }

      const itineraryCount = itineraries.length;
      return (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentInner}>
          {itineraryCount === 0 ? (
            <EmptyState
              title="No itineraries yet"
              description="Add a travel reel to this trip to generate your first itinerary."
              actionLabel="Add from Reel"
              onAction={handleAddReel}
              icon={MapPin}
              buttonIcon={<Plus size={20} color={c.primary} strokeWidth={2.5} />}
            />
          ) : (
            <View style={styles.itineraryList}>
              {itineraries.map((itin, index) => (
                <ItineraryCard
                  key={itin.id}
                  itinerary={itin}
                  index={index}
                  onPress={() => handleOpenItinerary(itin.id)}
                  onEdit={() => handleEdit(itin)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      );
    }

    const categoryPlaces = getCategoryPlaces(activeTab);

    if (placesLoading) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      );
    }

    if (categoryPlaces.length === 0) {
      const categoryLabel = TABS.find((t) => t.key === activeTab)?.label || activeTab;
      return (
        <View style={styles.emptyContainer}>
          <EmptyState
            title={`No ${categoryLabel.toLowerCase()} places yet`}
            description="Process a recommendations reel to discover places."
            icon={MapPin}
          />
        </View>
      );
    }

    return (
      <FlatList
        style={{ flex: 1 }}
        data={categoryPlaces}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <PlaceCard
            place={item}
            onPress={handlePlacePress}
            onDelete={handleDeletePlace}
          />
        )}
        numColumns={2}
        columnWrapperStyle={styles.columnWrapper}
        contentContainerStyle={styles.placesContent}
        showsVerticalScrollIndicator={false}
      />
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      </View>
    );
  }

  if (error || !trip) {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={[styles.errorTitle, { color: c.foreground }]}>Trip not found</Text>
          <Text style={[styles.errorSubtitle, { color: c.mutedForeground }]}>
            {error || 'This trip may have been deleted.'}
          </Text>
        </View>
      </View>
    );
  }

  const itineraryCount = itineraries.length;
  const hasContent = itineraries.length > 0 || allPlaces.length > 0;

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <View style={styles.heroContainer}>
        {trip.cover_image ? (
          <Image source={{ uri: trip.cover_image }} style={styles.heroImage} />
        ) : (
          <LinearGradient
            colors={gradients.ocean.colors as [string, string]}
            start={gradients.ocean.start}
            end={gradients.ocean.end}
            style={styles.heroImage}
          />
        )}

        <LinearGradient
          colors={gradients.overlayBottom.colors as [string, string, string]}
          start={gradients.overlayBottom.start}
          end={gradients.overlayBottom.end}
          locations={gradients.overlayBottom.locations as [number, number, number]}
          style={styles.heroOverlay}
        />

        <View style={[styles.heroTopRow, { paddingTop: insets.top + spacing[2] }]}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.heroCircleButton}
            activeOpacity={0.7}
          >
            <ArrowLeft size={22} color={colors.white} strokeWidth={2} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleOpenEditTripModal}
            style={styles.heroCircleButton}
            activeOpacity={0.7}
          >
            <MoreHorizontal size={22} color={colors.white} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        <View style={styles.heroBottomContent}>
          <Text style={styles.heroTitle} numberOfLines={2}>
            {trip.name}
          </Text>
          {trip.destination && (
            <View style={styles.heroInfoRow}>
              <MapPin size={14} color="rgba(255,255,255,0.85)" />
              <Text style={styles.heroInfoText} numberOfLines={1}>
                {trip.destination}
              </Text>
            </View>
          )}
          <View style={styles.heroInfoRow}>
            <Calendar size={14} color="rgba(255,255,255,0.85)" />
            <Text style={styles.heroInfoText}>{formatDateRange()}</Text>
          </View>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabScrollView}
        contentContainerStyle={styles.tabScrollContent}
      >
        {[...TABS]
          .sort((a, b) => {
            const countA = a.key === 'itineraries' ? itineraryCount : categoryCounts[a.key] || 0;
            const countB = b.key === 'itineraries' ? itineraryCount : categoryCounts[b.key] || 0;
            const hasA = countA > 0 ? 0 : 1;
            const hasB = countB > 0 ? 0 : 1;
            return hasA - hasB;
          })
          .map((tab) => {
          const isActive = activeTab === tab.key;
          const Icon = tab.icon;
          const count = tab.key === 'itineraries' ? itineraryCount : categoryCounts[tab.key] || 0;
          const label = count > 0 ? `${tab.label} (${count})` : tab.label;
          const bgColor = isActive
            ? tab.key === 'itineraries'
              ? c.primary
              : colors.categories[tab.key]?.base || c.primary
            : c.muted;
          const textColor = isActive ? colors.white : c.mutedForeground;

          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabPill, { backgroundColor: bgColor }]}
              onPress={() => handleTabPress(tab.key)}
              activeOpacity={0.7}
            >
              <Icon size={16} color={textColor} strokeWidth={2} />
              <Text style={[styles.tabPillText, { color: textColor }]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {renderTabContent()}

      {hasContent && (
        <View style={[styles.addReelBottomContainer, { paddingBottom: insets.bottom }]}>
          <Button
            variant="outline"
            size="lg"
            fullWidth
            onPress={handleAddReel}
            leftIcon={<Plus size={18} color={c.primary} strokeWidth={2.5} />}
          >
            Add from Reel
          </Button>
        </View>
      )}

      <DatePickerModal
        visible={datePickerVisible}
        currentDate={null}
        onConfirm={handleEditConfirm}
        onSkip={handleDateSkip}
        mode="edit-itinerary"
        currentName={editingItinerary?.name}
        minimumDate={trip?.start_date ? new Date(trip.start_date + 'T00:00:00') : undefined}
      />

      {trip && (
        <EditTripModal
          visible={editTripModalVisible}
          trip={trip}
          onSave={handleEditTripSave}
          onClose={() => setEditTripModalVisible(false)}
        />
      )}
    </View>
  );
}

const HERO_HEIGHT = 240;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[8],
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: spacing[4],
  },
  errorTitle: {
    ...typography.textStyles.h4,
    marginBottom: spacing[1],
  },
  errorSubtitle: {
    ...typography.textStyles.bodySmall,
    textAlign: 'center',
  },

  heroContainer: {
    height: HERO_HEIGHT,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  heroTopRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    zIndex: 10,
  },
  heroCircleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroBottomContent: {
    position: 'absolute',
    bottom: spacing[4],
    left: spacing[4],
    right: spacing[4],
  },
  heroTitle: {
    fontSize: 26,
    fontFamily: typography.fontFamily.extraBold,
    color: colors.white,
    marginBottom: spacing[1],
  },
  heroInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  heroInfoText: {
    ...typography.textStyles.bodySmall,
    color: 'rgba(255,255,255,0.85)',
    marginLeft: spacing[1],
  },

  tabScrollView: {
    marginTop: spacing[4],
    flexGrow: 0,
  },
  tabScrollContent: {
    paddingHorizontal: spacing[4],
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: borderRadius.xl,
    marginRight: spacing[2],
  },
  tabPillText: {
    ...typography.textStyles.bodySmall,
    fontFamily: typography.fontFamily.semiBold,
    marginLeft: spacing[1],
  },

  content: {
    flex: 1,
  },
  contentInner: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[8],
    flexGrow: 1,
  },
  itineraryList: {},

  emptyContainer: {
    flex: 1,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
  },

  placesContent: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[8],
  },
  columnWrapper: {
    justifyContent: 'space-between',
    gap: spacing[3],
  },

  addReelBottomContainer: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.08)',
  },
});
