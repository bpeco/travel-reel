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
import { usePendingItinerary, PendingStop } from '../contexts/PendingItineraryContext';
import { optimizeRoute, haversineDistance, RoutableLocation } from '../utils/routing';
import { useAuth } from '../hooks/useAuth';

type SubmitPhase = 'idle' | 'submitting' | 'submitted' | 'failed';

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
  const { fetchLocations, confirmAll } = useLocations();
  const { setPending } = usePendingItinerary();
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
    if (percent < 25) return 'downloading';
    if (percent < 50) return 'transcribing';
    if (percent < 70) return 'generating';
    return 'geocoding';
  };

  // Auto-navigate to itinerary when processing completes
  useEffect(() => {
    if (status !== 'completed' || autoNavigateRef.current || !jobStatus?.result) return;
    autoNavigateRef.current = true;

    const reelId = jobStatus.result.reelId;
    setIsCreatingItinerary(true);

    (async () => {
      try {
        await fetchLocations(reelId);
        const result = await confirmAll(reelId, tripId);

        if (result.error || !result.confirmedLocations || result.confirmedLocations.length === 0) {
          Alert.alert('Error', result.error || 'No confirmed locations found');
          autoNavigateRef.current = false;
          setIsCreatingItinerary(false);
          return;
        }

        // Build optimized pending stops locally
        const routable: (RoutableLocation & { loc: LocationExtractionWithLocation })[] = result.confirmedLocations
          .filter((l) => l.resolvedLocation)
          .map((l) => ({
            id: l.resolvedLocation!.locationId,
            lat: l.resolvedLocation!.lat,
            lng: l.resolvedLocation!.lng,
            loc: l,
          }));

        const optimized = optimizeRoute(routable);

        const pendingStops: PendingStop[] = optimized.map((r, i) => {
          const distanceToNext =
            i < optimized.length - 1
              ? Math.round(haversineDistance(r, optimized[i + 1]) * 100) / 100
              : null;

          return {
            tempId: `pending-${r.loc.id}-${i}`,
            orderIndex: i,
            distanceToNextKm: distanceToNext,
            userNotes: null,
            locationId: r.loc.resolvedLocation!.locationId,
            location: {
              id: r.loc.resolvedLocation!.locationId,
              name: r.loc.resolvedLocation!.name,
              lat: r.loc.resolvedLocation!.lat,
              lng: r.loc.resolvedLocation!.lng,
              placeId: r.loc.resolvedLocation!.placeId,
              category: r.loc.resolvedLocation!.category,
              city: r.loc.resolvedLocation!.city ?? null,
              country: r.loc.resolvedLocation!.country ?? null,
            },
          };
        });

        setPending({
          tripId,
          reelId,
          itineraryName: `${tripName || 'Trip'} Itinerary`,
          plannedDate: null,
          stops: pendingStops,
        });

        router.replace({
          pathname: '/itinerary/[id]',
          params: { id: 'new', tripId },
        });
      } catch {
        Alert.alert('Error', 'Something went wrong creating the itinerary');
        autoNavigateRef.current = false;
        setIsCreatingItinerary(false);
      }
    })();
  }, [status, jobStatus?.result, tripId, tripName, fetchLocations, confirmAll, setPending, router]);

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
