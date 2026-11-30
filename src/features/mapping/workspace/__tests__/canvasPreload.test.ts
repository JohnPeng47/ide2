import { afterEach, expect, it, vi } from 'vitest';
import { preloadCanvases } from '../canvasPreload';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('waits to deliver a finished background read until a drag and subsequent wheel pan end', async () => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  const signal = new AbortController();
  const start = vi.fn(), deliver = vi.fn();
  let fetched!: () => void;
  const read = new Promise<void>(resolve => { fetched = resolve; });
  const loading = preloadCanvases(['a', 'b'], async (id, whenIdle) => {
    start(id);
    await read;
    await whenIdle();
    deliver(id);
  }, signal.signal);
  await vi.advanceTimersByTimeAsync(500);
  expect(start.mock.calls).toEqual([['a']]);
  events.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1 }));
  fetched();
  await vi.advanceTimersByTimeAsync(2000);
  expect(deliver).not.toHaveBeenCalled();
  events.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId: 1 }));
  await vi.advanceTimersByTimeAsync(400);
  events.dispatchEvent(new Event('wheel'));
  await vi.advanceTimersByTimeAsync(400);
  expect(deliver).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  await loading;
  expect(deliver.mock.calls).toEqual([['a'], ['b']]);
});

it('cancels a queue waiting for idle on unmount', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', new EventTarget());
  const signal = new AbortController(), load = vi.fn();
  const loading = preloadCanvases(['a'], load, signal.signal);
  signal.abort();
  await expect(loading).rejects.toBe(signal.signal.reason);
  expect(load).not.toHaveBeenCalled();
});
