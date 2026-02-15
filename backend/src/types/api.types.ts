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
    reelType: string;
    recommendedStartLocationName?: string;
    locations?: Array<{
      rawText: string;
      dayNumber?: number;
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
    dayGroups?: Array<{
      dayNumber: number;
      locations: Array<{
        rawText: string;
        dayNumber?: number;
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
    }>;
    destinations?: Array<{
      rawText: string;
      suggestedDays: number;
      highlights: string[];
      context: string;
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
    places?: Array<{
      rawText: string;
      category: string;
      creatorTip?: string;
      resolvedLocation?: {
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
      };
    }>;
  };
  error?: string;
}

export const ConfirmItineraryWithDaysSchema = z.object({
  tripId: z.string().uuid('tripId must be a valid UUID'),
  reelId: z.string().uuid('reelId must be a valid UUID'),
  userId: z.string().uuid('userId must be a valid UUID'),
  itineraryName: z.string().min(1).max(200),
  days: z.array(z.object({
    dayNumber: z.number().int().min(1),
    name: z.string().max(200).nullish(),
    plannedDate: z.string().nullish(),
    stops: z.array(z.object({
      locationId: z.string().uuid('locationId must be a valid UUID'),
      orderIndex: z.number().int().min(0),
      userNotes: z.string().nullish(),
    })).min(0),
  })).min(1, 'At least one day is required'),
});

export type ConfirmItineraryWithDaysRequest = z.infer<typeof ConfirmItineraryWithDaysSchema>;

export const AddDaySchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  name: z.string().max(200).nullish(),
  plannedDate: z.string().nullish(),
});

export const UpdateDaySchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  name: z.string().max(200).nullish(),
  plannedDate: z.string().nullish(),
});

export const ReorderDaysSchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  dayIds: z.array(z.string().uuid()),
});

export const MoveStopSchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  targetDayId: z.string().uuid('targetDayId must be a valid UUID'),
  targetOrderIndex: z.number().int().min(0).optional(),
});

export const BulkSavePlacesSchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  reelId: z.string().uuid('reelId must be a valid UUID').optional(),
  places: z
    .array(
      z.object({
        locationId: z.string().uuid('locationId must be a valid UUID'),
        category: z.enum([
          'gastronomy',
          'activities',
          'shopping',
          'nightlife',
          'nature',
        ]),
        creatorTip: z.string().max(500).optional(),
      })
    )
    .min(1, 'At least one place is required'),
});

export type BulkSavePlacesRequest = z.infer<typeof BulkSavePlacesSchema>;
