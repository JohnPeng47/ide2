import { diagramFolds } from '../../core/diagrams/diagramFolds';
import { treeTextLayout, type VisualTextRow } from '../../core/diagrams/treeTextLayout';
import { panelRows } from './diagramSidePanelLayout';
import { alternativeSelections } from '../../core/presentation/diagramAlternative';
import { getDiagramRevision } from '../../core/diagrams/diagramRevisionStore';
import { projectSelectedDiagramRows } from '../../core/presentation/diagramRevisionProjection';
import type { MappingGridDocument } from './mappingGrid';
import { visibleContentLines, type DiagramContent } from '../../core/diagrams/diagramContent';
import { resizeOffsets, translateGrid } from '../../core/diagrams/relativeGridLayout';
import { layoutScene, measureContent, resolveScene, type Diagram, type GridBox, type LineGridScene, type ResolvedGridBox } from '../../core/diagrams/lineGrid';
import type { MappingPocGridRect } from '../selection/mappingPoc';

/** Presentation of one diagram instance; never part of its source content. */
export interface DiagramViewState {
  display?: 'regular' | 'diff';
  baseRevisionId?: string;
  contentRevisionId: string;
  collapsedContentNodeIds: string[];
  /** Logical identities also cover nodes introduced by a selected revision. */
  collapsedNodeRefs?: string[];
}
export type DiagramViews = Record<string, DiagramViewState>;
export function resolveDiagramContent(diagram: Diagram): DiagramContent { return diagram.content; }
type Rect = MappingPocGridRect;
function fragmentRect(rows: VisualTextRow[], area: Rect, inverse: boolean): Rect | undefined {
  let left = Infinity, right = 0, top = Infinity, bottom = 0;
  rows.forEach((row, i) => {
    const inputLine = inverse ? i + 1 : row.line, outputLine = inverse ? row.line : i + 1;
    if (inputLine < area.startLine || inputLine > area.endLine) return;
    for (const f of row.fragments) {
      const start = inverse ? f.column : f.start, offset = inverse ? f.start - f.column : f.column - f.start;
      const lo = Math.max(start + 1, area.startColumn), hi = Math.min(start + f.end - f.start, area.endColumn);
      if (hi < lo) continue;
      left = Math.min(left, lo + offset); right = Math.max(right, hi + offset);
      top = Math.min(top, outputLine); bottom = Math.max(bottom, outputLine);
    }
  });
  return right ? { startLine: top, endLine: bottom, startColumn: left, endColumn: right } : undefined;
}

export function projectDiagramContent(content: DiagramContent, view?: DiagramViewState, reflow = true) {
  const collapsed = view?.contentRevisionId === content.revisionId ? view.collapsedContentNodeIds : [];
  const visible = visibleContentLines(content, collapsed);
  const visibleSet = new Set(visible);
  const layout = reflow ? treeTextLayout(content) : null;
  const visualRows = layout && (collapsed.length ? layout.filter(row => visibleSet.has(row.line)) : layout);
  const sourceLines = visualRows ? visualRows.map(row => row.line) : visible;
  const rowByLine = new Map<number, number>();
  sourceLines.forEach((line, row) => { if (!rowByLine.has(line)) rowByLine.set(line, row); });
  const rows = content.ascii.split('\n');
  const selectionRect = (rect: Rect): Rect | undefined => {
    if (visualRows) return fragmentRect(visualRows, rect, false);
    const shown = visible.filter(line => line >= rect.startLine && line <= rect.endLine);
    if (!shown.length) return undefined;
    return { ...rect, startLine: rowByLine.get(shown[0])! + 1, endLine: rowByLine.get(shown.at(-1)!)! + 1 };
  };
  return {
    ascii: visualRows ? visualRows.map(row => row.text).join('\n') : visible.map(line => rows[line - 1]).join('\n'),
    sourceLines, visualRows, selectionRect,
    rowForLine: (line: number) => rowByLine.get(line),
    lineForRow: (row: number) => sourceLines[row],
    sourceRect: (area: Rect): Rect | undefined => visualRows ? fragmentRect(visualRows, area, true) :
      { ...area, startLine: sourceLines[area.startLine - 1], endLine: sourceLines[area.endLine - 1] },
    rect: (rect: Rect): Rect | undefined => {
      const start = visible.indexOf(rect.startLine), end = visible.indexOf(rect.endLine);
      return start >= 0 && end >= 0 && end - start === rect.endLine - rect.startLine ? selectionRect(rect) : undefined;
    },
  };
}
export function diagramProjection(scene: LineGridScene, boxId: string, contentId: string, views?: DiagramViews) {
  return projectDiagramContent(resolveDiagramContent(scene.contents[contentId]), views?.[`grid:${boxId}`]);
}

/** Folded bounds subtract hidden text cells while retaining any explicitly reserved extra space. */
export function resolveDiagramView(scene: LineGridScene, views?: DiagramViews): ResolvedGridBox {
  const resolved = resolveScene(scene);

  const visit = (node: ResolvedGridBox): ResolvedGridBox => {
    if (node.box.collapsed) return node;
    if (node.contentId) {
      const selected = selectedPlacements.get(scene)?.get(node.box.id);
      if (selected) {
        const view = views?.[`grid:${node.box.id}`];
        let size = selected.size;
        if (view?.collapsedNodeRefs?.length || view?.collapsedContentNodeIds.length) {
          const refs = new Set(view.collapsedNodeRefs);
          for (const id of view.collapsedContentNodeIds) if (selected.base.nodeRefs[id]) refs.add(selected.base.nodeRefs[id]);
          size = measureContent(projectSelectedDiagramRows(selected.base, selected.document, `grid:${node.box.id}`, getDiagramRevision,
            selected.document.diagramPresentations?.[node.contentId], refs).map(row => row.text).join('\n'));
        }
        return { ...node, bounds: { ...node.bounds, columns: Math.max(selected.minimum?.columns ?? 1, size.columns),
          rows: Math.max(selected.minimum?.rows ?? 1, size.rows) } };
      }
      const content = scene.contents[node.contentId].content, view = views?.[`grid:${node.box.id}`];
      const folded = view?.contentRevisionId === content.revisionId && view.collapsedContentNodeIds.length;
      const layout = treeTextLayout(content);
      if (!layout && !folded) return node;
      const full = measureContent(content.ascii), visible = measureContent(projectDiagramContent(content, view).ascii);
      return { ...node, bounds: { ...node.bounds,
        columns: layout ? Math.max(node.box.minimumSize?.columns ?? 1, visible.columns) : node.bounds.columns - full.columns + visible.columns,
        rows: layout ? Math.max(node.box.minimumSize?.rows ?? 1, visible.rows) : node.bounds.rows - full.rows + visible.rows } };
    }
    const measured = node.children.map(visit);
    const offsets = resizeOffsets(node.children.map(child => child.bounds), measured.map(child => child.bounds));
    const children = measured.map((child, i) => translateGrid(child, offsets[i]));
    const column = Math.min(node.origin.column, ...children.map(child => child.bounds.column));
    const row = Math.min(node.origin.row, ...children.map(child => child.bounds.row));
    return { ...node, children, bounds: { column, row,
      columns: Math.max(node.origin.column + (node.box.minimumSize?.columns ?? 1), ...children.map(child => child.bounds.column + child.bounds.columns)) - column,
      rows: Math.max(node.origin.row + (node.box.minimumSize?.rows ?? 1), ...children.map(child => child.bounds.row + child.bounds.rows)) - row } };
  };
  return visit(resolved);
}
/** Prune deleted owners and revision-scoped IDs on every document mutation. */
export function normalizeDiagramViews(scene: LineGridScene, views?: DiagramViews): DiagramViews | undefined {
  if (!views || !Object.keys(views).length) return views;
  const valid: DiagramViews = {};
  const visit = (box: GridBox) => {
    const key = `grid:${box.id}`, view = views[key];
    if (box.kind === 'container') { box.children.forEach(visit); return; }
    if (!view) return;
    const content = resolveDiagramContent(scene.contents[box.contentId]);
    if (content.revisionId !== view.contentRevisionId) return;
    const nodes = diagramFolds(content);
    const ids = view.collapsedContentNodeIds.filter(id => nodes.has(id));
    valid[key] = ids.length === view.collapsedContentNodeIds.length ? view : { ...view, collapsedContentNodeIds: ids };
  };
  visit(scene.root);
  return Object.keys(valid).length === Object.keys(views).length && Object.keys(valid).every(key => valid[key] === views[key]) ? views : valid;
}

const selectedScenes = new WeakMap<MappingGridDocument, LineGridScene>();
interface SelectedPlacement {
  document: MappingGridDocument; base: ReturnType<typeof getDiagramRevision>; minimum: GridBox['minimumSize']; size: ReturnType<typeof measureContent>;
}
const selectedPlacements = new WeakMap<LineGridScene, Map<string, SelectedPlacement>>();
/** Reserve composition bounds without changing the canvas document or its content bindings. */
export function presentationScene(document: MappingGridDocument): LineGridScene {
  if (!Object.keys(document.revisionSelections ?? {}).length && !Object.keys(document.alternatives?.items ?? {}).length) return document.scene;
  const cached = selectedScenes.get(document); if (cached) return cached;
  const selected = new Map<string, SelectedPlacement>();
  const flow = Object.values(document.alternatives?.panels ?? {}).some(panel => panel.placement === 'flow');
  const resize = (box: GridBox): GridBox => {
    if (box.kind === 'container') return { ...box, children: box.children.map(resize) };
    const diagram = document.scene.contents[box.contentId];
    if (!Object.keys(alternativeSelections(document, `grid:${box.id}`, box.contentId, getDiagramRevision(diagram.revisionId)).revisionSelections ?? {}).length) return box;
    const base = getDiagramRevision(diagram.revisionId);
    const rows = projectSelectedDiagramRows(base, document, `grid:${box.id}`, getDiagramRevision, document.diagramPresentations?.[box.contentId]);
    const bounds = measureContent(rows.map(row => row.text).join('\n'));
    selected.set(box.id, { document, base, minimum: box.minimumSize, size: bounds });
    if (!flow) return box;
    return { ...box, minimumSize: { columns: Math.max(box.minimumSize?.columns ?? 0, bounds.columns), rows: Math.max(box.minimumSize?.rows ?? 0, bounds.rows) } };
  };
  // Temporary envelopes reserve flow space; they are not persisted or exposed as domain nodes.
  const unwrap = new Set<string>();
  const reserve = (box: GridBox): GridBox => {
    if (box.kind === 'container') return { ...box, children: box.children.map(reserve) };
    const panels = Object.values(document.alternatives?.panels ?? {}).filter(p => p.placement === 'flow' && p.attachment.diagramPresentationId === `grid:${box.id}`);
    if (!panels.length || box.collapsed) return box;
    let left = 0, right = 0, rows = 0;
    for (const panel of panels) {
      const size = measureContent(panelRows(document, panel).map(row => row.text).join('\n'));
      const width = Math.max(38, size.columns + 2) + 6;
      if (panel.side === 'left') left += width; else right += width;
      rows = Math.max(rows, size.rows + 1);
    }
    const size = resolveScene({ ...document.scene, root: { ...box, position: { column: 0, row: 0 } } }).bounds;
    const id = `panel-envelope:${box.id}`; unwrap.add(id);
    return { id, kind: 'container', position: box.position, collapsed: false, layout: { collisionPolicy: 'push-right', gap: 0 },
      minimumSize: { columns: left + size.columns + right, rows: size.rows + rows },
      children: [{ ...box, position: { column: left, row: 0 } }] };
  };
  const sized = resize(document.scene.root);
  if (!flow) {
    const scene = { ...document.scene };
    selectedPlacements.set(scene, selected);
    selectedScenes.set(document, scene);
    return scene;
  }
  const reserved = reserve(sized);
  const laidOut = layoutScene({ ...document.scene, root: reserved }, reserved.id);
  const release = (box: GridBox): GridBox => {
    if (box.kind !== 'container') return box;
    if (unwrap.has(box.id)) { const child = box.children[0]; return { ...child, position: { column: box.position.column + child.position.column, row: box.position.row + child.position.row } }; }
    return { ...box, children: box.children.map(release) };
  };
  const scene = { ...laidOut, root: release(laidOut.root) };
  selectedPlacements.set(scene, selected);
  selectedScenes.set(document, scene); return scene;
}
