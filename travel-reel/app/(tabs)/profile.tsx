import React from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Mail, Crown, BarChart3 } from 'lucide-react-native';
import { colors, spacing, typography, borderRadius, textStyles } from '@/constants';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Card } from '../../components/common';
import { BottomNav } from '../../components/navigation/BottomNav';

export default function ProfileScreen() {
  const { user, profile, signOut, actionLoading } = useAuth();

  const handleLogout = async () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            const { error } = await signOut();
            if (error) {
              Alert.alert('Error', error.message);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.content}>
        <View style={styles.avatarContainer}>
          <LinearGradient
            colors={['#FF6B6B', '#FFA726', '#FFD93D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.avatar}
          >
            <Text style={styles.avatarText}>
              {user?.email?.charAt(0).toUpperCase() || '?'}
            </Text>
          </LinearGradient>
        </View>

        <Card>
          <Card.Content>
            <View style={styles.infoRow}>
              <View style={styles.infoLabelContainer}>
                <Mail size={16} color={colors.light.mutedForeground} />
                <Text style={styles.infoLabel}>Email</Text>
              </View>
              <Text style={styles.infoValue}>{user?.email || 'Unknown'}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={styles.infoLabelContainer}>
                <Crown size={16} color={colors.light.mutedForeground} />
                <Text style={styles.infoLabel}>Subscription</Text>
              </View>
              <Text style={styles.infoValue}>
                {profile?.subscription_tier === 'premium' ? 'Premium' : 'Free'}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={styles.infoLabelContainer}>
                <BarChart3 size={16} color={colors.light.mutedForeground} />
                <Text style={styles.infoLabel}>Reels this month</Text>
              </View>
              <Text style={styles.infoValue}>
                {profile?.reels_processed_this_month || 0} / 10
              </Text>
            </View>
          </Card.Content>
        </Card>

        <View style={styles.actions}>
          <Button
            title="Sign Out"
            variant="outline"
            onPress={handleLogout}
            loading={actionLoading}
            fullWidth
          />
        </View>
      </View>
      <BottomNav currentRoute="profile" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.light.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing[6],
    paddingTop: spacing[8],
    paddingBottom: 100, // Space for BottomNav
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: spacing[8],
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    ...textStyles.h1,
    color: colors.white,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing[2],
  },
  infoLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  infoLabel: {
    ...textStyles.label,
    color: colors.light.mutedForeground,
  },
  infoValue: {
    ...textStyles.body,
    color: colors.light.foreground,
  },
  divider: {
    height: 1,
    backgroundColor: colors.light.border,
  },
  actions: {
    marginTop: spacing[12],
  },
});
