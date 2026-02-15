import { ExtractedPlace } from '../types/api.types';

let _pendingPlaces: ExtractedPlace[] | null = null;
let _pendingReelId: string | null = null;

export function setPendingPlaces(reelId: string, places: ExtractedPlace[]) {
  _pendingReelId = reelId;
  _pendingPlaces = places;
}

export function getPendingPlaces(): { reelId: string; places: ExtractedPlace[] } | null {
  if (!_pendingPlaces || !_pendingReelId) return null;
  return { reelId: _pendingReelId, places: _pendingPlaces };
}

export function clearPendingPlaces() {
  _pendingPlaces = null;
  _pendingReelId = null;
}
