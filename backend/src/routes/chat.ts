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

export async function chatRoute(app: FastifyInstance): Promise<void> {
  app.post('/chat', { preHandler: authMiddleware }, async (request, reply) => {
    const userId = (request as any).userId as string;

    // Validate request body
    const parseResult = ChatRequestSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { message, sessionId, tripContext, confirmAction } = parseResult.data;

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

      // Normal message flow
      const userMessage = new HumanMessage(message);

      // Build context hint if trip context provided
      let contextHint = '';
      if (tripContext) {
        if (tripContext.isCreationMode && tripContext.stopsContext) {
          // Draft mode: itinerary not yet in database
          contextHint = `\n[DRAFT MODE — This itinerary does NOT exist in the database yet. The user is previewing stops extracted from a reel before confirming.`
            + `\nTrip ID: ${tripContext.tripId}`
            + `\nItinerary name: "${tripContext.itineraryName || 'Untitled'}"`
            + `\nCurrent draft stops:\n${tripContext.stopsContext}`
            + `\n\nIMPORTANT: Do NOT call get_itinerary_details, get_trip_details, or get_user_trips — the data above IS the current state.`
            + `\nTo add a stop: use search_nearby_places to find it, then call add_stop_to_itinerary with itineraryId="00000000-0000-0000-0000-000000000000".`
            + `\nTo remove a stop: call remove_stop_from_itinerary with itineraryId="00000000-0000-0000-0000-000000000000" and stopId="00000000-0000-0000-0000-000000000000" plus the stop name.]`;
        } else {
          contextHint = `\n[Context: User is viewing`;
          if (tripContext.tripName) {
            contextHint += ` trip "${tripContext.tripName}" (ID: ${tripContext.tripId})`;
          } else {
            contextHint += ` trip (ID: ${tripContext.tripId})`;
          }
          if (tripContext.itineraryId) {
            contextHint += `, itinerary "${tripContext.itineraryName}" (ID: ${tripContext.itineraryId})`;
          }
          contextHint += ']';
        }
      }

      const messageWithContext = contextHint
        ? new HumanMessage(message + contextHint)
        : userMessage;

      // Invoke the LangGraph agent
      const result = await graph.invoke(
        {
          messages: [...session.messages, messageWithContext],
          userId,
        },
        {
          configurable: { userId },
        }
      );

      // Extract the final AI message
      const allMessages = result.messages;
      const lastAIMessage = [...allMessages]
        .reverse()
        .find((m: any) => m instanceof AIMessage);

      const responseText =
        typeof lastAIMessage?.content === 'string'
          ? lastAIMessage.content
          : 'I apologize, but I had trouble processing that. Could you try again?';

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
