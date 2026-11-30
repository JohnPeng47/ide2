import { flattenGrid, resolveScene, type LineGridScene } from '../../core/diagrams/lineGrid';
import { activeDiagramJumps } from '../../core/diagrams/diagramJump';
import { diagramContentNodes } from '../../core/diagrams/diagramContentNodes';
import { getArrowLabel, type DiagramAnchor, type DiagramConnection } from '../../core/diagrams/diagramConnection';

/** A canvas as the stack needs it: its catalog ID, name and current document. */
export interface StackInput { id: string; name: string; document: { scene: LineGridScene; edges: readonly DiagramConnection[] } }

export interface StackDiagram { boxId: string; title: string; lines: string[]; column: number; row: number; columns: number; rows: number }
export interface StackEdge { source: { boxId: string; line?: number }; target: { boxId: string; line?: number }; label?: string }
export interface StackCanvas { id: string; name: string; level: number; columns: number; rows: number; diagrams: StackDiagram[]; edges: StackEdge[] }
export interface StackJump {
  id: string;
  source: { canvasId: string; boxId: string; line: number; startColumn: number; endColumn: number };
  target: { canvasId: string; boxId?: string; line?: number };
}
export interface CanvasStack { rootIds: string[]; levels: number; canvases: StackCanvas[]; jumps: StackJump[] }

const boxIdOf = (displayNodeId?: string) => displayNodeId?.startsWith('grid:') ? displayNodeId.slice(5) : displayNodeId;

/**
 * Stack a set of linked canvases by depth. Level 1 holds every canvas that no other canvas in the set jumps into;
 * each other canvas sits one level below the shallowest canvas that jumps into it. Diagram positions are the
 * resolved grid bounds the 2D canvas draws, in character cells.
 */
export function buildCanvasStack(inputs: readonly StackInput[], focusId?: string): CanvasStack {
  const full = stackOf(inputs);
  if (!focusId || !full.canvases.some(c => c.id === focusId)) return full;
  // Keep only canvases joined to the focus by jumps in either direction; unrelated canvases in the group stay out.
  const near = new Set([focusId]), queue = [focusId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const j of full.jumps) for (const [a, b] of [[j.source.canvasId, j.target.canvasId], [j.target.canvasId, j.source.canvasId]])
      if (a === id && !near.has(b)) { near.add(b); queue.push(b); }
  }
  if (near.size === full.canvases.length) return full;
  // A disconnected component cannot affect any of these levels.
  const canvases = full.canvases.filter(c => near.has(c.id));
  return { canvases, rootIds: full.rootIds.filter(id => near.has(id)), levels: Math.max(...canvases.map(c => c.level)),
    jumps: full.jumps.filter(j => near.has(j.source.canvasId)) };
}

function stackOf(inputs: readonly StackInput[]): CanvasStack {
  const ids = new Set(inputs.map(input => input.id));
  const canvases: StackCanvas[] = [];
  const raw: (Omit<StackJump, 'target'> & { target: { canvasId: string; boxId?: string; contentNodeId?: string } })[] = [];
  const lineOf = new Map<string, (contentNodeId?: string) => number | undefined>();

  for (const input of inputs) {
    const { scene, edges } = input.document;
    const placed = flattenGrid(resolveScene(scene)).filter(node => node.contentId);
    const diagrams: StackDiagram[] = [];
    let columns = 0, rows = 0;
    for (const node of placed) {
      const content = scene.contents[node.contentId!].content;
      const lines = content.ascii.split('\n');
      diagrams.push({ boxId: node.box.id, title: lines[0] ?? '', lines, ...node.bounds });
      columns = Math.max(columns, node.bounds.column + node.bounds.columns); rows = Math.max(rows, node.bounds.row + node.bounds.rows);
      lineOf.set(`${input.id}/${node.box.id}`, id => id ? diagramContentNodes(content).find(n => n.id === id)?.line : undefined);
      for (const jump of activeDiagramJumps(content, scene.contents[node.contentId!].jumps ?? [])) {
        if (!ids.has(jump.target.representationId) || jump.target.representationId === input.id && !jump.target.displayNodeId) continue;
        raw.push({ id: `${input.id}/${node.box.id}/${jump.id}`,
          source: { canvasId: input.id, boxId: node.box.id, line: jump.source.line, startColumn: jump.source.startColumn, endColumn: jump.source.endColumn },
          target: { canvasId: jump.target.representationId, boxId: boxIdOf(jump.target.displayNodeId), contentNodeId: jump.target.contentNodeId } });
      }
    }
    const endpoint = (anchor: DiagramAnchor) => ({ boxId: boxIdOf(anchor.displayNodeId)!, contentNodeId: anchor.kind === 'content-node' ? anchor.contentNodeId : undefined });
    const pending = edges.map(edge => ({ source: endpoint(edge.source), target: endpoint(edge.target), label: getArrowLabel(edge.appearance).text }));
    canvases.push({ id: input.id, name: input.name, level: 0, columns, rows, diagrams,
      edges: pending.map(e => ({ source: { boxId: e.source.boxId, line: lineOf.get(`${input.id}/${e.source.boxId}`)?.(e.source.contentNodeId) },
        target: { boxId: e.target.boxId, line: lineOf.get(`${input.id}/${e.target.boxId}`)?.(e.target.contentNodeId) }, ...(e.label ? { label: e.label } : {}) })) });
  }
  const jumps: StackJump[] = raw.map(({ target: { contentNodeId, ...target }, ...jump }) => ({ ...jump,
    target: { ...target, ...(target.boxId ? { line: lineOf.get(`${target.canvasId}/${target.boxId}`)?.(contentNodeId) } : {}) } }));

  // Breadth-first levels from the canvases nothing jumps into. A canvas only reachable through a cycle starts a new root.
  const into = new Map<string, Set<string>>(canvases.map(c => [c.id, new Set()]));
  const out = new Map<string, Set<string>>(canvases.map(c => [c.id, new Set()]));
  for (const j of jumps) if (j.source.canvasId !== j.target.canvasId) { into.get(j.target.canvasId)!.add(j.source.canvasId); out.get(j.source.canvasId)!.add(j.target.canvasId); }
  const level = new Map<string, number>(), rootIds: string[] = [];
  const walk = (roots: string[]) => {
    const queue = roots.filter(id => !level.has(id));
    for (const id of queue) { level.set(id, 1); rootIds.push(id); }
    while (queue.length) {
      const id = queue.shift()!;
      for (const next of out.get(id)!) if (!level.has(next)) { level.set(next, level.get(id)! + 1); queue.push(next); }
    }
  };
  walk(canvases.filter(c => into.get(c.id)!.size === 0).map(c => c.id));
  for (const c of canvases) if (!level.has(c.id)) walk([c.id]);
  for (const c of canvases) c.level = level.get(c.id)!;
  return { rootIds, levels: Math.max(0, ...canvases.map(c => c.level)), canvases, jumps };
}
