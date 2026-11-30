import type { DiagramContent } from '../../../../domain/core/diagrams/diagramContent';
import { diagramContentNodes } from '../../../../domain/core/diagrams/diagramContentNodes';
import { endpointKey, type EndpointIdentity } from '../../../../domain/mapping/workspace/endpointGeometry';
import type { EdgeModel } from './CanvasRuntimeContext';

type End = 'source' | 'target';
export type ConnectionStop = { id: string; end: End; overview?: boolean };

export function connectionStops(edges: readonly { id: string; incoming: boolean; model: EdgeModel }[], diagram?: DiagramContent) {
  type Stop = ConnectionStop & { identity: EndpointIdentity };
  const external = new Map<string, Stop>();
  const pairs: { nodeOrder: number; remote: Stop; local: Stop }[] = [];
  const seenPairs = new Set<string>();
  const nodes = diagram ? [...diagramContentNodes(diagram)].sort((a, b) => a.line - b.line || a.startColumn - b.startColumn) : [];
  const order = new Map(nodes.map((node, index) => [node.id, index]));

  for (const { id, incoming, model } of edges) {
    const remoteEnd = incoming ? 'source' : 'target', localEnd = incoming ? 'target' : 'source';
    const remoteEndpoint = model[remoteEnd], localEndpoint = model[localEnd];
    if (!remoteEndpoint || !localEndpoint) continue;
    const remote: Stop = { id, end: remoteEnd, identity: remoteEndpoint.identity };
    const local: Stop = { id, end: localEnd, identity: localEndpoint.identity };
    const remoteKey = endpointKey(remoteEndpoint.identity);
    if (diagram && !external.has(remoteKey)) external.set(remoteKey, { ...remote, overview: true });

    const anchor = model.edge[local.end];
    // Whole-box targets can render on a root label. Only explicit content
    // anchors contribute a child pair when traversing the whole diagram.
    if (diagram && anchor.kind === 'box') continue;
    const pairKey = JSON.stringify([remoteKey, endpointKey(localEndpoint.identity)]);
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    pairs.push({ nodeOrder: anchor.kind === 'content-node' ? order.get(anchor.contentNodeId) ?? 0 : 0, remote, local });
  }
  pairs.sort((a, b) => a.nodeOrder - b.nodeOrder);
  return [...external.values(), ...pairs.flatMap(pair => [pair.remote, pair.local])];
}
