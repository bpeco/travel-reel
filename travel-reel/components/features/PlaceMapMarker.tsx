import React from 'react';
import { View, StyleSheet } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { colors } from '@/constants';

export function PlaceMapMarker() {
  return (
    <View style={styles.container}>
      <MapPin size={10} color={colors.white} strokeWidth={2.5} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.tripPlaces,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
});
