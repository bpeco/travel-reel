// Set test environment variables before any imports
process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.OPENAI_API_KEY = 'sk-test-key';
process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
process.env.GOOGLE_PLACES_API_KEY = 'test-google-places-key';
process.env.INTERNAL_API_SECRET = 'test-internal-secret';
process.env.SCOUT_API_URL = 'http://localhost:3001';

// Mock auth middleware globally — allows all requests through with a test userId.
// Individual test files can override this mock or spy on it as needed.
jest.mock('../src/middleware/auth', () => {
  const allow = async (request: Record<string, unknown>) => {
    request.userId = '660e8400-e29b-41d4-a716-446655440000';
  };
  return {
    authMiddleware: jest.fn(allow),
    strictAuthMiddleware: jest.fn(allow),
    resetAuthClient: jest.fn(),
  };
});
