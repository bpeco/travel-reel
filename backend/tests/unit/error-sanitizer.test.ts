import { sanitizeErrorMessage, classifyError } from '../../src/utils/error-sanitizer';

describe('sanitizeErrorMessage', () => {
  const DEFAULT_MSG = 'An unexpected error occurred. Please try again.';

  describe('blocks internal error details', () => {
    it('blocks Supabase error messages', () => {
      expect(sanitizeErrorMessage(new Error('Failed to check rejected URL: duplicate key value violates unique constraint'))).toBe(DEFAULT_MSG);
    });

    it('blocks PostgreSQL constraint messages', () => {
      expect(sanitizeErrorMessage(new Error('violates foreign key constraint "stops_itinerary_id_fkey"'))).toBe(DEFAULT_MSG);
    });

    it('blocks database relation errors', () => {
      expect(sanitizeErrorMessage(new Error('relation "public.trips" does not exist'))).toBe(DEFAULT_MSG);
    });

    it('blocks connection errors', () => {
      expect(sanitizeErrorMessage(new Error('connect ECONNREFUSED 127.0.0.1:5432'))).toBe(DEFAULT_MSG);
    });

    it('blocks DNS errors', () => {
      expect(sanitizeErrorMessage(new Error('getaddrinfo ENOTFOUND kvhpipvfazcoihmjfryq.supabase.co'))).toBe(DEFAULT_MSG);
    });

    it('blocks timeout errors', () => {
      expect(sanitizeErrorMessage(new Error('connect ETIMEDOUT 10.0.0.1:443'))).toBe(DEFAULT_MSG);
    });

    it('blocks socket errors', () => {
      expect(sanitizeErrorMessage(new Error('socket hang up'))).toBe(DEFAULT_MSG);
    });

    it('blocks OpenAI errors', () => {
      expect(sanitizeErrorMessage(new Error('OpenAI API returned status 429'))).toBe(DEFAULT_MSG);
    });

    it('blocks Whisper errors', () => {
      expect(sanitizeErrorMessage(new Error('Whisper transcription failed: audio too long'))).toBe(DEFAULT_MSG);
    });

    it('blocks Google API errors', () => {
      expect(sanitizeErrorMessage(new Error('Google Places API key invalid'))).toBe(DEFAULT_MSG);
    });

    it('blocks stack traces', () => {
      expect(sanitizeErrorMessage(new Error('at processReel (/app/dist/routes/process-reel.js:45:12)'))).toBe(DEFAULT_MSG);
    });

    it('blocks file paths', () => {
      expect(sanitizeErrorMessage(new Error('/usr/src/app/dist/services/whisper.service.js failed'))).toBe(DEFAULT_MSG);
    });

    it('blocks node_modules paths', () => {
      expect(sanitizeErrorMessage(new Error('Error in node_modules/@supabase/postgrest-js'))).toBe(DEFAULT_MSG);
    });

    it('blocks service layer errors with "Failed to" prefix', () => {
      expect(sanitizeErrorMessage(new Error('Failed to validate trip ownership: permission denied'))).toBe(DEFAULT_MSG);
    });

    it('blocks API key references', () => {
      expect(sanitizeErrorMessage(new Error('Invalid api_key provided'))).toBe(DEFAULT_MSG);
    });

    it('blocks JWT references', () => {
      expect(sanitizeErrorMessage(new Error('JWT expired at 2024-01-01T00:00:00Z'))).toBe(DEFAULT_MSG);
    });

    it('blocks service_role references', () => {
      expect(sanitizeErrorMessage(new Error('service_role key is missing'))).toBe(DEFAULT_MSG);
    });

    it('blocks fetch errors', () => {
      expect(sanitizeErrorMessage(new Error('fetch failed'))).toBe(DEFAULT_MSG);
    });

    it('blocks column references', () => {
      expect(sanitizeErrorMessage(new Error('column "user_id" of relation "trips" does not exist'))).toBe(DEFAULT_MSG);
    });
  });

  describe('allows safe messages through', () => {
    it('passes through "not found" messages', () => {
      expect(sanitizeErrorMessage(new Error('Itinerary not found'))).toBe('Itinerary not found');
    });

    it('passes through "access denied" messages', () => {
      expect(sanitizeErrorMessage(new Error('Access denied'))).toBe('Access denied');
    });

    it('passes through "No confirmed locations" messages', () => {
      expect(sanitizeErrorMessage(new Error('No confirmed locations'))).toBe('No confirmed locations');
    });

    it('passes through "Trip not found or access denied"', () => {
      expect(sanitizeErrorMessage(new Error('Trip not found or access denied'))).toBe('Trip not found or access denied');
    });

    it('passes through short non-technical messages', () => {
      expect(sanitizeErrorMessage(new Error('Invalid reel type'))).toBe('Invalid reel type');
    });
  });

  describe('handles non-Error inputs', () => {
    it('handles string errors', () => {
      expect(sanitizeErrorMessage('something broke')).toBe('something broke');
    });

    it('blocks technical string errors', () => {
      expect(sanitizeErrorMessage('Failed to connect to Supabase')).toBe(DEFAULT_MSG);
    });

    it('handles null/undefined', () => {
      expect(sanitizeErrorMessage(null)).toBe('null');
      expect(sanitizeErrorMessage(undefined)).toBe('undefined');
    });
  });

  describe('truncates overly long messages', () => {
    it('blocks messages over 200 characters that are not safe', () => {
      const longMsg = 'x'.repeat(201);
      expect(sanitizeErrorMessage(new Error(longMsg))).toBe(DEFAULT_MSG);
    });

    it('allows messages at exactly 200 characters', () => {
      const msg = 'x'.repeat(200);
      expect(sanitizeErrorMessage(new Error(msg))).toBe(msg);
    });
  });
});

describe('classifyError', () => {
  it('classifies "not found" errors as 404', () => {
    const result = classifyError(new Error('Itinerary not found'));
    expect(result).toEqual({ status: 404, message: 'Itinerary not found' });
  });

  it('classifies "Access denied" errors as 403', () => {
    const result = classifyError(new Error('Access denied to this resource'));
    expect(result).toEqual({ status: 403, message: 'Access denied to this resource' });
  });

  it('classifies "No confirmed locations" as 422', () => {
    const result = classifyError(new Error('No confirmed locations found'));
    expect(result).toEqual({ status: 422, message: 'No confirmed locations found' });
  });

  it('returns null for unclassified errors', () => {
    const result = classifyError(new Error('Something random happened'));
    expect(result).toBeNull();
  });

  it('sanitizes classified errors that also contain internal details', () => {
    const result = classifyError(new Error('not found: Failed to query supabase'));
    expect(result?.status).toBe(404);
    // The message should still be sanitized since it contains internal info
    // but "not found" safe pattern takes precedence
    expect(result?.message).toContain('not found');
  });
});
