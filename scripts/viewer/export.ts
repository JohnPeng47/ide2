import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { checkpointRevisionIds, documentFromHistory, type CanvasHistoryRecord } from '../../domain/core/diagrams/canvasHistory';
import { loadCanvasCheckpoint } from '../../domain/core/diagrams/canvasCheckpointRecords';
import { importDiagramRevision } from '../../domain/core/diagrams/diagramRevisionStore';
import { exportEvidence } from './evidence';
import { getArrowLabel, type DiagramAnchor } from '../../domain/core/diagrams/diagramConnection';
import { contentNodeRect } from '../../domain/core/diagrams/contentNodeGeometry';
import { diagramContentNodes } from '../../domain/core/diagrams/diagramContentNodes';
import { analyzeDiagramSyntax } from '../../domain/core/diagrams/diagramSyntaxAnalysis';
import { diagramTextRanges, displayedTextRanges, textRow, type DiagramTextRow } from '../../domain/core/presentation/diagramText';
import { flattenGrid, type GridBounds } from '../../domain/core/diagrams/lineGrid';
import { canvasDisplayNodes } from '../../domain/mapping/workspace/canvasDisplayNode';
import { arrowPath } from '../../domain/mapping/workspace/connectionLayout';
import { initialCanvasState, type MappingCanvasState } from '../../domain/mapping/workspace/mappingWorkspace';
import { resolveDiagramView, presentationScene, projectDiagramContent } from '../../domain/mapping/workspace/diagramViewState';
import { projectSidePanels } from '../../domain/mapping/workspace/diagramSidePanelLayout';
import { restoreMappingCamera } from '../../src/features/mapping/tldraw/cameraCompatibility';
import { slug, snapshotSchema, gridCell, type PublicCanvas, type PublicRun } from '../../src/viewer/format';
import { z } from 'zod';

const { values } = parseArgs({ options: {
  store: { type: 'string', default: '.diagrams' },
  selection: { type: 'string', default: 'viewer/canvas.selection.json' },
  canvases: { type: 'string', default: 'viewer/canvases' },
} });
const selection = z.strictObject({group: slug, canvases: z.array(z.strictObject({
  documentId: z.string(), checkpointId: z.string(), metadataRecord: z.string().optional(), viewportRecord: z.string().optional(), slug,
  views: z.array(z.strictObject({id: slug, name: z.string().min(1), checkpointId: z.string(), viewportRecord: z.string().optional()})).optional(),
})).min(1)}).parse(JSON.parse(await readFile(values.selection!, 'utf8')));
const store = values.store!;
const manifest = JSON.parse(await readFile(path.join(store, 'workspace-records.json'), 'utf8'));
async function record(digest: string) {
  if (!/^[a-f0-9]{64}$/.test(digest)) throw Error('Missing or invalid workspace record digest');
  const raw = await readFile(path.join(store, 'workspace-records', digest + '.json'));
  if (createHash('sha256').update(raw).digest('hex') !== digest) throw Error('Workspace record integrity failure');
  return JSON.parse(raw.toString());
}
const aliases = new Map<string, string>();
const entries = await Promise.all(selection.canvases.map(async entry => {
  const prefix = 'document/' + encodeURIComponent(entry.documentId) + '/';
  const read = (key: string) => record(manifest.records[prefix + key]);
  const metadata = entry.metadataRecord ? await record(entry.metadataRecord) : await read('metadata');
  for (const id of new Set([entry.documentId, metadata.savedRepresentationId].filter(Boolean))) {
    if (aliases.has(id)) throw Error('Duplicate publication identity: ' + id);
    aliases.set(id, entry.slug);
  }
  return { ...entry, title: String(metadata.name), read };
}));
if (new Set(entries.map(e => e.slug)).size !== entries.length) throw Error('Duplicate publication slug');

function publicRows(rows: readonly DiagramTextRow[]): PublicRun[][] {
  return rows.map(row => row.runs.map(run => {
    const node = run.owner?.side === 'before' ? undefined : run.owner?.contentNodeId;
    if (!node && !run.syntax && !run.decoration && !run.jumps?.length) return run.text;
    return { text: run.text, node, syntax: run.syntax?.kind, definition: run.syntax?.role === 'definition' ? true as const : undefined,
      color: run.decoration?.color, background: run.decoration?.backgroundColor,
      underline: run.decoration?.textDecoration === 'underline' ? true as const : undefined,
      links: run.jumps?.map(({ target }) => ({ slug: aliases.get(target.representationId) ?? null,
        diagram: target.displayNodeId, node: target.contentNodeId })) };
  }));
}
function pixels({column, row, columns, rows}: GridBounds) {
  return { x: column * gridCell.width, y: row * gridCell.height, w: columns * gridCell.width, h: rows * gridCell.height };
}
async function snapshot(entry: typeof entries[number], includeEvidence = true): Promise<PublicCanvas> {
  const { read, checkpointId } = entry;
  const head = await loadCanvasCheckpoint(checkpointId, key => read('checkpoint/' + key), key => read('item/' + key));
  const revisions = await Promise.all(checkpointRevisionIds(head).map(id => read('revision/' + id)));
  revisions.forEach(importDiagramRevision);
  const history: CanvasHistoryRecord = { schemaVersion: 1, contextId: entry.documentId, baselineId: head.id, headId: head.id, past: [], future: [],
    snapshots: { [head.id]: head }, diagramRevisions: Object.fromEntries(revisions.map(r => [r.id, r])) };
  const doc = documentFromHistory(history);
  const view = head.view as MappingCanvasState | undefined;
  const canvas = { ...initialCanvasState(), diagramViews: view?.diagramViews };
  const display = canvasDisplayNodes(doc, canvas, 0, gridCell);
  const resolved = resolveDiagramView(presentationScene(doc), canvas.diagramViews);
  const boxes: PublicCanvas['boxes'] = flattenGrid(resolved).map(({box, contentId, bounds}) => {
    const id = 'grid:' + box.id;
    const node = display.find(n => n.id === id);
    const base = { id, ...pixels(bounds) };
    if (!contentId) return { ...base, rows: [] };
    const diagram = doc.scene.contents[contentId], { content } = diagram;
    const settings = doc.diagramPresentations?.[contentId];
    const ranges = diagramTextRanges({ ascii: content.ascii, content, revisionId: diagram.revisionId, displayNodeId: id,
      syntax: analyzeDiagramSyntax(diagram, settings?.markerRules), sourceContext: diagram.sourceContext,
      highlights: node?.presentation?.view.highlights, presentation: settings,
      jumps: [...diagram.jumps ?? [], ...(doc.jumps ?? []).filter(j => j.sourceDisplayNodeId === id)] });
    const projected = projectDiagramContent(content, canvas.diagramViews?.[id]);
    const rows = (!box.collapsed && node?.textRows) || (projected.visualRows
      ? projected.visualRows.map(row => textRow(row.text, displayedTextRanges(row, ranges.get(row.line) ?? []), row.line))
      : projected.ascii.split('\n').map((line, i) => textRow(line, ranges.get(projected.sourceLines[i]) ?? [], projected.sourceLines[i])));
    const labels: Record<string, string> = {};
    const anchors: Record<string, ReturnType<typeof pixels>> = {};
    for (const item of diagramContentNodes(content)) {
      labels[item.id] = item.label;
      const rect = projected.selectionRect(contentNodeRect(item));
      if (rect) anchors[item.id] = pixels({ column: rect.startColumn - 1, row: rect.startLine - 1,
        columns: rect.endColumn - rect.startColumn + 1, rows: rect.endLine - rect.startLine + 1 });
    }
    return { ...base, labels, anchors, rows: publicRows(rows) };
  });
  for (const panel of projectSidePanels(doc, resolved, canvas.diagramViews)) {
    boxes.push({ id: panel.panel.id, ...pixels(panel.bounds), rows: [[panel.name], ...publicRows(panel.rows)] });
  }
  const endpoint = (a: DiagramAnchor) => ({diagram: a.displayNodeId, node: a.kind === 'content-node' && boxes.find(b => b.id === a.displayNodeId)?.anchors?.[a.contentNodeId] ? a.contentNodeId : undefined});
  const edges = display.flatMap(node => {
    if (node.layout !== 'floating' || node.value.kind !== 'arrow') return [];
    const arrow = node.value, edge = doc.edges.find(e => e.id === arrow.edgeId)!;
    const label = getArrowLabel(edge.appearance);
    const position = arrow.label?.position ?? label.position ?? (arrow.source && arrow.target && {
      x: (arrow.source.x + arrow.target.x) / 2, y: (arrow.source.y + arrow.target.y) / 2 - 8,
    });
    return [{ id: edge.id, from: endpoint(edge.source), to: endpoint(edge.target), color: edge.appearance.color, dashed: edge.appearance.lineStyle === 'dashed' || arrow.status === 'proxy',
      status: arrow.status, path: arrow.path ?? (arrow.source && arrow.target ? arrowPath(arrow.source, arrow.target) : undefined), target: arrow.target && { x: arrow.target.x, y: arrow.target.y, side: arrow.target.side },
      label: label.text && position ? { text: label.text, position } : undefined }];
  });
  const camera = entry.viewportRecord ? await record(entry.viewportRecord) : view?.viewport;
  return snapshotSchema.parse({ version: 1, title: entry.title, camera: camera && restoreMappingCamera(camera), boxes, edges, evidence: includeEvidence ? await exportEvidence(entry.documentId, doc.scene, values.canvases!) : undefined });
}
const output = path.join(values.canvases!, selection.group);
const files = [];
for (const entry of entries) {
  console.log('Exporting', entry.title);
  const canvas = await snapshot(entry);
  if (entry.views?.length) canvas.views = await Promise.all(entry.views.map(async view => ({
    id: view.id, name: view.name, scene: await snapshot({...entry, checkpointId: view.checkpointId, viewportRecord: view.viewportRecord}, false)
  })));
  files.push({ file: entry.slug + '.json', data: JSON.stringify(canvas) + '\n' });
}
await mkdir(output, { recursive: true });
for (const {file, data} of files) await writeFile(path.join(output, file), data);
