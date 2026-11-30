/** Restore background canvases between gestures. Explicit opens bypass this queue. */
export async function preloadCanvases(ids: string[], load: (id: string, whenIdle: () => Promise<void>) => Promise<void>, signal: AbortSignal) {
  if (signal.aborted || !ids.length) return;
  const pointers = new Set<number>();
  const quietMs = 500;
  let quietAfter = performance.now() + quietMs;
  let wake: (() => void) | undefined;
  const defer = () => { quietAfter = performance.now() + quietMs; wake?.(); };
  const down = (event: PointerEvent) => { pointers.add(event.pointerId); defer(); };
  const up = (event: PointerEvent) => { pointers.delete(event.pointerId); defer(); };
  const reset = () => { pointers.clear(); defer(); };
  const events = new AbortController();
  const options = { capture: true, passive: true, signal: events.signal };
  window.addEventListener('pointerdown', down, options);
  window.addEventListener('pointerup', up, options);
  window.addEventListener('pointercancel', up, options);
  window.addEventListener('blur', reset, { signal: events.signal });
  window.addEventListener('wheel', defer, options);
  const stop = () => wake?.();
  signal.addEventListener('abort', stop);
  async function whenIdle() {
    while (!signal.aborted && (pointers.size || performance.now() < quietAfter)) {
      await new Promise<void>(resolve => {
        const timer = pointers.size ? undefined : setTimeout(resolve, quietAfter - performance.now());
        wake = () => { clearTimeout(timer); resolve(); };
      });
      wake = undefined;
    }
    signal.throwIfAborted();
  }
  try {
    for (const id of ids) {
      await whenIdle();
      await load(id, whenIdle);
      // Let queued input run before launching another restore.
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
  } finally {
    events.abort();
    signal.removeEventListener('abort', stop);
  }
}
