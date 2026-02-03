import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { colors, spacing, typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { useTrips, TripCreateInput } from '../../hooks/useTrips';
import { TripCard, TripFormModal, FloatingActionButton } from '../../components/features';
import { Trip } from '../../types/database.types';

export default function HomeScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { trips, loading, error, fetchTrips, createTrip, updateTrip, deleteTrip } = useTrips();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchTrips();
    setRefreshing(false);
  }, [fetchTrips]);

  const handleCreatePress = () => {
    setEditingTrip(null);
    setModalVisible(true);
  };

  const handleTripPress = (trip: Trip) => {
    router.push(`/trip/${trip.id}`);
  };

  const handleTripLongPress = (trip: Trip) => {
    Alert.alert(
      trip.name,
      'What would you like to do?',
      [
        {
          text: 'Edit',
          onPress: () => {
            setEditingTrip(trip);
            setModalVisible(true);
          },
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => confirmDelete(trip),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  };

  const confirmDelete = (trip: Trip) => {
    Alert.alert(
      'Delete Trip',
      `Are you sure you want to delete "${trip.name}"? This action cannot be undone.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const { error: deleteError } = await deleteTrip(trip.id);
            if (deleteError) {
              Alert.alert('Error', deleteError);
            }
          },
        },
      ]
    );
  };

  const handleModalClose = () => {
    if (!submitting) {
      setModalVisible(false);
      setEditingTrip(null);
    }
  };

  const handleSubmit = async (data: TripCreateInput) => {
    setSubmitting(true);

    if (editingTrip) {
      const { error: updateError } = await updateTrip(editingTrip.id, data);
      if (updateError) {
        Alert.alert('Error', updateError);
      } else {
        setModalVisible(false);
        setEditingTrip(null);
      }
    } else {
      const { error: createError } = await createTrip(data);
      if (createError) {
        Alert.alert('Error', createError);
      } else {
        setModalVisible(false);
      }
    }

    setSubmitting(false);
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyIcon}>🗺️</Text>
      <Text style={styles.emptyTitle}>No trips yet</Text>
      <Text style={styles.emptySubtitle}>
        Create your first trip and start adding travel reels to build your
        itinerary.
      </Text>
      {profile && (
        <Text style={styles.usageText}>
          {profile.reels_processed_this_month}/10 reels used this month
        </Text>
      )}
    </View>
  );

  const renderError = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyIcon}>⚠️</Text>
      <Text style={styles.emptyTitle}>Something went wrong</Text>
      <Text style={styles.emptySubtitle}>{error}</Text>
    </View>
  );

  const renderLoading = () => (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );

  const renderContent = () => {
    if (loading && !refreshing && trips.length === 0) {
      return renderLoading();
    }

    if (error && trips.length === 0) {
      return renderError();
    }

    return (
      <FlatList
        data={trips}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TripCard
            trip={item}
            onPress={() => handleTripPress(item)}
            onLongPress={() => handleTripLongPress(item)}
          />
        )}
        contentContainerStyle={trips.length === 0 ? styles.emptyList : styles.list}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    );
  };

  return (
    <View style={styles.container}>
      {renderContent()}

      <FloatingActionButton
        onPress={handleCreatePress}
        testID="create-trip-fab"
      />

      <TripFormModal
        visible={modalVisible}
        onClose={handleModalClose}
        onSubmit={handleSubmit}
        initialData={editingTrip}
        loading={submitting}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    paddingVertical: spacing.sm,
  },
  emptyList: {
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.semibold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  emptySubtitle: {
    fontSize: typography.fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
  },
  usageText: {
    marginTop: spacing.lg,
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
  },
});
