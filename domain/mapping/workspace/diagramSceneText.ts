import { composeScene, textOrigin, flattenGrid, type LineGridScene } from '../../core/diagrams/lineGrid';
import { displayedTextRanges, diagramTextRanges, textRow, type DiagramTextRange } from '../../core/presentation/diagramText';
import { projectDiagramContent, resolveDiagramView, type DiagramViews } from './diagramViewState';
import type { CanvasJump } from '../../core/diagrams/canvasJump';

/** composeScene remains the authority for character placement and collision validation. */
export function diagramSceneText(scene: LineGridScene, views?: DiagramViews, jumps: readonly CanvasJump[] = []) {
  const root = resolveDiagramView(scene, views), origin = textOrigin(root);
  const boxes = new Map(flattenGrid(root).map(box => [box.box.id, box]));
  const ranges = new Map<number, DiagramTextRange[]>();
  const ascii = composeScene(scene, (diagram, box) => {
    const projection = projectDiagramContent(diagram.content, box.collapsed ? undefined : views?.[`grid:${box.id}`]);
    const local = diagramTextRanges({ ascii: diagram.content.ascii, content: diagram.content,
      displayNodeId: `grid:${box.id}`, mappings: diagram.sourceContext.mappings, sourceContext: diagram.sourceContext,
      jumps: [...(diagram.jumps ?? []), ...jumps.filter(jump => jump.sourceDisplayNodeId === `grid:${box.id}`)] });
    const bounds = boxes.get(box.id)!.bounds, column = bounds.column - origin.column, row = bounds.row - origin.row;
    projection.sourceLines.forEach((line, visibleRow) => {
      const target = row + visibleRow;
      const visual = projection.visualRows?.[visibleRow], raw = local.get(line) ?? [];
      const spans = visual ? displayedTextRanges(visual, raw) : raw;
      ranges.set(target, [...(ranges.get(target) ?? []), ...spans.map(range => ({ ...range,
        start: column + range.start, end: column + range.end,
        owner: range.owner ? { ...range.owner, columnOffset: column + range.owner.columnOffset } : undefined }))]);
    });
    return projection.ascii;
  }, root);
  return { ascii, rows: ascii.split('\n').map((line, row) => textRow(line, ranges.get(row) ?? [])) };
}
