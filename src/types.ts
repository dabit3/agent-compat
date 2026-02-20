/**
 * Agent definition for compatibility testing
 */
export interface AgentDefinition {
  name: string;
  description?: string;
  systemPrompt: string;
  tools?: ToolDefinition[];
  testCases: TestCase[];
}

/**
 * Tool definition (OpenAI function calling format)
 */
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, {
      type: string;
      description?: string;
      enum?: string[];
    }>;
    required?: string[];
  };
}

/**
 * A test case to run against each provider
 */
export interface TestCase {
  id: string;
  name: string;
  messages: Message[];
  expectations?: {
    shouldCallTool?: string;
    shouldContain?: string[];
    shouldNotContain?: string[];
    maxTokens?: number;
  };
}

/**
 * Standard message format
 */
export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

/**
 * Supported LLM providers
 */
export type Provider = 'anthropic' | 'openai' | 'google';

/**
 * Provider configuration
 */
export interface ProviderConfig {
  provider: Provider;
  model: string;
  apiKey?: string;
}

/**
 * Result from a single test run
 */
export interface TestResult {
  provider: Provider;
  model: string;
  testId: string;
  testName: string;
  response: string;
  toolCalls: ToolCall[];
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  passed: boolean;
  failures: string[];
}

/**
 * Tool call in a response
 */
export interface ToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

/**
 * Compatibility report comparing results across providers
 */
export interface CompatibilityReport {
  agentName: string;
  timestamp: string;
  providers: ProviderConfig[];
  testResults: TestResult[];
  summary: CompatibilitySummary;
  divergences: Divergence[];
}

/**
 * Summary statistics
 */
export interface CompatibilitySummary {
  totalTests: number;
  passedByProvider: Record<string, number>;
  avgLatencyByProvider: Record<string, number>;
  avgTokensByProvider: Record<string, { input: number; output: number }>;
  overallCompatibilityScore: number;
}

/**
 * Behavioral divergence between providers
 */
export interface Divergence {
  testId: string;
  testName: string;
  type: 'tool_call' | 'response_content' | 'expectation_failure';
  description: string;
  providers: {
    provider: string;
    value: string;
  }[];
}
