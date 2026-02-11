import { v4 as uuidv4 } from 'uuid';
import {
  BaseMessage,
  HumanMessage,
  AIMessage,
  SystemMessage,
} from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { PendingAction } from '../types/chat.types';

const MAX_MESSAGES = 15;
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export interface ChatSession {
  id: string;
  userId: string;
  messages: BaseMessage[];
  pendingAction: PendingAction | null;
  createdAt: Date;
  lastAccessedAt: Date;
}

const sessions = new Map<string, ChatSession>();
let cleanupTimer: ReturnType<typeof setInterval> | null = null;

export function startSessionCleanup(): void {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (now - session.lastAccessedAt.getTime() > SESSION_TTL_MS) {
        sessions.delete(id);
      }
    }
  }, CLEANUP_INTERVAL_MS);
}

export function stopSessionCleanup(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

export function getSession(sessionId: string): ChatSession | undefined {
  const session = sessions.get(sessionId);
  if (session) {
    session.lastAccessedAt = new Date();
  }
  return session;
}

export function createSession(userId: string): ChatSession {
  const session: ChatSession = {
    id: uuidv4(),
    userId,
    messages: [],
    pendingAction: null,
    createdAt: new Date(),
    lastAccessedAt: new Date(),
  };
  sessions.set(session.id, session);
  return session;
}

export function getOrCreateSession(
  sessionId: string | undefined,
  userId: string
): ChatSession {
  if (sessionId) {
    const existing = getSession(sessionId);
    if (existing && existing.userId === userId) {
      return existing;
    }
  }
  return createSession(userId);
}

/**
 * Add messages to session, trimming to MAX_MESSAGES.
 * When trimming, older messages are summarized into a single system message.
 */
export async function addMessages(
  sessionId: string,
  newMessages: BaseMessage[]
): Promise<void> {
  const session = sessions.get(sessionId);
  if (!session) return;

  session.messages.push(...newMessages);
  session.lastAccessedAt = new Date();

  // Trim if over limit
  if (session.messages.length > MAX_MESSAGES) {
    const overflow = session.messages.length - MAX_MESSAGES;
    const toSummarize = session.messages.slice(0, overflow);
    const toKeep = session.messages.slice(overflow);

    try {
      const summary = await summarizeMessages(toSummarize);
      session.messages = [
        new SystemMessage(`[Previous conversation summary: ${summary}]`),
        ...toKeep,
      ];
    } catch {
      // If summarization fails, just keep the most recent messages
      session.messages = toKeep;
    }
  }
}

export function setPendingAction(
  sessionId: string,
  action: PendingAction | null
): void {
  const session = sessions.get(sessionId);
  if (session) {
    session.pendingAction = action;
    session.lastAccessedAt = new Date();
  }
}

async function summarizeMessages(messages: BaseMessage[]): Promise<string> {
  const llm = new ChatOpenAI({
    model: 'gpt-4.1-mini',
    temperature: 0,
    maxTokens: 200,
  });

  const conversationText = messages
    .map((m) => {
      const role =
        m instanceof HumanMessage
          ? 'User'
          : m instanceof AIMessage
          ? 'Assistant'
          : 'System';
      return `${role}: ${m.content}`;
    })
    .join('\n');

  const result = await llm.invoke([
    new SystemMessage(
      'Summarize this conversation in 2-3 concise sentences, preserving key context like trip names, locations mentioned, and actions taken.'
    ),
    new HumanMessage(conversationText),
  ]);

  return typeof result.content === 'string'
    ? result.content
    : JSON.stringify(result.content);
}

/** Clear all sessions (for testing) */
export function clearSessions(): void {
  sessions.clear();
}

/** Get session count (for testing/monitoring) */
export function getSessionCount(): number {
  return sessions.size;
}
