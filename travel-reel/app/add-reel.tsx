import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Animated,
  useColorScheme,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ArrowLeft, Link2, Sparkles } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePostHog } from 'posthog-react-native';
import { colors, spacing, typography, borderRadius, gradients, textStyles } from '@/constants';
import { Button } from '../components/common/Button';
import { useAuth } from '../contexts/AuthContext';
import { useProcessReel } from '../hooks/useProcessReel';
import {
  isValidReelUrl,
  getUrlPlatform,
  getUrlValidationError,
} from '../utils/url-validation';

export default function AddReelScreen() {
  const { tripId, tripName, url: sharedUrl } = useLocalSearchParams<{
    tripId: string;
    tripName?: string;
    url?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { submitReel, isSubmitting, submitError } = useProcessReel();
  const posthog = usePostHog();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  const [url, setUrl] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Pre-fill URL from share intent
  useEffect(() => {
    if (sharedUrl && !url) {
      setUrl(sharedUrl);
    }
  }, [sharedUrl]);

  const platform = getUrlPlatform(url);

  // Float animation for Sparkles icon
  const floatAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -10,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [floatAnim]);

  const handlePasteFromClipboard = useCallback(async () => {
    const text = await Clipboard.getStringAsync();
    if (text) {
      setUrl(text.trim());
      setValidationError(null);
    }
  }, []);

  const handleProcess = useCallback(async () => {
    Keyboard.dismiss();

    const error = getUrlValidationError(url);
    if (error) {
      setValidationError(error);
      return;
    }

    if (!tripId || !user?.id) return;

    setValidationError(null);

    const jobId = await submitReel(url, tripId, user.id);
    if (jobId) {
      posthog?.capture('itinerary_created_manual', { trip_id: tripId });
      router.push({
        pathname: '/processing',
        params: { jobId, tripId, tripName },
      });
    }
  }, [url, tripId, user?.id, submitReel, router, tripName]);

  const displayError = validationError || submitError;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: c.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Custom Header */}
        <View style={[styles.header, { paddingTop: insets.top + spacing[2] }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.backCircle, { backgroundColor: c.muted }]}
            activeOpacity={0.7}
          >
            <ArrowLeft size={20} color={c.foreground} strokeWidth={2} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: c.foreground }]}>Add from Reel</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.content}>
          {/* Floating Sparkles Icon */}
          <Animated.View style={[styles.sparklesContainer, { transform: [{ translateY: floatAnim }] }]}>
            <LinearGradient
              colors={gradients.sunset.colors as [string, string, ...string[]]}
              start={gradients.sunset.start}
              end={gradients.sunset.end}
              style={styles.sparklesCircle}
            >
              <Sparkles size={56} color={colors.white} strokeWidth={1.5} />
            </LinearGradient>
          </Animated.View>

          {/* Heading */}
          <Text style={[styles.title, { color: c.foreground }]}>Paste your Reel URL</Text>
          <Text style={[styles.subtitle, { color: c.mutedForeground }]}>
            Share a TikTok or Instagram reel and we'll extract the locations for you.
          </Text>

          {/* URL Input */}
          <View style={[styles.inputContainer, { backgroundColor: c.card, borderColor: c.border }]}>
            <Link2 size={20} color={c.mutedForeground} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: c.foreground }]}
              value={url}
              onChangeText={(text) => {
                setUrl(text);
                setValidationError(null);
              }}
              placeholder="https://www.tiktok.com/..."
              placeholderTextColor={c.mutedForeground}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={handleProcess}
            />
            {platform && (
              <View style={[styles.platformBadgeInline, { backgroundColor: c.primary }]}>
                <Text style={styles.platformBadgeText}>
                  {platform === 'tiktok' ? 'TikTok' : 'IG'}
                </Text>
              </View>
            )}
          </View>

          {/* Paste button */}
          <TouchableOpacity
            style={styles.pasteButton}
            onPress={handlePasteFromClipboard}
          >
            <Text style={[styles.pasteText, { color: c.primary }]}>Paste from clipboard</Text>
          </TouchableOpacity>

          {/* Platform badges */}
          <View style={styles.platformBadges}>
            <View style={styles.badgeIG}>
              <Text style={styles.badgeText}>Instagram</Text>
            </View>
            <View style={styles.badgeTikTok}>
              <Text style={styles.badgeText}>TikTok</Text>
            </View>
          </View>

          {/* Error */}
          {displayError && (
            <View style={[styles.errorContainer, { backgroundColor: c.destructive + '15' }]}>
              <Text style={[styles.errorText, { color: c.destructive }]}>{displayError}</Text>
            </View>
          )}
        </View>

        {/* Bottom Button */}
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing[4] }]}>
          <Button
            title="Process Reel"
            variant="sunset"
            onPress={handleProcess}
            loading={isSubmitting}
            disabled={!url.trim() || !isValidReelUrl(url)}
            fullWidth
            size="lg"
          />
        </View>
      </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </>
  );
}

const SPARKLES_SIZE = 128;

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
  content: {
    flex: 1,
    paddingHorizontal: spacing[6],
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Sparkles
  sparklesContainer: {
    marginBottom: spacing[6],
  },
  sparklesCircle: {
    width: SPARKLES_SIZE,
    height: SPARKLES_SIZE,
    borderRadius: SPARKLES_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Text
  title: {
    ...textStyles.h1,
    textAlign: 'center',
    marginBottom: spacing[1],
  },
  subtitle: {
    ...textStyles.body,
    textAlign: 'center',
    marginBottom: spacing[8],
  },

  // Input
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing[4],
    width: '100%',
    marginBottom: spacing[2],
  },
  inputIcon: {
    marginRight: spacing[2],
  },
  input: {
    flex: 1,
    paddingVertical: spacing[5],
    fontSize: typography.fontSize.base,
  },
  platformBadgeInline: {
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    marginLeft: spacing[2],
  },
  platformBadgeText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontFamily: typography.fontFamily.semiBold,
  },

  // Paste
  pasteButton: {
    alignSelf: 'center',
    marginBottom: spacing[4],
  },
  pasteText: {
    ...textStyles.bodySmall,
    fontFamily: typography.fontFamily.semiBold,
  },

  // Platform badges
  platformBadges: {
    flexDirection: 'row',
    gap: spacing[2],
    marginBottom: spacing[6],
  },
  badgeIG: {
    backgroundColor: '#C13584',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  badgeTikTok: {
    backgroundColor: '#000000',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  badgeText: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.semiBold,
  },

  // Error
  errorContainer: {
    borderRadius: borderRadius.md,
    padding: spacing[4],
    marginBottom: spacing[4],
    width: '100%',
  },
  errorText: {
    ...textStyles.bodySmall,
    textAlign: 'center',
  },

  // Bottom
  bottomBar: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[2],
  },
});
