import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme, Alert } from 'react-native';
import { XCircle, ArrowLeft } from 'lucide-react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography, borderRadius, textStyles } from '@/constants';
import { Button } from '../components/common/Button';
import { ProcessingAnimation, ProcessingStage } from '../components/features';
import { useProcessReel } from '../hooks/useProcessReel';
import { useLocations, LocationExtractionWithLocation } from '../hooks/useLocations';
import { usePendingItinerary, PendingStop, PendingDay } from '../contexts/PendingItineraryContext';
import { optimizeRoute, haversineDistance, RoutableLocation } from '../utils/routing';
import { useAuth } from '../hooks/useAuth';
import { usePostHog } from 'posthog-react-native';
import { ReelType, JobResult, DayGroup, ExtractedDestination, ExtractedPlace } from '../types/api.types';
import { setPendingPlaces } from '../utils/pending-places';

type SubmitPhase = 'idle' | 'submitting' | 'submitted' | 'failed';

/**
 * Build optimized PendingStop[] from confirmed locations.
 */
function buildPendingStops(
  locations: LocationExtractionWithLocation[],
  options?: { suggestedDays?: Record<string, number>; highlights?: Record<string, string[]> }
): PendingStop[] {
  const routable: (RoutableLocation & { loc: LocationExtractionWithLocation })[] = locations
    .filter((l) => l.resolvedLocation)
    .map((l) => ({
      id: l.resolvedLocation!.locationId,
      lat: l.resolvedLocation!.lat,
      lng: l.resolvedLocation!.lng,
      loc: l,
    }));

  const optimized = optimizeRoute(routable);

  return optimized.map((r, i) => {
    const distanceToNext =
      i < optimized.length - 1
        ? Math.round(haversineDistance(r, optimized[i + 1]) * 100) / 100
        : null;

    const locId = r.loc.resolvedLocation!.locationId;

    return {
      tempId: `pending-${r.loc.id}-${i}`,
      orderIndex: i,
      distanceToNextKm: distanceToNext,
      userNotes: null,
      locationId: locId,
      location: {
        id: locId,
        name: r.loc.resolvedLocation!.name,
        lat: r.loc.resolvedLocation!.lat,
        lng: r.loc.resolvedLocation!.lng,
        placeId: r.loc.resolvedLocation!.placeId,
        category: r.loc.resolvedLocation!.category,
        city: r.loc.resolvedLocation!.city ?? null,
        country: r.loc.resolvedLocation!.country ?? null,
      },
      suggestedDays: r.loc.suggestedDays ?? options?.suggestedDays?.[locId],
      highlights: r.loc.highlights ?? options?.highlights?.[locId],
    };
  });
}

export default function ProcessingScreen() {
  const { jobId, tripId, tripName, url } = useLocalSearchParams<{
    jobId: string;
    tripId: string;
    tripName?: string;
    url?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { jobStatus, submitReel, submitError, startPolling, stopPolling } = useProcessReel();
  const { fetchLocations } = useLocations();
  const { setPendingReel } = usePendingItinerary();
  const posthog = usePostHog();
  const [isCreatingItinerary, setIsCreatingItinerary] = useState(false);
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>('idle');
  const [activeJobId, setActiveJobId] = useState<string | null>(jobId ?? null);
  const autoNavigateRef = useRef(false);
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  // When url is provided (share flow), submit the reel to get a jobId
  useEffect(() => {
    if (!url || jobId || submitPhase !== 'idle' || !user) return;
    setSubmitPhase('submitting');

    (async () => {
      const newJobId = await submitReel(url, tripId, user.id);
      if (newJobId) {
        setActiveJobId(newJobId);
        setSubmitPhase('submitted');
        posthog?.capture('itinerary_created_share', { trip_id: tripId });
      } else {
        setSubmitPhase('failed');
      }
    })();
  }, [url, jobId, submitPhase, user, tripId, submitReel]);

  // Start polling once we have an activeJobId
  useEffect(() => {
    if (activeJobId && submitPhase !== 'submitting') {
      startPolling(activeJobId);
    }
    return () => stopPolling();
  }, [activeJobId, submitPhase, startPolling, stopPolling]);

  const percent = jobStatus?.progress?.percent ?? 0;
  const status = jobStatus?.status ?? 'processing';

  const getProcessingStage = (percent: number): ProcessingStage => {
    if (submitPhase === 'submitting') return 'submitting';
    if (jobStatus?.progress?.isReusing) return 'reusing';
    const step = jobStatus?.progress?.step || '';
    if (step.includes('Reading visual') || step.includes('visual')) return 'reading_visual';
    if (step.includes('Analyzing post') || step.includes('description')) return 'analyzing';
    if (percent < 25) return 'downloading';
    if (percent < 50) return 'transcribing';
    if (percent < 70) return 'generating';
    return 'geocoding';
  };

  // Auto-navigate to itinerary when processing completes
  useEffect(() => {
    if (status !== 'completed' || autoNavigateRef.current || !jobStatus?.result) return;
    autoNavigateRef.current = true;

    const result = jobStatus.result as JobResult;
    const reelId = result.reelId;
    const reelType: ReelType = result.reelType || 'single-day';
    setIsCreatingItinerary(true);

    (async () => {
      try {
        // Recommendations flow: navigate to save-places screen
        if (reelType === 'recommendations' && result.places) {
          setPendingPlaces(reelId, result.places);
          router.replace({
            pathname: '/save-places',
            params: { tripId, tripName: tripName || 'Trip' },
          });
          return;
        }

        const allLocations = await fetchLocations(reelId);
        const confirmedLocations = allLocations.filter(loc => loc.selected && loc.resolvedLocation);

        if (confirmedLocations.length === 0) {
          Alert.alert('Error', 'No confirmed locations found');
          autoNavigateRef.current = false;
          setIsCreatingItinerary(false);
          return;
        }

        if (reelType === 'multi-day' && result.dayGroups) {
          handleMultiDay(reelId, reelType, result.dayGroups, confirmedLocations);
        } else if (reelType === 'destination-guide' && result.destinations) {
          handleDestinationGuide(reelId, reelType, result.destinations, confirmedLocations);
        } else {
          handleSingleDay(reelId, confirmedLocations);
        }
      } catch {
        Alert.alert('Error', 'Something went wrong creating the itinerary');
        autoNavigateRef.current = false;
        setIsCreatingItinerary(false);
      }
    })();
  }, [status, jobStatus?.result, tripId, tripName, fetchLocations, setPendingReel, router]);

  /**
   * Single-day: wrap stops in days: [{ dayNumber: 1, stops }]
   */
  function handleSingleDay(
    reelId: string,
    confirmedLocations: LocationExtractionWithLocation[]
  ) {
    const pendingStops = buildPendingStops(confirmedLocations);

    setPendingReel({
      reelType: 'single-day',
      tripId,
      reelId,
      tripName: tripName || 'Trip',
      itineraryName: `${tripName || 'Trip'} Itinerary`,
      days: [{
        dayNumber: 1,
        name: null,
        plannedDate: null,
        stops: pendingStops,
      }],
    });

    router.replace({
      pathname: '/itinerary/[id]',
      params: { id: 'new', tripId },
    });
  }

  /**
   * Multi-day: group by day, optimize per group, build days[]
   */
  function handleMultiDay(
    reelId: string,
    reelType: ReelType,
    dayGroups: DayGroup[],
    confirmedLocations: LocationExtractionWithLocation[]
  ) {
    // Build a map of location extraction by rawText for lookup
    const locByRawText = new Map<string, LocationExtractionWithLocation>();
    for (const loc of confirmedLocations) {
      locByRawText.set(loc.rawText, loc);
    }

    const days: PendingDay[] = dayGroups.map((group) => {
      // Match day group locations to confirmed extractions
      const dayLocations: LocationExtractionWithLocation[] = [];
      for (const loc of group.locations) {
        const matched = locByRawText.get(loc.rawText);
        if (matched) {
          dayLocations.push(matched);
        }
      }

      const pendingStops = buildPendingStops(dayLocations);

      return {
        dayNumber: group.dayNumber,
        name: `Day ${group.dayNumber}`,
        plannedDate: null,
        stops: pendingStops,
      };
    });

    setPendingReel({
      reelType,
      tripId,
      reelId,
      tripName: tripName || 'Trip',
      itineraryName: `${tripName || 'Trip'} Itinerary`,
      days,
    });

    router.replace({
      pathname: '/itinerary/[id]',
      params: { id: 'new', tripId },
    });
  }

  /**
   * Destination-guide: build stops with extra metadata, wrap in 1 day
   */
  function handleDestinationGuide(
    reelId: string,
    reelType: ReelType,
    destinations: ExtractedDestination[],
    confirmedLocations: LocationExtractionWithLocation[]
  ) {
    // Build suggestedDays and highlights maps from destinations
    const suggestedDaysMap: Record<string, number> = {};
    const highlightsMap: Record<string, string[]> = {};
    for (const dest of destinations) {
      if (dest.resolvedLocation) {
        // Match by placeId
        const matched = confirmedLocations.find(
          (l) => l.resolvedLocation?.placeId === dest.resolvedLocation?.placeId
        );
        if (matched?.resolvedLocation) {
          suggestedDaysMap[matched.resolvedLocation.locationId] = dest.suggestedDays;
          highlightsMap[matched.resolvedLocation.locationId] = dest.highlights;
        }
      }
    }

    const pendingStops = buildPendingStops(confirmedLocations, {
      suggestedDays: suggestedDaysMap,
      highlights: highlightsMap,
    });

    setPendingReel({
      reelType,
      tripId,
      reelId,
      tripName: tripName || 'Trip',
      itineraryName: `${tripName || 'Trip'} Guide`,
      days: [{
        dayNumber: 1,
        name: null,
        plannedDate: null,
        stops: pendingStops,
      }],
    });

    router.replace({
      pathname: '/itinerary/[id]',
      params: { id: 'new', tripId },
    });
  }

  const handleTryAgain = () => {
    if (url) {
      // Retry submission from scratch
      autoNavigateRef.current = false;
      setActiveJobId(null);
      setSubmitPhase('idle');
    } else {
      router.back();
    }
  };

  const handleBackToTrip = () => {
    router.replace({
      pathname: '/trip/[id]',
      params: { id: tripId },
    });
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <View style={[styles.container, { backgroundColor: c.background }]}>
        {/* Custom Header */}
        <View style={[styles.header, { paddingTop: insets.top + spacing[2] }]}>
          {(status === 'failed' || submitPhase === 'failed') ? (
            <TouchableOpacity
              onPress={handleBackToTrip}
              style={[styles.backCircle, { backgroundColor: c.muted }]}
              activeOpacity={0.7}
            >
              <ArrowLeft size={20} color={c.foreground} strokeWidth={2} />
            </TouchableOpacity>
          ) : (
            <View style={styles.headerSpacer} />
          )}
          <Text style={[styles.headerTitle, { color: c.foreground }]}>Processing</Text>
          <View style={styles.headerSpacer} />
        </View>

        {submitPhase !== 'failed' && (status === 'processing' || status === 'completed' || submitPhase === 'submitting') && (
          <View style={styles.processingContent}>
            <ProcessingAnimation
              stage={isCreatingItinerary ? 'geocoding' : getProcessingStage(percent)}
              message={isCreatingItinerary ? 'Creating your itinerary...' : jobStatus?.progress?.step}
              percent={isCreatingItinerary ? 100 : percent}
            />
          </View>
        )}

        {(status === 'failed' || submitPhase === 'failed') && (
          <View style={styles.resultContent}>
            <XCircle size={48} color={c.destructive} style={styles.errorIcon} />
            <Text style={[styles.title, { color: c.foreground }]}>Processing failed</Text>
            <View style={[styles.errorContainer, { backgroundColor: c.destructive + '15' }]}>
              <Text style={[styles.errorText, { color: c.destructive }]}>
                {submitError || jobStatus?.error || 'An unknown error occurred'}
              </Text>
            </View>
            <View style={styles.buttonGroup}>
              <Button
                title="Try Again"
                variant="sunset"
                onPress={handleTryAgain}
                fullWidth
                size="lg"
              />
              <Button
                title="Back to Trip"
                variant="ghost"
                onPress={handleBackToTrip}
                fullWidth
                size="lg"
              />
            </View>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[3],
  },
  backCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    ...typography.textStyles.h4,
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  processingContent: {
    flex: 1,
  },
  resultContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[6],
  },
  title: {
    ...textStyles.h2,
    textAlign: 'center',
    marginBottom: spacing[1],
  },
  errorIcon: {
    marginBottom: spacing[4],
  },
  errorContainer: {
    borderRadius: borderRadius.md,
    padding: spacing[4],
    marginBottom: spacing[6],
    width: '100%',
  },
  errorText: {
    ...textStyles.bodySmall,
    textAlign: 'center',
  },
  buttonGroup: {
    width: '100%',
    gap: spacing[2],
  },
});
