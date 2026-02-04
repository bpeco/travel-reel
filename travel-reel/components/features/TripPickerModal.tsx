import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { X, MapPin, Plus } from 'lucide-react-native';
import { colors, spacing, borderRadius, shadows, addOpacity, textStyles } from '@/constants';
import { useTrips } from '../../hooks/useTrips';
import { Trip } from '../../types/database.types';

interface TripPickerModalProps {
  visible: boolean;
  onSelect: (tripId: string, tripName: string) => void;
  onClose: () => void;
  onCreateNew: () => void;
}

export const TripPickerModal: React.FC<TripPickerModalProps> = ({
  visible,
  onSelect,
  onClose,
  onCreateNew,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const { trips, loading } = useTrips();

  const handleSelectTrip = (trip: Trip) => {
    onSelect(trip.id, trip.name);
  };

  const renderTripItem = ({ item }: { item: Trip }) => (
    <TouchableOpacity
      style={[
        styles.tripItem,
        {
          backgroundColor: c.card,
          borderColor: c.border,
        },
      ]}
      onPress={() => handleSelectTrip(item)}
      activeOpacity={0.7}
    >
      <View style={styles.tripIconContainer}>
        <MapPin size={20} color={c.primary} />
      </View>
      <View style={styles.tripContent}>
        <Text style={[styles.tripName, { color: c.foreground }]} numberOfLines={1}>
          {item.name}
        </Text>
        {item.destination && (
          <Text style={[styles.tripDestination, { color: c.mutedForeground }]} numberOfLines={1}>
            {item.destination}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={styles.overlayTouchable}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={[styles.bottomSheet, { backgroundColor: c.background }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: c.border }]}>
            <Text style={[styles.headerTitle, { color: c.foreground }]}>Choose a Trip</Text>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
              hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
            >
              <X size={24} color={c.foreground} />
            </TouchableOpacity>
          </View>

          {/* Trip List */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={c.primary} />
              <Text style={[styles.loadingText, { color: c.mutedForeground }]}>
                Loading trips...
              </Text>
            </View>
          ) : trips.length === 0 ? (
            <View style={styles.emptyState}>
              <MapPin size={48} color={c.mutedForeground} strokeWidth={1.5} />
              <Text style={[styles.emptyStateText, { color: c.mutedForeground }]}>
                No trips yet
              </Text>
              <Text style={[styles.emptyStateSubtext, { color: c.mutedForeground }]}>
                Create your first trip to get started
              </Text>
            </View>
          ) : (
            <FlatList
              data={trips}
              keyExtractor={(item) => item.id}
              renderItem={renderTripItem}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            />
          )}

          {/* Create New Trip Button */}
          <View style={[styles.footer, { borderTopColor: c.border }]}>
            <TouchableOpacity
              style={[
                styles.createButton,
                {
                  backgroundColor: c.primary,
                  ...shadows.button,
                },
              ]}
              onPress={onCreateNew}
              activeOpacity={0.8}
            >
              <Plus size={20} color="#FFFFFF" strokeWidth={2.5} />
              <Text style={styles.createButtonText}>Create New Trip</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  overlayTouchable: {
    flex: 1,
  },
  bottomSheet: {
    maxHeight: '80%',
    borderTopLeftRadius: borderRadius['3xl'],
    borderTopRightRadius: borderRadius['3xl'],
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
  },
  headerTitle: {
    ...textStyles.h3,
  },
  closeButton: {
    position: 'absolute',
    right: spacing[6],
    padding: spacing[1],
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing[12],
  },
  loadingText: {
    marginTop: spacing[4],
    fontSize: 16,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[6],
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: spacing[4],
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    marginTop: spacing[2],
    textAlign: 'center',
  },
  listContent: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[4],
    paddingBottom: spacing[6],
  },
  tripItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[4],
    marginBottom: spacing[3],
    borderRadius: borderRadius.xl,
    borderWidth: 1,
  },
  tripIconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing[3],
  },
  tripContent: {
    flex: 1,
  },
  tripName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: spacing[0.5],
  },
  tripDestination: {
    fontSize: 14,
  },
  footer: {
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderTopWidth: 1,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[3.5],
    paddingHorizontal: spacing[6],
    borderRadius: borderRadius.full,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: spacing[2],
  },
});
