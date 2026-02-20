import type {
  AgentDefinition,
  ProviderConfig,
  TestResult,
  CompatibilityReport,
  CompatibilitySummary,
  Divergence,
} from './types.js';

/**
 * Analyze test results and generate a compatibility report
 */
export function analyzeResults(
  agent: AgentDefinition,
  providers: ProviderConfig[],
  results: TestResult[]
): CompatibilityReport {
  const summary = generateSummary(results);
  const divergences = findDivergences(results);

  return {
    agentName: agent.name,
    timestamp: new Date().toISOString(),
    providers,
    testResults: results,
    summary,
    divergences,
  };
}

/**
 * Generate summary statistics
 */
function generateSummary(results: TestResult[]): CompatibilitySummary {
  const providerResults: Record<string, TestResult[]> = {};

  for (const result of results) {
    const key = `${result.provider}:${result.model}`;
    if (!providerResults[key]) {
      providerResults[key] = [];
    }
    providerResults[key].push(result);
  }

  const passedByProvider: Record<string, number> = {};
  const avgLatencyByProvider: Record<string, number> = {};
  const avgTokensByProvider: Record<string, { input: number; output: number }> = {};

  for (const [key, providerResult] of Object.entries(providerResults)) {
    passedByProvider[key] = providerResult.filter(r => r.passed).length;
    avgLatencyByProvider[key] =
      providerResult.reduce((sum, r) => sum + r.latencyMs, 0) / providerResult.length;
    avgTokensByProvider[key] = {
      input: providerResult.reduce((sum, r) => sum + r.inputTokens, 0) / providerResult.length,
      output: providerResult.reduce((sum, r) => sum + r.outputTokens, 0) / providerResult.length,
    };
  }

  // Calculate overall compatibility score (0-100)
  const totalTests = new Set(results.map(r => r.testId)).size;
  const providerCount = Object.keys(providerResults).length;
  let compatibleTests = 0;

  const testIds = [...new Set(results.map(r => r.testId))];
  for (const testId of testIds) {
    const testResults = results.filter(r => r.testId === testId);
    const allPassed = testResults.every(r => r.passed);
    const allToolsSame = checkToolCallConsistency(testResults);
    if (allPassed && allToolsSame) {
      compatibleTests++;
    }
  }

  const overallCompatibilityScore = Math.round((compatibleTests / totalTests) * 100);

  return {
    totalTests,
    passedByProvider,
    avgLatencyByProvider,
    avgTokensByProvider,
    overallCompatibilityScore,
  };
}

/**
 * Check if all results have consistent tool calls
 */
function checkToolCallConsistency(results: TestResult[]): boolean {
  if (results.length === 0) return true;

  const toolSets = results.map(r =>
    r.toolCalls
      .map(tc => tc.name)
      .sort()
      .join(',')
  );

  return toolSets.every(ts => ts === toolSets[0]);
}

/**
 * Find behavioral divergences between providers
 */
function findDivergences(results: TestResult[]): Divergence[] {
  const divergences: Divergence[] = [];
  const testIds = [...new Set(results.map(r => r.testId))];

  for (const testId of testIds) {
    const testResults = results.filter(r => r.testId === testId);
    if (testResults.length < 2) continue;

    const testName = testResults[0].testName;

    // Check for tool call divergences
    const toolCallSets = testResults.map(r => ({
      provider: `${r.provider}:${r.model}`,
      tools: r.toolCalls.map(tc => tc.name).sort().join(', ') || '(none)',
    }));

    const uniqueToolSets = new Set(toolCallSets.map(t => t.tools));
    if (uniqueToolSets.size > 1) {
      divergences.push({
        testId,
        testName,
        type: 'tool_call',
        description: 'Providers called different tools for the same input',
        providers: toolCallSets.map(t => ({
          provider: t.provider,
          value: t.tools,
        })),
      });
    }

    // Check for expectation failures
    const failures = testResults.filter(r => !r.passed);
    if (failures.length > 0 && failures.length < testResults.length) {
      divergences.push({
        testId,
        testName,
        type: 'expectation_failure',
        description: 'Some providers failed expectations while others passed',
        providers: testResults.map(r => ({
          provider: `${r.provider}:${r.model}`,
          value: r.passed ? 'PASSED' : `FAILED: ${r.failures.join(', ')}`,
        })),
      });
    }
  }

  return divergences;
}

/**
 * Format report as human-readable text
 */
export function formatReport(report: CompatibilityReport): string {
  const lines: string[] = [];

  lines.push(`\n${'='.repeat(60)}`);
  lines.push(`AGENT COMPATIBILITY REPORT: ${report.agentName}`);
  lines.push(`${'='.repeat(60)}`);
  lines.push(`Generated: ${report.timestamp}`);
  lines.push('');

  // Summary
  lines.push('SUMMARY');
  lines.push('-'.repeat(40));
  lines.push(`Total Tests: ${report.summary.totalTests}`);
  lines.push(`Overall Compatibility Score: ${report.summary.overallCompatibilityScore}%`);
  lines.push('');

  // Per-provider stats
  lines.push('PROVIDER STATISTICS');
  lines.push('-'.repeat(40));
  for (const [provider, passed] of Object.entries(report.summary.passedByProvider)) {
    const total = report.summary.totalTests;
    const latency = Math.round(report.summary.avgLatencyByProvider[provider]);
    const tokens = report.summary.avgTokensByProvider[provider];
    lines.push(`${provider}:`);
    lines.push(`  Pass Rate: ${passed}/${total} (${Math.round((passed / total) * 100)}%)`);
    lines.push(`  Avg Latency: ${latency}ms`);
    lines.push(`  Avg Tokens: ${Math.round(tokens.input)} in / ${Math.round(tokens.output)} out`);
  }
  lines.push('');

  // Divergences
  if (report.divergences.length > 0) {
    lines.push('BEHAVIORAL DIVERGENCES');
    lines.push('-'.repeat(40));
    for (const div of report.divergences) {
      lines.push(`[${div.type.toUpperCase()}] Test: ${div.testName} (${div.testId})`);
      lines.push(`  ${div.description}`);
      for (const p of div.providers) {
        lines.push(`    ${p.provider}: ${p.value}`);
      }
      lines.push('');
    }
  } else {
    lines.push('No behavioral divergences detected.');
    lines.push('');
  }

  // Test details
  lines.push('TEST RESULTS');
  lines.push('-'.repeat(40));
  const testIds = [...new Set(report.testResults.map(r => r.testId))];
  for (const testId of testIds) {
    const testResults = report.testResults.filter(r => r.testId === testId);
    const testName = testResults[0].testName;
    lines.push(`\n${testName} (${testId}):`);
    for (const r of testResults) {
      const status = r.passed ? 'PASS' : 'FAIL';
      lines.push(`  ${r.provider}:${r.model} - ${status} (${r.latencyMs}ms)`);
      if (r.toolCalls.length > 0) {
        lines.push(`    Tools: ${r.toolCalls.map(tc => tc.name).join(', ')}`);
      }
      if (!r.passed) {
        for (const f of r.failures) {
          lines.push(`    ! ${f}`);
        }
      }
    }
  }

  lines.push(`\n${'='.repeat(60)}\n`);

  return lines.join('\n');
}

/**
 * Format report as JSON
 */
export function formatReportJSON(report: CompatibilityReport): string {
  return JSON.stringify(report, null, 2);
}
