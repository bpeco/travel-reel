import { useEffect, useCallback, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { ShareIntentProvider, useShareIntent } from 'expo-share-intent';
import { isValidReelUrl } from '../utils/url-validation';
import { TripPickerModal } from '../components/features/TripPickerModal';
import { AnimatedSplash } from '../components/features/AnimatedSplash';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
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

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, initialized, isPasswordRecovery } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!initialized) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (isPasswordRecovery) {
      router.replace('/(auth)/reset-password');
      return;
    }

    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [user, initialized, segments, isPasswordRecovery]);

  // Share intent handling
  const { shareIntent, resetShareIntent } = useShareIntent();
  const [showTripPicker, setShowTripPicker] = useState(false);
  const [pendingShareUrl, setPendingShareUrl] = useState<string | null>(null);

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
      router.push({
        pathname: '/processing',
        params: { tripId, tripName, url: pendingShareUrl },
      });
      setPendingShareUrl(null);
      resetShareIntent();
    }
  }, [pendingShareUrl, router, resetShareIntent]);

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

  if (!initialized) {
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

  return (
    <GestureHandlerRootView style={styles.root} onLayout={onLayoutRootView}>
      <StatusBar style={showAnimatedSplash ? 'light' : 'dark'} />
      <ShareIntentProvider>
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
                name="locations"
                options={{
                  headerShown: true,
                  headerStyle: { backgroundColor: colors.light.background },
                  headerTintColor: colors.light.primary,
                  headerShadowVisible: false,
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
