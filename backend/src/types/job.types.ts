import { ReelType } from '../services/classification.service';
import { SubtitleTier } from '../services/ytdlp.service';

export type JobStatus = 'processing' | 'completed' | 'failed';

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

export interface JobResult {
  reelId: string;
  transcript: string;
  isTravelReel?: boolean;
  reelType: ReelType;
  subtitleTier?: SubtitleTier;
  locations?: ExtractedLocation[];
  dayGroups?: DayGroup[];
  destinations?: ExtractedDestination[];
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
