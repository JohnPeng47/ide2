import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { collectTestCoverage, collectCallTime } from './collect.mjs';

export function registerDiagramNodeMeasurements(server) {
  const jobs = new Map();
  const response = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
  const inputSchema = {
    repo: z.string(),
    suite: z.string().optional(),
    commit: z.string().optional(),
    output: z.string().optional(),
    filters: z.array(z.string()).optional(),
    background: z
      .boolean()
      .default(true)
      .describe('Return a job ID immediately. Poll read_diagram_node_collection on this connection.'),
  };
  for (const [name, fn, description] of [
    [
      'collect_test_coverage',
      collectTestCoverage,
      'Run a Vitest suite and export executable line hits for the diagram node map.',
    ],
    [
      'collect_call_time',
      collectCallTime,
      'Run a Vitest suite and export sampled function self and inclusive CPU times for the diagram node map.',
    ],
  ]) {
    server.registerTool(name, { description, inputSchema }, async ({ background, ...args }) => {
      if (!background) return response(await fn(args));
      const jobId = randomUUID(),
        state = { jobId, status: 'running' };
      jobs.set(jobId, state);
      void fn(args).then(
        (result) => jobs.set(jobId, { jobId, status: 'complete', ...result }),
        (error) => jobs.set(jobId, { jobId, status: 'failed', error: String(error) }),
      );
      return response(state);
    });
  }
  server.registerTool(
    'read_diagram_node_collection',
    { description: 'Read collection status and finished artifact path.', inputSchema: { jobId: z.string() } },
    async ({ jobId }) => response(jobs.get(jobId) ?? { jobId, status: 'unknown' }),
  );
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = new McpServer({ name: 'diagram-node-measurements', version: '1.0.0' });
  registerDiagramNodeMeasurements(server);
  await server.connect(new StdioServerTransport());
}
