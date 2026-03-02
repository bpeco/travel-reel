import { ReelType } from '../services/classification.service';
import { SubtitleTier, ContentType } from '../services/ytdlp.service';

export type JobStatus = 'processing' | 'completed' | 'failed';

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
  photoUrl?: string;
  rating?: number;
  priceLevel?: number;
  isDestination?: boolean;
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

export interface DayGroup {
  dayNumber: number;
  locations: ExtractedLocation[];
}

export interface ExtractedPlace {
  rawText: string;
  category: string;
  creatorTip?: string;
  resolvedLocation?: ResolvedLocation;
}

export interface JobResult {
  reelId: string;
  transcript: string;
  isTravelReel?: boolean;
  reelType: ReelType;
  subtitleTier?: SubtitleTier;
  contentType?: ContentType;
  locations?: ExtractedLocation[];
  dayGroups?: DayGroup[];
  destinations?: ExtractedDestination[];
  places?: ExtractedPlace[];
  recommendedStartLocationName?: string;
}

export interface Job {
  id: string;
  status: JobStatus;
  progress?: JobProgress;
  result?: JobResult;
  error?: string;
  createdAt: Date;
}
