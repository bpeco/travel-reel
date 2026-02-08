import { Annotation, MessagesAnnotation } from "@langchain/langgraph";

export const AgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
  userId: Annotation<string>(),
  activeTripId: Annotation<string | null>({ default: () => null, reducer: (_, b) => b }),
  activeTripName: Annotation<string | null>({ default: () => null, reducer: (_, b) => b }),
  isDraftMode: Annotation<boolean>({ default: () => false, reducer: (_, b) => b }),
});

export type AgentStateType = typeof AgentState.State;
