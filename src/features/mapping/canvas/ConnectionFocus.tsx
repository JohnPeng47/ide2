import { useMemo } from 'react';
import { PageAnchor, PageOutline, usePageScale, type PageRect } from './PageLayer';
import './diagramConnections.css';

type FocusedConnection = {
  id: string;
  source: PageRect;
  target: PageRect;
  point: { x: number; y: number; orientation: 'horizontal' | 'vertical' };
  direction?: 'incoming' | 'outgoing';
};

export function ConnectionFocus({ edges, currentNode, centerEndpoint }: {
  edges: readonly FocusedConnection[];
  currentNode?: PageRect;
  centerEndpoint: (id: string, end: 'source' | 'target') => void;
}) {
  const scale = usePageScale();
  const hints = useMemo(() => {
    // Controls retain their pixel size. Their relative positions change on zoom or endpoint movement.
    const placed: { left: number; top: number }[] = [];
    return edges.map(edge => {
      const { x, y, orientation } = edge.point;
      const left = x * scale + (orientation === 'horizontal' ? -32 : 8);
      const top = y * scale - (orientation === 'horizontal' ? 44 : 18);
      let offset = 0;
      while (placed.some(other => Math.abs(other.left - left) < 68 && Math.abs(other.top - (top - offset)) < 40)) offset += 40;
      placed.push({ left, top: top - offset });
      return { edge, at: { x, y: y - offset / scale } };
    });
  }, [edges, scale]);
  if (!edges.length) return null;
  return <div className="edge-focus-overlay">
    <svg aria-hidden="true">{edges.map(edge => <g key={edge.id}>
      <PageOutline rect={edge.source} padding={3} radius={3} data-edge-endpoint="source" data-edge-direction={edge.direction} />
      <PageOutline rect={edge.target} padding={3} radius={3} data-edge-endpoint="target" data-edge-direction={edge.direction} />
    </g>)}
      {currentNode && <PageOutline className="connection-current-node" rect={currentNode} radius={2} />}
    </svg>
    {hints.map(({ edge, at }) => <PageAnchor key={edge.id} at={at}>
      <div className="edge-focus-hint" data-focused-edge={edge.id} data-edge-direction={edge.direction} data-orientation={edge.point.orientation}
        role="group" aria-label={edge.direction ? `Endpoints of ${edge.direction} connection` : 'Focused edge endpoints'} data-mapping-static-ui data-diagram-canvas-static-ui>
        <button type="button" aria-label="Focus source node" aria-keyshortcuts={edge.direction ? undefined : 'ArrowLeft'} title="Focus source node" onClick={() => centerEndpoint(edge.id, 'source')}><kbd>←</kbd></button>
        <button type="button" aria-label="Focus target node" aria-keyshortcuts={edge.direction ? undefined : 'ArrowRight'} title="Focus target node" onClick={() => centerEndpoint(edge.id, 'target')}><kbd>→</kbd></button>
      </div>
    </PageAnchor>)}
  </div>;
}
