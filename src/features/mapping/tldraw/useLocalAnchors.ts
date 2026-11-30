import { useCallback, useLayoutEffect, useRef } from 'react';
import { transact } from 'tldraw';
import { whenCameraIdle } from './whenCameraIdle';
import { endpointKey, type EndpointIdentity } from '../../../../domain/mapping/workspace/endpointGeometry';
import { diagramRoutingObstacles } from '../../../../domain/mapping/workspace/routingObstacles';
import type { CanvasRuntime } from './CanvasRuntimeContext';

/** Read relative to the shape's own DOM origin in one layout pass. Translation
 * cancels out; the camera never invalidates this hook. A culled node has no rect,
 * which means "not measurable", not "this semantic anchor was deleted". */
export function useLocalAnchors(runtime: CanvasRuntime, nodeId: string, layoutKey: string) {
  const elements = useRef(new Map<string, { identity: EndpointIdentity; element: Element }>());
  const observer = useRef<ResizeObserver | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  const cancelDeferred = useRef<(() => void) | undefined>(undefined);
  const needsMeasurement = useRef(true);
  const text = useRef<HTMLPreElement | null>(null);
  const measure = useCallback(() => {
    cancelDeferred.current = undefined;
    const pre = text.current, body = pre?.closest<HTMLElement>('.mapping-native-body');
    const model = runtime.grids.get(nodeId).get();
    if (!pre || !body || !model?.diagram || model.layoutKey !== layoutKey) return;
    const diagram = model.diagram;
    const origin = body.getBoundingClientRect();
    if (!origin.width) return;
    const scale = origin.width / parseFloat(getComputedStyle(body).width);
    if (!Number.isFinite(scale) || scale <= 0) return;
    needsMeasurement.current = false;
    transact(() => {
      for (const { identity, element } of elements.current.values()) {
        const rect = element.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        runtime.anchors.set(identity, layoutKey, { x: (rect.x - origin.x) / scale, y: (rect.y - origin.y) / scale,
          width: rect.width / scale, height: rect.height / scale });
      }
      // Measure every text span, including unparsed notes and tree guides. Using
      // the model's estimated cell here disagrees with measured endpoints once
      // fonts or line heights differ from the default grid.
      const rows = [...pre.querySelectorAll(':scope > .ascii-line')].map(row => {
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT), nodes: { node: Node; start: number; end: number }[] = [];
        let node: Node | null, offset = 0;
        while ((node = walker.nextNode())) {
          const end = offset + (node.textContent?.length ?? 0);
          nodes.push({ node, start: offset, end }); offset = end;
        }
        return nodes;
      });
      const round = (value: number) => Math.round(value * 100) / 100;
      const obstacles = diagramRoutingObstacles(nodeId, diagram.content, model.view, model.cell, (row, start, end) => {
        const nodes = rows[row], first = nodes?.find(part => part.start <= start && part.end > start);
        const last = nodes?.find(part => part.start < end && part.end >= end);
        if (!first || !last) return;
        const range = document.createRange();
        range.setStart(first.node, start - first.start); range.setEnd(last.node, end - last.start);
        const rect = range.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        return { x: round((rect.x - origin.x) / scale), y: round((rect.y - origin.y) / scale),
          width: round(rect.width / scale), height: round(rect.height / scale) };
      });
      runtime.routing.setMeasurements(nodeId, layoutKey, obstacles);
    });
  }, [runtime, nodeId, layoutKey]);
  const schedule = useCallback(() => {
    needsMeasurement.current = true;
    if (frame.current !== undefined || cancelDeferred.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      cancelDeferred.current = whenCameraIdle(runtime.editor, measure);
    });
  }, [runtime, measure]);
  const registerEndpoint = useCallback((identity: EndpointIdentity, element: Element | null) => {
    const key = endpointKey(identity), previous = elements.current.get(key);
    if (previous?.element === element) return;
    if (previous) observer.current?.unobserve(previous.element);
    if (element) { elements.current.set(key, { identity, element }); observer.current?.observe(element); }
    else elements.current.delete(key);
    schedule();
  }, [schedule]);
  const registerText = useCallback((element: HTMLPreElement | null) => {
    if (text.current) observer.current?.unobserve(text.current);
    text.current = element;
    if (element) observer.current?.observe(element);
    schedule();
  }, [schedule]);
  useLayoutEffect(() => {
    // Culling changes display to none and back. Keep the last visible sizes
    // so revealing an unchanged diagram cannot invalidate all connection lanes.
    const sizes = new WeakMap<Element, DOMRectReadOnly>();
    observer.current = new ResizeObserver(entries => {
      let changed = false;
      for (const { target, contentRect } of entries) {
        if (!contentRect.width && !contentRect.height) continue;
        const previous = sizes.get(target);
        sizes.set(target, contentRect);
        if (needsMeasurement.current || previous?.width !== contentRect.width || previous.height !== contentRect.height) changed = true;
      }
      if (changed) schedule();
    });
    for (const { element } of elements.current.values()) observer.current.observe(element);
    if (text.current) observer.current.observe(text.current);
    schedule();
    document.fonts.addEventListener('loadingdone', schedule);
    return () => {
      observer.current?.disconnect(); observer.current = undefined;
      document.fonts.removeEventListener('loadingdone', schedule);
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
      frame.current = undefined;
      cancelDeferred.current?.(); cancelDeferred.current = undefined;
    };
  }, [schedule]);
  return { registerEndpoint, registerText };
}
