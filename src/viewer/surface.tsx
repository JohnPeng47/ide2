import { Fragment, useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { PanelConnector } from '../shared/diagrams/PanelConnector';
import type { PublicCanvas, PublicLink, PublicRun } from './format';
import '../app/styles/foundations.css';
import '../app/styles/themes.css';
import '../shared/diagrams/diagramText.css';
import { attachCamera } from './camera';
import './surface.css';

function href(link: PublicLink) {
  const query = new URLSearchParams({ canvas: link.slug! });
  if (link.diagram) query.set('diagram', link.diagram);
  if (link.node) query.set('node', link.node);
  return '?' + query;
}
function Run({ run }: { run: PublicRun }) {
  if (typeof run === 'string') return run;
  const text = <span className={run.syntax && 'syntax-' + run.syntax} style={{ color: run.color, background: run.background,
    textDecoration: run.underline ? 'underline' : undefined, fontWeight: run.definition ? 600 : undefined }}>{run.text}</span>;
  if (!run.links) return text;
  const link = (target: PublicLink, label: React.ReactNode, index: number) => target.slug
    ? <a key={index} href={href(target)} onPointerDown={e => e.stopPropagation()}>{label}</a>
    : <span key={index} title="Destination is outside this publication">{label} (unavailable)</span>;
  if (run.links.length === 1) return link(run.links[0], text, 0);
  return <details className="jump-choices" onPointerDown={e => e.stopPropagation()}><summary>{text}</summary>
    <span>{run.links.map((target, i) => link(target, target.slug ?? 'Canvas', i))}</span></details>;
}
function BoxContent({ box }: { box: PublicCanvas['boxes'][number] }) {
  return <div className="published-box" data-box={box.id} style={{left: box.x, top: box.y, width: box.w, height: box.h}}>
    {box.rows.length > 0 && <pre>{box.rows.map((row, i) => <Fragment key={i}>
      {row.map((run, j) => <Run run={run} key={j}/>)}{i + 1 < box.rows.length && '\n'}</Fragment>)}</pre>}
  </div>;
}

function Surface({ canvas, query }: { canvas: PublicCanvas; query: URLSearchParams }) {
  const viewport = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null);
  const camera = useRef<ReturnType<typeof attachCamera> | null>(null);
  const diagramId = query.get('diagram'), nodeId = query.get('node');
  const box = canvas.boxes.find(box => box.id === diagramId);
  const anchor = nodeId ? box?.anchors?.[nodeId] : undefined;
  useLayoutEffect(() => {
    const focus = box && anchor ? { ...anchor, x: box.x + anchor.x, y: box.y + anchor.y } : box;
    const instance = attachCamera(viewport.current!, world.current!, canvas, focus, !!anchor);
    camera.current = instance;
    return () => { instance.dispose(); camera.current = null; };
  }, [canvas, box, anchor]);
  return <><header className="viewer-bar"><a href={location.pathname}>Canvas library</a><h1>{canvas.title}</h1>
    <nav aria-label="Canvas controls"><button aria-label="Zoom out" onClick={() => camera.current?.zoom(.8)}>−</button>
      <button aria-label="Zoom in" onClick={() => camera.current?.zoom(1.25)}>+</button><button onClick={() => camera.current?.fit()}>Fit</button></nav>
  </header>{((diagramId && !box) || (nodeId && !anchor)) && <p role="status">The linked location is unavailable in this snapshot.</p>}
  <div className="surface" ref={viewport} tabIndex={0} role="region" aria-label="Canvas" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown + - 0">
    <div className="published-world" ref={world}>
      <svg className="connections" aria-hidden="true">{canvas.edges.map(edge => edge.path && edge.target && <g key={edge.id} color={edge.color} data-edge={edge.id}>
        <PanelConnector path={edge.path} target={edge.target} dashed={edge.dashed} />
        {edge.label && <text {...edge.label.position} textAnchor="middle" fill="currentColor">{edge.label.text}</text>}
      </g>)}</svg>
      {canvas.boxes.map(box => <BoxContent key={box.id} box={box}/>)}
    </div>
  </div></>;
}
export function mountCanvas(root: HTMLElement, canvas: PublicCanvas, query: URLSearchParams) {
  createRoot(root).render(<Surface canvas={canvas} query={query}/>);
}
