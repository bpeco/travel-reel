import { mapGoogleTypeToCategory } from '../utils/categories';

describe('categories', () => {
  describe('mapGoogleTypeToCategory', () => {
    it('should map known Google types correctly', () => {
      expect(mapGoogleTypeToCategory('restaurant')).toBe('gastronomia');
      expect(mapGoogleTypeToCategory('museum')).toBe('cultura');
      expect(mapGoogleTypeToCategory('park')).toBe('naturaleza');
      expect(mapGoogleTypeToCategory('tourist_attraction')).toBe('iconico');
      expect(mapGoogleTypeToCategory('shopping_mall')).toBe('compras');
    });

    it('should map additional Google types correctly', () => {
      expect(mapGoogleTypeToCategory('cafe')).toBe('gastronomia');
      expect(mapGoogleTypeToCategory('art_gallery')).toBe('cultura');
      expect(mapGoogleTypeToCategory('beach')).toBe('naturaleza');
      expect(mapGoogleTypeToCategory('landmark')).toBe('iconico');
      expect(mapGoogleTypeToCategory('clothing_store')).toBe('compras');
    });

    it('should return valid fallback when provided', () => {
      expect(mapGoogleTypeToCategory('unknown_type', 'gastronomia')).toBe('gastronomia');
      expect(mapGoogleTypeToCategory('unknown_type', 'cultura')).toBe('cultura');
      expect(mapGoogleTypeToCategory('unknown_type', 'naturaleza')).toBe('naturaleza');
      expect(mapGoogleTypeToCategory('unknown_type', 'iconico')).toBe('iconico');
      expect(mapGoogleTypeToCategory('unknown_type', 'compras')).toBe('compras');
    });

    it('should return iconico as default when no match and no valid fallback', () => {
      expect(mapGoogleTypeToCategory('unknown_type')).toBe('iconico');
      expect(mapGoogleTypeToCategory('unknown_type', 'invalid_fallback')).toBe('iconico');
    });

    it('should return iconico for undefined input', () => {
      expect(mapGoogleTypeToCategory(undefined)).toBe('iconico');
      expect(mapGoogleTypeToCategory(undefined, undefined)).toBe('iconico');
    });

    it('should prefer mapped type over fallback', () => {
      expect(mapGoogleTypeToCategory('restaurant', 'cultura')).toBe('gastronomia');
      expect(mapGoogleTypeToCategory('museum', 'compras')).toBe('cultura');
    });
  });
});
