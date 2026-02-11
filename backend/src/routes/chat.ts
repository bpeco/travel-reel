import { FastifyInstance } from 'fastify';
import { HumanMessage, AIMessage, ToolMessage } from '@langchain/core/messages';
import { ChatRequestSchema, PendingAction } from '../types/chat.types';
import { authMiddleware } from '../middleware/auth';
import {
  getOrCreateSession,
  addMessages,
  setPendingAction,
} from '../agent/session';
import { graph } from '../agent/graph';
import { executeConfirmedAction } from '../agent/actions';
import { chatRateLimiter } from '../agent/rate-limiter';
import { runInputGuardrails, logAudit } from '../agent/guardrails';

const ENABLE_PYTHON_SCOUT = process.env.ENABLE_PYTHON_SCOUT === 'true';
const PYTHON_SERVICE_URL = process.env.PYTHON_SERVICE_URL || 'http://localhost:3001';

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`(.+?)`/g, '$1');
}

export async function chatRoute(app: FastifyInstance): Promise<void> {
  app.post('/chat', { preHandler: authMiddleware }, async (request, reply) => {
    const userId = (request as any).userId as string;

    // --- Python Scout proxy ---
    if (ENABLE_PYTHON_SCOUT) {
      try {
        const proxyResponse = await fetch(`${PYTHON_SERVICE_URL}/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': request.headers.authorization || '',
            'X-User-Id': (request as any).userId,
          },
          body: JSON.stringify(request.body),
        });

        const proxyData = await proxyResponse.json();
        return reply.status(proxyResponse.status).send(proxyData);
      } catch (proxyError) {
        app.log.warn({ proxyError }, 'Python Scout proxy failed, falling back to JS agent');
        // Fall through to JS agent
      }
    }

    // Validate request body
    const parseResult = ChatRequestSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { message, sessionId, tripContext, confirmAction } = parseResult.data;

    // --- Rate limit check ---
    const rateResult = chatRateLimiter.check(userId);
    if (!rateResult.allowed) {
      logAudit({
        event: 'rate_limited',
        userId,
        sessionId: sessionId || undefined,
        detail: { retryAfterMs: rateResult.retryAfterMs },
        timestamp: new Date().toISOString(),
      });
      return reply.status(429).send({
        error: "You're sending messages too quickly. Please wait a moment.",
        retryAfterMs: rateResult.retryAfterMs,
      });
    }

    try {
      // Get or create session
      const session = getOrCreateSession(sessionId, userId);

      // Handle action confirmation flow
      if (confirmAction) {
        const { confirmed, action } = confirmAction;

        // Clear pending action
        setPendingAction(session.id, null);

        if (confirmed) {
          const resultMsg = await executeConfirmedAction(
            action as PendingAction,
            userId
          );

          logAudit({
            event: 'action_confirmed',
            userId,
            sessionId: session.id,
            detail: { actionType: (action as PendingAction).type },
            timestamp: new Date().toISOString(),
          });

          // Add confirmation exchange to session
          await addMessages(session.id, [
            new HumanMessage('Yes, confirmed.'),
            new AIMessage(resultMsg),
          ]);

          return reply.send({
            response: resultMsg,
            sessionId: session.id,
          });
        } else {
          logAudit({
            event: 'action_cancelled',
            userId,
            sessionId: session.id,
            detail: { actionType: (action as PendingAction).type },
            timestamp: new Date().toISOString(),
          });

          const cancelMsg = "No problem! I've cancelled that action. What else can I help you with?";
          await addMessages(session.id, [
            new HumanMessage('No, cancel.'),
            new AIMessage(cancelMsg),
          ]);

          return reply.send({
            response: cancelMsg,
            sessionId: session.id,
          });
        }
      }

      // --- Input guardrails ---
      const guardrailResult = runInputGuardrails(message);
      if (!guardrailResult.passed) {
        logAudit({
          event: 'guardrail_blocked',
          userId,
          sessionId: session.id,
          detail: { failedCheck: guardrailResult.failedCheck },
          timestamp: new Date().toISOString(),
        });

        const deflection =
          guardrailResult.failedCheck === 'topic_boundary'
            ? "I'm your travel assistant! I can help with trip planning, finding places, and managing your itineraries. What travel plans can I help with?"
            : "I'm here to help with your travel plans! What destinations or trips would you like to explore?";

        await addMessages(session.id, [
          new HumanMessage(message),
          new AIMessage(deflection),
        ]);

        return reply.send({
          response: deflection,
          sessionId: session.id,
        });
      }

      // Use sanitized message from here on
      const sanitizedMessage = guardrailResult.sanitizedMessage;

      // Normal message flow
      const userMessage = new HumanMessage(sanitizedMessage);

      // Determine draft mode
      const isDraftMode = !!(tripContext?.isCreationMode);

      // Build context hint if trip context provided
      let contextHint = '';
      if (tripContext) {
        if (tripContext.isCreationMode) {
          // Draft mode: itinerary not yet in database
          contextHint = `\n[DRAFT MODE — This itinerary does NOT exist in the database yet. The user is previewing stops extracted from a reel before confirming.`
            + `\nTrip ID: ${tripContext.tripId}`
            + `\nItinerary name: "${tripContext.itineraryName || 'Untitled'}"`
            + (tripContext.stopsContext
                ? `\nCurrent draft stops:\n${tripContext.stopsContext}`
                : `\nNo stops confirmed yet.`)
            + `\n\nIMPORTANT: Do NOT call get_itinerary_details, get_trip_details, or get_user_trips — the data above IS the current state.`
            + `\nTo add a stop: use search_nearby_places to find it, then call add_stop_to_itinerary with itineraryId="00000000-0000-0000-0000-000000000000".`
            + `\nTo remove a stop: call remove_stop_from_itinerary with itineraryId="00000000-0000-0000-0000-000000000000" and stopId="00000000-0000-0000-0000-000000000000" plus the stop name.]`;
        } else {
          // User is viewing a specific itinerary — be directive
          if (tripContext.itineraryId) {
            contextHint = `\n[Context: User is viewing itinerary "${tripContext.itineraryName}" (ID: ${tripContext.itineraryId})`
              + ` in trip "${tripContext.tripName || 'Untitled'}" (ID: ${tripContext.tripId}).`
              + `\n\nIMPORTANT: The user is asking about THIS specific itinerary.`
              + ` Start by calling get_itinerary_details with itineraryId="${tripContext.itineraryId}"`
              + ` to see the full stops list. Do NOT call get_trip_details unless the user explicitly`
              + ` asks about other itineraries in this trip.]`;
          } else {
            // User is viewing a trip (no specific itinerary) — general context
            contextHint = `\n[Context: User is viewing`;
            if (tripContext.tripName) {
              contextHint += ` trip "${tripContext.tripName}" (ID: ${tripContext.tripId})`;
            } else {
              contextHint += ` trip (ID: ${tripContext.tripId})`;
            }
            contextHint += ']';
          }
        }
      }

      const messageWithContext = contextHint
        ? new HumanMessage(sanitizedMessage + contextHint)
        : userMessage;

      // Invoke the LangGraph agent
      const result = await graph.invoke(
        {
          messages: [...session.messages, messageWithContext],
          userId,
        },
        {
          configurable: { userId, isDraftMode },
        }
      );

      // Extract the final AI message
      const allMessages = result.messages;
      const lastAIMessage = [...allMessages]
        .reverse()
        .find((m: any) => m instanceof AIMessage);

      const responseText = stripMarkdown(
        typeof lastAIMessage?.content === 'string'
          ? lastAIMessage.content
          : 'I apologize, but I had trouble processing that. Could you try again?'
      );

      // Check for pending actions in tool messages
      let pendingAction: PendingAction | undefined;
      for (const msg of allMessages) {
        if (msg instanceof ToolMessage) {
          const content =
            typeof msg.content === 'string' ? msg.content : '';
          if (content.includes('__pending_action__')) {
            try {
              const parsed = JSON.parse(content);
              if (parsed.__pending_action__) {
                pendingAction = {
                  type: parsed.type,
                  description: parsed.description,
                  params: parsed.params,
                };
              }
            } catch {
              // Not valid JSON, skip
            }
          }
        }
      }

      // Log tool calls for audit
      for (const msg of allMessages) {
        if (msg instanceof ToolMessage) {
          logAudit({
            event: 'tool_call',
            userId,
            sessionId: session.id,
            detail: { toolName: msg.name },
            timestamp: new Date().toISOString(),
          });
        }
      }

      // Store pending action in session
      if (pendingAction) {
        setPendingAction(session.id, pendingAction);
      }

      // Add the user message and AI response to session history
      await addMessages(session.id, [userMessage, new AIMessage(responseText)]);

      return reply.send({
        response: responseText,
        sessionId: session.id,
        ...(pendingAction && { pendingAction }),
      });
    } catch (error) {
      app.log.error({ error, userId }, 'Chat request failed');
      return reply.status(500).send({
        error: 'Failed to process chat message. Please try again.',
      });
    }
  });
}
