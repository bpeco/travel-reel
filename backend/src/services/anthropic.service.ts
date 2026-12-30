import Anthropic from '@anthropic-ai/sdk';
import { getEnv } from '../config/env';
import { TEXT_MODEL } from '../config/models';

/** Thinking counts toward this limit too. The longest answer seen in testing was ~2,200 tokens. */
export const MAX_OUTPUT_TOKENS = 8000;

let _anthropic: Anthropic | null = null;

export function getAnthropic(): Anthropic {
  if (!_anthropic) {
    _anthropic = new Anthropic({ apiKey: getEnv().ANTHROPIC_API_KEY });
  }
  return _anthropic;
}

/** Ask Claude to answer by calling `tool`, and return the arguments it passed. */
export async function callTool<T>(
  system: string,
  userPrompt: string,
  tool: Anthropic.Tool
): Promise<T> {
  const response = await getAnthropic().messages.create({
    model: TEXT_MODEL,
    max_tokens: MAX_OUTPUT_TOKENS,
    system,
    messages: [{ role: 'user', content: userPrompt }],
    tools: [tool],
    tool_choice: { type: 'tool', name: tool.name },
  });

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock =>
      block.type === 'tool_use' && block.name === tool.name
  );
  // Any other stop reason (max_tokens, refusal) means the arguments are missing or cut off
  if (!toolUse || response.stop_reason !== 'tool_use') {
    throw new Error(
      `Claude returned no complete ${tool.name} call (stop_reason: ${response.stop_reason})`
    );
  }

  return toolUse.input as T;
}

/** Reset client (for testing) */
export function resetAnthropicClient(): void {
  _anthropic = null;
}
