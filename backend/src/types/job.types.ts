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
  resolvedLocation?: ResolvedLocation;
}

export interface JobResult {
  reelId: string;
  transcript: string;
  isTravelReel?: boolean;
  locations?: ExtractedLocation[];
}

export interface Job {
  id: string;
  status: JobStatus;
  progress?: JobProgress;
  result?: JobResult;
  error?: string;
  createdAt: Date;
}
