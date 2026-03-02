import { mapGoogleTypeToCategory, APP_CATEGORIES, isValidCategory } from '../utils/categories';

describe('categories', () => {
  describe('APP_CATEGORIES', () => {
    it('should contain all 8 categories', () => {
      expect(APP_CATEGORIES).toEqual([
        'gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature', 'destination',
      ]);
    });
  });

  describe('isValidCategory', () => {
    it('should return true for valid categories', () => {
      for (const cat of APP_CATEGORIES) {
        expect(isValidCategory(cat)).toBe(true);
      }
    });

    it('should return false for invalid categories', () => {
      expect(isValidCategory('iconico')).toBe(false);
      expect(isValidCategory('cultura')).toBe(false);
      expect(isValidCategory('restaurant')).toBe(false);
      expect(isValidCategory('')).toBe(false);
    });
  });

  describe('mapGoogleTypeToCategory', () => {
    it('should map landmark Google types correctly', () => {
      expect(mapGoogleTypeToCategory('historical_landmark')).toBe('landmarks');
      expect(mapGoogleTypeToCategory('monument')).toBe('landmarks');
      expect(mapGoogleTypeToCategory('landmark')).toBe('landmarks');
      expect(mapGoogleTypeToCategory('plaza')).toBe('landmarks');
      expect(mapGoogleTypeToCategory('fountain')).toBe('landmarks');
      expect(mapGoogleTypeToCategory('historical_place')).toBe('landmarks');
      expect(mapGoogleTypeToCategory('tourist_attraction')).toBe('landmarks');
    });

    it('should map culture Google types correctly', () => {
      expect(mapGoogleTypeToCategory('museum')).toBe('culture');
      expect(mapGoogleTypeToCategory('art_gallery')).toBe('culture');
      expect(mapGoogleTypeToCategory('church')).toBe('culture');
      expect(mapGoogleTypeToCategory('performing_arts_theater')).toBe('culture');
      expect(mapGoogleTypeToCategory('library')).toBe('culture');
    });

    it('should map gastronomy Google types correctly', () => {
      expect(mapGoogleTypeToCategory('restaurant')).toBe('gastronomy');
      expect(mapGoogleTypeToCategory('cafe')).toBe('gastronomy');
      expect(mapGoogleTypeToCategory('bakery')).toBe('gastronomy');
    });

    it('should map nature Google types correctly', () => {
      expect(mapGoogleTypeToCategory('park')).toBe('nature');
      expect(mapGoogleTypeToCategory('beach')).toBe('nature');
      expect(mapGoogleTypeToCategory('national_park')).toBe('nature');
    });

    it('should map nightlife Google types correctly', () => {
      expect(mapGoogleTypeToCategory('bar')).toBe('nightlife');
      expect(mapGoogleTypeToCategory('night_club')).toBe('nightlife');
      expect(mapGoogleTypeToCategory('pub')).toBe('nightlife');
    });

    it('should map shopping Google types correctly', () => {
      expect(mapGoogleTypeToCategory('shopping_mall')).toBe('shopping');
      expect(mapGoogleTypeToCategory('clothing_store')).toBe('shopping');
      expect(mapGoogleTypeToCategory('market')).toBe('shopping');
    });

    it('should return valid fallback when provided', () => {
      expect(mapGoogleTypeToCategory('unknown_type', 'gastronomy')).toBe('gastronomy');
      expect(mapGoogleTypeToCategory('unknown_type', 'landmarks')).toBe('landmarks');
      expect(mapGoogleTypeToCategory('unknown_type', 'culture')).toBe('culture');
      expect(mapGoogleTypeToCategory('unknown_type', 'activities')).toBe('activities');
      expect(mapGoogleTypeToCategory('unknown_type', 'nature')).toBe('nature');
      expect(mapGoogleTypeToCategory('unknown_type', 'nightlife')).toBe('nightlife');
      expect(mapGoogleTypeToCategory('unknown_type', 'shopping')).toBe('shopping');
    });

    it('should return activities as default when no match and no valid fallback', () => {
      expect(mapGoogleTypeToCategory('unknown_type')).toBe('activities');
      expect(mapGoogleTypeToCategory('unknown_type', 'invalid_fallback')).toBe('activities');
    });

    it('should return activities for undefined input', () => {
      expect(mapGoogleTypeToCategory(undefined)).toBe('activities');
      expect(mapGoogleTypeToCategory(undefined, undefined)).toBe('activities');
    });

    it('should prefer mapped type over fallback', () => {
      expect(mapGoogleTypeToCategory('restaurant', 'activities')).toBe('gastronomy');
      expect(mapGoogleTypeToCategory('museum', 'shopping')).toBe('culture');
      expect(mapGoogleTypeToCategory('bar', 'gastronomy')).toBe('nightlife');
      expect(mapGoogleTypeToCategory('historical_landmark', 'nature')).toBe('landmarks');
    });
  });
});
