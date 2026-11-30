import type { Endpoint, PublicCanvas, PublicRun } from './format';

export type Box = PublicCanvas['boxes'][number];
export type Edge = PublicCanvas['edges'][number];
export const rowText = (row: PublicRun[]) => row.map((r) => (typeof r === 'string' ? r : r.text)).join('');
export const boxTitle = (box: Box) =>
  box.rows
    .map(rowText)
    .find((s) => s.trim())
    ?.trim() ?? box.id;
export const statKey = (diagram: string, node: string) => JSON.stringify([diagram, node]);
export const destinationLabel = (boxes: Box[], target: Endpoint) => {
  const box = boxes.find((b) => b.id === target.diagram);
  return (target.node && box?.labels?.[target.node]) || (box ? boxTitle(box) : target.diagram);
};
export type Focus = Endpoint & { line?: number };
export function focusBounds(box: Box, node?: string, line?: number) {
  const anchor = node && box.anchors?.[node];
  if (anchor) return { ...anchor, x: box.x + anchor.x, y: box.y + anchor.y };
  if (line)
    return {
      x: box.x,
      y: box.y + (line - 1) * 18,
      w: Math.max(1, rowText(box.rows[line - 1] ?? []).length * 8.4),
      h: 18,
    };
  return box;
}
