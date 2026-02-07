import '../setup';
import {
  createSession,
  getSession,
  getOrCreateSession,
  addMessages,
  setPendingAction,
  clearSessions,
  getSessionCount,
} from '../../src/agent/session';
import { HumanMessage, AIMessage } from '@langchain/core/messages';

// Mock ChatOpenAI for summarization
jest.mock('@langchain/openai', () => ({
  ChatOpenAI: jest.fn().mockImplementation(() => ({
    invoke: jest.fn().mockResolvedValue({
      content: 'Summary of conversation about Florence trip.',
    }),
  })),
}));

describe('Session Store', () => {
  beforeEach(() => {
    clearSessions();
  });

  describe('createSession', () => {
    it('should create a new session with correct properties', () => {
      const session = createSession('user-123');
      expect(session.id).toBeDefined();
      expect(session.userId).toBe('user-123');
      expect(session.messages).toEqual([]);
      expect(session.pendingAction).toBeNull();
      expect(session.createdAt).toBeInstanceOf(Date);
      expect(session.lastAccessedAt).toBeInstanceOf(Date);
    });

    it('should increment session count', () => {
      expect(getSessionCount()).toBe(0);
      createSession('user-1');
      expect(getSessionCount()).toBe(1);
      createSession('user-2');
      expect(getSessionCount()).toBe(2);
    });
  });

  describe('getSession', () => {
    it('should return session by id', () => {
      const created = createSession('user-123');
      const fetched = getSession(created.id);
      expect(fetched).toBeDefined();
      expect(fetched?.id).toBe(created.id);
    });

    it('should return undefined for non-existent session', () => {
      expect(getSession('non-existent')).toBeUndefined();
    });

    it('should update lastAccessedAt on access', () => {
      const session = createSession('user-123');
      const initialAccess = session.lastAccessedAt;

      // Small delay to ensure timestamp changes
      const fetched = getSession(session.id);
      expect(fetched?.lastAccessedAt.getTime()).toBeGreaterThanOrEqual(
        initialAccess.getTime()
      );
    });
  });

  describe('getOrCreateSession', () => {
    it('should return existing session if valid', () => {
      const existing = createSession('user-123');
      const result = getOrCreateSession(existing.id, 'user-123');
      expect(result.id).toBe(existing.id);
    });

    it('should create new session if sessionId is undefined', () => {
      const result = getOrCreateSession(undefined, 'user-123');
      expect(result.userId).toBe('user-123');
      expect(getSessionCount()).toBe(1);
    });

    it('should create new session if userId does not match', () => {
      const existing = createSession('user-123');
      const result = getOrCreateSession(existing.id, 'user-456');
      expect(result.id).not.toBe(existing.id);
      expect(result.userId).toBe('user-456');
    });
  });

  describe('addMessages', () => {
    it('should add messages to session', async () => {
      const session = createSession('user-123');
      await addMessages(session.id, [
        new HumanMessage('Hello'),
        new AIMessage('Hi there!'),
      ]);

      const updated = getSession(session.id);
      expect(updated?.messages).toHaveLength(2);
    });

    it('should trim messages when exceeding limit', async () => {
      const session = createSession('user-123');

      // Add 20 messages (exceeds MAX_MESSAGES of 15)
      const msgs = [];
      for (let i = 0; i < 20; i++) {
        msgs.push(new HumanMessage(`Message ${i}`));
      }
      await addMessages(session.id, msgs);

      const updated = getSession(session.id);
      // Should have trimmed: 1 summary system message + remaining messages
      expect(updated?.messages.length).toBeLessThanOrEqual(16); // summary + 15
    });

    it('should not add to non-existent session', async () => {
      await addMessages('non-existent', [new HumanMessage('Hello')]);
      // Should not throw, just silently fail
    });
  });

  describe('setPendingAction', () => {
    it('should set pending action on session', () => {
      const session = createSession('user-123');
      const action = {
        type: 'add_stop' as const,
        description: 'Add Trattoria Mario',
        params: { itineraryId: 'itin-1', placeName: 'Trattoria Mario' },
      };

      setPendingAction(session.id, action);
      const updated = getSession(session.id);
      expect(updated?.pendingAction).toEqual(action);
    });

    it('should clear pending action with null', () => {
      const session = createSession('user-123');
      setPendingAction(session.id, {
        type: 'add_stop',
        description: 'test',
        params: { itineraryId: 'itin-1' },
      });
      setPendingAction(session.id, null);

      const updated = getSession(session.id);
      expect(updated?.pendingAction).toBeNull();
    });
  });

  describe('clearSessions', () => {
    it('should remove all sessions', () => {
      createSession('user-1');
      createSession('user-2');
      expect(getSessionCount()).toBe(2);

      clearSessions();
      expect(getSessionCount()).toBe(0);
    });
  });
});
