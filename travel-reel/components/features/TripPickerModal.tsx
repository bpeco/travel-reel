import React, { useState, useEffect, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  FlatList,
  ActivityIndicator,
  Image,
} from 'react-native';
import { X, MapPin, Plus, Calendar, Play, Check } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, shadows, addOpacity, textStyles } from '@/constants';
import { useTrips } from '../../hooks/useTrips';
import { Trip } from '../../types/database.types';

interface TripPickerModalProps {
  visible: boolean;
  onSelect: (tripId: string, tripName: string) => void;
  onClose: () => void;
  onCreateNew: () => void;
  reelUrl?: string;
}

type Platform = 'tiktok' | 'instagram' | null;

function detectPlatform(url?: string): Platform {
  if (!url) return null;
  if (url.includes('tiktok.com') || url.includes('tiktok')) return 'tiktok';
  if (url.includes('instagram.com') || url.includes('instagram')) return 'instagram';
  return null;
}

function formatDate(dateStr: string | null): string | null {
  if (!dateStr) return null;
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return null;
  }
}

function truncateUrl(url: string, maxLength = 45): string {
  // Remove protocol
  const clean = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (clean.length <= maxLength) return clean;
  return clean.substring(0, maxLength) + '...';
}

export const TripPickerModal: React.FC<TripPickerModalProps> = ({
  visible,
  onSelect,
  onClose,
  onCreateNew,
  reelUrl,
}) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const { trips, loading, fetchTrips } = useTrips();
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [thumbnailLoading, setThumbnailLoading] = useState(false);

  const platform = detectPlatform(reelUrl);

  // Reset selection when modal opens/closes
  useEffect(() => {
    if (!visible) {
      setSelectedTripId(null);
      setThumbnailUrl(null);
    }
  }, [visible]);

  // Refetch trips when modal becomes visible (handles stale data from share intent)
  useEffect(() => {
    if (visible) {
      fetchTrips();
    }
  }, [visible, fetchTrips]);

  // Fetch TikTok thumbnail via oEmbed
  useEffect(() => {
    if (!visible || !reelUrl || platform !== 'tiktok') {
      setThumbnailUrl(null);
      return;
    }

    let cancelled = false;
    setThumbnailLoading(true);

    fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(reelUrl)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.thumbnail_url) {
          setThumbnailUrl(data.thumbnail_url);
        }
      })
      .catch(() => {
        // Silently fail - we'll show placeholder
      })
      .finally(() => {
        if (!cancelled) setThumbnailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, reelUrl, platform]);

  const handleContinue = useCallback(() => {
    if (!selectedTripId) return;
    const trip = trips.find((t) => t.id === selectedTripId);
    if (trip) {
      onSelect(trip.id, trip.name);
    }
  }, [selectedTripId, trips, onSelect]);

  const renderPlatformBadge = () => {
    if (platform === 'tiktok') {
      return (
        <View style={[styles.platformBadge, { backgroundColor: '#000000' }]}>
          <Text style={styles.platformBadgeText}>TT</Text>
        </View>
      );
    }
    if (platform === 'instagram') {
      return (
        <LinearGradient
          colors={['#833AB4', '#E1306C', '#F77737']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.platformBadge}
        >
          <Text style={styles.platformBadgeText}>IG</Text>
        </LinearGradient>
      );
    }
    return null;
  };

  const renderThumbnail = () => {
    if (platform === 'tiktok' && thumbnailUrl) {
      return (
        <Image source={{ uri: thumbnailUrl }} style={styles.thumbnail} resizeMode="cover" />
      );
    }
    // Instagram or fallback placeholder
    return (
      <LinearGradient
        colors={
          platform === 'instagram'
            ? ['#833AB4', '#E1306C', '#F77737']
            : [c.muted, addOpacity(c.mutedForeground, 0.2)]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.thumbnail}
      >
        <Play size={24} color="#FFFFFF" fill="#FFFFFF" style={{ opacity: 0.8 }} />
      </LinearGradient>
    );
  };

  const renderReelPreview = () => {
    if (!reelUrl || !platform) return null;

    return (
      <View style={[styles.reelPreview, { borderBottomColor: c.border }]}>
        <View style={styles.thumbnailContainer}>
          {thumbnailLoading ? (
            <View style={[styles.thumbnail, { backgroundColor: c.muted, justifyContent: 'center', alignItems: 'center' }]}>
              <ActivityIndicator size="small" color={c.mutedForeground} />
            </View>
          ) : (
            renderThumbnail()
          )}
          {renderPlatformBadge()}
          {/* Play button overlay (only on actual thumbnails) */}
          {thumbnailUrl && platform === 'tiktok' && (
            <View style={styles.playOverlay}>
              <Play size={20} color="#FFFFFF" fill="#FFFFFF" />
            </View>
          )}
        </View>
        <View style={styles.reelInfo}>
          <Text style={[styles.platformName, { color: c.foreground }]}>
            {platform === 'tiktok' ? 'TikTok' : 'Instagram Reel'}
          </Text>
          <Text style={[styles.reelUrlText, { color: c.mutedForeground }]} numberOfLines={2}>
            {truncateUrl(reelUrl)}
          </Text>
        </View>
      </View>
    );
  };

  const renderTripItem = ({ item }: { item: Trip }) => {
    const isSelected = selectedTripId === item.id;
    const formattedDate = formatDate(item.start_date);

    return (
      <TouchableOpacity
        style={[
          styles.tripItem,
          {
            backgroundColor: isSelected ? addOpacity(c.primary, 0.08) : c.card,
            borderColor: isSelected ? c.primary : c.border,
            borderWidth: isSelected ? 1.5 : 1,
          },
        ]}
        onPress={() => setSelectedTripId(item.id)}
        activeOpacity={0.7}
      >
        {/* Trip cover image or placeholder */}
        {item.cover_image ? (
          <Image
            source={{ uri: item.cover_image }}
            style={styles.tripCover}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.tripCover, styles.tripCoverPlaceholder, { backgroundColor: addOpacity(c.primary, 0.1) }]}>
            <MapPin size={22} color={c.primary} />
          </View>
        )}

        {/* Trip info */}
        <View style={styles.tripContent}>
          <Text style={[styles.tripName, { color: c.foreground }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.destination && (
            <View style={styles.tripMeta}>
              <MapPin size={12} color={c.mutedForeground} />
              <Text style={[styles.tripMetaText, { color: c.mutedForeground }]} numberOfLines={1}>
                {item.destination}
              </Text>
            </View>
          )}
          {formattedDate && (
            <View style={styles.tripMeta}>
              <Calendar size={12} color={c.mutedForeground} />
              <Text style={[styles.tripMetaText, { color: c.mutedForeground }]}>
                {formattedDate}
              </Text>
            </View>
          )}
        </View>

        {/* Selection indicator */}
        <View
          style={[
            styles.radioOuter,
            {
              borderColor: isSelected ? c.primary : c.border,
              backgroundColor: isSelected ? c.primary : 'transparent',
            },
          ]}
        >
          {isSelected && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
        </View>
      </TouchableOpacity>
    );
  };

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
          {/* Drag handle */}
          <View style={styles.dragHandleContainer}>
            <View style={[styles.dragHandle, { backgroundColor: addOpacity(c.mutedForeground, 0.3) }]} />
          </View>

          {/* Header */}
          <View style={[styles.header, { borderBottomColor: c.border }]}>
            <Text style={[styles.headerTitle, { color: c.foreground }]}>Add to Trip</Text>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
              hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
            >
              <X size={24} color={c.mutedForeground} />
            </TouchableOpacity>
          </View>

          {/* Reel Preview */}
          {renderReelPreview()}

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
            <>
              <Text style={[styles.sectionLabel, { color: c.mutedForeground }]}>
                Select a trip
              </Text>
              <FlatList
                data={trips}
                keyExtractor={(item) => item.id}
                renderItem={renderTripItem}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
              />
            </>
          )}

          {/* Footer */}
          <View style={[styles.footer, { borderTopColor: c.border }]}>
            {trips.length > 0 && (
              <TouchableOpacity
                style={[
                  styles.continueButton,
                  {
                    backgroundColor: selectedTripId ? c.primary : addOpacity(c.primary, 0.4),
                    ...shadows.button,
                  },
                ]}
                onPress={handleContinue}
                activeOpacity={selectedTripId ? 0.8 : 1}
                disabled={!selectedTripId}
              >
                <Text style={styles.continueButtonText}>Continue</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[
                styles.createButton,
                {
                  backgroundColor: 'transparent',
                  borderColor: c.border,
                  borderWidth: 1,
                },
              ]}
              onPress={onCreateNew}
              activeOpacity={0.8}
            >
              <Plus size={18} color={c.foreground} strokeWidth={2.5} />
              <Text style={[styles.createButtonText, { color: c.foreground }]}>
                Create New Trip
              </Text>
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
    maxHeight: '85%',
    borderTopLeftRadius: borderRadius['3xl'],
    borderTopRightRadius: borderRadius['3xl'],
    overflow: 'hidden',
  },
  dragHandleContainer: {
    alignItems: 'center',
    paddingTop: spacing[3],
    paddingBottom: spacing[1],
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[3],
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

  // Reel preview
  reelPreview: {
    flexDirection: 'row',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
  },
  thumbnailContainer: {
    position: 'relative',
    marginRight: spacing[3],
  },
  thumbnail: {
    width: 80,
    height: 112,
    borderRadius: borderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  platformBadge: {
    position: 'absolute',
    top: spacing[1.5],
    left: spacing[1.5],
    width: 24,
    height: 24,
    borderRadius: borderRadius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  platformBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: borderRadius.lg,
  },
  reelInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  platformName: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: spacing[1],
  },
  reelUrlText: {
    fontSize: 13,
    lineHeight: 18,
  },

  // Section label
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing[6],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },

  // Loading / empty
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing[12],
  },
  loadingText: {
    marginTop: spacing[4],
    fontSize: 16,
  },
  emptyState: {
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

  // Trip list
  listContent: {
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[2],
  },
  tripItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[3],
    marginBottom: 10,
    borderRadius: borderRadius.xl,
  },
  tripCover: {
    width: 56,
    height: 56,
    borderRadius: borderRadius.lg,
    marginRight: spacing[3],
  },
  tripCoverPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  tripContent: {
    flex: 1,
  },
  tripName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  tripMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  tripMetaText: {
    fontSize: 13,
    marginLeft: spacing[1],
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing[2],
  },

  // Footer
  footer: {
    paddingHorizontal: spacing[6],
    paddingTop: spacing[3],
    paddingBottom: spacing[6],
    borderTopWidth: 1,
    gap: 10,
  },
  continueButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: borderRadius.full,
  },
  continueButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[3],
    borderRadius: borderRadius.full,
  },
  createButtonText: {
    fontSize: 15,
    fontWeight: '600',
    marginLeft: spacing[2],
  },
});
