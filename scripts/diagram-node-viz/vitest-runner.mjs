import { readFileSync } from 'node:fs';
import { startVitest, parseCLI } from 'vitest/node';
const { command, filters, coverage, setupFiles } = JSON.parse(
  readFileSync(new URL('./options.json', import.meta.url)),
);
const parsed = parseCLI([...command, ...filters]);
const context = await startVitest(
  'test',
  parsed.filter,
  { ...parsed.options, run: true, watch: false, coverage },
  {
    plugins: [{ name: 'diagram-node-profiler', config: () => ({ test: { setupFiles } }) }],
  },
);
try {
  if (!context || context.state.getFiles().length === 0) process.exitCode = 1;
} finally {
  await context?.close();
}
