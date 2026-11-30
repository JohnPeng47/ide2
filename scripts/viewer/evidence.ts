import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { LineGridScene } from '../../domain/core/diagrams/lineGrid';
import type { ChangeTreemapNode } from '../../domain/mapping/changes/changeTreemap';
import { canvasTreemapInput } from '../../domain/mapping/treemap/canvasTreemap';
import {
  archivedRectFiles,
  diagramNodeRectVizSources,
  type RectMappingArtifact,
  type DiagramNodeMeasurements,
} from '../../domain/mapping/treemap/diagramNodeRectVizSource';
import type { PublicEvidence, StatTree } from '../../src/viewer/format';

const artifactDir = 'public/diagram-node-viz';
async function artifact<T>(name: string): Promise<T> {
  if (!/^[a-z0-9-]+\.json$/.test(name)) throw Error('Invalid measurement artifact name');
  return JSON.parse(await readFile(path.join(artifactDir, name), 'utf8'));
}
type Catalog = {
  canvases: Record<string, string>;
  workloads: { name: string; id: string; commit: string; file: string }[];
};

function publicTree(node: ChangeTreemapNode, parentPath = ''): StatTree {
  const file = [parentPath, node.label].filter(Boolean).join('/');
  const target = node.target?.displayNodeId
    ? { diagram: node.target.displayNodeId, node: node.target.contentNodeId }
    : undefined;
  return {
    label: node.label,
    value: node.value,
    target,
    file: node.kind === 'file' ? file : undefined,
    children: node.children.map((child) => publicTree(child, node.kind === 'root' ? '' : file)),
  };
}

export async function exportEvidence(
  documentId: string,
  scene: LineGridScene,
  canvases: string,
): Promise<PublicEvidence | undefined> {
  const catalog = await artifact<Catalog>('index.json');
  if (!catalog.canvases[documentId]) return;
  const mapping = await artifact<RectMappingArtifact>(catalog.canvases[documentId]);
  const commit = mapping.binding.corpus.kind === 'git-worktree' && mapping.binding.corpus.revision;
  if (!commit || !/^[a-f0-9]{40,64}$/.test(commit)) throw Error('Expected a pinned source revision');
  const tree = canvasTreemapInput(scene, documentId).diagrams;
  const files = archivedRectFiles(scene, tree, mapping);
  if (
    files.length !== mapping.files.length ||
    files.reduce((count, f) => count + f.ranges.length, 0) !==
      mapping.diagrams.reduce((count, d) => count + d.ranges.length, 0)
  )
    throw Error('Archived source mappings do not match the published diagram revisions');
  const dir = path.join(canvases, '_sources');
  await mkdir(dir, { recursive: true });
  const ranges: PublicEvidence['ranges'] = [];
  for (const file of files) {
    if (!file.hash || !/^[a-f0-9]{64}$/.test(file.hash)) throw Error('Missing source hash');
    const target = path.join(dir, file.hash + '.txt');
    let bytes: Buffer;
    try {
      bytes = await readFile(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      bytes = execFileSync('git', ['cat-file', 'blob', commit + ':' + file.path], { maxBuffer: 32 * 1024 * 1024 });
    }
    if (createHash('sha256').update(bytes).digest('hex') !== file.hash)
      throw Error('Source hash mismatch: ' + file.path);
    await writeFile(target, bytes);
    for (const range of file.ranges) {
      const [, box, node] = JSON.parse(range.nodeId);
      ranges.push({ diagram: 'grid:' + box, node, file: file.path, start: range.start, end: range.end });
    }
  }
  const values = (entries: ReadonlyMap<string, number>) =>
    Object.fromEntries(
      [...entries].map(([key, n]) => {
        const [, box, node] = JSON.parse(key);
        return [JSON.stringify(['grid:' + box, node]), n];
      }),
    );
  const model = diagramNodeRectVizSources(tree, files, []);
  const trees = (scope: 'mapped' | 'files') => {
    const map = model.sourceLines.treemap(scope);
    return { diagrams: publicTree(map.diagrams), files: publicTree(map.files) };
  };
  const workloads = await Promise.all(
    catalog.workloads
      .filter((w) => w.commit === commit)
      .map(async (workload) => {
        const data = await artifact<DiagramNodeMeasurements>(workload.file);
        if (data.commit !== commit) throw Error('Mismatched measurement commit: ' + workload.id);
        const measured = Object.fromEntries(
          diagramNodeRectVizSources(tree, files, [], data).sources.map((s) => [s.id, values(s.values)]),
        );
        return {
          id: workload.id,
          name: workload.name,
          covered: measured.covered,
          percent: measured.percent,
          self: measured.self,
          inclusive: measured.inclusive,
        };
      }),
  );
  return {
    commit,
    files: files.map((f) => ({ path: f.path, hash: f.hash!, lines: f.lineCount })),
    ranges,
    source: values(model.sourceLines.values),
    treemaps: { mapped: trees('mapped'), files: trees('files') },
    workloads,
  };
}
