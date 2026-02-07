// Frontend types mirroring backend response shapes

export interface ProcessReelResponse {
  jobId: string;
}

export interface JobProgress {
  step: string;
  percent: number;
  isReusing?: boolean;
}

export interface ResolvedLocation {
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
  resolvedLocation?: ResolvedLocation;
}

export interface JobResult {
  reelId: string;
  transcript: string;
  isTravelReel?: boolean;
  locations?: ExtractedLocation[];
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

export interface ItineraryResponse {
  id: string;
  name: string;
  status: string;
  reelId: string | null;
  tripId: string;
  createdAt: string;
  plannedDate: string | null;
  stops: ItineraryStop[];
}

export interface ItinerarySummary {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  reelId: string | null;
  plannedDate: string | null;
  categories: string[];
  stopCount: number;
}

export interface ConfirmItineraryRequest {
  tripId: string;
  reelId: string;
  userId: string;
  itineraryName: string;
  plannedDate: string | null;
  stops: Array<{
    locationId: string;
    orderIndex: number;
    userNotes: string | null;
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
