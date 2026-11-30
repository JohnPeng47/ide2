import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { requireAiEnabled } from '../../../application/core/errors';
import type { EvalRuntime } from '../../../application/mapping/evals/evalRunService';
import { AgentContext } from '../../../domain/core/agents/agentContext';
import { sha256 } from '../../../domain/core/sha256';
import { EVAL_GENERATION_TIMEOUT_MS } from '../../../domain/mapping/evals/evalLimits';
import { prepareRepositoryContext } from '../../core/agents/repositoryContext';

export type CliJudgeBackend = 'claude' | 'agy';

export function resolveCliJudgeModel(model: string): { backend: CliJudgeBackend; modelArg?: string } | null {
  const trimmed = model.trim();
  if (/^claude(?:$|[:\-/])/i.test(trimmed)) {
    const rest = trimmed.includes(':') ? trimmed.slice(trimmed.indexOf(':') + 1) : trimmed;
    if (/^claude$/i.test(rest)) return { backend: 'claude', modelArg: 'opus' };
    if (/^claude-(opus|sonnet|haiku)$/i.test(rest)) return { backend: 'claude', modelArg: rest.slice(7).toLowerCase() };
    return { backend: 'claude', modelArg: rest };
  }
  if (/^(?:agy|antigravity)(?:$|[:\-/])/i.test(trimmed)) {
    const rest = trimmed.includes(':') ? trimmed.slice(trimmed.indexOf(':') + 1) : '';
    return { backend: 'agy', ...(rest ? { modelArg: rest } : {}) };
  }
  return null;
}

function renderContextMessages(context?: AgentContext): string {
  if (!context) return '';
  const blocks: string[] = [];
  for (const msg of context.toPiMessages()) {
    const content = Array.isArray(msg.content)
      ? msg.content.map(b => ('text' in b && typeof b.text === 'string' ? b.text : JSON.stringify(b))).join('\n')
      : String(msg.content ?? '');
    if (content.trim()) blocks.push(content);
  }
  return blocks.join('\n\n');
}

function extractJsonText(s: string): unknown {
  const trimmed = s.trim();
  try { return JSON.parse(trimmed); } catch { /* continue */ }
  const fence = /```(?:json)?\s*\n?([\s\S]*?)\n?```/i.exec(trimmed);
  if (fence) {
    try { return JSON.parse(fence[1].trim()); } catch { /* continue */ }
  }
  const first = trimmed.indexOf('{'), last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try { return JSON.parse(trimmed.slice(first, last + 1)); } catch { /* continue */ }
  }
  return undefined;
}

export function parseCliJson(raw: string): { output: unknown; usage?: Record<string, number>; sessionId?: string } {
  const trimmed = raw.trim();
  const tryParse = (s: string) => {
    try { return JSON.parse(s); } catch { return undefined; }
  };
  let parsed = tryParse(trimmed);
  if (parsed === undefined) {
    const lines = trimmed.split('\n').map(l => l.trim()).filter(Boolean).reverse();
    for (const line of lines) {
      const candidate = tryParse(line);
      if (candidate !== undefined) { parsed = candidate; break; }
    }
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    const usageObj = rec.usage && typeof rec.usage === 'object' ? rec.usage as Record<string, unknown> : undefined;
    const usage: Record<string, number> = {};
    if (usageObj) {
      for (const [k, v] of Object.entries(usageObj)) if (typeof v === 'number') usage[k] = v;
    }
    if (rec.is_error === true || rec.status === 'ERROR' || rec.status === 'FAILED') {
      throw Error(`CLI judge failed: ${String(rec.result ?? rec.error ?? rec.response ?? 'unknown error')}`);
    }
    const sessionId =
      typeof rec.session_id === 'string'
        ? rec.session_id
        : typeof rec.conversation_id === 'string'
          ? rec.conversation_id
          : typeof rec.uuid === 'string'
            ? rec.uuid
            : undefined;
    if (rec.structured_output !== undefined) {
      return { output: rec.structured_output, ...(Object.keys(usage).length ? { usage } : {}), sessionId };
    }
    if (typeof rec.response === 'string') {
      const inner = extractJsonText(rec.response);
      return { output: inner !== undefined ? inner : rec.response, ...(Object.keys(usage).length ? { usage } : {}), sessionId };
    }
    if (typeof rec.result === 'string') {
      const inner = extractJsonText(rec.result);
      return { output: inner !== undefined ? inner : rec.result, ...(Object.keys(usage).length ? { usage } : {}), sessionId };
    }
    return { output: parsed, ...(Object.keys(usage).length ? { usage } : {}), sessionId };
  }
  const inner = extractJsonText(trimmed);
  return { output: inner !== undefined ? inner : trimmed };
}

function isClaudeQuotaError(err: unknown): boolean {
  const msg = String(err ?? '').toLowerCase();
  return msg.includes('5-hour limit') || msg.includes('out of usage credits') || msg.includes('rate limit') || msg.includes('hit your limit');
}

/** Runs Claude (`claude -p`) or Antigravity (`agy -p`) CLIs for independent LLM judging and evaluation. */
export class CliJudgeEvalRuntime implements EvalRuntime {
  constructor(private readonly cwd: string, private readonly enabled = false) {}

  private async runBackend(
    backend: CliJudgeBackend,
    modelArg: string | undefined,
    effort: string,
    cwd: string,
    hasRepo: boolean,
    fullPrompt: string,
    schemaJson: string,
    signal: AbortSignal,
  ): Promise<{ output: unknown; usage?: Record<string, number>; sessionId?: string }> {
    const tempDir = await mkdtemp(path.join(tmpdir(), 'cli-judge-'));
    try {
      const bin = backend === 'claude'
        ? (process.env.NEW_DIAGRAM_CLAUDE_BIN || 'claude')
        : (process.env.NEW_DIAGRAM_AGY_BIN || 'agy');

      let args: string[];
      let stdinPayload: string | null = null;
      if (backend === 'claude') {
        args = [
          '-p',
          '--output-format', 'json',
          '--json-schema', schemaJson,
          '--no-session-persistence',
          '--effort', effort,
          ...(modelArg ? ['--model', modelArg] : []),
          ...(hasRepo ? ['--tools', 'Read,Grep,Glob', '--allowedTools', 'Read,Grep,Glob'] : ['--tools', '']),
        ];
        stdinPayload = fullPrompt;
      } else {
        const schemaPath = path.join(tempDir, 'schema.json');
        await writeFile(schemaPath, schemaJson, 'utf8');
        let promptArg = fullPrompt + `\n\nReturn ONLY a single raw JSON object strictly matching this JSON Schema (no markdown fences, no commentary):\n${schemaJson}`;
        if (Buffer.byteLength(promptArg, 'utf8') > 95_000) {
          const promptPath = path.join(tempDir, 'prompt.txt');
          await writeFile(promptPath, promptArg, 'utf8');
          promptArg = `Read the complete evaluation prompt in ${promptPath} and return ONLY the single raw JSON object matching ${schemaPath} (no markdown fences).`;
        }
        args = [
          '--output-format', 'json',
          '--disable-slash-commands',
          '--effort', effort === 'xhigh' ? 'high' : effort,
          ...(modelArg ? ['--model', modelArg] : []),
          `-p=${promptArg}`,
        ];
        stdinPayload = null;
      }

      const stdout = await new Promise<string>((resolve, reject) => {
        const child = spawn(bin, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
        let out = '', err = '', settled = false;
        let forceKill: ReturnType<typeof setTimeout> | undefined;
        const stop = () => {
          child.kill('SIGTERM');
          forceKill ??= setTimeout(() => child.kill('SIGKILL'), 2000);
          forceKill.unref();
        };
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          signal.removeEventListener('abort', abort);
          if (error) { stop(); reject(error); }
          else resolve(out);
        };
        const abort = () => finish(Error('Generation cancelled.'));
        const timeout = setTimeout(() => finish(Error('Generation timed out.')), EVAL_GENERATION_TIMEOUT_MS);
        signal.addEventListener('abort', abort, { once: true });
        child.stdout.on('data', chunk => {
          out += String(chunk);
          // agy prints a single terminal JSON line and may linger briefly during daemon teardown; resolve immediately once complete.
          if (backend === 'agy') {
            const trimmed = out.trim();
            if (trimmed.endsWith('}')) {
              try {
                const candidate = JSON.parse(trimmed.split('\n').pop()!.trim());
                if (candidate && typeof candidate === 'object' && ('status' in candidate || 'response' in candidate)) {
                  stop();
                  finish();
                }
              } catch { /* wait for more chunks */ }
            }
          }
        });
        child.stderr.on('data', chunk => { err += String(chunk); });
        child.stdin.on('error', () => { /* ignore EPIPE if child ignores stdin */ });
        child.on('error', error => finish(error));
        child.on('close', code => {
          clearTimeout(forceKill);
          if (code !== 0 && !out.trim()) {
            finish(Error(`CLI judge (${bin}) exited ${code}: ${err.trim() || 'no output'}`));
          } else {
            finish();
          }
        });
        if (signal.aborted) abort();
        else if (stdinPayload !== null) child.stdin.end(stdinPayload);
        else child.stdin.end();
      });

      return parseCliJson(stdout);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }

  async generate(input: Parameters<EvalRuntime['generate']>[0]): ReturnType<EvalRuntime['generate']> {
    requireAiEnabled(this.enabled);
    input.signal.throwIfAborted();
    const resolved = resolveCliJudgeModel(input.model);
    if (!resolved) throw Error(`Unsupported CLI judge model: ${input.model}`);

    const original = input.agentContext ? AgentContext.fromSnapshot(input.agentContext) : undefined;
    const prepared = original ? await prepareRepositoryContext(original, input.signal) : undefined;
    try {
      const cwd = prepared?.cwd ?? this.cwd;
      const contextText = renderContextMessages(prepared?.context);
      const supplementary = Object.keys(input.files).length ? `\n\n${JSON.stringify(input.files)}` : '';
      const fullPrompt = [contextText, input.prompt + supplementary].filter(Boolean).join('\n\n');
      const rawSchema = z.toJSONSchema(input.schema) as Record<string, unknown>;
      const { $schema: _ignored, ...cleanSchema } = rawSchema;
      const schemaJson = JSON.stringify(cleanSchema);
      const hasRepo = Boolean(prepared?.cwd);

      let usedBackend: CliJudgeBackend = resolved.backend;
      let parsed: { output: unknown; usage?: Record<string, number>; sessionId?: string };
      try {
        parsed = await this.runBackend(resolved.backend, resolved.modelArg, input.effort, cwd, hasRepo, fullPrompt, schemaJson, input.signal);
      } catch (err) {
        if (resolved.backend === 'claude' && isClaudeQuotaError(err)) {
          console.warn('[cliJudge] Claude hit usage limit; falling back to Antigravity (agy) judge.');
          usedBackend = 'agy';
          parsed = await this.runBackend('agy', undefined, input.effort, cwd, hasRepo, fullPrompt, schemaJson, input.signal);
        } else {
          throw err;
        }
      }
      if (usedBackend === 'agy' && typeof parsed.output === 'string') {
        console.warn('[cliJudge] Agy returned non-JSON string; retrying once with strict JSON reminder.');
        parsed = await this.runBackend('agy', undefined, input.effort, cwd, hasRepo, fullPrompt + '\n\nIMPORTANT: Properly escape all double quotes inside JSON strings (\\"). Output strictly valid JSON.', schemaJson, input.signal);
      }

      const contextHash = original?.contentHash ?? sha256(fullPrompt);
      const cacheKey = `${usedBackend}-${sha256(JSON.stringify([input.model, input.effort, contextHash]))}`;
      return {
        output: parsed.output,
        usage: parsed.usage,
        execution: {
          runtime: usedBackend === 'claude' ? 'claude-cli' : 'agy-cli',
          sessionId: parsed.sessionId ?? randomUUID(),
          contextHash,
          cacheKey,
          ...(prepared?.inspections.length ? { modelContextHash: prepared.context.contentHash, repositories: prepared.inspections } : {}),
        },
      };
    } finally {
      if (prepared) await prepared.close();
    }
  }
}
