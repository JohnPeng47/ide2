import { createContext } from 'react';
import type { DiagramNodeRectVizSource } from '../../../../domain/mapping/treemap/diagramNodeRectVizSource';
import { treemapLocColor } from '../changes/treemapDiagramColors';
import type { TreemapColorScale } from '../../../shared/theme/colorOpacity';

export function canvasNodeStat(documentId: string, source: DiagramNodeRectVizSource, mode: TreemapColorScale) {
  const ranked = mode === 'ranked';
  const distinct = [...new Set([0, ...source.values.values()])].sort((a, b) => a - b);
  const max = !ranked && source.unit === '%' ? 100 : distinct[distinct.length - 1];
  const shades = new Map(
    distinct.map((value, index) => [
      value,
      ranked ? treemapLocColor(index, distinct.length - 1) : treemapLocColor(value, max),
    ]),
  );
  return { documentId, source, shades, max };
}

export type CanvasNodeStat = ReturnType<typeof canvasNodeStat>;
export const CanvasNodeStatContext = createContext<CanvasNodeStat | undefined>(undefined);
export const statNumber = (value: number) =>
  value.toLocaleString(undefined, {
    maximumFractionDigits: value > 0 && value < 1 ? 3 : 1,
  });

export function requestedCanvasStat() {
  const query = new URLSearchParams(location.search);
  return query.get('stat') ?? (query.has('rectView') ? (query.get('rectMetric') ?? 'source') : null);
}
