import type { Endpoint, PublicCanvas } from './format';

type Scope = { edge: string } | Endpoint;
type Stop = { edge: string; target: Endpoint };
export type ConnectionNavigation = {
  scope: Scope;
  edges: Set<string>;
  stops: Stop[];
  index: number;
};

const key = (target: Endpoint) => JSON.stringify([target.diagram, target.node]);
export function connectionNavigation(canvas: PublicCanvas, scope: Scope): ConnectionNavigation | undefined {
  const edges = new Set<string>();
  const overview = new Map<string, Stop>();
  const pairs = new Map<string, { remote: Stop; local: Stop; x: number; y: number }>();
  const box = 'diagram' in scope && canvas.boxes.find(box => box.id === scope.diagram);
  for (const { id, from, to, path, target } of canvas.edges) {
    if (!from || !to || !path || !target) continue;
    if ('edge' in scope) {
      if (id === scope.edge) return { scope, edges: new Set([id]), stops: [{edge: id, target: from}, {edge: id, target: to}], index: -1 };
      continue;
    }
    const matches = (t: Endpoint) => t.diagram === scope.diagram && (!scope.node || scope.node === t.node);
    const incoming = matches(to), outgoing = matches(from);
    if ((!incoming && !outgoing) || (!scope.node && incoming && outgoing)) continue;
    edges.add(id);
    const remote = { edge: id, target: incoming ? from : to };
    const local = { edge: id, target: incoming ? to : from };
    const remoteKey = key(remote.target);
    if (!scope.node && !overview.has(remoteKey)) overview.set(remoteKey, remote);
    if (!scope.node && !local.target.node) continue;
    const pairKey = JSON.stringify([remoteKey, key(local.target)]);
    const anchor = box && local.target.node ? box.anchors?.[local.target.node] : undefined;
    if (!pairs.has(pairKey)) pairs.set(pairKey, {remote, local, x: anchor?.x ?? 0, y: anchor?.y ?? 0});
  }
  // Whole diagrams visit each external endpoint once, then each child/remote pair in reading order.
  const ordered = [...pairs.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  const stops = [...overview.values(), ...ordered.flatMap(pair => [pair.remote, pair.local])];
  return stops.length ? { scope, edges, stops, index: -1 } : undefined;
}

export function connectionStep(nav: ConnectionNavigation, forward: boolean) {
  if ('edge' in nav.scope) return forward ? 1 : 0;
  if (nav.index < 0) return forward ? 0 : nav.stops.length - 1;
  return (nav.index + (forward ? 1 : -1) + nav.stops.length) % nav.stops.length;
}
