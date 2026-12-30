import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, Alert, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Mail, BarChart3, User, Pencil, Check, X, ShieldCheck } from 'lucide-react-native';
import { colors, spacing, typography, borderRadius, textStyles } from '@/constants';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Card } from '../../components/common';

export default function ProfileScreen() {
  const { user, profile, signOut, updateDisplayName, deleteAccount, actionLoading, hasAIConsent, showAIConsentModal, revokeAIConsent } = useAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const getDisplayName = () =>
    profile?.display_name || user?.email?.split('@')[0] || 'Traveler';

  const handleEditPress = () => {
    setEditValue(profile?.display_name || '');
    setEditError(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditError(null);
  };

  const handleSave = async () => {
    const trimmed = editValue.trim();
    if (!trimmed) {
      setEditError('Name cannot be empty');
      return;
    }

    setSaving(true);
    setEditError(null);
    const { error } = await updateDisplayName(trimmed);
    setSaving(false);

    if (error) {
      setEditError(error.message);
    } else {
      setIsEditing(false);
    }
  };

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

  const handleAIConsentChange = (enabled: boolean) => {
    if (enabled) {
      showAIConsentModal();
      return;
    }

    Alert.alert(
      'Turn Off AI Data Sharing',
      'Reelify will stop sending your data to AI services. You won\'t be able to process reels or use Scout AI until you turn it back on. Your trips and places stay the same.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Turn Off',
          style: 'destructive',
          onPress: async () => {
            try {
              await revokeAIConsent();
            } catch (error) {
              Alert.alert('Error', 'Failed to turn off AI data sharing. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and all your data. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete My Account',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            try {
              await deleteAccount();
              // onAuthStateChange handles navigation to login automatically
            } catch (error) {
              setDeletingAccount(false);
              Alert.alert('Error', 'Failed to delete account. Please try again.');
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
              {getDisplayName().charAt(0).toUpperCase()}
            </Text>
          </LinearGradient>
        </View>

        <Card>
          <Card.Content>
            {isEditing ? (
              <View>
                <View style={styles.editRow}>
                  <View style={styles.infoLabelContainer}>
                    <User size={16} color={colors.light.mutedForeground} />
                    <Text style={styles.infoLabel}>Name</Text>
                  </View>
                  <View style={styles.editActions}>
                    <TextInput
                      testID="name-input"
                      style={styles.editInput}
                      value={editValue}
                      onChangeText={setEditValue}
                      autoFocus
                      editable={!saving}
                    />
                    <Pressable
                      testID="save-name-btn"
                      onPress={handleSave}
                      disabled={saving}
                      hitSlop={8}
                      style={styles.iconButton}
                    >
                      <Check size={18} color={colors.light.primary} />
                    </Pressable>
                    <Pressable
                      testID="cancel-edit-btn"
                      onPress={handleCancel}
                      disabled={saving}
                      hitSlop={8}
                      style={styles.iconButton}
                    >
                      <X size={18} color={colors.light.mutedForeground} />
                    </Pressable>
                  </View>
                </View>
                {editError && (
                  <Text testID="edit-error" style={styles.errorText}>{editError}</Text>
                )}
              </View>
            ) : (
              <View style={styles.infoRow}>
                <View style={styles.infoLabelContainer}>
                  <User size={16} color={colors.light.mutedForeground} />
                  <Text style={styles.infoLabel}>Name</Text>
                </View>
                <View style={styles.nameValueRow}>
                  <Text style={styles.infoValue}>{getDisplayName()}</Text>
                  <Pressable
                    testID="edit-name-btn"
                    onPress={handleEditPress}
                    hitSlop={8}
                    style={styles.iconButton}
                  >
                    <Pencil size={16} color={colors.light.mutedForeground} />
                  </Pressable>
                </View>
              </View>
            )}

            <View style={styles.divider} />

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
                <BarChart3 size={16} color={colors.light.mutedForeground} />
                <Text style={styles.infoLabel}>Reels this month</Text>
              </View>
              <Text style={styles.infoValue}>
                {profile?.reels_processed_this_month || 0} reels
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={styles.infoLabelContainer}>
                <ShieldCheck size={16} color={hasAIConsent ? colors.light.primary : colors.light.mutedForeground} />
                <Text style={styles.infoLabel}>AI Data Sharing</Text>
              </View>
              <Switch
                testID="ai-consent-switch"
                accessibilityLabel="AI Data Sharing"
                value={hasAIConsent}
                onValueChange={handleAIConsentChange}
                trackColor={{ true: colors.light.primary }}
              />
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
          <Pressable
            testID="delete-account-btn"
            onPress={handleDeleteAccount}
            disabled={deletingAccount || actionLoading}
            style={({ pressed }) => [
              styles.deleteButton,
              (deletingAccount || actionLoading) && styles.deleteButtonDisabled,
              pressed && styles.deleteButtonPressed,
            ]}
          >
            {deletingAccount ? (
              <Text style={styles.deleteButtonText}>Deleting...</Text>
            ) : (
              <Text style={styles.deleteButtonText}>Delete Account</Text>
            )}
          </Pressable>
        </View>
      </View>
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
  editRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing[1],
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
  nameValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  editActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    flex: 1,
    justifyContent: 'flex-end',
  },
  editInput: {
    ...textStyles.body,
    color: colors.light.foreground,
    borderWidth: 1,
    borderColor: colors.light.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    minWidth: 120,
    flex: 1,
    marginLeft: spacing[3],
  },
  iconButton: {
    padding: spacing[1],
  },
  errorText: {
    ...textStyles.caption,
    color: colors.light.destructive,
    marginTop: spacing[1],
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: colors.light.border,
  },
  actions: {
    marginTop: spacing[12],
    gap: spacing[4],
  },
  deleteButton: {
    alignItems: 'center',
    paddingVertical: spacing[3],
  },
  deleteButtonDisabled: {
    opacity: 0.5,
  },
  deleteButtonPressed: {
    opacity: 0.7,
  },
  deleteButtonText: {
    ...textStyles.label,
    color: colors.light.destructive,
  },
});
