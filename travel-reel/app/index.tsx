import { Redirect } from 'expo-router';
import { useAuth } from '../hooks/useAuth';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { colors } from '@/constants';

export default function Index() {
  const { user, initialized } = useAuth();

  // Only redirect authenticated users to tabs.
  // For unauthenticated users, show loading and let AuthGuard
  // handle routing to /onboarding or /(auth)/login.
  // This prevents a race condition where this Redirect fires before
  // AuthGuard's useEffect, skipping onboarding in production builds.
  if (!initialized || !user) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.light.primary} />
      </View>
    );
  }

  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.light.background,
  },
});
