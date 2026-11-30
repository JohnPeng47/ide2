import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PanelConnector } from '../shared/diagrams/PanelConnector';
import type { Catalog, Endpoint, PublicCanvas } from './format';
import { BoxContent } from './BoxContent';
import { attachCamera } from './camera';
import { connectionNavigation, connectionStep, type ConnectionNavigation } from './connectionNavigation';
import type { CanvasTransform } from '../../domain/core/diagrams/diagramCanvas';
import { boxTitle, destinationLabel, focusBounds, type Focus } from './navigation';
import { DiagramSearch } from './Search';
import { Stats, metrics, statValues, type Metric } from './Stats';
import { SourcePane, type SourceSelection } from './SourcePane';
import '../app/styles/foundations.css';
import '../app/styles/themes.css';
import '../shared/diagrams/diagramText.css';
import './surface.css';

type Panel = 'Diagrams' | 'Canvas' | 'Search' | 'Stats' | 'Connections';
const none: Record<string, number> = {};
function Workspace({ published, catalog, slug }: { published: PublicCanvas; catalog: Catalog; slug: string }) {
  const viewport = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null);
  const camera = useRef<ReturnType<typeof attachCamera> | null>(null);
  const activeEntry = useRef<string>(history.state?.canvasEntry ?? 'initial');
  const entrySerial = useRef(0);
  const visitedCameras = useRef(new Map<string, CanvasTransform>());
  const [url, setUrl] = useState(location.search);
  const query = useMemo(() => new URLSearchParams(url), [url]);
  const viewId = query.get('view') ?? '',
    saved = published.views?.find((v) => v.id === viewId);
  const canvas: PublicCanvas = saved?.scene ?? published;
  const evidence = canvas.evidence;
  const [panel, setPanel] = useState<Panel>(() => (query.has('stat') ? 'Stats' : 'Diagrams'));
  const [shown, setShown] = useState(() => !matchMedia('(max-width:700px)').matches || query.has('stat'));
  const [filter, setFilter] = useState(''),
    [global, setGlobal] = useState(false);
  const [folds, setFolds] = useState<Set<string>>(new Set());
  const searchInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<SourceSelection>();
  const [metric, setMetric] = useState<Metric>(() => {
    const m = query.get('stat');
    return m && Object.hasOwn(metrics, m) ? (m as Metric) : 'treemap';
  });
  const [workload, setWorkload] = useState(evidence?.workloads[0]?.id ?? '');
  const [edgeId, setEdgeId] = useState<string>();
  const [traversal, setTraversal] = useState<ConnectionNavigation>();
  const cursor = traversal?.stops[traversal.index]?.target;
  const origin = traversal && 'diagram' in traversal.scope ? traversal.scope : undefined;
  const highlighted = cursor ?? origin;
  const diagram = query.get('diagram'),
    node = query.get('node') ?? undefined;
  const box = canvas.boxes.find((b) => b.id === diagram);
  const requestedLine = Number(query.get('line'));
  const line =
    box && Number.isSafeInteger(requestedLine) && requestedLine > 0 && requestedLine <= box.rows.length
      ? requestedLine
      : undefined;
  const invalidLine = query.has('line') && line === undefined;
  const sourceKey = JSON.stringify([viewId, diagram, node, line]);
  const lastSource = useRef<{ key: string; selection: SourceSelection } | undefined>(undefined);
  useEffect(() => {
    if (source) lastSource.current = { key: sourceKey, selection: source };
  }, [source, sourceKey]);
  const ranges = useMemo(
    () => evidence?.ranges.filter((r) => r.diagram === diagram && r.node === node) ?? [],
    [evidence, diagram, node],
  );
  const colors = useMemo(
    () => (panel === 'Stats' && shown ? statValues(evidence, metric, workload) : none),
    [panel, shown, metric, evidence, workload],
  );
  const max = metric === 'percent' ? 100 : Math.max(0, ...Object.values(colors));
  const named = canvas.boxes.filter((b) => b.rows.length);
  function tab(p: Panel) {
    setPanel(p);
    setShown(true);
  }
  function visit(params: URLSearchParams) {
    const to = '?' + params;
    if (location.search !== to) {
      const departing = camera.current?.read();
      if (departing) visitedCameras.current.set(activeEntry.current, departing);
      history.replaceState({ ...history.state, camera: departing }, '', location.href);
      activeEntry.current = performance.timeOrigin + '-' + ++entrySerial.current;
      history.pushState({ canvasEntry: activeEntry.current }, '', to);
    }
    setUrl(to);
  }
  function go(target: Focus, options: { read?: boolean; connections?: boolean } = {}) {
    setTraversal(undefined);
    setFolds((old) => {
      if (!old.has(target.diagram)) return old;
      const next = new Set(old);
      next.delete(target.diagram);
      return next;
    });
    const params = new URLSearchParams({ canvas: slug, diagram: target.diagram });
    if (viewId) params.set('view', viewId);
    if (target.node) params.set('node', target.node);
    if (target.line) params.set('line', String(target.line));
    if ('?' + params === location.search) {
      const b = canvas.boxes.find((b) => b.id === target.diagram);
      if (b) camera.current?.frame(focusBounds(b, target.node, target.line), !!(target.node || target.line));
    }
    visit(params);
    setEdgeId(undefined);
    const first = options.read
      ? evidence?.ranges.find((r) => r.diagram === target.diagram && r.node === target.node)
      : undefined;
    setSource(first);
    if (options.connections) tab('Connections');
    if (matchMedia('(max-width:700px)').matches && !options.connections) setShown(false);
  }
  function openEdge(id: string) {
    setTraversal(undefined);
    setEdgeId(id);
    setSource(undefined);
    tab('Connections');
  }
  function centerEndpoint(target: Endpoint) {
    const b = canvas.boxes.find(b => b.id === target.diagram);
    if (!b) return;
    if (target.node && folds.has(b.id)) {
      const next = new Set(folds);
      next.delete(b.id);
      setFolds(next);
    }
    camera.current?.centerOn(focusBounds(b, target.node));
    viewport.current?.focus({preventScroll: true});
  }
  function startTraversal(scope: { edge: string } | Endpoint) {
    const next = connectionNavigation(canvas, scope);
    if (!next) return false;
    setEdgeId(undefined);
    setSource(undefined);
    setTraversal(next);
    viewport.current?.focus({preventScroll: true});
    return true;
  }
  function step(forward: boolean) {
    if (!traversal) return;
    const index = connectionStep(traversal, forward);
    setTraversal({...traversal, index});
    centerEndpoint(traversal.stops[index].target);
  }
  function enterEndpoint() {
    if (!highlighted) return;
    const next = connectionNavigation(canvas, {diagram: highlighted.diagram});
    if (next && highlighted.node) {
      const edge = traversal?.stops[traversal.index]?.edge;
      const matches = (s: ConnectionNavigation['stops'][number]) =>
        s.target.diagram === highlighted.diagram && s.target.node === highlighted.node;
      next.index = next.stops.findIndex(s => s.edge === edge && matches(s));
      if (next.index < 0) next.index = next.stops.findIndex(matches);
    }
    setTraversal(next);
    centerEndpoint(highlighted);
  }
  const onPick = useRef<(el: Element, double: boolean) => void>(() => {});
  onPick.current = (el, double) => {
    const edge = el.closest('[data-edge]')?.getAttribute('data-edge');
    if (edge) {
      if (double && traversal && 'edge' in traversal.scope && traversal.scope.edge === edge) setTraversal(undefined);
      else if (!double || !startTraversal({edge})) openEdge(edge);
      return;
    }
    const b = canvas.boxes.find((b) => b.id === el.closest('[data-box]')?.getAttribute('data-box'));
    if (!b?.rows.length) { setTraversal(undefined); return; }
    const target = { diagram: b.id, node: el.closest<HTMLElement>('[data-viewer-node]')?.dataset.viewerNode };
    if (double) { startTraversal(target); return; }
    go(target, {
      read: true,
      connections: !evidence?.ranges.some((r) => r.diagram === b.id && r.node === target.node),
    });
  };
  useLayoutEffect(() => {
    const instance = attachCamera(viewport.current!, world.current!, canvas, undefined, false, (el, double) =>
      onPick.current(el, double),
    );
    camera.current = instance;
    if (!canvas.camera) instance.fit();
    return () => {
      instance.dispose();
      camera.current = null;
    };
  }, [canvas]);
  useLayoutEffect(() => {
    const previousCamera = visitedCameras.current.get(activeEntry.current) ?? history.state?.camera;
    if (previousCamera) camera.current?.restore(previousCamera);
    else if (box) camera.current?.frame(focusBounds(box, node, line), !!(node || line));
  }, [url, canvas, box, node, line]);
  useEffect(() => {
    const back = () => {
      // popstate already points at the destination. Keep the departing camera by
      // entry ID so Forward can restore it without publishing on each pan.
      const departing = camera.current?.read();
      if (departing) visitedCameras.current.set(activeEntry.current, departing);
      activeEntry.current = history.state?.canvasEntry ?? 'initial';
      setTraversal(undefined);
      setUrl(location.search);
      setSource(undefined);
      setEdgeId(undefined);
    };
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setTraversal(undefined);
        setGlobal(e.shiftKey);
        searchInput.current?.focus();
        searchInput.current?.select();
        setSource(undefined);
        tab('Search');
      } else if (e.key === 'Escape') {
        setSource(undefined);
        setEdgeId(undefined);
        setShown(false);
      }
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest('.surface,[aria-label="Canvas controls"]')) setTraversal(undefined);
    };
    window.addEventListener('pointerdown', outside, true);
    const mobile = matchMedia('(max-width:700px)');
    const resize = () => setShown(!mobile.matches);
    mobile.addEventListener('change', resize);
    window.addEventListener('popstate', back);
    window.addEventListener('keydown', keys);
    return () => {
      mobile.removeEventListener('change', resize);
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('popstate', back);
      window.removeEventListener('keydown', keys);
    };
  }, []);
  const currentEdge = canvas.edges.find((e) => e.id === edgeId);
  const focusedEdge = traversal && 'edge' in traversal.scope ? traversal.scope.edge : edgeId;
  const endpointEdge = canvas.edges.find(e => e.id === focusedEdge);
  const incident = canvas.edges.filter((e) =>
    [e.from, e.to].some((t) => t?.diagram === diagram && (!node || t.node === node)),
  );
  const connections = box ? incident : canvas.edges;
  const targetButton = (name: string, t?: Endpoint) =>
    t && (
      <button onClick={() => go(t, { connections: true })}>
        {name}
        <small>{destinationLabel(canvas.boxes, t)}</small>
      </button>
    );
  return (
    <>
      <header className="viewer-bar">
        <button
          aria-expanded={shown}
          onClick={() => {
            setPanel('Diagrams');
            setShown(!shown || panel !== 'Diagrams');
          }}
        >
          Explorer
        </button>
        <h1>{canvas.title}</h1>
        <nav aria-label="Workspace tools">
          <a className="experiment-link" href="experiments/index.html">Experiments</a>
          {(['Search', 'Stats'] as const).map((p) => (
            <button
              key={p}
              aria-pressed={shown && panel === p}
              onClick={() => {
                tab(p);
                setSource(undefined);
              }}
            >
              {p}
            </button>
          ))}
          {evidence && (
            <button
              onClick={() => {
                setSource(
                  lastSource.current?.key === sourceKey
                    ? lastSource.current.selection
                    : (ranges[0] ?? { file: evidence.files[0].path }),
                );
                if (innerWidth <= 700) setShown(false);
              }}
            >
              Source
            </button>
          )}
        </nav>
        <nav aria-label="Canvas controls">
          <button aria-label="Zoom out" onClick={() => camera.current?.zoom(0.8)}>
            −
          </button>
          <button aria-label="Zoom in" onClick={() => camera.current?.zoom(1.25)}>
            +
          </button>
          <button onClick={() => camera.current?.fit()}>Fit</button>
        </nav>
      </header>
      {((diagram && !box) || (node && !box?.anchors?.[node]) || (viewId && !saved) || invalidLine) && (
        <p role="status" className="notice">
          The linked location is unavailable in this snapshot.
        </p>
      )}
      <div className="viewer-workspace">
        {shown && (
          <aside className="explorer" aria-label="Project diagram explorer">
            <header>
              <strong>Explorer</strong>
              <button aria-label="Minimize explorer" onClick={() => setShown(false)}>
                ×
              </button>
            </header>
            <nav className="explorer-tabs" aria-label="Explorer mode">
              {(['Diagrams', 'Canvas', 'Connections'] as const).map((p) => (
                <button key={p} aria-pressed={panel === p} onClick={() => tab(p)}>
                  {p}
                </button>
              ))}
            </nav>
            {panel === 'Diagrams' && (
              <section>
                <h2>Project diagrams</h2>
                <input
                  type="search"
                  aria-label="Filter diagrams"
                  placeholder="Filter diagrams…"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
                {[...new Set(catalog.canvases.map((c) => c.group))].map((g) => {
                  const items = catalog.canvases.filter(
                    (c) => c.group === g && (g + ' ' + c.title).toLowerCase().includes(filter.toLowerCase()),
                  );
                  return (
                    items.length > 0 && (
                      <details key={g} open>
                        <summary>{g}</summary>
                        <ul className="result-list">
                          {items.map((c) => (
                            <li key={c.slug}>
                              <a aria-current={c.slug === slug ? 'page' : undefined} href={'?canvas=' + c.slug}>
                                {c.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )
                  );
                })}
                <h3>On this canvas</h3>
                <ul className="result-list">
                  {named
                    .filter((b) => boxTitle(b).toLowerCase().includes(filter.toLowerCase()))
                    .map((b) => (
                      <li key={b.id}>
                        <button onClick={() => go({ diagram: b.id })}>{boxTitle(b)}</button>
                      </li>
                    ))}
                </ul>
              </section>
            )}
            {panel === 'Canvas' && (
              <section>
                <h2>Views</h2>
                <label>
                  Published view
                  <select
                    value={viewId}
                    onChange={(e) => {
                      const q = new URLSearchParams({ canvas: slug });
                      if (e.target.value) q.set('view', e.target.value);
                      setSource(undefined);
                      setEdgeId(undefined);
                      setTraversal(undefined);
                      setFolds(new Set());
                      visit(q);
                    }}
                  >
                    <option value="">Published canvas</option>
                    {published.views?.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
                <h3>Diagrams</h3>
                <ul className="result-list">
                  {named.map((b) => (
                    <li key={b.id}>
                      <button onClick={() => go({ diagram: b.id })}>{boxTitle(b)}</button>
                      <button
                        aria-label={(folds.has(b.id) ? 'Expand ' : 'Collapse ') + boxTitle(b)}
                        onClick={() =>
                          setFolds((old) => {
                            const n = new Set(old);
                            if (n.has(b.id)) n.delete(b.id);
                            else n.add(b.id);
                            return n;
                          })
                        }
                      >
                        {folds.has(b.id) ? 'Expand' : 'Collapse'}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {panel === 'Connections' && (
              <section>
                <h2>Connections</h2>
                {currentEdge && (
                  <div className="connection-detail">
                    <strong>{currentEdge.label?.text || currentEdge.id}</strong>
                    {targetButton('Focus source node', currentEdge.from)}
                    {targetButton('Focus target node', currentEdge.to)}
                  </div>
                )}
                {box && <p>{node ? destinationLabel(canvas.boxes, { diagram: box.id, node }) : boxTitle(box)}</p>}
                <p>
                  {connections.length} {box ? 'connected' : 'published'} edges
                </p>
                <ul className="result-list">
                  {connections.map((e) => (
                    <li key={e.id}>
                      <button onClick={() => openEdge(e.id)}>
                        {e.label?.text ||
                          (e.from && e.to
                            ? destinationLabel(canvas.boxes, e.from) + ' → ' + destinationLabel(canvas.boxes, e.to)
                            : e.id)}
                        {box && (
                          <small>
                            {e.from?.diagram === box.id && (!node || node === e.from.node)
                              ? 'Outgoing'
                              : 'Incoming'}
                          </small>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {panel === 'Search' && (
              <DiagramSearch
                inputRef={searchInput}
                catalog={catalog}
                slug={slug}
                canvas={canvas}
                global={global}
                setGlobal={setGlobal}
                open={(s, t) => {
                  if (s === slug) go(t);
                  else
                    location.assign(
                      '?' + new URLSearchParams({ canvas: s, diagram: t.diagram, line: String(t.line) }),
                    );
                }}
              />
            )}
            {panel === 'Stats' && (
              <Stats
                data={evidence}
                boxes={canvas.boxes}
                metric={metric}
                change={setMetric}
                workload={workload}
                selectWorkload={setWorkload}
                navigate={(t) => go(t)}
                source={(file) => setSource({ file })}
              />
            )}
          </aside>
        )}
        <div
          className="surface"
          ref={viewport}
          tabIndex={0}
          role="region"
          aria-label="Canvas"
          onKeyDownCapture={event => {
            if (!traversal || event.nativeEvent.isComposing ||
              event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.target !== viewport.current && !(event.key === 'Escape' && (event.target as Element).closest('.connection-keys'))) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') step(event.key === 'ArrowRight');
            else if (event.key === 'Enter' && !event.shiftKey && highlighted) enterEndpoint();
            else if (event.key === 'Escape') { setTraversal(undefined); viewport.current?.focus(); }
            else return;
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(e) => {
            const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="?"]');
            if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            const q = new URL(a.href).searchParams;
            if (q.get('canvas') === slug && q.has('diagram')) {
              e.preventDefault();
              go({ diagram: q.get('diagram')!, node: q.get('node') ?? undefined });
            }
          }}
        >
          <div className="published-world" ref={world}>
            <svg className="connections">
              {canvas.edges.map(
                (e) =>
                  e.path &&
                  e.target && (
                    <g key={e.id} color={(edgeId === e.id || traversal?.edges.has(e.id)) ? '#ffe28c' : e.color} data-edge={e.id}>
                      <title>{e.label?.text || e.id}</title>
                      <PanelConnector
                        path={e.path}
                        target={e.target}
                        selected={edgeId === e.id || !!traversal?.edges.has(e.id)}
                        dashed={e.dashed}
                      />
                      <path className="edge-hit" d={e.path} tabIndex={e.from && e.to ? 0 : undefined}
                        role={e.from && e.to ? 'button' : undefined}
                        aria-label={'Focus connection ' + (e.label?.text || e.id)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            startTraversal({edge: e.id});
                          }
                        }} />
                      {e.label && (
                        <text {...e.label.position} textAnchor="middle" fill="currentColor">
                          {e.label.text}
                        </text>
                      )}
                    </g>
                  ),
              )}
            </svg>
            {canvas.boxes.map((b) => (
              <BoxContent
                key={b.id}
                box={b}
                colors={colors}
                max={max}
                collapsed={folds.has(b.id)}
                selected={traversal ? (b.id === highlighted?.diagram ? highlighted.node ?? '' : undefined) : b.id === diagram ? (node ?? '') : undefined}
                line={b.id === diagram ? line : undefined}
              />
            ))}
            {endpointEdge &&
              [endpointEdge.from, endpointEdge.to].map((t, i) => {
                const b = canvas.boxes.find((b) => b.id === t?.diagram);
                if (!b || !t) return null;
                const r = focusBounds(b, t.node);
                return <i key={i} className="edge-end" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />;
              })}
          </div>
          {traversal && (
            <div className="connection-keys" role="group" aria-label="Connection navigation">
              <span role="status">{highlighted ? destinationLabel(canvas.boxes, highlighted) : 'Connection selected'}</span>
              <button onClick={() => step(false)}>{'edge' in traversal.scope ? '← Source' : '← Previous'}</button>
              <button onClick={() => step(true)}>{'edge' in traversal.scope ? 'Target →' : 'Next →'}</button>
              {highlighted && <button onClick={enterEndpoint}>Enter diagram ↵</button>}
              <button onClick={() => { setTraversal(undefined); viewport.current?.focus(); }}>Exit (Esc)</button>
            </div>
          )}
        </div>
        {source && evidence && (
          <SourcePane
            data={evidence}
            selection={source}
            select={setSource}
            ranges={ranges}
            close={() => setSource(undefined)}
          />
        )}
      </div>
    </>
  );
}
export function mountCanvas(root: HTMLElement, canvas: PublicCanvas, catalog: Catalog, slug: string) {
  createRoot(root).render(<Workspace published={canvas} catalog={catalog} slug={slug} />);
}
