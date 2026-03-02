// Frontend types mirroring backend response shapes

export type ReelType = 'single-day' | 'multi-day' | 'destination-guide' | 'city-guide' | 'recommendations';

export interface ProcessReelResponse {
  jobId: string;
}

export interface JobProgress {
  step: string;
  percent: number;
  isReusing?: boolean;
}

export interface ResolvedLocation {
  locationId?: string;
  name: string;
  lat: number;
  lng: number;
  placeId: string;
  category: string;
  city?: string;
  country?: string;
}

export interface ExtractedLocation {
  rawText: string;
  dayNumber?: number;
  resolvedLocation?: ResolvedLocation;
}

export interface ExtractedDestination {
  rawText: string;
  suggestedDays: number;
  highlights: string[];
  context: string;
  resolvedLocation?: ResolvedLocation;
}

export interface TripPlaceLocation {
  name: string;
  lat: number;
  lng: number;
  placeId: string;
  category: string;
  city: string | null;
  country: string | null;
  photoUrl: string | null;
  rating: number | null;
  priceLevel: number | null;
}

export interface TripPlace {
  id: string;
  tripId: string;
  locationId: string;
  category: string;
  creatorTip: string | null;
  source: 'reel_extraction' | 'manual';
  reelId: string | null;
  createdAt: string;
  location: TripPlaceLocation;
}

export interface ExtractedPlace {
  rawText: string;
  category: string;
  creatorTip?: string;
  resolvedLocation?: ResolvedLocation & {
    photoUrl?: string;
    rating?: number;
    priceLevel?: number;
  };
}

export interface DayGroup {
  dayNumber: number;
  locations: ExtractedLocation[];
}

export interface JobResult {
  reelId: string;
  transcript: string;
  isTravelReel?: boolean;
  reelType: ReelType;
  recommendedStartLocationName?: string;
  locations?: ExtractedLocation[];
  dayGroups?: DayGroup[];
  destinations?: ExtractedDestination[];
  places?: ExtractedPlace[];
}

export interface JobStatusResponse {
  status: 'processing' | 'completed' | 'failed';
  progress?: JobProgress;
  result?: JobResult;
  error?: string;
}

export interface ItineraryStopLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  placeId: string;
  category: string;
  city: string | null;
  country: string | null;
}

export interface ItineraryStop {
  id: string;
  orderIndex: number;
  distanceToNextKm: number | null;
  userNotes?: string | null;
  location: ItineraryStopLocation;
}

export interface ItineraryDay {
  id: string;
  dayNumber: number;
  name: string | null;
  plannedDate: string | null;
  stops: ItineraryStop[];
}

export interface ItineraryResponse {
  id: string;
  name: string;
  status: string;
  reelId: string | null;
  tripId: string;
  createdAt: string;
  days: ItineraryDay[];
}

export interface ItinerarySummary {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  reelId: string | null;
  dayCount: number;
  categories: string[];
  stopCount: number;
}

export interface ItinerarySummaryWithStops extends ItinerarySummary {
  days: ItineraryDay[];
}

export interface ConfirmItineraryRequest {
  tripId: string;
  reelId: string;
  userId: string;
  itineraryName: string;
  days: Array<{
    dayNumber: number;
    name?: string | null;
    plannedDate?: string | null;
    stops: Array<{
      locationId: string;
      orderIndex: number;
      userNotes?: string | null;
    }>;
  }>;
}

export interface ApiErrorResponse {
  error: string;
  reason?: string;
  used?: number;
  limit?: number;
  details?: Record<string, string[]>;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
  status: number;
}
