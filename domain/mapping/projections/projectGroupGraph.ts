import { documentFromHistory, type CanvasHistoryRecord } from '../../core/diagrams/canvasHistory';
import type { Diagram } from '../../core/diagrams/diagram';
import { diagramContentNodes } from '../../core/diagrams/diagramContentNodes';
import { activeDiagramJumps, type DiagramJump } from '../../core/diagrams/diagramJump';
import { projectCanvas } from './canvasProjection';

/** Project the saved heads together so jumps address the same node IDs and text as the graphs. */
export function projectGroupGraph(group: { id: string; name: string },
  members: { id: string; name: string; history: CanvasHistoryRecord }[]) {
  const instances = new Map<string, Map<string, Diagram>>();
  const outgoing: { canvasId: string; node: string; jump: DiagramJump }[] = [];
  const canvases = members.map(({ id, name, history }) => {
    const diagrams = new Map<string, Diagram>();
    instances.set(id, diagrams);
    const document = documentFromHistory(history);
    const graph = projectCanvas(document, 'graph', history.diagramRevisions, undefined, diagrams);
    for (const [node, diagram] of diagrams) {
      const placed = document.jumps?.filter(j => j.sourceDisplayNodeId === node) ?? [];
      for (const jump of activeDiagramJumps(diagram.content, [...(diagram.jumps ?? []), ...placed])) {
        if (jump.target.representationId !== id) outgoing.push({ canvasId: id, node, jump });
      }
    }
    return { id, name, graph };
  });
  const jumps = outgoing.flatMap(({ canvasId, node, jump: { id, source, target } }) => {
    const destination = instances.get(target.representationId);
    if (!destination) return [];
    const targetDiagram = target.displayNodeId && destination.get(target.displayNodeId);
    const anchor = target.contentNodeId && targetDiagram
      ? diagramContentNodes(targetDiagram.content).find(item => item.id === target.contentNodeId) : undefined;
    return [{ id,
      source: { canvasId, node, line: source.line, startColumn: source.startColumn, endColumn: source.endColumn },
      target: { canvasId: target.representationId, node: target.displayNodeId,
        ...(anchor ? { line: anchor.line, column: anchor.startColumn } : target.contentNodeId ? { status: 'stale' } : {}) },
    }];
  });
  return { group, canvases, jumps };
}
