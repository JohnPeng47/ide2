import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { summarizeEvalRun } from '../../../domain/mapping/evals/evalRun';
import { evalOutputFixture } from '../../../tests/support/evalOutputResult';
import { FileEvalRunStore } from './fileEvalRunStore';

it('reuses unchanged summaries and observes changes made by other writers', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'eval-summary-'));
  try {
    const reader = new FileEvalRunStore(root, 'runs'), writer = new FileEvalRunStore(root, 'runs');
    const { run } = evalOutputFixture();
    await writer.save(run);
    const read = vi.spyOn(reader, 'read');
    const first = await reader.listSummaries();
    expect(first).toEqual([summarizeEvalRun(run)]);
    first[0].cells.length = 0;
    expect(await reader.listSummaries()).toEqual([summarizeEvalRun(run)]);
    expect(read).toHaveBeenCalledTimes(1);
    await writer.save({ ...run, name: 'one' });
    expect((await reader.listSummaries())[0].name).toBe('one');
    await writeFile(path.join(root, 'runs', run.id + '.json'), JSON.stringify({ ...run, name: 'two' }));
    expect((await reader.listSummaries())[0].name).toBe('two');
    await writer.delete(run.id);
    expect(await reader.listSummaries()).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
