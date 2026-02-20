import type { Message, ToolDefinition, ToolCall } from '../types.js';

/**
 * Response from an LLM provider
 */
export interface LLMResponse {
  content: string;
  toolCalls: ToolCall[];
  inputTokens: number;
  outputTokens: number;
}

/**
 * Base interface for LLM providers
 */
export interface LLMProvider {
  name: string;
  model: string;
  
  /**
   * Send a completion request to the provider
   */
  complete(
    systemPrompt: string,
    messages: Message[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse>;
}
