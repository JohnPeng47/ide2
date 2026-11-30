import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { createEvalListVersion } from '../../../../../infrastructure/mapping/evals/evalListVersion';
import { sendEvalList } from './evalListResponse';

it('skips list assembly on a matching poll and invalidates across external writers', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'eval-list-version-'));
  const version = createEvalListVersion(root);
  const load = vi.fn(async () => ['summary']);
  const server = createServer((req, res) => {
    void sendEvalList(req, res, req.url!.slice(1), version, load);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = (tag = '', resource = 'runs') => fetch(origin + '/' + resource, { headers: { 'If-None-Match': tag } });
  try {
    const first = await get();
    expect(await first.json()).toEqual(['summary']);
    let tag = first.headers.get('etag')!;
    const unchanged = await get(tag);
    expect(unchanged.status).toBe(304);
    expect(await unchanged.text()).toBe('');
    expect(load).toHaveBeenCalledTimes(1);
    expect((await get(tag, 'judgements')).status).toBe(200);

    const expectChanged = async () => {
      const changed = await get(tag);
      expect(changed.status).toBe(200);
      const next = changed.headers.get('etag');
      expect(next).toBeTruthy();
      expect(next).not.toBe(tag);
      tag = next!;
    };
    for (const directory of ['eval-runs', 'judgements', 'comparison-runs', 'compare-sessions', 'canvases', 'representations']) {
      await mkdir(path.join(root, directory));
      const file = path.join(root, directory, ['canvases', 'representations'].includes(directory) ? 'catalog.json' : 'record.json');
      await writeFile(file, '1'); await expectChanged();
      await writeFile(file, '2'); await expectChanged();
      await writeFile(file + '.tmp', '3');
      await rename(file + '.tmp', file); await expectChanged();
      await rm(file); await expectChanged();
    }
    // A read can reconcile and publish new records as it assembles its response.
    load.mockImplementationOnce(async () => {
      await writeFile(path.join(root, 'project.json'), '{}');
      return ['in flight'];
    });
    const raced = await get();
    expect(await raced.json()).toEqual(['in flight']);
    expect(raced.headers.get('etag')).toBeNull();
    await expectChanged();
    expect(await createEvalListVersion(root)()).not.toBe(await version());
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
