import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Input, GoogleIconButton, AppleIconButton } from '../../components/common';
import { colors, spacing, typography, textStyles, shadows, semanticBorderRadius } from '@/constants';

const authVideo = require('../../assets/auth-video.mp4');

export default function LoginScreen() {
  const { signIn, signInWithGoogle, signInWithApple, actionLoading } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const player = useVideoPlayer(authVideo, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  const validateForm = (): boolean => {
    const newErrors: { email?: string; password?: string } = {};

    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Please enter a valid email';
    }

    if (!password) {
      newErrors.password = 'Password is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    if (!validateForm()) return;

    const { error } = await signIn(email, password);

    if (error) {
      Alert.alert('Login Failed', error.message);
    }
  };

  const handleGoogleLogin = async () => {
    const { error } = await signInWithGoogle();

    if (error) {
      Alert.alert('Google Login Failed', error.message);
    }
  };

  const handleAppleLogin = async () => {
    const { error } = await signInWithApple();

    if (error) {
      Alert.alert('Apple Login Failed', error.message);
    }
  };

  return (
    <View style={styles.container}>
      {/* Background video */}
      <VideoView
        player={player}
        style={StyleSheet.absoluteFillObject}
        nativeControls={false}
        contentFit="cover"
      />

      {/* Dark overlay */}
      <View style={styles.darkOverlay} />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.title}>Reelify</Text>
            <Text style={styles.subtitle}>
              Turn reels into AI-powered itineraries
            </Text>
          </View>

          <View style={styles.glassCard}>
            <View style={styles.form}>
              <Input
                label="Email"
                labelStyle={styles.inputLabel}
                value={email}
                onChangeText={setEmail}
                error={errors.email}
                placeholder="your@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                inputStyle={styles.inputField}
              />

              <Input
                label="Password"
                labelStyle={styles.inputLabel}
                value={password}
                onChangeText={setPassword}
                error={errors.password}
                placeholder="Enter your password"
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password"
                inputStyle={styles.inputField}
              />

              <TouchableOpacity
                style={styles.forgotPassword}
                onPress={() => router.push('/(auth)/forgot-password')}
              >
                <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
              </TouchableOpacity>

              <Button
                title="Sign In"
                variant="sunset"
                onPress={handleLogin}
                loading={actionLoading}
                fullWidth
                style={styles.submitButton}
              />

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.oauthRow}>
                <GoogleIconButton
                  onPress={handleGoogleLogin}
                  disabled={actionLoading}
                />
                <AppleIconButton
                  onPress={handleAppleLogin}
                  disabled={actionLoading}
                />
              </View>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Don't have an account? </Text>
            <Link href="/(auth)/signup" asChild>
              <TouchableOpacity>
                <Text style={styles.linkText}>Sign Up</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  darkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing[6],
    paddingTop: spacing[12] * 2,
    paddingBottom: spacing[8],
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing[12],
  },
  title: {
    ...textStyles.h1,
    color: '#FFFFFF',
    marginBottom: spacing[1],
  },
  subtitle: {
    ...textStyles.body,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
  },
  glassCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: semanticBorderRadius.card,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    padding: spacing[6],
    ...shadows.card,
  },
  form: {
  },
  inputLabel: {
    color: '#FFFFFF',
  },
  inputField: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    color: '#1a1a1a',
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginTop: spacing[1],
    marginBottom: spacing[2],
  },
  forgotPasswordText: {
    ...textStyles.bodySmall,
    color: '#FFFFFF',
  },
  submitButton: {
    marginTop: spacing[2],
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing[6],
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  dividerText: {
    marginHorizontal: spacing[4],
    color: '#FFFFFF',
    fontSize: typography.fontSize.sm,
  },
  oauthRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing[4],
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing[5],
  },
  footerText: {
    ...textStyles.body,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  linkText: {
    ...textStyles.body,
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
