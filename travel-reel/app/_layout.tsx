import { useEffect, useCallback, useState, useRef } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, StyleSheet, Alert, AppState } from 'react-native';
import { PostHogProvider, usePostHog } from 'posthog-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ShareIntentProvider, useShareIntent } from 'expo-share-intent';
import { isValidReelUrl } from '../utils/url-validation';
import { TripPickerModal } from '../components/features/TripPickerModal';
import { AIConsentModal } from '../components/features/AIConsentModal';
import { AnimatedSplash } from '../components/features/AnimatedSplash';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  PlusJakartaSans_800ExtraBold_Italic,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { PendingItineraryProvider } from '../contexts/PendingItineraryContext';
import { colors } from '../constants/colors';

if (__DEV__) {
  const originalDebug = console.debug;
  console.debug = (...args: any[]) => {
    if (args[0] instanceof SyntaxError) return;
    originalDebug(...args);
  };
}

SplashScreen.preventAutoHideAsync();

const ONBOARDING_KEY = '@reelify_has_seen_onboarding';

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, initialized, isPasswordRecovery, hasAIConsent, aiConsentModalVisible, showAIConsentModal, hideAIConsentModal, grantAIConsent } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const [hasCheckedOnboarding, setHasCheckedOnboarding] = useState(false);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(true); // default true to avoid flash

  // Check onboarding state on mount
  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((value) => setHasSeenOnboarding(value === 'true'))
      .catch(() => setHasSeenOnboarding(false))
      .finally(() => setHasCheckedOnboarding(true));
  }, []);

  // Backfill: if user has session, mark onboarding as seen
  useEffect(() => {
    if (initialized && user && !hasSeenOnboarding) {
      AsyncStorage.setItem(ONBOARDING_KEY, 'true');
      setHasSeenOnboarding(true);
    }
  }, [initialized, user, hasSeenOnboarding]);

  useEffect(() => {
    if (!initialized || !hasCheckedOnboarding) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';

    if (isPasswordRecovery) {
      router.replace('/(auth)/reset-password');
      return;
    }

    if (!user && !hasSeenOnboarding && !inOnboarding && !inAuthGroup) {
      router.replace('/onboarding');
    } else if (!user && hasSeenOnboarding && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && (inAuthGroup || inOnboarding)) {
      router.replace('/(tabs)');
    }
  }, [user, initialized, segments, isPasswordRecovery, hasCheckedOnboarding, hasSeenOnboarding]);

  // PostHog: track app_opened on mount + foreground
  const posthog = usePostHog();
  const appState = useRef(AppState.currentState);
  useEffect(() => {
    posthog?.capture('app_opened');
    const sub = AppState.addEventListener('change', (next) => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        posthog?.capture('app_opened');
      }
      appState.current = next;
    });
    return () => sub.remove();
  }, [posthog]);

  // Share intent handling
  const { shareIntent, resetShareIntent } = useShareIntent();
  const [showTripPicker, setShowTripPicker] = useState(false);
  const [pendingShareUrl, setPendingShareUrl] = useState<string | null>(null);
  const [consentLoading, setConsentLoading] = useState(false);
  const pendingShareNav = useRef<{ tripId: string; tripName: string } | null>(null);

  useEffect(() => {
    if (!initialized || !user) return;
    if (!shareIntent?.text) return;

    const url = shareIntent.text.trim();
    if (isValidReelUrl(url)) {
      setPendingShareUrl(url);
      setShowTripPicker(true);
    } else {
      Alert.alert('Invalid URL', "This URL isn't from TikTok or Instagram");
      resetShareIntent();
    }
  }, [shareIntent, initialized, user]);

  const handleTripSelect = useCallback((tripId: string, tripName: string) => {
    setShowTripPicker(false);
    if (pendingShareUrl) {
      if (!hasAIConsent) {
        pendingShareNav.current = { tripId, tripName };
        showAIConsentModal();
        return;
      }
      router.push({
        pathname: '/processing',
        params: { tripId, tripName, url: pendingShareUrl },
      });
      setPendingShareUrl(null);
      resetShareIntent();
    }
  }, [pendingShareUrl, router, resetShareIntent, hasAIConsent, showAIConsentModal]);

  // Resume share navigation after consent is granted
  useEffect(() => {
    if (hasAIConsent && pendingShareNav.current && pendingShareUrl) {
      const { tripId, tripName } = pendingShareNav.current;
      pendingShareNav.current = null;
      router.push({
        pathname: '/processing',
        params: { tripId, tripName, url: pendingShareUrl },
      });
      setPendingShareUrl(null);
      resetShareIntent();
    }
  }, [hasAIConsent]);

  const handleConsentAccept = useCallback(async () => {
    setConsentLoading(true);
    try {
      await grantAIConsent();
    } catch {
      // Error logged in grantAIConsent
    } finally {
      setConsentLoading(false);
    }
  }, [grantAIConsent]);

  const handleTripPickerClose = useCallback(() => {
    setShowTripPicker(false);
    setPendingShareUrl(null);
    resetShareIntent();
  }, [resetShareIntent]);

  const handleCreateNewTrip = useCallback(() => {
    setShowTripPicker(false);
    // Navigate to new-trip, the share URL will be lost (user can re-share)
    router.push('/new-trip');
    resetShareIntent();
  }, [router, resetShareIntent]);

  if (!initialized || !hasCheckedOnboarding) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.light.primary} />
      </View>
    );
  }

  return (
    <>
      {children}
      <TripPickerModal
        visible={showTripPicker}
        onSelect={handleTripSelect}
        onClose={handleTripPickerClose}
        onCreateNew={handleCreateNewTrip}
        reelUrl={pendingShareUrl ?? undefined}
      />
      <AIConsentModal
        visible={aiConsentModalVisible}
        onAccept={handleConsentAccept}
        onDecline={hideAIConsentModal}
        loading={consentLoading}
      />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    PlusJakartaSans_800ExtraBold_Italic,
  });

  const [showAnimatedSplash, setShowAnimatedSplash] = useState(true);
  const handleSplashComplete = useCallback(() => setShowAnimatedSplash(false), []);

  const onLayoutRootView = useCallback(async () => {
    if (fontsLoaded || fontError) {
      await SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  const posthogApiKey = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
  const posthogHost = process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

  const renderProviders = (children: React.ReactNode) => {
    if (posthogApiKey) {
      return (
        <PostHogProvider
          apiKey={posthogApiKey}
          options={{
            host: posthogHost,
            enableSessionReplay: false,
            // Flags are unused, and their request resends the email that 1.2.0 stored on the device
            preloadFeatureFlags: false,
          }}
          autocapture={false}
        >
          {children}
        </PostHogProvider>
      );
    }
    return <>{children}</>;
  };

  return (
    <GestureHandlerRootView style={styles.root} onLayout={onLayoutRootView}>
      <StatusBar style={showAnimatedSplash ? 'light' : 'dark'} />
      <ShareIntentProvider>
        {renderProviders(
        <AuthProvider>
          <PendingItineraryProvider>
          <AuthGuard>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.light.background },
              }}
            >
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="onboarding"
                options={{
                  headerShown: false,
                  gestureEnabled: false,
                  animation: 'fade',
                }}
              />
              <Stack.Screen
                name="trip/[id]"
                options={{
                  headerShown: false,
                }}
              />
              <Stack.Screen
                name="new-trip"
                options={{
                  headerShown: false,
                  presentation: 'modal',
                }}
              />
              <Stack.Screen
                name="add-reel"
                options={{
                  headerShown: true,
                  headerStyle: { backgroundColor: colors.light.background },
                  headerTintColor: colors.light.primary,
                  headerShadowVisible: false,
                }}
              />
              <Stack.Screen
                name="processing"
                options={{
                  headerShown: true,
                  headerStyle: { backgroundColor: colors.light.background },
                  headerTintColor: colors.light.primary,
                  headerShadowVisible: false,
                  gestureEnabled: false,
                  headerBackVisible: false,
                }}
              />
              <Stack.Screen
                name="itinerary/[id]"
                options={{
                  headerShown: true,
                  headerStyle: { backgroundColor: colors.light.background },
                  headerTintColor: colors.light.primary,
                  headerShadowVisible: false,
                }}
              />
            </Stack>
          </AuthGuard>
          </PendingItineraryProvider>
        </AuthProvider>
        )}
      </ShareIntentProvider>
      {showAnimatedSplash && <AnimatedSplash onAnimationComplete={handleSplashComplete} />}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.light.background,
  },
});
