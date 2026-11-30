import { mkdtemp, chmod, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { AgentContextEvalRuntime } from '../agentContextEvalRuntime';
import { resolveCliJudgeModel } from '../cliJudgeRuntime';

it('resolves claude and antigravity model prefixes and leaves codex models untouched', () => {
  expect(resolveCliJudgeModel('claude')).toEqual({ backend: 'claude', modelArg: 'opus' });
  expect(resolveCliJudgeModel('claude-opus')).toEqual({ backend: 'claude', modelArg: 'opus' });
  expect(resolveCliJudgeModel('claude-sonnet')).toEqual({ backend: 'claude', modelArg: 'sonnet' });
  expect(resolveCliJudgeModel('claude:claude-opus-5-5')).toEqual({ backend: 'claude', modelArg: 'claude-opus-5-5' });
  expect(resolveCliJudgeModel('agy')).toEqual({ backend: 'agy' });
  expect(resolveCliJudgeModel('antigravity:gemini-4-neon')).toEqual({ backend: 'agy', modelArg: 'gemini-4-neon' });
  expect(resolveCliJudgeModel('gpt-6-astra')).toBeNull();
});

it('routes claude models through the CLI judge runtime and parses structured_output', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cli-judge-test-'));
  const fakeBin = path.join(dir, 'fake-claude.mjs');
  await writeFile(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs';
const input = fs.readFileSync(0, 'utf8');
const args = process.argv.slice(2);
console.log(JSON.stringify({
  type: 'result',
  is_error: false,
  uuid: 'judge-session-1',
  usage: { input_tokens: 42, output_tokens: 12 },
  structured_output: { winner: 'A', sawPrompt: input.includes('Compare A and B'), modelFlag: args[args.indexOf('--model') + 1] }
}));
`);
  await chmod(fakeBin, 0o755);
  const prev = process.env.NEW_DIAGRAM_CLAUDE_BIN;
  process.env.NEW_DIAGRAM_CLAUDE_BIN = fakeBin;
  const runtime = new AgentContextEvalRuntime(dir, true);
  try {
    const res = await runtime.generate({
      workflow: 'alternatives',
      stage: 'alternative',
      model: 'claude-opus',
      effort: 'high',
      prompt: 'Compare A and B',
      files: {},
      schema: z.object({ winner: z.string(), sawPrompt: z.boolean(), modelFlag: z.string() }),
      signal: new AbortController().signal,
    });
    expect(res.output).toEqual({ winner: 'A', sawPrompt: true, modelFlag: 'opus' });
    expect(res.usage).toEqual({ input_tokens: 42, output_tokens: 12 });
    expect(res.execution?.runtime).toBe('claude-cli');
    expect(res.execution?.sessionId).toBe('judge-session-1');
  } finally {
    if (prev === undefined) delete process.env.NEW_DIAGRAM_CLAUDE_BIN;
    else process.env.NEW_DIAGRAM_CLAUDE_BIN = prev;
    runtime.dispose();
    await rm(dir, { recursive: true, force: true });
  }
});

it('falls back from claude to agy automatically on 5-hour quota limit', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cli-judge-fallback-'));
  const fakeClaude = path.join(dir, 'fake-claude.mjs');
  const fakeAgy = path.join(dir, 'fake-agy.mjs');
  await writeFile(fakeClaude, `#!/usr/bin/env node
console.log(JSON.stringify({ type: 'result', is_error: true, result: "You've hit your 5-hour limit · out of usage credits" }));
`);
  await writeFile(fakeAgy, `#!/usr/bin/env node
console.log(JSON.stringify({ conversation_id: 'agy-1', status: 'SUCCESS', response: '{"winner":"B"}\\n', usage: { total_tokens: 99 } }));
`);
  await chmod(fakeClaude, 0o755);
  await chmod(fakeAgy, 0o755);
  const prevC = process.env.NEW_DIAGRAM_CLAUDE_BIN;
  const prevA = process.env.NEW_DIAGRAM_AGY_BIN;
  process.env.NEW_DIAGRAM_CLAUDE_BIN = fakeClaude;
  process.env.NEW_DIAGRAM_AGY_BIN = fakeAgy;
  const runtime = new AgentContextEvalRuntime(dir, true);
  try {
    const res = await runtime.generate({
      workflow: 'alternatives',
      stage: 'alternative',
      model: 'claude-opus',
      effort: 'high',
      prompt: 'Compare A and B',
      files: {},
      schema: z.object({ winner: z.string() }),
      signal: new AbortController().signal,
    });
    expect(res.output).toEqual({ winner: 'B' });
    expect(res.execution?.runtime).toBe('agy-cli');
    expect(res.execution?.sessionId).toBe('agy-1');
  } finally {
    if (prevC === undefined) delete process.env.NEW_DIAGRAM_CLAUDE_BIN;
    else process.env.NEW_DIAGRAM_CLAUDE_BIN = prevC;
    if (prevA === undefined) delete process.env.NEW_DIAGRAM_AGY_BIN;
    else process.env.NEW_DIAGRAM_AGY_BIN = prevA;
    runtime.dispose();
    await rm(dir, { recursive: true, force: true });
  }
});
