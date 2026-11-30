import { atom, computed, react, type Editor } from 'tldraw';
import { endpointKey, type EndpointIdentity } from '../../../../domain/mapping/workspace/endpointGeometry';
import type { CanvasRuntime } from './CanvasRuntimeContext';
import { nativeEdgeGeometry, nativeEndpointRect } from './nativeEdgeGeometry';
import { connectionStops, type ConnectionStop } from './connectionStops';
import { mappingShapeId } from './shapeProjection';
import { edgeFocusPosition } from './edgeFocusPosition';

export class ConnectionFocusController {
  constructor(private readonly runtime: CanvasRuntime) {}

  private readonly navigation = atom<{ owner: unknown; stop?: ConnectionStop; identity: EndpointIdentity } | undefined>('connection traversal cursor', undefined);

  readonly edges = computed('focused connections in page coordinates', () => {
    const runtime = this.runtime;
    if (!runtime.editor || runtime.interaction.get().subtreeDisabled) return [];
    const focused = runtime.focusedEdge.get();
    const edges = focused ? [{ id: focused.id, incoming: true, outgoing: true }] : runtime.nodeConnections.get();
    return edges.flatMap(edge => {
      const model = runtime.edges.get(edge.id).get();
      if (!model) return [];
      const arrow = nativeEdgeGeometry(runtime, model.edge, model.source, model.target);
      const source = nativeEndpointRect(runtime, model.source), target = nativeEndpointRect(runtime, model.target);
      if (!source || !target || !arrow.path) return [];
      const point = edgeFocusPosition(arrow.path, focused?.point ?? {
        x: (source.x + source.width / 2 + target.x + target.width / 2) / 2,
        y: (source.y + source.height / 2 + target.y + target.height / 2) / 2,
      });
      const direction: 'outgoing' | 'incoming' | undefined = focused ? undefined : edge.outgoing ? 'outgoing' : 'incoming';
      return point ? [{ ...edge, model, direction, point, source, target }] : [];
    });
  });

  readonly currentNode = computed('current connection node highlight', () => {
    const runtime = this.runtime;
    const node = runtime.focusedNode.get(), owner = runtime.focusedEdge.get() ?? node;
    const cursor = this.navigation.get();
    const identity = cursor && cursor.owner === owner ? cursor.identity : node;
    if (!identity?.contentNodeId) return;
    const key = endpointKey(identity);
    for (const edge of this.edges.get()) {
      for (const end of ['source', 'target'] as const) {
        const endpoint = edge.model[end];
        if (endpoint && endpointKey(endpoint.identity) === key) return edge[end];
      }
    }
  });

  private center(rect: { x: number; y: number; width: number; height: number }) {
    const editor = this.runtime.editor;
    // Continue the traversal from the canvas after activating an endpoint button.
    editor?.getContainer().focus({ preventScroll: true });
    editor?.centerOnPoint({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }, { animation: { duration: 180 } });
  }
  pan(stop: ConnectionStop) {
    const edge = this.edges.get().find(edge => edge.id === stop.id), endpoint = edge?.model[stop.end];
    if (!edge || !endpoint) return;
    this.navigation.set({ owner: this.runtime.focusedEdge.get() ?? this.runtime.focusedNode.get(), stop, identity: endpoint.identity });
    this.center(edge[stop.end]);
  }
  private navigate(forward: boolean) {
    const focused = this.runtime.focusedEdge.get();
    if (focused) { this.pan({ id: focused.id, end: forward ? 'target' : 'source' }); return; }
    const owner = this.runtime.focusedNode.get();
    if (!owner) return;
    const diagram = owner.contentNodeId ? undefined : this.runtime.grids.get(owner.displayNodeId).get()?.diagram;
    const stops = connectionStops(this.edges.get(), diagram?.content);
    if (!stops.length) return;
    const previous = this.navigation.get();
    let index = -1;
    if (previous?.owner === owner) {
      const last = previous.stop;
      if (last) index = stops.findIndex(stop => stop.id === last.id && stop.end === last.end && stop.overview === last.overview);
      // A clicked node or a deduplicated pair can have a different edge in this scope.
      if (index < 0) index = stops.findIndex(stop => endpointKey(stop.identity) === endpointKey(previous.identity));
    }
    const next = index < 0 ? (forward ? 0 : stops.length - 1) : (index + (forward ? 1 : -1) + stops.length) % stops.length;
    this.pan(stops[next]);
  }
  private enterDiagram() {
    const node = this.runtime.focusedNode.get(), owner = this.runtime.focusedEdge.get() ?? node;
    const previous = this.navigation.get();
    const cursor = previous?.owner === owner ? previous : undefined;
    const stop = cursor?.stop;
    const edge = stop && this.edges.get().find(edge => edge.id === stop.id);
    const identity = cursor?.identity ?? node;
    if (!identity || !this.runtime.grids.get(identity.displayNodeId).get()?.diagram) return false;
    const { displayNodeId, contentNodeId, revisionId } = identity;
    // Box anchors may render on the root label. Enter on one starts the diagram's full cycle.
    const atNode = contentNodeId && revisionId && !(edge && edge.model.edge[stop.end].kind === 'box');
    const rect = atNode
      ? nativeEndpointRect(this.runtime, this.runtime.resolveAnchor({ kind: 'content-node', displayNodeId, contentNodeId, revisionId, side: 'auto' }))
      : this.runtime.editor?.getShapePageBounds(mappingShapeId(displayNodeId));
    if (!rect) return false;
    this.runtime.focusDiagram(displayNodeId, atNode ? contentNodeId : undefined);
    this.navigation.set(atNode ? { owner: this.runtime.focusedNode.get(), identity,
      stop: stop && { id: stop.id, end: stop.end } } : undefined);
    this.center(rect);
    return true;
  }

  listen(root: HTMLElement, editor: Editor) {
    let gesture: { pointerId: number; camera: { x: number; y: number; z: number }; panning: boolean; focus: unknown } | undefined;
    const stop = react('clear unresolved connection focus', () => {
      if (!this.edges.get().length) this.runtime.clearConnectionFocus();
    });
    const key = (event: KeyboardEvent) => {
      const target = event.target;
      if (!this.edges.get().length || event.isComposing || event.ctrlKey || event.metaKey || event.altKey
        || target instanceof HTMLElement && (target.isContentEditable || target.closest('input,textarea,select,[role=textbox]'))) return;
      if (event.key === 'Enter') {
        if (event.shiftKey || target instanceof Element && target.closest('button,a,summary,[role=button]')) return;
        if (this.enterDiagram()) { event.preventDefault(); event.stopImmediatePropagation(); }
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Escape') return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (event.key === 'Escape') this.runtime.clearConnectionFocus();
      else this.navigate(event.key === 'ArrowRight');
    };
    const outside = (event: PointerEvent) => {
      const target = event.target;
      gesture = undefined;
      if (!this.edges.get().length) return;
      if (!(target instanceof Element) || !root.contains(target)) { this.runtime.clearConnectionFocus(); return; }
      if (target.closest('.diagram-canvas__controls,.edge-focus-hint')) return;
      const focus = this.runtime.focusedEdge.get() ?? this.runtime.focusedNode.get();
      const panning = event.button === 1 || editor.inputs.getIsPanning() || editor.getCurrentToolId() === 'hand';
      if (panning) { gesture = { pointerId: event.pointerId, camera: { ...editor.getCamera() }, panning: true, focus }; return; }
      if (target.closest('.diagram-connection-hit')) return;
      if (target.closest('button,input,textarea,select,[contenteditable],[data-mapping-static-ui]')) { this.runtime.clearConnectionFocus(); return; }
      // Wait until a canvas gesture ends: a pan must not act like a click-away.
      gesture = { pointerId: event.pointerId, camera: { ...editor.getCamera() }, panning: false, focus };
    };
    const end = (event: PointerEvent) => {
      const start = gesture;
      if (!start || start.pointerId !== event.pointerId) return;
      gesture = undefined;
      const camera = editor.getCamera();
      if (event.type !== 'pointercancel' && !start.panning
        && start.focus === (this.runtime.focusedEdge.get() ?? this.runtime.focusedNode.get())
        && camera.x === start.camera.x && camera.y === start.camera.y && camera.z === start.camera.z) this.runtime.clearConnectionFocus();
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    return () => {
      stop();
      window.removeEventListener('keydown', key, true); window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('pointerup', end, true); window.removeEventListener('pointercancel', end, true);
    };
  }
}
