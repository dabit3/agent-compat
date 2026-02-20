import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import type { LLMProvider, LLMResponse } from './base.js';
import type { Message, ToolDefinition, ToolCall } from '../types.js';

export class GoogleProvider implements LLMProvider {
  name = 'google';
  model: string;
  private client: GoogleGenerativeAI;

  constructor(model: string = 'gemini-1.5-pro', apiKey?: string) {
    this.model = model;
    this.client = new GoogleGenerativeAI(apiKey || process.env.GOOGLE_API_KEY || '');
  }

  private convertType(type: string): SchemaType {
    const typeMap: Record<string, SchemaType> = {
      string: SchemaType.STRING,
      number: SchemaType.NUMBER,
      integer: SchemaType.INTEGER,
      boolean: SchemaType.BOOLEAN,
      array: SchemaType.ARRAY,
      object: SchemaType.OBJECT,
    };
    return typeMap[type] || SchemaType.STRING;
  }

  async complete(
    systemPrompt: string,
    messages: Message[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse> {
    const genModel = this.client.getGenerativeModel({
      model: this.model,
      systemInstruction: systemPrompt,
    });

    const geminiTools = tools?.map(t => ({
      functionDeclarations: [{
        name: t.name,
        description: t.description,
        parameters: {
          type: SchemaType.OBJECT,
          properties: Object.fromEntries(
            Object.entries(t.parameters.properties).map(([key, value]) => [
              key,
              {
                type: this.convertType(value.type),
                description: value.description,
                enum: value.enum,
              },
            ])
          ),
          required: t.parameters.required,
        },
      }],
    }));

    const history = messages.slice(0, -1).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const lastMessage = messages[messages.length - 1];

    const chat = genModel.startChat({
      history,
      tools: geminiTools,
    });

    const result = await chat.sendMessage(lastMessage.content);
    const response = result.response;

    const toolCalls: ToolCall[] = [];
    let content = '';

    for (const candidate of response.candidates || []) {
      for (const part of candidate.content.parts) {
        if ('text' in part && part.text) {
          content += part.text;
        } else if ('functionCall' in part && part.functionCall) {
          const fc = part.functionCall;
          toolCalls.push({
            name: fc.name,
            arguments: fc.args as Record<string, unknown>,
          });
        }
      }
    }

    const usage = response.usageMetadata;

    return {
      content,
      toolCalls,
      inputTokens: usage?.promptTokenCount || 0,
      outputTokens: usage?.candidatesTokenCount || 0,
    };
  }
}
