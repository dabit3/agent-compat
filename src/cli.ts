#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs/promises';
import * as yaml from 'yaml';
import { loadAgent, parseProviderString, createExampleAgent } from './loader.js';
import { runAllTests } from './runner.js';
import { analyzeResults, formatReport, formatReportJSON } from './analyzer.js';
import type { ProviderConfig, TestResult } from './types.js';

const program = new Command();

program
  .name('agent-compat')
  .description('Test AI agent definitions for behavioral compatibility across LLM providers')
  .version('1.0.0');

program
  .command('test')
  .description('Run compatibility tests on an agent definition')
  .argument('<agent-file>', 'Path to agent definition file (YAML or JSON)')
  .option('-p, --provider <providers...>', 'Providers to test (e.g., anthropic openai:gpt-4-turbo google)', ['anthropic', 'openai', 'google'])
  .option('-o, --output <file>', 'Output report file (JSON or text based on extension)')
  .option('--parallel', 'Run tests in parallel', false)
  .option('--json', 'Output results as JSON', false)
  .option('-v, --verbose', 'Show detailed progress', false)
  .action(async (agentFile: string, options) => {
    try {
      console.log(chalk.blue('\n🔬 Agent Compatibility Tester\n'));

      // Load agent definition
      console.log(chalk.gray(`Loading agent from ${agentFile}...`));
      const agent = await loadAgent(agentFile);
      console.log(chalk.green(`✓ Loaded agent: ${agent.name}`));
      console.log(chalk.gray(`  ${agent.testCases.length} test cases, ${agent.tools?.length || 0} tools\n`));

      // Parse provider configs
      const providers: ProviderConfig[] = options.provider.map((p: string) => parseProviderString(p));
      console.log(chalk.gray('Testing against providers:'));
      for (const p of providers) {
        console.log(chalk.gray(`  - ${p.provider}:${p.model}`));
      }
      console.log('');

      // Check for API keys
      const missingKeys: string[] = [];
      for (const p of providers) {
        if (p.provider === 'anthropic' && !process.env.ANTHROPIC_API_KEY) {
          missingKeys.push('ANTHROPIC_API_KEY');
        }
        if (p.provider === 'openai' && !process.env.OPENAI_API_KEY) {
          missingKeys.push('OPENAI_API_KEY');
        }
        if (p.provider === 'google' && !process.env.GOOGLE_API_KEY) {
          missingKeys.push('GOOGLE_API_KEY');
        }
      }
      if (missingKeys.length > 0) {
        console.log(chalk.yellow(`⚠ Missing API keys: ${[...new Set(missingKeys)].join(', ')}`));
        console.log(chalk.yellow('  Tests for those providers will fail.\n'));
      }

      // Run tests
      console.log(chalk.blue('Running tests...\n'));
      const totalTests = agent.testCases.length * providers.length;
      let completed = 0;

      const onProgress = (result: TestResult) => {
        completed++;
        const status = result.passed ? chalk.green('PASS') : chalk.red('FAIL');
        const progress = chalk.gray(`[${completed}/${totalTests}]`);
        if (options.verbose) {
          console.log(`${progress} ${result.provider}:${result.model} - ${result.testName}: ${status}`);
        } else {
          process.stdout.write(`\r${progress} Running tests...`);
        }
      };

      const results = await runAllTests(agent, providers, {
        parallel: options.parallel,
        onProgress,
      });

      if (!options.verbose) {
        process.stdout.write('\r');
      }
      console.log(chalk.green(`✓ Completed ${totalTests} tests\n`));

      // Generate report
      const report = analyzeResults(agent, providers, results);

      // Output
      if (options.json) {
        console.log(formatReportJSON(report));
      } else {
        console.log(formatReport(report));
      }

      // Save to file if requested
      if (options.output) {
        const isJson = options.output.endsWith('.json');
        const content = isJson ? formatReportJSON(report) : formatReport(report);
        await fs.writeFile(options.output, content);
        console.log(chalk.green(`\n✓ Report saved to ${options.output}`));
      }

      // Exit code based on compatibility
      if (report.summary.overallCompatibilityScore < 100) {
        process.exit(1);
      }
    } catch (error) {
      console.error(chalk.red(`\n✗ Error: ${error instanceof Error ? error.message : String(error)}`));
      process.exit(1);
    }
  });

program
  .command('init')
  .description('Create an example agent definition file')
  .option('-o, --output <file>', 'Output file path', 'agent.yaml')
  .action(async (options) => {
    const agent = createExampleAgent();
    const content = yaml.stringify(agent);
    await fs.writeFile(options.output, content);
    console.log(chalk.green(`✓ Created example agent definition: ${options.output}`));
    console.log(chalk.gray('\nEdit the file to define your agent, then run:'));
    console.log(chalk.blue(`  agent-compat test ${options.output}`));
  });

program
  .command('providers')
  .description('List supported providers and default models')
  .action(() => {
    console.log(chalk.blue('\nSupported Providers:\n'));
    console.log('  anthropic  Claude models (default: claude-sonnet-4-20250514)');
    console.log('             Requires: ANTHROPIC_API_KEY');
    console.log('');
    console.log('  openai     OpenAI models (default: gpt-4o)');
    console.log('             Requires: OPENAI_API_KEY');
    console.log('');
    console.log('  google     Google Gemini models (default: gemini-1.5-pro)');
    console.log('             Requires: GOOGLE_API_KEY');
    console.log('');
    console.log(chalk.gray('Specify custom models with provider:model syntax:'));
    console.log(chalk.gray('  agent-compat test agent.yaml -p openai:gpt-4-turbo anthropic:claude-3-haiku-20240307'));
    console.log('');
  });

program.parse();
