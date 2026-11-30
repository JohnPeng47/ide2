import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { WindowPanel, type WindowPanelLayout } from '../window-panel/WindowPanel';
import { useEvalHistory } from './evalHistory';

function MarkdownScroll({ id, children }: { id: string; children: ReactNode }) {
  const { visit } = useEvalHistory();
  const scroll = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pane = scroll.current!;
    const saved = visit.position.markdown;
    const restore = () => {
      pane.scrollLeft = saved?.id === id ? saved.left : 0;
      pane.scrollTop = saved?.id === id ? saved.top : 0;
    };
    restore();

    // Saved Markdown and inline diagrams can finish rendering after the pane mounts.
    // Keep the intended offset through layout changes until the reader takes control.
    let restoring = saved?.id === id;
    const resize = new ResizeObserver(() => { if (restoring) restore(); });
    if (restoring) resize.observe(content.current!);
    const remember = () => {
      if (!restoring) visit.position.markdown = { id, left: pane.scrollLeft, top: pane.scrollTop };
    };
    const takeControl = () => {
      restoring = false;
      resize.disconnect();
      remember();
    };
    const inputs = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const;
    inputs.forEach(type => pane.addEventListener(type, takeControl, { capture: true, passive: true }));
    pane.addEventListener('scroll', remember);
    pane.addEventListener('click', remember, true);
    return () => {
      resize.disconnect();
      inputs.forEach(type => pane.removeEventListener(type, takeControl, true));
      pane.removeEventListener('scroll', remember);
      pane.removeEventListener('click', remember, true);
    };
  }, [id, visit]);
  return <div className="experiment-output-scroll" tabIndex={0} ref={scroll}><div ref={content}>{children}</div></div>;
}

type Pane = 'output' | 'prompt';
/** Shared resizable reader for outputs that do not need a canvas. */
export function ExperimentOutputPanel({ title, children, markdownId, promptTab }: { title: string; children: ReactNode; markdownId?: string;
  promptTab?: { active: boolean; split: boolean; minimized: boolean; select: (active: boolean, split: boolean, minimized: boolean) => void; content: ReactNode } }) {
  const [open, setOpen] = useState(true);
  const [layout, setLayout] = useState<WindowPanelLayout<Pane>>({ mode: 'full-single', pane: 'output', focusedPane: 'output', minimized: false, ratio: .5, minimizedWidth: .4 });
  const update = useCallback((patch: Partial<WindowPanelLayout<Pane>>) => setLayout(value => ({ ...value, ...patch })), []);
  const pane = promptTab?.active ? 'prompt' : 'output';
  const output = { id: 'output' as const, title: promptTab ? 'Report' : 'Output content',
    content: markdownId ? <MarkdownScroll id={markdownId}>{children}</MarkdownScroll>
      : <div className="experiment-output-scroll" tabIndex={0}>{children}</div> };
  const prompt = { id: 'prompt' as const, title: 'Generation prompt',
    content: <div className="experiment-output-scroll" tabIndex={0}>{promptTab?.content}</div> };
  return <div className="experiment-output-panel">
    {open ? <WindowPanel title={title} canvasId="experiment-output" sizeStorageKey="experiment-output"
      state={{ ...layout, mode: promptTab?.split ? 'full-split' : 'full-single', pane, minimized: promptTab?.minimized ?? false, focusedPane: promptTab?.split && !promptTab.minimized ? layout.focusedPane : pane }}
      onChange={patch => {
        if (promptTab && (patch.pane || patch.mode || patch.minimized !== undefined)) {
          const active = (patch.pane ?? (patch.minimized ? layout.focusedPane : pane)) === 'prompt';
          const split = patch.mode ? patch.mode === 'full-split' : patch.pane ? false : promptTab.split;
          promptTab.select(active, split, patch.minimized ?? promptTab.minimized);
        }
        update(patch);
      }} onClose={() => setOpen(false)} showSplitTabs={!!promptTab} canvas={null} modes={promptTab ? ['full-split', 'full-single'] : ['full-single']} allowBrowserZoom
      panes={promptTab ? [prompt, output] : [output]} />
      : <button type="button" className="experiment-output-reopen" onClick={() => setOpen(true)}>Open {title}</button>}
  </div>;
}
