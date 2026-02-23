import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  useColorScheme,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ShieldCheck, ExternalLink } from 'lucide-react-native';
import {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
  gradientSunset,
} from '@/constants';

interface AIConsentModalProps {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
  loading?: boolean;
}

const PRIVACY_URL = 'https://reelify-waitlist.vercel.app/privacy';

export function AIConsentModal({
  visible,
  onAccept,
  onDecline,
  loading = false,
}: AIConsentModalProps) {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.overlay} onPress={loading ? undefined : onDecline}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: c.card,
              borderRadius: borderRadius['2xl'],
              ...shadows.lg,
            },
          ]}
          onPress={() => {}}
        >
          {/* Gradient Header */}
          <LinearGradient
            colors={gradientSunset.colors as [string, string, ...string[]]}
            start={gradientSunset.start}
            end={gradientSunset.end}
            style={styles.gradientHeader}
          >
            <ShieldCheck size={28} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.headerTitle}>AI Data Sharing</Text>
            <Text style={styles.headerSubtitle}>
              Your permission is required
            </Text>
          </LinearGradient>

          {/* Body */}
          <View style={styles.body}>
            <Text style={[styles.bodyText, { color: c.foreground }]}>
              Reelify sends reel audio, transcripts, and chat messages to third-party AI services to extract locations and power Scout AI.
            </Text>

            <Text style={[styles.bodyTextSecondary, { color: c.mutedForeground }]}>
              Your personal info (email, name) is never shared.
            </Text>

            <TouchableOpacity
              style={styles.privacyLink}
              onPress={() => Linking.openURL(PRIVACY_URL)}
              activeOpacity={0.7}
            >
              <Text style={[styles.privacyLinkText, { color: c.primary }]}>
                Learn more in our Privacy Policy
              </Text>
              <ExternalLink size={14} color={c.primary} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {/* Buttons */}
          <View style={styles.buttonsRow}>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: c.muted }, loading && { opacity: 0.5 }]}
              onPress={onDecline}
              activeOpacity={0.7}
              disabled={loading}
            >
              <Text
                style={[
                  styles.buttonText,
                  { color: c.mutedForeground },
                ]}
              >
                Not Now
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onAccept}
              activeOpacity={0.8}
              style={{ flex: 1 }}
              disabled={loading}
            >
              <LinearGradient
                colors={gradientSunset.colors as [string, string, ...string[]]}
                start={gradientSunset.start}
                end={gradientSunset.end}
                style={[styles.button, styles.acceptButton]}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>
                    I Agree
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '88%',
    maxWidth: 420,
    overflow: 'hidden',
  },
  gradientHeader: {
    alignItems: 'center',
    paddingVertical: spacing[5],
    paddingHorizontal: spacing[6],
    gap: spacing[1],
  },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily.bold,
    fontSize: 20,
    marginTop: spacing[2],
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontFamily: typography.fontFamily.regular,
    fontSize: 14,
  },
  body: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[5],
    gap: spacing[3],
  },
  bodyText: {
    fontFamily: typography.fontFamily.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  bodyTextSecondary: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  privacyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  privacyLinkText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 13,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[5],
  },
  button: {
    flex: 1,
    paddingVertical: spacing[3],
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptButton: {},
  buttonText: {
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 14,
  },
});
