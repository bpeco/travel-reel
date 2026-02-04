import { z } from 'zod';

// TikTok and Instagram URL patterns
const TIKTOK_REGEX = /^https?:\/\/(www\.|vm\.|vt\.)?tiktok\.com\/.+/i;
const INSTAGRAM_REGEX = /^https?:\/\/(www\.)?instagram\.com\/(reel|p)\/.+/i;

export const ProcessReelRequestSchema = z.object({
  url: z
    .string()
    .url('Must be a valid URL')
    .refine(
      (url) => TIKTOK_REGEX.test(url) || INSTAGRAM_REGEX.test(url),
      'URL must be from TikTok or Instagram'
    ),
  tripId: z.string().uuid('tripId must be a valid UUID'),
  userId: z.string().uuid('userId must be a valid UUID'),
});

export type ProcessReelRequest = z.infer<typeof ProcessReelRequestSchema>;

export interface ProcessReelResponse {
  jobId: string;
}

export interface JobStatusResponse {
  status: 'processing' | 'completed' | 'failed';
  progress?: {
    step: string;
    percent: number;
  };
  result?: {
    reelId: string;
    transcript: string;
    isTravelReel?: boolean;
    locations?: Array<{
      rawText: string;
      resolvedLocation?: {
        name: string;
        lat: number;
        lng: number;
        placeId: string;
        category: string;
        city?: string;
        country?: string;
      };
    }>;
  };
  error?: string;
}
