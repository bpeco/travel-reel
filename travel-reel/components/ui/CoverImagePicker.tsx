import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, useColorScheme, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, typography, spacing, borderRadius, springs } from '@/constants';

export interface CoverImagePickerProps {
  value?: string;
  onChange: (uri: string) => void;
}

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

export const CoverImagePicker: React.FC<CoverImagePickerProps> = ({ value, onChange }) => {
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const scale = useSharedValue(1);

  const handlePickImage = async () => {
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
      onChange(result.assets[0].uri);
    }
  };

  const handlePressIn = () => { scale.value = withSpring(0.98, springs.snappy); };
  const handlePressOut = () => { scale.value = withSpring(1, springs.snappy); };
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedTouchable onPress={handlePickImage} onPressIn={handlePressIn} onPressOut={handlePressOut}
      activeOpacity={0.9} style={[styles.container, { backgroundColor: c.muted, borderRadius: borderRadius['3xl'] }, animatedStyle]}
      accessibilityLabel="Add cover photo" accessibilityRole="button">
      {value ? (
        <Image source={{ uri: value }} style={styles.image} resizeMode="cover" />
      ) : (
        <View style={styles.placeholder}>
          <View style={[styles.iconContainer, { backgroundColor: c.background }]}>
            <Camera size={28} color={c.mutedForeground} />
          </View>
          <Text style={[styles.placeholderText, { color: c.mutedForeground }]}>Add cover photo</Text>
        </View>
      )}
    </AnimatedTouchable>
  );
};

const styles = StyleSheet.create({
  container: { width: '100%', height: 192, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  iconContainer: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center', marginBottom: spacing[2] },
  placeholderText: { ...typography.textStyles.bodySmall },
});
