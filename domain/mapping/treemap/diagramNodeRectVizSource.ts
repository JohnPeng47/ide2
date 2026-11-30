import { connectionBox } from '../../core/diagrams/diagramConnection';
import { sha256 } from '../../core/sha256';
import type { LineGridScene } from '../../core/diagrams/lineGrid';
import type { DiagramSourceBinding } from '../../core/diagrams/diagram';
import type { ChangeTreemapNode } from '../changes/changeTreemap';
import { allocateSourceTreemaps, type CanvasSourceFile, type CanvasTreemapScope } from './canvasTreemap';

export type RectMetric = 'source' | 'covered' | 'percent' | 'self' | 'inclusive';
export interface DiagramNodeRectVizSource {
  id: RectMetric;
  label: string;
  unit: 'LOC' | '%' | 'ms';
  /** Missing values have no compatible evidence. Zero is a measured value. */
  values: ReadonlyMap<string, number>;
}
export interface DiagramNodeRectVizFile extends CanvasSourceFile {
  lineCount: number;
  hash?: string;
  text?: string;
  ranges: { nodeId: string; start: number; end: number }[];
}
export interface DiagramNodeMeasurements {
  schemaVersion: 1;
  commit: string;
  suite: string;
  filters: string[];
  exitCode: number | string;
  files: Record<string, string>;
  lines?: Record<string, Record<number, number>>;
  stacks?: { self: [string, number] | null; frames: [string, number][]; ms: number }[];
}
export interface RectMappingArtifact {
  schemaVersion: 1;
  binding: DiagramSourceBinding;
  files: { path: string; lineCount: number; hash: string }[];
  diagrams: {
    diagramId: string;
    revisionId: string;
    contentHash: string;
    ranges: [string, string, number, number][];
  }[];
}

/** Sidecars only supply evidence for identical, otherwise unmapped diagram revisions. */
export function archivedRectFiles(scene: LineGridScene, tree: ChangeTreemapNode, artifact?: RectMappingArtifact) {
  const result = new Map<string, DiagramNodeRectVizFile>();
  if (!artifact) return [];
  const files = new Map(artifact.files.map((f) => [f.path, f]));
  for (const instance of tree.children) {
    const display = instance.target?.displayNodeId;
    if (!display) continue;
    const box = connectionBox(scene, display);
    if (box?.kind !== 'diagram') continue;
    const boxId = box.id;
    const d = scene.contents[box.contentId];
    if (!d || d.sourceContext.mappings.length) continue;
    const saved = artifact.diagrams.find(
      (s) =>
        s.diagramId === d.diagramId && s.revisionId === d.revisionId && s.contentHash === d.content.asciiSha256,
    );
    if (!saved) continue;
    for (const [node, file, start, end] of saved.ranges) {
      const meta = files.get(file);
      if (!meta || start < 1 || end < start || end > meta.lineCount) continue;
      const key = JSON.stringify([artifact.binding.repositoryIdentity, artifact.binding.corpus, file]);
      const entry = result.get(key) ?? { ...meta, key, binding: artifact.binding, ranges: [] };
      entry.ranges.push({ nodeId: JSON.stringify([instance.target!.representationId, boxId, node]), start, end });
      result.set(key, entry);
    }
  }
  return [...result.values()];
}

export function diagramNodeRectVizSources(
  tree: ChangeTreemapNode,
  files: DiagramNodeRectVizFile[],
  issues: string[],
  measurements?: DiagramNodeMeasurements,
) {
  const values = {
    source: new Map(),
    covered: new Map(),
    percent: new Map(),
    self: new Map(),
    inclusive: new Map(),
  } as Record<RectMetric, Map<string, number>>;
  const denominator = new Map<string, number>(),
    noCoverage = new Set<string>(),
    noTime = new Set<string>();
  const owners = new Map<string, Map<number, Set<string>>>();
  // One line can be attributed to several nodes. Count it once within each node.
  const merged = new Map<string, DiagramNodeRectVizFile>();
  for (const file of files) {
    const previous = merged.get(file.key);
    merged.set(file.key, previous ? { ...file, ranges: [...previous.ranges, ...file.ranges] } : file);
  }
  for (const file of merged.values()) {
    const revision = file.binding.corpus.kind === 'git-worktree' ? file.binding.corpus.revision : undefined;
    const hash = file.hash ?? (measurements && file.text !== undefined ? sha256(file.text) : undefined);
    const compatible =
      !!measurements &&
      (!revision || revision === measurements.commit) &&
      !!hash &&
      hash === measurements.files[file.path];
    const hits = compatible ? measurements?.lines?.[file.path] : undefined;
    const byLine = new Map<number, Set<string>>();
    for (const range of file.ranges) {
      for (let i = range.start; i <= range.end; i++) {
        const nodes = byLine.get(i) ?? new Set();
        nodes.add(range.nodeId);
        byLine.set(i, nodes);
      }
    }
    for (const [line, nodes] of byLine)
      for (const id of nodes) {
        values.source.set(id, (values.source.get(id) ?? 0) + 1);
        if (hits) {
          if (hits[line] !== undefined) denominator.set(id, (denominator.get(id) ?? 0) + 1);
          values.covered.set(id, (values.covered.get(id) ?? 0) + Number((hits[line] ?? 0) > 0));
        } else noCoverage.add(id);
        if (compatible && measurements?.stacks) {
          values.self.set(id, 0);
          values.inclusive.set(id, 0);
        } else noTime.add(id);
      }
    if (compatible) {
      const all = owners.get(file.path) ?? new Map<number, Set<string>>();
      for (const [line, nodes] of byLine) all.set(line, new Set([...(all.get(line) ?? []), ...nodes]));
      owners.set(file.path, all);
    }
  }
  for (const stack of measurements?.stacks ?? []) {
    const inclusive = new Set<string>();
    for (const [file, line] of stack.frames) for (const id of owners.get(file)?.get(line) ?? []) inclusive.add(id);
    for (const id of inclusive) values.inclusive.set(id, (values.inclusive.get(id) ?? 0) + stack.ms);
    if (stack.self)
      for (const id of owners.get(stack.self[0])?.get(stack.self[1]) ?? [])
        values.self.set(id, (values.self.get(id) ?? 0) + stack.ms);
  }
  for (const id of noCoverage) values.covered.delete(id);
  for (const id of noTime) {
    values.self.delete(id);
    values.inclusive.delete(id);
  }
  for (const [id, hits] of values.covered) {
    const total = denominator.get(id);
    if (total) values.percent.set(id, (100 * hits) / total);
  }
  const sourceLines: DiagramNodeRectVizSource & {
    treemap: (scope: CanvasTreemapScope) => ReturnType<typeof allocateSourceTreemaps>;
  } = {
    id: 'source',
    label: 'Source lines',
    unit: 'LOC',
    values: values.source,
    treemap: (scope) => allocateSourceTreemaps(tree, [...merged.values()], issues, scope),
  };
  const sources: DiagramNodeRectVizSource[] = [
    sourceLines,
    { id: 'covered', label: 'Lines under test', unit: 'LOC', values: values.covered },
    { id: 'percent', label: 'Test coverage', unit: '%', values: values.percent },
    { id: 'self', label: 'Self CPU time', unit: 'ms', values: values.self },
    { id: 'inclusive', label: 'Inclusive CPU time', unit: 'ms', values: values.inclusive },
  ];
  return { sources, sourceLines };
}
