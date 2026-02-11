import { StateGraph } from "@langchain/langgraph";
// @ts-ignore - subpath export not resolved with commonjs moduleResolution
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { ChatOpenAI } from "@langchain/openai";
import { AIMessage } from "@langchain/core/messages";
import { AgentState } from "./state";
import { allTools } from "./tools";
import { SYSTEM_PROMPT } from "./prompts";

const llm = new ChatOpenAI({
  model: "gpt-4.1-mini",
  temperature: 0.7,
}).bindTools(allTools);

// Agent node: calls the LLM with system prompt + messages
async function agentNode(
  state: typeof AgentState.State,
  config?: any
) {
  const { messages } = state;

  const response = await llm.invoke(
    [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    config
  );

  return { messages: [response] };
}

// Conditional edge: should we continue to tools or end?
function shouldContinue(state: typeof AgentState.State) {
  const lastMessage = state.messages[state.messages.length - 1];

  if (
    lastMessage instanceof AIMessage &&
    lastMessage.tool_calls &&
    lastMessage.tool_calls.length > 0
  ) {
    return "tools";
  }

  return "__end__";
}

// Build the graph
const toolNode = new ToolNode(allTools);

const workflow = new StateGraph(AgentState)
  .addNode("agent", agentNode)
  .addNode("tools", toolNode)
  .addEdge("__start__", "agent")
  .addConditionalEdges("agent", shouldContinue, {
    tools: "tools",
    __end__: "__end__",
  })
  .addEdge("tools", "agent");

export const graph = workflow.compile();
