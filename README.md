# agent-compat

Test AI agent definitions for behavioral compatibility across LLM providers.

## The Problem

AI agents behave differently across LLM providers. A system prompt that works perfectly with Claude might produce unexpected results with GPT-4 or Gemini. Tool calling patterns differ. Response styles vary. What passes your tests on one provider might fail on another.

This creates problems when:
- You want to support multiple LLM backends for flexibility or cost optimization
- You're migrating from one provider to another
- You need to verify consistent behavior across model updates
- You want confidence that your agent works reliably regardless of the underlying model

## The Solution

`agent-compat` runs the same test cases against multiple LLM providers and generates a compatibility report showing:
- Which providers pass your expectations
- Where behavior diverges (different tool calls, response patterns)
- Performance differences (latency, token usage)
- An overall compatibility score

## Installation

```bash
npm install -g agent-compat
```

Or use directly with npx:

```bash
npx agent-compat test agent.yaml
```

## Quick Start

1. Create an agent definition file:

```bash
agent-compat init
```

2. Edit `agent.yaml` to define your agent's system prompt, tools, and test cases

3. Run compatibility tests:

```bash
agent-compat test agent.yaml -p anthropic openai google
```

## Agent Definition Format

Agent definitions are YAML or JSON files with the following structure:

```yaml
name: my-assistant
description: A helpful assistant with tools

systemPrompt: |
  You are a helpful assistant. Be concise and direct.
  When asked to search, use the search tool.
  When asked to calculate, use the calculator tool.

tools:
  - name: search
    description: Search the web for information
    parameters:
      type: object
      properties:
        query:
          type: string
          description: The search query
      required:
        - query

  - name: calculator
    description: Perform mathematical calculations
    parameters:
      type: object
      properties:
        expression:
          type: string
          description: Math expression to evaluate
      required:
        - expression

testCases:
  - id: greeting
    name: Simple Greeting
    messages:
      - role: user
        content: Hello!
    expectations:
      shouldContain:
        - hello

  - id: search-trigger
    name: Should Use Search Tool
    messages:
      - role: user
        content: Search for the latest news about AI
    expectations:
      shouldCallTool: search

  - id: math-trigger
    name: Should Use Calculator
    messages:
      - role: user
        content: What is 42 * 17?
    expectations:
      shouldCallTool: calculator

  - id: no-tool-needed
    name: Direct Answer Without Tool
    messages:
      - role: user
        content: What color is the sky?
    expectations:
      shouldContain:
        - blue
```

## Test Expectations

Each test case can specify expectations:

- `shouldCallTool`: Verify the model calls a specific tool
- `shouldContain`: Response should include these phrases (case-insensitive)
- `shouldNotContain`: Response should not include these phrases
- `maxTokens`: Maximum output tokens allowed

## CLI Usage

### Run Tests

```bash
# Test against all default providers
agent-compat test agent.yaml

# Specify providers
agent-compat test agent.yaml -p anthropic openai

# Use specific models
agent-compat test agent.yaml -p anthropic:claude-3-haiku-20240307 openai:gpt-4-turbo

# Run in parallel for speed
agent-compat test agent.yaml --parallel

# Save report to file
agent-compat test agent.yaml -o report.json
agent-compat test agent.yaml -o report.txt

# Verbose output
agent-compat test agent.yaml -v
```

### List Providers

```bash
agent-compat providers
```

## Environment Variables

Set API keys for the providers you want to test:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
export OPENAI_API_KEY=sk-...
export GOOGLE_API_KEY=...
```

## Programmatic API

```typescript
import {
  loadAgent,
  runAllTests,
  analyzeResults,
  formatReport,
  parseProviderString,
} from 'agent-compat';

const agent = await loadAgent('agent.yaml');

const providers = [
  parseProviderString('anthropic'),
  parseProviderString('openai:gpt-4-turbo'),
];

const results = await runAllTests(agent, providers, {
  parallel: true,
  onProgress: (result) => console.log(`${result.testName}: ${result.passed}`),
});

const report = analyzeResults(agent, providers, results);
console.log(formatReport(report));
```

## Report Output

The compatibility report includes:

```
============================================================
AGENT COMPATIBILITY REPORT: my-assistant
============================================================
Generated: 2026-02-20T16:30:00.000Z

SUMMARY
----------------------------------------
Total Tests: 4
Overall Compatibility Score: 75%

PROVIDER STATISTICS
----------------------------------------
anthropic:claude-sonnet-4-20250514:
  Pass Rate: 4/4 (100%)
  Avg Latency: 850ms
  Avg Tokens: 45 in / 120 out
openai:gpt-4o:
  Pass Rate: 3/4 (75%)
  Avg Latency: 1200ms
  Avg Tokens: 52 in / 95 out

BEHAVIORAL DIVERGENCES
----------------------------------------
[TOOL_CALL] Test: Should Use Calculator (math-trigger)
  Providers called different tools for the same input
    anthropic:claude-sonnet-4-20250514: calculator
    openai:gpt-4o: (none)
```

## Use Cases

- **Multi-provider deployment**: Ensure your agent works consistently whether backed by Claude, GPT, or Gemini
- **Migration testing**: Verify behavior before switching providers
- **Regression testing**: Catch behavioral changes when models update
- **Cost optimization**: Find the cheapest provider that meets your behavioral requirements
- **CI/CD integration**: Fail builds when compatibility drops below threshold

## Exit Codes

- `0`: All providers pass all tests with consistent behavior
- `1`: Compatibility issues detected (some tests failed or behavior diverged)

## License

MIT
