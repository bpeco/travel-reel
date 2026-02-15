import type {
  Database,
  Itinerary,
  ItineraryInsert,
  ItineraryUpdate,
  ItineraryDayRow,
  ItineraryDayInsert,
  ItineraryDayUpdate,
  Stop,
} from '../types/database.types';

/**
 * Type-level tests for database.types.ts after multi-day restructuring.
 * Verifies:
 * - Itineraries no longer have planned_date or day_number
 * - New itinerary_days table exists with day_number, planned_date, name
 * - Stops have day_id column
 */

describe('database.types.ts - itineraries (no planned_date/day_number)', () => {
  it('Itinerary Row should have name, status, trip_id (no planned_date/day_number)', () => {
    const row: Itinerary = {
      id: 'itin-1',
      name: 'Test Itinerary',
      trip_id: 'trip-1',
      reel_id: null,
      num_days: 1,
      status: 'draft',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
    };
    expect(row.name).toBe('Test Itinerary');
    // Verify planned_date and day_number no longer exist
    expect('planned_date' in row).toBe(false);
    expect('day_number' in row).toBe(false);
  });

  it('ItineraryInsert requires name and trip_id', () => {
    const insert: ItineraryInsert = {
      name: 'New Itinerary',
      trip_id: 'trip-1',
    };
    expect(insert.name).toBe('New Itinerary');
  });

  it('ItineraryUpdate allows updating name', () => {
    const update: ItineraryUpdate = {
      name: 'Updated Name',
    };
    expect(update.name).toBe('Updated Name');
  });
});

describe('database.types.ts - itinerary_days table', () => {
  it('ItineraryDayRow has day_number, name, planned_date, itinerary_id', () => {
    const row: ItineraryDayRow = {
      id: 'day-1',
      itinerary_id: 'itin-1',
      day_number: 1,
      name: 'Day 1 - Paris',
      planned_date: '2026-06-15',
      created_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
    };
    expect(row.day_number).toBe(1);
    expect(row.name).toBe('Day 1 - Paris');
    expect(row.planned_date).toBe('2026-06-15');
  });

  it('ItineraryDayRow allows null name and planned_date', () => {
    const row: ItineraryDayRow = {
      id: 'day-2',
      itinerary_id: 'itin-1',
      day_number: 2,
      name: null,
      planned_date: null,
      created_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
    };
    expect(row.name).toBeNull();
    expect(row.planned_date).toBeNull();
  });

  it('ItineraryDayInsert requires itinerary_id and day_number', () => {
    const insert: ItineraryDayInsert = {
      itinerary_id: 'itin-1',
      day_number: 1,
    };
    expect(insert.day_number).toBe(1);
    expect(insert.name).toBeUndefined();
  });

  it('ItineraryDayInsert allows setting name and planned_date', () => {
    const insert: ItineraryDayInsert = {
      itinerary_id: 'itin-1',
      day_number: 1,
      name: 'Paris Day',
      planned_date: '2026-06-01',
    };
    expect(insert.name).toBe('Paris Day');
    expect(insert.planned_date).toBe('2026-06-01');
  });

  it('ItineraryDayUpdate allows updating name and planned_date', () => {
    const update: ItineraryDayUpdate = {
      name: 'Updated Day Name',
      planned_date: '2026-07-01',
    };
    expect(update.name).toBe('Updated Day Name');
    expect(update.planned_date).toBe('2026-07-01');
  });

  it('Database type should have itinerary_days table', () => {
    type DayRow = Database['public']['Tables']['itinerary_days']['Row'];
    type DayNumberType = DayRow['day_number'];
    type NameType = DayRow['name'];
    type PlannedDateType = DayRow['planned_date'];

    const dayNum: DayNumberType = 1;
    const name: NameType = 'Day 1';
    const nameNull: NameType = null;
    const date: PlannedDateType = '2026-06-01';
    const dateNull: PlannedDateType = null;

    expect(dayNum).toBe(1);
    expect(name).toBe('Day 1');
    expect(nameNull).toBeNull();
    expect(date).toBe('2026-06-01');
    expect(dateNull).toBeNull();
  });
});

describe('database.types.ts - stops has day_id', () => {
  it('Stop Row has day_id column', () => {
    const stop: Stop = {
      id: 'stop-1',
      itinerary_id: 'itin-1',
      day_id: 'day-1',
      location_id: 'loc-1',
      order_index: 0,
      user_notes: null,
      created_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
      removed_at: null,
    };
    expect(stop.day_id).toBe('day-1');
  });

  it('Stop Row allows null day_id', () => {
    const stop: Stop = {
      id: 'stop-2',
      itinerary_id: 'itin-1',
      day_id: null,
      location_id: 'loc-2',
      order_index: 1,
      user_notes: null,
      created_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
      removed_at: null,
    };
    expect(stop.day_id).toBeNull();
  });
});
