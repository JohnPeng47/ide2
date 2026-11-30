import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { buildExperimentPages, publishExperimentPages } from './buildExperimentPages';
import { clientProfiles } from '../client/profiles';
import { staticBoundary } from '../client/staticBoundary';
import { slug, snapshotSchema, type PublicCanvas, type Catalog } from '../../src/viewer/format';

export async function buildViewer(canvasesDirectory = 'viewer/canvases', outputDirectory = 'dist-viewer', inspectedModules?: Set<string>) {
  const source = path.resolve(canvasesDirectory), out = path.resolve(outputDirectory);
  const catalog: Catalog = { version: 1, canvases: [] };
  const canvases = new Map<string, PublicCanvas>();
  const data = new Map<string, string>();
  function addData(kind: string, value: unknown) {
    const json = JSON.stringify(value);
    const hash = createHash('sha256').update(json).digest('hex');
    const url = 'data/' + kind + '.' + hash + '.json';
    data.set(url, json);
    return url;
  }
  for (const group of (await readdir(source, {withFileTypes: true})).filter(dir => dir.isDirectory()).map(dir => dir.name).sort()) {
    for (const name of (await readdir(path.join(source, group))).filter(name => name.endsWith('.json')).sort()) {
      const file = path.join(source, group, name);
      try {
        const id = slug.parse(name.slice(0, -5));
        if (canvases.has(id)) throw Error('Duplicate canvas slug: ' + id);
        const canvas = snapshotSchema.parse(JSON.parse(await readFile(file, 'utf8')));
        if (new Set(canvas.boxes.map(b => b.id)).size !== canvas.boxes.length) throw Error('Duplicate diagram ID');
        for (const file of canvas.evidence?.files ?? []) {
          const raw = await readFile(path.join(source, '_sources', file.hash + '.txt'));
          if (createHash('sha256').update(raw).digest('hex') !== file.hash) throw Error('Source file hash mismatch: ' + file.path);
          data.set('data/source.' + file.hash + '.txt', raw.toString('utf8'));
        }
        canvases.set(id, canvas);
        catalog.canvases.push({ group, slug: id, title: canvas.title, snapshotUrl: addData('canvas', canvas) });
      } catch (cause) { throw Error('Invalid publication input: ' + file, { cause }); }
    }
  }
  if (!canvases.size) throw Error('No canvases under ' + source);
  for (const [id, canvas] of canvases) for (const box of canvas.boxes) for (const run of box.rows.flat()) {
    if (typeof run === 'string') continue;
    for (const link of run.links ?? []) {
      if (link.slug === null) continue;
      const dest = canvases.get(link.slug), target = dest?.boxes.find(b => b.id === link.diagram);
      if (!dest || (link.diagram && !target) || (link.node && !target?.anchors?.[link.node]))
        throw Error('Broken published link in ' + id + ': ' + JSON.stringify(link));
    }
  }
  const catalogUrl = addData('catalog', catalog);
  await mkdir(path.dirname(out), {recursive: true});
  const stage = await mkdtemp(path.join(path.dirname(out), '.viewer-build-'));
  try {
    const transportPlugins = () => clientProfiles.static.applicationApi ? [] : [staticBoundary(process.cwd(), inspectedModules)];
    await build({ configFile: false, root: path.resolve('viewer'), envDir: process.cwd(), publicDir: false,
      base: './', plugins: [react(), ...transportPlugins()],
      worker: { plugins: transportPlugins }, build: { outDir: stage, emptyOutDir: true } });
    const pages = await buildExperimentPages(stage);
    await mkdir(path.join(stage, 'data'));
    for (const [url, json] of data) await writeFile(path.join(stage, url), json);
    const index = await readFile(path.join(stage, 'index.html'), 'utf8');
    if (!index.includes('__CANVAS_CATALOG__')) throw Error('Missing catalog placeholder');
    await writeFile(path.join(stage, 'index.html'), index.replace('__CANVAS_CATALOG__', catalogUrl));

    // Immutable URLs from earlier releases remain usable by open tabs. Switch the sole mutable entry last.
    await mkdir(out, { recursive: true });
    const sizes: Record<string, { raw: number; gzip: number }> = {};
    for (const dir of ['assets', 'data']) {
      await mkdir(path.join(out, dir), {recursive: true});
      for (const file of await readdir(path.join(stage, dir))) {
        const artifact = path.join(stage, dir, file), bytes = await readFile(artifact);
        const category = dir === 'data' ? 'Canvas JSON (including catalog)' : file.endsWith('.js') ? 'JavaScript' : 'Other runtime assets';
        const totals = sizes[category] ??= {raw: 0, gzip: 0};
        totals.raw += bytes.length; totals.gzip += gzipSync(bytes, {level: 9}).length;
        await rename(artifact, path.join(out, dir, file));
      }
    }
    await publishExperimentPages(stage, out, pages);
    await rename(path.join(stage, 'index.html'), path.join(out, 'index.html'));
    console.log(canvases.size + ' canvases in ' + out + ' (bytes, gzip per file at level 9)');
    console.table(sizes);
  } finally { await rm(stage, {recursive: true, force: true}); }
}
