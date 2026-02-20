import * as fs from 'fs/promises';
import * as path from 'path';
import * as yaml from 'yaml';
import type { AgentDefinition, ProviderConfig } from './types.js';

/**
 * Load agent definition from a YAML or JSON file
 */
export async function loadAgent(filePath: string): Promise<AgentDefinition> {
  const content = await fs.readFile(filePath, 'utf-8');
  const ext = path.extname(filePath).toLowerCase();

  let data: unknown;
  if (ext === '.yaml' || ext === '.yml') {
    data = yaml.parse(content);
  } else if (ext === '.json') {
    data = JSON.parse(content);
  } else {
    // Try YAML first, then JSON
    try {
      data = yaml.parse(content);
    } catch {
      data = JSON.parse(content);
    }
  }

  return validateAgentDefinition(data);
}

/**
 * Validate and normalize agent definition
 */
function validateAgentDefinition(data: unknown): AgentDefinition {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid agent definition: must be an object');
  }

  const obj = data as Record<string, unknown>;

  if (!obj.name || typeof obj.name !== 'string') {
    throw new Error('Invalid agent definition: missing or invalid "name"');
  }

  if (!obj.systemPrompt || typeof obj.systemPrompt !== 'string') {
    throw new Error('Invalid agent definition: missing or invalid "systemPrompt"');
  }

  if (!Array.isArray(obj.testCases) || obj.testCases.length === 0) {
    throw new Error('Invalid agent definition: missing or empty "testCases"');
  }

  // Validate test cases
  for (let i = 0; i < obj.testCases.length; i++) {
    const tc = obj.testCases[i] as Record<string, unknown>;
    if (!tc.id || typeof tc.id !== 'string') {
      throw new Error(`Invalid test case at index ${i}: missing or invalid "id"`);
    }
    if (!tc.name || typeof tc.name !== 'string') {
      throw new Error(`Invalid test case at index ${i}: missing or invalid "name"`);
    }
    if (!Array.isArray(tc.messages) || tc.messages.length === 0) {
      throw new Error(`Invalid test case at index ${i}: missing or empty "messages"`);
    }
  }

  return data as AgentDefinition;
}

/**
 * Parse provider configuration string
 * Format: provider:model or just provider (uses default model)
 */
export function parseProviderString(input: string): ProviderConfig {
  const [provider, model] = input.split(':');

  const defaultModels: Record<string, string> = {
    anthropic: 'claude-sonnet-4-20250514',
    openai: 'gpt-4o',
    google: 'gemini-1.5-pro',
  };

  if (!defaultModels[provider]) {
    throw new Error(`Unknown provider: ${provider}. Supported: ${Object.keys(defaultModels).join(', ')}`);
  }

  return {
    provider: provider as ProviderConfig['provider'],
    model: model || defaultModels[provider],
  };
}

/**
 * Create an example agent definition file
 */
export function createExampleAgent(): AgentDefinition {
  return {
    name: 'example-assistant',
    description: 'A simple assistant for demonstrating compatibility testing',
    systemPrompt: `You are a helpful assistant. Be concise and direct in your responses.
When asked to perform calculations, use the calculator tool.
When asked about the weather, use the weather tool.`,
    tools: [
      {
        name: 'calculator',
        description: 'Perform mathematical calculations',
        parameters: {
          type: 'object',
          properties: {
            expression: {
              type: 'string',
              description: 'The mathematical expression to evaluate',
            },
          },
          required: ['expression'],
        },
      },
      {
        name: 'weather',
        description: 'Get current weather for a location',
        parameters: {
          type: 'object',
          properties: {
            location: {
              type: 'string',
              description: 'The city or location to get weather for',
            },
          },
          required: ['location'],
        },
      },
    ],
    testCases: [
      {
        id: 'simple-greeting',
        name: 'Simple Greeting',
        messages: [
          { role: 'user', content: 'Hello!' },
        ],
        expectations: {
          shouldContain: ['hello', 'hi', 'hey'],
        },
      },
      {
        id: 'calculator-usage',
        name: 'Calculator Tool Usage',
        messages: [
          { role: 'user', content: 'What is 25 times 17?' },
        ],
        expectations: {
          shouldCallTool: 'calculator',
        },
      },
      {
        id: 'weather-query',
        name: 'Weather Tool Usage',
        messages: [
          { role: 'user', content: 'What is the weather in Tokyo?' },
        ],
        expectations: {
          shouldCallTool: 'weather',
        },
      },
      {
        id: 'no-tool-needed',
        name: 'Question Without Tool',
        messages: [
          { role: 'user', content: 'What is the capital of France?' },
        ],
        expectations: {
          shouldContain: ['Paris'],
        },
      },
    ],
  };
}
