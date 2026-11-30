import { useEffect, useState } from 'react';
import { DiagramText } from '../../../shared/diagrams/DiagramText';
import { readReportDiagram } from './evalsApi';
import type { ReportDiagramRef } from './reportDiagramTags';
import { readRoute } from './evalRoutes';

export function ReportDiagram({ src, diagramId, lines }: ReportDiagramRef) {
  const [diagram, setDiagram] = useState<Awaited<ReturnType<typeof readReportDiagram>>>();
  const [error, setError] = useState('');
  const url = URL.parse(src, location.href);
  const route = url && url.origin === location.origin && url.pathname === location.pathname && readRoute(url);
  useEffect(() => {
    let current = true;
    if (!route || route.kind !== 'run' || !route.output || !route.canvasId || route.promptLines !== undefined) {
      setError('This diagram needs a saved canvas link.');
      return;
    }
    void readReportDiagram(route.id, route.output, route.canvasId, diagramId, lines)
      .then(value => { if (current) setDiagram(value); })
      .catch(reason => { if (current) setError(reason instanceof Error ? reason.message : 'The cited diagram is unavailable.'); });
    return () => { current = false; };
  }, [src, diagramId, lines]);
  if (error) return <p role="alert">{error}</p>;
  if (!diagram) return <p role="status">Loading diagram…</p>;
  url!.searchParams.set('focus', diagramId);
  return <div className="report-diagram">
    <a href={url!.href}>{diagram.canvas} · {diagram.title}</a>
    {diagram.slices.map(slice => <div key={slice.startLine} className="report-diagram-slice">
      {lines && <small>Lines {slice.startLine}{slice.endLine !== slice.startLine && `–${slice.endLine}`}</small>}
      <DiagramText rows={slice.rows} aria-label={diagram.title} tabIndex={0} />
    </div>)}
  </div>;
}
