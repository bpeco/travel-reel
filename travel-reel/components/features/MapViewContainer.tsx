import React, { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ViewStyle, Platform } from 'react-native';
import MapView, { PROVIDER_GOOGLE, PROVIDER_DEFAULT, LatLng } from 'react-native-maps';
import { MapPin } from 'lucide-react-native';
import { useColorScheme } from 'react-native';
import { colors, spacing, typography, borderRadius } from '@/constants';

interface MapViewContainerProps {
  children: React.ReactNode;
  coordinates: LatLng[];
  style?: ViewStyle;
  mapPadding?: { top: number; right: number; bottom: number; left: number };
}

const DEFAULT_PADDING = { top: 60, right: 60, bottom: 60, left: 60 };

export function MapViewContainer({
  children,
  coordinates,
  style,
  mapPadding = DEFAULT_PADDING,
}: MapViewContainerProps) {
  const mapRef = useRef<MapView>(null);
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];

  useEffect(() => {
    if (coordinates.length > 0 && mapRef.current) {
      // Small delay to ensure map is rendered
      const timer = setTimeout(() => {
        mapRef.current?.fitToCoordinates(coordinates, {
          edgePadding: mapPadding,
          animated: true,
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [coordinates, mapPadding]);

  if (coordinates.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: c.muted }, style]}>
        <MapPin size={32} color={c.mutedForeground} strokeWidth={1.5} />
        <Text style={[styles.emptyText, { color: c.mutedForeground }]}>
          No stops to display
        </Text>
      </View>
    );
  }

  return (
    <MapView
      ref={mapRef}
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}
      style={[styles.map, style]}
      mapPadding={mapPadding}
      showsUserLocation={false}
      showsMyLocationButton={false}
      toolbarEnabled={false}
    >
      {children}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: borderRadius.xl,
    gap: spacing[3],
    minHeight: 200,
  },
  emptyText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: 16,
  },
});
