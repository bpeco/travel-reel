"""LangGraph StateGraph for the Scout AI agent."""

from __future__ import annotations

import logging
from typing import Any

from langchain_core.messages import AIMessage, SystemMessage, ToolMessage
from langchain_openai import ChatOpenAI
from langgraph.graph import StateGraph
from langgraph.prebuilt import ToolNode

logger = logging.getLogger(__name__)

from app.agent.prompts import SYSTEM_PROMPT
from app.agent.state import AgentState
from app.agent.tools.add_stop import add_stop_to_itinerary
from app.agent.tools.create_itinerary import create_itinerary
from app.agent.tools.get_itinerary_details import get_itinerary_details
from app.agent.tools.get_trip_details import get_trip_details
from app.agent.tools.get_trip_places import get_trip_places
from app.agent.tools.get_user_trips import get_user_trips
from app.agent.tools.move_stop import move_stop_between_days
from app.agent.tools.remove_stop import remove_stop_from_itinerary
from app.agent.tools.search_nearby_places import search_nearby_places

all_tools = [
    get_user_trips,
    get_trip_details,
    get_itinerary_details,
    get_trip_places,
    search_nearby_places,
    add_stop_to_itinerary,
    remove_stop_from_itinerary,
    move_stop_between_days,
    create_itinerary,
]

llm = ChatOpenAI(model="gpt-4.1-mini", temperature=0.5).bind_tools(all_tools)


async def agent_node(state: AgentState, config: dict[str, Any] | None = None) -> dict:
    """Invoke the LLM with system prompt + conversation messages."""
    messages = state["messages"]
    response = await llm.ainvoke(
        [SystemMessage(content=SYSTEM_PROMPT), *messages],
        config=config,
    )

    # Log LLM tool-call decisions for debugging
    if hasattr(response, "tool_calls") and response.tool_calls:
        for tc in response.tool_calls:
            logger.info(
                "[agent] Tool call decision: tool=%s args=%s",
                tc["name"],
                {k: v for k, v in tc.get("args", {}).items() if k != "config"},
            )
    else:
        preview = (str(response.content) or "")[:150]
        logger.info("[agent] Text response (no tool calls): %s", preview)

    return {"messages": [response]}


def should_continue(state: AgentState) -> str:
    """Decide whether to call tools or end."""
    last_message = state["messages"][-1]
    if (
        isinstance(last_message, AIMessage)
        and hasattr(last_message, "tool_calls")
        and last_message.tool_calls
    ):
        return "tools"
    return "__end__"


def after_tools(state: AgentState) -> str:
    """After tools execute, skip LLM if a pending action was returned."""
    for msg in reversed(state["messages"]):
        if not isinstance(msg, ToolMessage):
            break
        content = str(msg.content) if msg.content else ""
        if "__pending_action__" in content:
            return "__end__"
    return "agent"


# Build the graph
tool_node = ToolNode(all_tools)

workflow = StateGraph(AgentState)
workflow.add_node("agent", agent_node)
workflow.add_node("tools", tool_node)
workflow.set_entry_point("agent")
workflow.add_conditional_edges("agent", should_continue, {"tools": "tools", "__end__": "__end__"})
workflow.add_conditional_edges("tools", after_tools, {"agent": "agent", "__end__": "__end__"})

graph = workflow.compile()
