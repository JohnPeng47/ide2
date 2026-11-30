import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import type { EvalRunCell, EvalRunSummary } from '../../../../domain/mapping/evals/evalRun';
import { CodexMarkdown, CodexMarkdownLink } from '../agent-chat/markdown/CodexMarkdown';
import '../agent-chat/agentChat.css';
import { ExperimentOutputPanel } from './ExperimentOutputPanel';
import { useEvalHistory } from './evalHistory';
import { readRun } from './evalsApi';
import { ReportDiagram } from './ReportDiagram';
import { remarkReportDiagrams, type ReportDiagramRef } from './reportDiagramTags';
import type { Components } from 'react-markdown';
import { readRoute } from './evalRoutes';

const reportPlugins = [remarkReportDiagrams];
const diagramFigure: Components['figure'] = ({ node }) => {
  const diagrams: ReportDiagramRef[] = JSON.parse(String(node?.properties.dataReportDiagrams));
  return <figure className="report-diagrams" aria-label={diagrams.length === 2 ? 'Diagram comparison' : 'Diagram'}>
    {diagrams.map((diagram, index) => <ReportDiagram key={index + JSON.stringify(diagram)} {...diagram} />)}
  </figure>;
};

export function MarkdownComparisonReport({ id, title, text }: { id: string; title: string; text: string }) {
  const { visit, navigation } = useEvalHistory();
  const citation = visit.view.reportPrompt?.reportId === id ? visit.view.reportPrompt : undefined;
  const link = useCallback((props: ComponentProps<'a'>) => {
    const url = props.href && URL.parse(props.href, location.href);
    if (!url || url.origin !== location.origin || url.pathname !== location.pathname) return <CodexMarkdownLink {...props} />;
    const route = readRoute(url);
    if (route.kind !== 'run' || !route.output) return <CodexMarkdownLink {...props} />;
    const { id: runId, output: cellKey, promptLines: range } = route;
    if (range !== undefined) return <a href={url.href} title={props.title} target="_blank" rel="noopener noreferrer"
      onClick={event => {
        if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigation.update({ reportPrompt: { reportId: id, runId, cellKey, range, active: true, split: true } });
      }}>{props.children}</a>;
    if (route.canvasId) return <a href={url.href} title={props.title}>{props.children}</a>;
    return <CodexMarkdownLink {...props} />;
  }, [id, navigation]);
  const components = useMemo(() => ({ a: link, figure: diagramFigure }), [link]);
  return <ExperimentOutputPanel title={title} markdownId={id} promptTab={citation && {
    active: citation.active, split: citation.split ?? false, minimized: citation.minimized ?? false,
    select: (active, split, minimized) => navigation.update({ reportPrompt: { ...citation, active, split, minimized } }),
    content: <LinkedPrompt key={citation.runId} runId={citation.runId} cellKey={citation.cellKey} range={citation.range} />
  }}>
    <CodexMarkdown text={text} components={components} remarkPlugins={reportPlugins} />
  </ExperimentOutputPanel>;
}

function LinkedPrompt({ runId, cellKey, range }: { runId: string; cellKey: string; range: string }) {
  const [run, setRun] = useState<EvalRunSummary>();
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    void readRun(runId).then(result => { if (current) setRun(result); })
      .catch(() => { if (current) setError('The cited generation run is unavailable.'); });
    return () => { current = false; };
  }, [runId]);
  if (error) return <p role="alert">{error}</p>;
  if (!run) return <p role="status">Loading generation prompt…</p>;
  const cell = run.cells.find(cell => cell.key === cellKey);
  return cell ? <CitedPrompt run={run} cell={cell} range={range} /> : <p role="alert">The cited output is unavailable.</p>;
}

export function CitedPrompt({ run, cell, range }: { run: EvalRunSummary; cell: EvalRunCell; range: string }) {
  const prompt = run.prompts.find(item => item.promptId === cell.promptId &&
    (cell.promptVersion === undefined || item.version === cell.promptVersion));
  const lines = prompt?.stages[cell.stage]?.split('\n');
  const match = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(range);
  const first = Number(match?.[1]), last = Number(match?.[2] ?? match?.[1]);
  const mark = useRef<HTMLElement>(null);
  useEffect(() => { mark.current?.scrollIntoView({ block: 'center' }); }, [run.id, cell.key, range, lines?.length]);
  if (!prompt || !lines) return <p role="alert">The generation prompt is unavailable for this output.</p>;
  if (!match || last < first || last > lines.length) return <p role="alert">The cited lines are outside this prompt.</p>;
  const before = first > 1 ? lines.slice(0, first - 1).join('\n') + '\n' : '';
  const selected = lines.slice(first - 1, last).join('\n');
  const after = last < lines.length ? '\n' + lines.slice(last).join('\n') : '';
  return <>
    <h2>{prompt.name}{prompt.version !== undefined && ` · v${prompt.version}`} · {cell.stage}</h2>
    <pre className="cited-generation-prompt">{before}<mark ref={mark}>{selected || ' '}</mark>{after}</pre>
  </>;
}
