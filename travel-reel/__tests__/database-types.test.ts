import type {
  Database,
  Itinerary,
  ItineraryInsert,
  ItineraryUpdate,
} from '../types/database.types';

/**
 * Type-level tests for database.types.ts itineraries table.
 * These verify the planned_date column is correctly typed across Row, Insert, and Update.
 */

describe('database.types.ts - itineraries planned_date', () => {
  it('Itinerary Row should include planned_date as string | null', () => {
    const row: Itinerary = {
      id: 'itin-1',
      name: 'Test Itinerary',
      trip_id: 'trip-1',
      reel_id: null,
      status: 'draft',
      planned_date: '2026-03-15',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
    };
    expect(row.planned_date).toBe('2026-03-15');
  });

  it('Itinerary Row should allow null planned_date', () => {
    const row: Itinerary = {
      id: 'itin-2',
      name: 'No Date Itinerary',
      trip_id: 'trip-1',
      reel_id: null,
      status: 'draft',
      planned_date: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
    };
    expect(row.planned_date).toBeNull();
  });

  it('ItineraryInsert should allow omitting planned_date', () => {
    const insert: ItineraryInsert = {
      name: 'New Itinerary',
      trip_id: 'trip-1',
    };
    expect(insert.planned_date).toBeUndefined();
  });

  it('ItineraryInsert should allow setting planned_date', () => {
    const insert: ItineraryInsert = {
      name: 'Dated Itinerary',
      trip_id: 'trip-1',
      planned_date: '2026-06-01',
    };
    expect(insert.planned_date).toBe('2026-06-01');
  });

  it('ItineraryUpdate should allow updating planned_date', () => {
    const update: ItineraryUpdate = {
      planned_date: '2026-07-01',
    };
    expect(update.planned_date).toBe('2026-07-01');
  });

  it('ItineraryUpdate should allow clearing planned_date to null', () => {
    const update: ItineraryUpdate = {
      planned_date: null,
    };
    expect(update.planned_date).toBeNull();
  });

  it('Database type should have planned_date in itineraries table definition', () => {
    // This verifies the field exists at the Database type level
    type ItineraryRow = Database['public']['Tables']['itineraries']['Row'];
    type PlannedDateType = ItineraryRow['planned_date'];

    // Runtime check using a typed variable
    const dateValue: PlannedDateType = '2026-01-01';
    const nullValue: PlannedDateType = null;
    expect(dateValue).toBe('2026-01-01');
    expect(nullValue).toBeNull();
  });
});
