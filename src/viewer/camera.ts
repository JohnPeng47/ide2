import {
  beginCanvasPinch, canvasPinchGeometry, recenterCanvasTransform, scaleCanvasTransform, updateCanvasPinch,
  type CanvasPinch, type CanvasPoint, type CanvasTransform,
} from '../../domain/core/diagrams/diagramCanvas';
import type { PublicCanvas } from './format';

type Bounds = Pick<PublicCanvas['boxes'][number], 'x' | 'y' | 'w' | 'h'>;

function sceneBounds(boxes: Bounds[]): Bounds {
  const first = boxes[0];
  let left = first.x, top = first.y, right = left + first.w, bottom = top + first.h;
  for (const box of boxes) {
    left = Math.min(left, box.x); top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.w); bottom = Math.max(bottom, box.y + box.h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function attachCamera(viewport: HTMLElement, world: HTMLElement, canvas: PublicCanvas, focus?: Bounds, nodeFocus = false, onPick?: (target: Element, double: boolean) => void) {
  const scene = sceneBounds(canvas.boxes);
  let size = { width: viewport.clientWidth, height: viewport.clientHeight };
  let camera: CanvasTransform;
  const center = () => ({ x: size.width / 2, y: size.height / 2 });
  const fitScale = (bounds: Bounds) => Math.min(Math.max(1, size.width - 48) / bounds.w, Math.max(1, size.height - 48) / bounds.h, 4);
  const minScale = () => Math.min(.025, fitScale(scene));
  const apply = (next: CanvasTransform) => {
    camera = next;
    world.style.transform = `translate3d(${next.offset.x}px, ${next.offset.y}px, 0) scale(${next.scale})`;
  };
  const frame = (bounds: Bounds, scale = fitScale(bounds)) => {
    apply({ scale, offset: {
      x: size.width / 2 - (bounds.x + bounds.w / 2) * scale,
      y: size.height / 2 - (bounds.y + bounds.h / 2) * scale,
    } });
  };
  const fit = () => frame(scene);
  const zoom = (factor: number, anchor = center()) => apply(scaleCanvasTransform(camera, camera.scale * factor, anchor, minScale()));
  const pan = (dx: number, dy: number) => apply({ scale: camera.scale, offset: { x: camera.offset.x + dx, y: camera.offset.y + dy } });
  if (focus) frame(focus, nodeFocus ? Math.min(1.4, fitScale(focus)) : fitScale(focus));
  else if (canvas.camera) {
    const { x, y, z } = canvas.camera;
    apply({ scale: z, offset: { x: x * z, y: y * z } });
  } else fit();

  const abort = new AbortController();
  const options = { signal: abort.signal };
  const local = (event: MouseEvent) => {
    const rect = viewport.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const contacts = new Map<number, CanvasPoint>();
  let pinch: CanvasPinch | undefined;
  let tap: { target: Element; start: CanvasPoint; id: number } | undefined;
  // The first click can reframe the scene or open source. Resolve the pair before doing either.
  let pending: { target: Element; at: CanvasPoint; pointerType: string; timer: number } | undefined;
  const cancelPick = () => { window.clearTimeout(pending?.timer); pending = undefined; };
  const pickTarget = (el: Element) => el.closest('[data-edge],[data-viewer-node],[data-box]') ?? el;
  const touchPair = () => {
    const [first, second] = contacts.values();
    return first && second ? canvasPinchGeometry(first, second) : null;
  };
  viewport.addEventListener('pointerdown', event => {
    if (pending && (event.button !== 0 || pickTarget(event.target as Element) !== pending.target)) cancelPick();
    if (event.button !== 0 && event.button !== 1 || contacts.size >= 2) return;
    if (event.button === 0 && (event.target as Element).closest('a,summary,.connection-keys')) return;
    event.preventDefault();
    viewport.focus({ preventScroll: true });
    viewport.setPointerCapture(event.pointerId);
    contacts.set(event.pointerId, local(event));
    const pair = touchPair();
    tap = !pair && event.button === 0 ? {target: event.target as Element, start: local(event), id: event.pointerId} : undefined;
    if (pair) { cancelPick(); pinch = beginCanvasPinch(camera, pair); }
    viewport.classList.add('dragging');
  }, options);
  viewport.addEventListener('pointermove', event => {
    const previous = contacts.get(event.pointerId);
    if (!previous) return;
    const next = local(event);
    if (tap && Math.hypot(next.x - tap.start.x, next.y - tap.start.y) > 4) { tap = undefined; cancelPick(); }
    contacts.set(event.pointerId, next);
    if (contacts.size === 1) pan(next.x - previous.x, next.y - previous.y);
    else {
      const pair = touchPair();
      if (pair) {
        pinch ??= beginCanvasPinch(camera, pair);
        apply(updateCanvasPinch(pinch, pair, minScale()));
      }
    }
  }, options);
  const release = (event: PointerEvent) => {
    if (!contacts.delete(event.pointerId)) return;
    if (tap?.id === event.pointerId && event.type === 'pointerup') {
      const target = pickTarget(tap.target);
      if (!target.matches('[data-edge],[data-viewer-node],[data-box]')) {
        cancelPick();
        onPick?.(target, false);
      } else if (pending?.target === target && pending.pointerType === event.pointerType && Math.hypot(pending.at.x - tap.start.x, pending.at.y - tap.start.y) <= (event.pointerType === 'touch' ? 12 : 5)) {
        cancelPick();
        onPick?.(target, true);
      } else {
        cancelPick();
        pending = { target, at: tap.start, pointerType: event.pointerType, timer: window.setTimeout(() => {
          pending = undefined;
          onPick?.(target, false);
        }, 400) };
      }
    }
    tap = undefined;
    pinch = undefined;
    viewport.classList.toggle('dragging', contacts.size > 0);
  };
  viewport.addEventListener('pointerup', release, options);
  viewport.addEventListener('pointercancel', release, options);
  viewport.addEventListener('lostpointercapture', release, options);
  window.addEventListener('pointerdown', event => {
    if (!viewport.contains(event.target as Node)) cancelPick();
  }, {...options, capture: true});
  window.addEventListener('blur', cancelPick, options);
  window.addEventListener('popstate', cancelPick, options);
  viewport.addEventListener('wheel', event => {
    cancelPick();
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? size.height : 1;
    if (event.ctrlKey || event.metaKey) zoom(Math.exp(-event.deltaY * unit * .002), local(event));
    else pan(-event.deltaX * unit, -event.deltaY * unit);
  }, { ...options, passive: false });
  window.addEventListener('keydown', cancelPick, {...options, capture: true});
  viewport.addEventListener('keydown', event => {
    if (event.target !== viewport || event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case 'ArrowLeft': pan(40, 0); break;
      case 'ArrowRight': pan(-40, 0); break;
      case 'ArrowUp': pan(0, 40); break;
      case 'ArrowDown': pan(0, -40); break;
      case '+': case '=': zoom(1.25); break;
      case '-': zoom(1 / 1.25); break;
      case '0': fit(); break;
      default: return;
    }
    event.preventDefault();
  }, options);
  const observer = new ResizeObserver(() => {
    const next = { width: viewport.clientWidth, height: viewport.clientHeight };
    if (next.width !== size.width || next.height !== size.height) {
      apply(recenterCanvasTransform(camera, size, next));
      size = next;
    }
  });
  observer.observe(viewport);
  return { zoom, fit, centerOn: (bounds: Bounds) => frame(bounds, camera.scale), read: () => camera, restore: apply, frame: (bounds: Bounds, node = false) => frame(bounds, node ? Math.min(1.4, fitScale(bounds)) : fitScale(bounds)), dispose() { cancelPick(); abort.abort(); observer.disconnect(); } };
}
