import type { AgentDefinition, Provider, ProviderConfig, TestResult, TestCase } from './types.js';
import type { LLMProvider } from './providers/base.js';
import { AnthropicProvider } from './providers/anthropic.js';
import { OpenAIProvider } from './providers/openai.js';
import { GoogleProvider } from './providers/google.js';

/**
 * Create an LLM provider instance
 */
export function createProvider(config: ProviderConfig): LLMProvider {
  switch (config.provider) {
    case 'anthropic':
      return new AnthropicProvider(config.model, config.apiKey);
    case 'openai':
      return new OpenAIProvider(config.model, config.apiKey);
    case 'google':
      return new GoogleProvider(config.model, config.apiKey);
    default:
      throw new Error(`Unknown provider: ${config.provider}`);
  }
}

/**
 * Run a single test case against a provider
 */
export async function runTest(
  agent: AgentDefinition,
  testCase: TestCase,
  provider: LLMProvider
): Promise<TestResult> {
  const startTime = Date.now();
  const failures: string[] = [];

  try {
    const response = await provider.complete(
      agent.systemPrompt,
      testCase.messages,
      agent.tools
    );

    const latencyMs = Date.now() - startTime;

    // Check expectations
    if (testCase.expectations) {
      const { shouldCallTool, shouldContain, shouldNotContain, maxTokens } = testCase.expectations;

      if (shouldCallTool) {
        const called = response.toolCalls.some(tc => tc.name === shouldCallTool);
        if (!called) {
          failures.push(`Expected tool call: ${shouldCallTool}`);
        }
      }

      if (shouldContain) {
        for (const phrase of shouldContain) {
          if (!response.content.toLowerCase().includes(phrase.toLowerCase())) {
            failures.push(`Response should contain: "${phrase}"`);
          }
        }
      }

      if (shouldNotContain) {
        for (const phrase of shouldNotContain) {
          if (response.content.toLowerCase().includes(phrase.toLowerCase())) {
            failures.push(`Response should not contain: "${phrase}"`);
          }
        }
      }

      if (maxTokens && response.outputTokens > maxTokens) {
        failures.push(`Response exceeded max tokens: ${response.outputTokens} > ${maxTokens}`);
      }
    }

    return {
      provider: provider.name as Provider,
      model: provider.model,
      testId: testCase.id,
      testName: testCase.name,
      response: response.content,
      toolCalls: response.toolCalls,
      latencyMs,
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      passed: failures.length === 0,
      failures,
    };
  } catch (error) {
    return {
      provider: provider.name as Provider,
      model: provider.model,
      testId: testCase.id,
      testName: testCase.name,
      response: '',
      toolCalls: [],
      latencyMs: Date.now() - startTime,
      inputTokens: 0,
      outputTokens: 0,
      passed: false,
      failures: [`Error: ${error instanceof Error ? error.message : String(error)}`],
    };
  }
}

/**
 * Run all tests for an agent across multiple providers
 */
export async function runAllTests(
  agent: AgentDefinition,
  configs: ProviderConfig[],
  options: { parallel?: boolean; onProgress?: (result: TestResult) => void } = {}
): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const providers = configs.map(c => createProvider(c));

  const tasks: Array<() => Promise<void>> = [];

  for (const testCase of agent.testCases) {
    for (const provider of providers) {
      tasks.push(async () => {
        const result = await runTest(agent, testCase, provider);
        results.push(result);
        options.onProgress?.(result);
      });
    }
  }

  if (options.parallel) {
    await Promise.all(tasks.map(t => t()));
  } else {
    for (const task of tasks) {
      await task();
    }
  }

  return results;
}
