import OpenAI from 'openai';
import type { LLMProvider, LLMResponse } from './base.js';
import type { Message, ToolDefinition, ToolCall } from '../types.js';

export class OpenAIProvider implements LLMProvider {
  name = 'openai';
  model: string;
  private client: OpenAI;

  constructor(model: string = 'gpt-4o', apiKey?: string) {
    this.model = model;
    this.client = new OpenAI({
      apiKey: apiKey || process.env.OPENAI_API_KEY,
    });
  }

  async complete(
    systemPrompt: string,
    messages: Message[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse> {
    const openaiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
      ...messages.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    ];

    const openaiTools: OpenAI.Chat.ChatCompletionTool[] | undefined = tools?.map(t => ({
      type: 'function' as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: openaiMessages,
      tools: openaiTools,
      max_tokens: 1024,
    });

    const choice = response.choices[0];
    const toolCalls: ToolCall[] = [];

    if (choice.message.tool_calls) {
      for (const tc of choice.message.tool_calls) {
        try {
          toolCalls.push({
            name: tc.function.name,
            arguments: JSON.parse(tc.function.arguments),
          });
        } catch {
          toolCalls.push({
            name: tc.function.name,
            arguments: { raw: tc.function.arguments },
          });
        }
      }
    }

    return {
      content: choice.message.content || '',
      toolCalls,
      inputTokens: response.usage?.prompt_tokens || 0,
      outputTokens: response.usage?.completion_tokens || 0,
    };
  }
}
