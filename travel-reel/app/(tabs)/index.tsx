import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Image,
  useColorScheme,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, MapPin, Plane, Calendar, ChevronRight, Pencil } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useAuth } from '../../hooks/useAuth';
import { useTrips } from '../../hooks/useTrips';
import { EmptyState } from '../../components/features';
import { FloatingActionButton } from '../../components/features';
import { BottomNav } from '../../components/navigation/BottomNav';
import { Trip } from '../../types/database.types';
import { colors, typography, spacing, shadows, borderRadius, gradients, addOpacity } from '@/constants';
import { supabase } from '../../services/supabase';

const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

interface TripCardProps {
  trip: Trip;
  onPress: () => void;
  onLongPress: () => void;
  onEditImage: () => void;
}

const TripCard: React.FC<TripCardProps> = ({ trip, onPress, onLongPress, onEditImage }) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.98, { damping: 15, stiffness: 400 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 400 });
  };

  const formatDateRange = () => {
    if (!trip.start_date && !trip.end_date) return 'Anytime';
    if (!trip.end_date) return formatDate(trip.start_date!);
    if (!trip.start_date) return formatDate(trip.end_date);
    return `${formatDate(trip.start_date)} - ${formatDate(trip.end_date)}`;
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch {
      return dateString;
    }
  };

  // Conditional colors based on whether cover image exists
  const textColor = trip.cover_image ? colors.white : c.foreground;
  const subtextColor = trip.cover_image ? 'rgba(255,255,255,0.8)' : c.mutedForeground;
  const badgeBg = trip.cover_image ? 'rgba(255,255,255,0.15)' : addOpacity(c.primary, 0.1);
  const badgeBorder = trip.cover_image ? 'rgba(255,255,255,0.3)' : addOpacity(c.primary, 0.3);
  const badgeText = trip.cover_image ? colors.white : c.primary;

  return (
    <AnimatedTouchableOpacity
      style={[styles.tripCard, animatedStyle]}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onLongPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onLongPress();
      }}
      activeOpacity={0.9}
    >
      <View style={[styles.cardContainer, { backgroundColor: c.card, borderColor: c.border }]}>
        {/* Full-bleed background image or placeholder */}
        {trip.cover_image ? (
          <Image source={{ uri: trip.cover_image }} style={styles.coverImage} resizeMode="cover" />
        ) : (
          <View style={[styles.placeholderImage, { backgroundColor: c.muted }]}>
            <LinearGradient
              colors={[addOpacity(gradients.sunset.colors[0], 0.1), addOpacity(gradients.sunset.colors[2], 0.1)]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.stripedPattern}>
              {[...Array(8)].map((_, i) => (
                <View key={i} style={[styles.stripe, { backgroundColor: addOpacity(c.border, 0.5) }]} />
              ))}
            </View>
            <Plane size={48} color={c.mutedForeground} strokeWidth={1.5} />
          </View>
        )}

        {/* Gradient overlay for readability */}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.7)']}
          locations={[0.4, 1]}
          style={styles.imageGradient}
        />

        {/* Edit Image Button */}
        <TouchableOpacity
          style={[styles.editImageButton, { backgroundColor: addOpacity(c.background, 0.9) }]}
          onPress={(e) => {
            e.stopPropagation();
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onEditImage();
          }}
          activeOpacity={0.7}
        >
          <Pencil size={16} color={c.foreground} />
        </TouchableOpacity>

        {/* Content overlay - positioned at bottom */}
        <View style={styles.contentOverlay}>
          <Text style={[styles.tripName, { color: textColor }]} numberOfLines={1}>
            {trip.name}
          </Text>

          {trip.destination && (
            <View style={styles.infoRow}>
              <MapPin size={14} color={subtextColor} />
              <Text style={[styles.infoText, { color: subtextColor }]} numberOfLines={1}>
                {trip.destination}
              </Text>
            </View>
          )}

          {/* Footer row: date on left, badge + chevron on right */}
          <View style={styles.cardFooter}>
            <View style={[styles.infoRow, { flex: 1, marginBottom: 0 }]}>
              <Calendar size={14} color={subtextColor} />
              <Text style={[styles.infoText, { color: subtextColor }]} numberOfLines={1}>
                {formatDateRange()}
              </Text>
            </View>
            <View style={styles.footerRight}>
              <View style={[styles.itineraryBadge, { backgroundColor: badgeBg, borderColor: badgeBorder }]}>
                <Text style={[styles.itineraryCount, { color: badgeText }]}>0 itineraries</Text>
              </View>
              <ChevronRight size={20} color={subtextColor} />
            </View>
          </View>
        </View>
      </View>
    </AnimatedTouchableOpacity>
  );
};

export default function HomeScreen() {
  const router = useRouter();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const { user, profile } = useAuth();
  const { trips, loading, error, fetchTrips, updateTrip, deleteTrip, uploadCoverImage } = useTrips();

  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Auto-refresh trips when screen regains focus (e.g., after creating a trip)
  useFocusEffect(
    useCallback(() => {
      fetchTrips();
    }, [fetchTrips])
  );

  // Extract first name from display_name or email
  const getFirstName = () => {
    if (profile?.display_name) {
      return profile.display_name.split(' ')[0];
    }
    if (user?.email) {
      return user.email.split('@')[0];
    }
    return 'Traveler';
  };

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchTrips();
    setRefreshing(false);
  }, [fetchTrips]);

  const handleTripPress = (trip: Trip) => {
    router.push(`/trip/${trip.id}`);
  };

  const handleTripLongPress = (trip: Trip) => {
    Alert.alert(
      trip.name,
      'What would you like to do?',
      [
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

  const handleEditImage = async (trip: Trip) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please grant camera roll permissions to select a cover photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const { url, error: uploadError } = await uploadCoverImage(result.assets[0].uri);
      if (uploadError) {
        Alert.alert('Upload Failed', uploadError);
        return;
      }

      if (url) {
        const { error: updateError } = await updateTrip(trip.id, { cover_image: url });
        if (updateError) {
          Alert.alert('Update Failed', updateError);
        }
      }
    }
  };

  const handleCreatePress = () => {
    router.push('/new-trip');
  };

  // Filter trips by search query
  const filteredTrips = trips.filter((trip) => {
    const query = searchQuery.toLowerCase();
    return (
      trip.name.toLowerCase().includes(query) ||
      (trip.destination && trip.destination.toLowerCase().includes(query))
    );
  });

  const renderHeader = () => (
    <>
      {/* Welcome Header */}
      <View style={styles.welcomeHeader}>
        <Text style={[styles.welcomeCaption, { color: c.mutedForeground }]}>Welcome back,</Text>
        <Text style={[styles.welcomeName, { color: c.foreground }]}>{getFirstName()} 👋</Text>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchContainer, { backgroundColor: c.background, borderColor: c.input }]}>
        <Search size={20} color={c.mutedForeground} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search trips..."
          placeholderTextColor={c.mutedForeground}
          style={[styles.searchInput, { color: c.foreground }]}
        />
      </View>

      {/* Quick Stats Card (only if trips exist) */}
      {trips.length > 0 && (
        <View style={[styles.statsCard, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.statColumn}>
            <Text style={[styles.statValue, { color: c.foreground }]}>{trips.length}</Text>
            <Text style={[styles.statLabel, { color: c.mutedForeground }]}>Trips</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: c.border }]} />
          <View style={styles.statColumn}>
            <Text style={[styles.statValue, { color: c.foreground }]}>0</Text>
            <Text style={[styles.statLabel, { color: c.mutedForeground }]}>Itineraries</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: c.border }]} />
          <View style={styles.statColumn}>
            <Text style={[styles.statValue, { color: c.foreground }]}>0</Text>
            <Text style={[styles.statLabel, { color: c.mutedForeground }]}>Places</Text>
          </View>
        </View>
      )}

      {/* Section Header */}
      {trips.length > 0 && (
        <Text style={[styles.sectionHeader, { color: c.foreground }]}>Your Trips</Text>
      )}
    </>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyStateContainer}>
      <EmptyState
        title="No trips yet"
        description="Create your first trip and start adding travel reels to build your itinerary."
        actionLabel="Create Trip"
        onAction={handleCreatePress}
      />
      {profile && (
        <Text style={[styles.usageText, { color: c.mutedForeground }]}>
          {profile.reels_processed_this_month}/10 reels used this month
        </Text>
      )}
    </View>
  );

  const renderError = () => (
    <View style={styles.errorContainer}>
      <Text style={styles.errorIcon}>⚠️</Text>
      <Text style={[styles.errorTitle, { color: c.foreground }]}>Something went wrong</Text>
      <Text style={[styles.errorMessage, { color: c.mutedForeground }]}>{error}</Text>
    </View>
  );

  const renderLoading = () => (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color={c.primary} />
    </View>
  );

  if (loading && !refreshing && trips.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.background }]} edges={['top']}>
        {renderLoading()}
      </SafeAreaView>
    );
  }

  if (error && trips.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.background }]} edges={['top']}>
        {renderError()}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.background }]} edges={['top']}>
      <FlatList
        data={filteredTrips}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => (
          <TripCard
            trip={item}
            onPress={() => handleTripPress(item)}
            onLongPress={() => handleTripLongPress(item)}
            onEditImage={() => handleEditImage(item)}
          />
        )}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={[
          styles.listContent,
          trips.length === 0 && styles.listContentEmpty,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={c.primary}
            colors={[c.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
      />

      <FloatingActionButton onPress={handleCreatePress} testID="create-trip-fab" />
      <BottomNav currentRoute="home" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing[4],
    paddingBottom: 100, // Space for BottomNav
  },
  listContentEmpty: {
    flexGrow: 1,
  },
  welcomeHeader: {
    marginTop: spacing[4],
    marginBottom: spacing[6],
  },
  welcomeCaption: {
    ...typography.textStyles.caption,
    marginBottom: spacing[1],
  },
  welcomeName: {
    ...typography.textStyles.h2,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: spacing[4],
    borderRadius: borderRadius['2xl'],
    borderWidth: 1,
    marginBottom: spacing[4],
  },
  searchInput: {
    flex: 1,
    ...typography.textStyles.body,
    marginLeft: spacing[3],
    paddingVertical: 0,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    padding: spacing[4],
    borderRadius: borderRadius['3xl'],
    borderWidth: 1,
    marginBottom: spacing[6],
    ...shadows.card,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    ...typography.textStyles.h3,
    marginBottom: spacing[1],
  },
  statLabel: {
    ...typography.textStyles.caption,
  },
  statDivider: {
    width: 1,
    height: 32,
  },
  sectionHeader: {
    ...typography.textStyles.h4,
    marginBottom: spacing[4],
  },
  tripCard: {
    marginBottom: spacing[4],
  },
  cardContainer: {
    height: 180,
    borderRadius: borderRadius['3xl'],
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
    ...shadows.card,
  },
  coverImage: {
    ...StyleSheet.absoluteFillObject,
  },
  imageGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  placeholderImage: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stripedPattern: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    gap: 8,
    transform: [{ rotate: '45deg' }],
  },
  stripe: {
    width: 2,
    height: '200%',
  },
  editImageButton: {
    position: 'absolute',
    top: spacing[3],
    right: spacing[3],
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  contentOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: spacing[4],
  },
  tripName: {
    ...typography.textStyles.h4,
    marginBottom: spacing[2],
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing[1],
  },
  infoText: {
    ...typography.textStyles.bodySmall,
    marginLeft: spacing[2],
    flex: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing[1],
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    flexShrink: 0,
    marginLeft: spacing[2],
  },
  itineraryBadge: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: borderRadius.full,
    borderWidth: 1,
  },
  itineraryCount: {
    ...typography.textStyles.caption,
    fontFamily: typography.fontFamily.medium,
  },
  emptyStateContainer: {
    flex: 1,
    paddingVertical: spacing[8],
  },
  usageText: {
    marginTop: spacing[6],
    ...typography.textStyles.bodySmall,
    textAlign: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[8],
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: spacing[4],
  },
  errorTitle: {
    ...typography.textStyles.h4,
    marginBottom: spacing[1],
  },
  errorMessage: {
    ...typography.textStyles.bodySmall,
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
