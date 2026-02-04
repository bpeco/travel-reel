import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  useColorScheme,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../hooks/useAuth';
import { useTrips, TripCreateInput } from '../hooks/useTrips';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { DatePicker } from '../components/ui/DatePicker';
import { CoverImagePicker } from '../components/ui/CoverImagePicker';
import { DestinationInput } from '../components/ui/DestinationInput';
import { BoardingPassAnimation } from '../components/features/BoardingPassAnimation';
import { colors, typography, spacing, borderRadius, shadows } from '@/constants';

export default function NewTripScreen() {
  const router = useRouter();
  const systemColorScheme = useColorScheme() ?? 'light';
  const c = colors[systemColorScheme];
  const { user } = useAuth();
  const { createTrip, uploadCoverImage } = useTrips();

  const [coverImageUri, setCoverImageUri] = useState<string | undefined>();
  const [tripName, setTripName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState<Date | undefined>();
  const [endDate, setEndDate] = useState<Date | undefined>();

  const [nameError, setNameError] = useState('');
  const [destinationError, setDestinationError] = useState('');
  const [dateError, setDateError] = useState('');

  const [loading, setLoading] = useState(false);
  const [showAnimation, setShowAnimation] = useState(false);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  const validate = (): boolean => {
    let isValid = true;

    // Reset errors
    setNameError('');
    setDestinationError('');
    setDateError('');

    // Validate name
    if (!tripName.trim()) {
      setNameError('Trip name is required');
      isValid = false;
    }

    // Validate destination
    if (!destination.trim()) {
      setDestinationError('Destination is required');
      isValid = false;
    }

    // Validate dates
    if (!startDate || !endDate) {
      setDateError('Start and end dates are required');
      isValid = false;
    } else if (endDate < startDate) {
      setDateError('End date must be after start date');
      isValid = false;
    }

    return isValid;
  };

  const handleCreate = async () => {
    if (!validate()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    if (!user) {
      Alert.alert('Error', 'You must be logged in to create a trip');
      return;
    }

    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      // Step 1: Upload cover image if selected
      let coverImageUrl: string | undefined;
      if (coverImageUri) {
        const { url, error: uploadError } = await uploadCoverImage(coverImageUri);
        if (uploadError) {
          Alert.alert('Upload Failed', uploadError);
          setLoading(false);
          return;
        }
        coverImageUrl = url || undefined;
      }

      // Step 2: Create trip
      const tripData: TripCreateInput = {
        name: tripName.trim(),
        destination: destination.trim(),
        start_date: startDate!.toISOString().split('T')[0], // YYYY-MM-DD format
        end_date: endDate!.toISOString().split('T')[0],
        cover_image: coverImageUrl,
      };

      const { data: newTrip, error: createError } = await createTrip(tripData);

      if (createError) {
        Alert.alert('Creation Failed', createError);
        setLoading(false);
        return;
      }

      // Step 3: Show animation
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setLoading(false);
      setShowAnimation(true);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error creating trip';
      Alert.alert('Error', message);
      setLoading(false);
    }
  };

  const handleAnimationComplete = () => {
    setShowAnimation(false);
    router.back();
  };

  return (
    <>
      <SafeAreaView style={[styles.container, { backgroundColor: c.background }]} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={handleBack}
            style={[styles.backButton, { backgroundColor: c.muted }]}
            activeOpacity={0.7}
          >
            <ArrowLeft size={20} color={c.foreground} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: c.foreground }]}>New Trip</Text>
          <View style={styles.backButton} />
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Cover Image Picker */}
            <CoverImagePicker value={coverImageUri} onChange={setCoverImageUri} />

            {/* Trip Name */}
            <View style={styles.formSection}>
              <Input
                label="Trip Name"
                value={tripName}
                onChangeText={(text) => {
                  setTripName(text);
                  if (nameError) setNameError('');
                }}
                placeholder="Summer in Europe"
                error={nameError}
                autoCapitalize="words"
                returnKeyType="next"
              />
            </View>

            {/* Destination */}
            <View style={styles.formSection}>
              <DestinationInput
                label="Destination"
                value={destination}
                onChange={(text) => {
                  setDestination(text);
                  if (destinationError) setDestinationError('');
                }}
                placeholder="Paris, France"
              />
              {destinationError && (
                <Text style={[styles.errorText, { color: c.destructive }]}>{destinationError}</Text>
              )}
            </View>

            {/* Dates */}
            <View style={styles.formSection}>
              <View style={styles.dateRow}>
                <View style={styles.dateColumn}>
                  <DatePicker
                    label="Start Date"
                    value={startDate}
                    onChange={(date) => {
                      setStartDate(date);
                      if (dateError) setDateError('');
                    }}
                    placeholder="Select date"
                    minDate={new Date()}
                  />
                </View>
                <View style={styles.dateColumn}>
                  <DatePicker
                    label="End Date"
                    value={endDate}
                    onChange={(date) => {
                      setEndDate(date);
                      if (dateError) setDateError('');
                    }}
                    placeholder="Select date"
                    minDate={startDate || new Date()}
                  />
                </View>
              </View>
              {dateError && (
                <Text style={[styles.errorText, { color: c.destructive }]}>{dateError}</Text>
              )}
            </View>

            {/* Create Button */}
            <View style={styles.buttonSection}>
              <Button
                title="Create Trip"
                onPress={handleCreate}
                variant="sunset"
                size="lg"
                fullWidth
                loading={loading}
                disabled={loading}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Boarding Pass Animation */}
      {showAnimation && (
        <BoardingPassAnimation
          tripName={tripName}
          destination={destination}
          startDate={startDate?.toISOString()}
          onAnimationComplete={handleAnimationComplete}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    ...typography.textStyles.h3,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[8],
  },
  formSection: {
    marginTop: spacing[5],
  },
  dateRow: {
    flexDirection: 'row',
    gap: spacing[3],
  },
  dateColumn: {
    flex: 1,
  },
  errorText: {
    ...typography.textStyles.caption,
    marginTop: spacing[1],
  },
  buttonSection: {
    marginTop: spacing[8],
  },
});
