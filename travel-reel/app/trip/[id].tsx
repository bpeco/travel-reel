import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  ScrollView,
  useColorScheme,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MoreHorizontal, MapPin, Calendar, Plus } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../services/supabase';
import { api } from '../../services/api';
import { Trip } from '../../types/database.types';
import { ItinerarySummary, ItinerarySummaryWithStops } from '../../types/api.types';
import { EmptyState } from '../../components/features';
import { TripMapView } from '../../components/features/TripMapView';
import { ItineraryCard } from '../../components/features/ItineraryCard';
import { DatePickerModal } from '../../components/features/DatePickerModal';
import { EditTripModal } from '../../components/features/EditTripModal';
import { Button } from '../../components/common/Button';
import { TripUpdate } from '../../types/database.types';
import { useAuth } from '../../hooks/useAuth';
import { colors, gradients, shadows, spacing, borderRadius, typography } from '@/constants';

type TabKey = 'itineraries' | 'map';

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const isDark = systemColorScheme === 'dark';

  const { user } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [itineraries, setItineraries] = useState<ItinerarySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('itineraries');
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [editingItinerary, setEditingItinerary] = useState<ItinerarySummary | null>(null);
  const [editTripModalVisible, setEditTripModalVisible] = useState(false);
  const [itinerariesWithStops, setItinerariesWithStops] = useState<ItinerarySummaryWithStops[]>([]);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    async function fetchData() {
      if (!id) {
        setError('Trip ID is required');
        setLoading(false);
        return;
      }

      try {
        // Fetch trip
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

        // Fetch itineraries
        if (user) {
          const itinResponse = await api.getItinerariesForTrip(id, user.id);
          if (itinResponse.data) {
            setItineraries(itinResponse.data.itineraries);
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load trip');
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [id, user]);

  // Lazy-load stops when map tab is tapped
  const handleMapTabPress = useCallback(async () => {
    setActiveTab('map');
    if (!mapLoaded && id && user) {
      setMapLoading(true);
      try {
        const response = await api.getItinerariesWithStops(id, user.id);
        if (response.data) {
          setItinerariesWithStops(response.data.itineraries);
        }
        setMapLoaded(true);
      } catch {
        // Fail silently — empty map will show
      } finally {
        setMapLoading(false);
      }
    }
  }, [id, user, mapLoaded]);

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
    // Optimistic update
    setTrip((prev) => (prev ? { ...prev, ...updates } : prev));
    await supabase.from('trips').update(updates).eq('id', id);
  }, [id]);

  const handleOpenItinerary = (itineraryId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/itinerary/[id]',
      params: { id: itineraryId },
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

    // Optimistic update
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

    // API call — only name now (dates are per-day)
    if (result.name !== undefined) {
      await api.updateItinerary(editingItinerary.id, user.id, { name: result.name });
    }
  }, [editingItinerary, user]);

  const handleDateSkip = useCallback(() => {
    setDatePickerVisible(false);
    setEditingItinerary(null);
  }, []);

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

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      {/* Hero Header */}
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

        {/* Gradient Overlay */}
        <LinearGradient
          colors={gradients.overlayBottom.colors as [string, string, string]}
          start={gradients.overlayBottom.start}
          end={gradients.overlayBottom.end}
          locations={gradients.overlayBottom.locations as [number, number, number]}
          style={styles.heroOverlay}
        />

        {/* Top Buttons */}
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

        {/* Trip Info at bottom of hero */}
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

      {/* Tab Toggle */}
      <View style={[styles.tabContainer, { backgroundColor: c.muted }]}>
        <TouchableOpacity
          style={[
            styles.tab,
            activeTab === 'itineraries' && [
              styles.tabActive,
              { backgroundColor: isDark ? c.card : colors.white },
              isDark ? shadows.cardDark : shadows.card,
            ],
          ]}
          onPress={() => setActiveTab('itineraries')}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'itineraries' ? c.foreground : c.mutedForeground },
            ]}
          >
            Itineraries ({itineraryCount})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tab,
            activeTab === 'map' && [
              styles.tabActive,
              { backgroundColor: isDark ? c.card : colors.white },
              isDark ? shadows.cardDark : shadows.card,
            ],
          ]}
          onPress={handleMapTabPress}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'map' ? c.foreground : c.mutedForeground },
            ]}
          >
            Map
          </Text>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {activeTab === 'itineraries' ? (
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
      ) : (
        /* Map tab — rendered outside ScrollView for proper gesture handling */
        <View style={styles.mapContainer}>
          {mapLoading ? (
            <View style={styles.mapLoadingContainer}>
              <ActivityIndicator size="large" color={c.primary} />
            </View>
          ) : (
            <TripMapView
              itineraries={itinerariesWithStops}
              onItineraryPress={handleOpenItinerary}
            />
          )}
        </View>
      )}

      {/* Add from Reel button at bottom when itineraries tab */}
      {activeTab === 'itineraries' && itineraryCount > 0 && (
        <View style={styles.addReelBottomContainer}>
          <Button
            variant="outline"
            size="lg"
            fullWidth
            onPress={handleAddReel}
          >
            Add from Reel
          </Button>
        </View>
      )}

      {/* Date Picker Modal */}
      <DatePickerModal
        visible={datePickerVisible}
        currentDate={
          editingItinerary?.plannedDate
            ? new Date(editingItinerary.plannedDate + 'T00:00:00')
            : null
        }
        onConfirm={handleEditConfirm}
        onSkip={handleDateSkip}
        mode="edit-itinerary"
        currentName={editingItinerary?.name}
        minimumDate={trip?.start_date ? new Date(trip.start_date + 'T00:00:00') : undefined}
      />

      {/* Edit Trip Modal */}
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

  // Hero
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

  // Tabs
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: spacing[4],
    marginTop: spacing[4],
    borderRadius: borderRadius['2xl'],
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing[2],
    alignItems: 'center',
    borderRadius: borderRadius.xl,
  },
  tabActive: {
    // backgroundColor and shadow applied inline
  },
  tabText: {
    ...typography.textStyles.bodySmall,
    fontFamily: typography.fontFamily.semiBold,
  },

  // Content
  content: {
    flex: 1,
  },
  contentInner: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[8],
    flexGrow: 1,
  },

  // Map container (outside ScrollView)
  mapContainer: {
    flex: 1,
  },
  mapLoadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Itinerary list
  itineraryList: {},

  // Add from Reel bottom button
  addReelBottomContainer: {
    position: 'absolute',
    bottom: spacing[6],
    left: spacing[4],
    right: spacing[4],
  },
});
