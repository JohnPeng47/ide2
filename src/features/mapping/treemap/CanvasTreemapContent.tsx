import {
  archivedRectFiles,
  diagramNodeRectVizSources,
} from '../../../../domain/mapping/treemap/diagramNodeRectVizSource';
import { canvasNodeStat, statNumber, type CanvasNodeStat } from './CanvasNodeStat';
import { useColorOpacity } from '../../../shared/theme/colorOpacity';
import type { ChangeTreemapNode } from '../../../../domain/mapping/changes/changeTreemap';
import { useRectVizArtifacts } from './useRectVizArtifacts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStore } from 'zustand';
import {
  resolveCanvasSourceFiles,
  canvasTreemapInput,
  type CanvasSourceFile,
  type CanvasSourceRead,
  type CanvasTreemapScope,
} from '../../../../domain/mapping/treemap/canvasTreemap';
import type { DiagramJumpTarget } from '../../../../domain/core/diagrams/diagramJump';
import type { CanvasSession } from '../workspace/canvasSession';
import type { TreemapDiagramColor } from '../changes/treemapDiagramColors';
import { useMappingServices } from '../services/MappingServices';
import { TreemapContent } from './TreemapContent';

const scopeKey = 'canvas-treemap-scope';
const format = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
export function CanvasTreemapContent({
  session,
  documentId,
  projectId,
  choice,
  setChoice,
  onStat,
  onNavigate,
  onCanvasColors,
}: {
  session: CanvasSession;
  documentId: string;
  choice: string;
  setChoice: (choice: string) => void;
  onStat: (stat: CanvasNodeStat | undefined) => void;
  projectId: string;
  onNavigate: (target: DiagramJumpTarget) => void;
  onCanvasColors: (colors: readonly TreemapDiagramColor[] | undefined) => void;
}) {
  const { codeRepo } = useMappingServices();
  const scene = useStore(session.document, (state) => state.document.scene);
  const { scale } = useColorOpacity();
  const input = useMemo(() => canvasTreemapInput(scene, documentId), [scene, documentId]);
  const fileKey = JSON.stringify(input.files);
  const files = useMemo(() => JSON.parse(fileKey) as CanvasSourceFile[], [fileKey]);
  const [attempt, setAttempt] = useState(0);
  const [reads, setReads] = useState<{ key: string; files: Map<string, CanvasSourceRead> }>();
  const [scope, setScope] = useState<CanvasTreemapScope>(() => {
    try {
      return localStorage.getItem(scopeKey) === 'files' ? 'files' : 'mapped';
    } catch {
      return 'mapped';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(scopeKey, scope);
    } catch {
      /* Optional storage. */
    }
  }, [scope]);
  useEffect(() => {
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    setReads(undefined);
    const results = new Map<string, CanvasSourceRead>();
    let index = 0;
    const worker = async () => {
      while (index < files.length && !abort.signal.aborted) {
        const file = files[index++];
        try {
          const result = await codeRepo.readFile({ projectId, sourceId: file.binding.sourceId }, file.path, {
            signal: abort.signal,
            reload: true,
          });
          results.set(file.key, { text: result.text });
        } catch (error) {
          results.set(file.key, { error: error instanceof Error ? error.message : 'Could not read file' });
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(6, files.length) }, worker)).then(() => {
      if (!abort.signal.aborted) setReads({ key: fileKey, files: results });
    });
    return () => abort.abort();
  }, [codeRepo, projectId, files, fileKey, attempt]);
  const artifacts = useRectVizArtifacts(
    documentId,
    files.flatMap((f) =>
      f.binding.corpus.kind === 'git-worktree' && f.binding.corpus.revision ? [f.binding.corpus.revision] : [],
    ),
  );
  const resolved = useMemo(
    () => (reads?.key === fileKey ? resolveCanvasSourceFiles(input, reads.files) : undefined),
    [reads, fileKey, input],
  );
  const archived = useMemo(
    () => archivedRectFiles(scene, input.diagrams, artifacts.archived),
    [scene, input.diagrams, artifacts.archived],
  );
  const model = useMemo(
    () =>
      diagramNodeRectVizSources(
        input.diagrams,
        [...(resolved?.files ?? []), ...archived],
        resolved?.issues ?? [],
        artifacts.measurements,
      ),
    [input.diagrams, resolved, archived, artifacts.measurements],
  );
  const data = useMemo(() => (resolved ? model.sourceLines.treemap(scope) : undefined), [model, resolved, scope]);
  const navigate = useCallback(
    (node: Parameters<Parameters<typeof TreemapContent>[0]['onNavigate']>[0]) => {
      if (node.target) onNavigate(node.target);
    },
    [onNavigate],
  );
  const source = model.sources.find((item) => item.id === choice);
  const stat = useMemo(() => source && canvasNodeStat(documentId, source, scale), [documentId, source, scale]);
  useEffect(() => {
    onStat(stat);
    return () => onStat(undefined);
  }, [onStat, stat]);
  const nodes = useMemo(() => {
    const result: ChangeTreemapNode[] = [];
    function visit(node: ChangeTreemapNode) {
      if (node.kind === 'node') result.push(node);
      node.children.forEach(visit);
    }
    visit(input.diagrams);
    if (source) result.sort((a, b) => (source.values.get(b.id) ?? -1) - (source.values.get(a.id) ?? -1));
    return result;
  }, [input.diagrams, source]);
  const selector = (
    <label className="change-treemap-switch">
      Show
      <select
        aria-label="Canvas stat"
        value={source?.id ?? 'treemap'}
        onChange={(event) => {
          setChoice(event.target.value);
          const url = new URL(location.href);
          if (url.searchParams.has('stat') || url.searchParams.has('rectView')) {
            url.searchParams.set('stat', event.target.value);
            for (const key of ['rectView', 'rectMetric', 'rectDiagram']) url.searchParams.delete(key);
            history.replaceState(history.state, '', url);
          }
        }}
      >
        <option value="treemap">TreeMap</option>
        {model.sources.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );

  if (stat && source)
    return (
      <div className="change-treemap-panel">
        {selector}
        {source.id !== 'source' && (
          <>
            <label className="change-treemap-switch">
              Test workload
              <select
                aria-label="Test workload"
                value={artifacts.workload}
                onChange={(e) => artifacts.onWorkload(e.target.value)}
              >
                {!artifacts.workloads.length && <option value="">No collection</option>}
                {artifacts.workloads.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
            {artifacts.measurements && (
              <small>
                {artifacts.measurements.suite} · {artifacts.measurements.commit.slice(0, 8)} ·{' '}
                {artifacts.measurements.exitCode === 0 ? 'Tests passed' : 'Partial run · tests failed'}
              </small>
            )}
            <label>
              Load measurements{' '}
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void artifacts.onImport(file);
                  e.target.value = '';
                }}
              />
            </label>
          </>
        )}
        {artifacts.error && <p role="alert">{artifacts.error}</p>}
        <div className="treemap-loc-legend canvas-stat-legend">
          <span>
            {scale === 'ranked' ? 'Ranked' : 'Continuous'} · 0 {source.unit}
          </span>
          <i />
          <span>
            {statNumber(stat.max)} {source.unit}
          </span>
        </div>
        <div className="treemap-notice" role="status">
          {nodes.filter((n) => source.values.has(n.id)).length} of {nodes.length} nodes measured · Unshaded nodes
          have no measurement
        </div>
        <ul className="canvas-stat-nodes" aria-label={source.label}>
          {nodes.map((node) => {
            const value = source.values.get(node.id);
            return (
              <li key={node.id}>
                <button type="button" onClick={() => node.target && onNavigate(node.target)}>
                  <span>{node.label}</span>
                  <span>{value === undefined ? '—' : statNumber(value) + ' ' + source.unit}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  return (
    <TreemapContent
      data={data}
      metric="source"
      onNavigate={navigate}
      onCanvasColors={onCanvasColors}
      controls={
        <div className="change-treemap-switch" role="group" aria-label="Treemap scope">
          {selector}
          <label>
            Scope{' '}
            <select
              aria-label="Treemap scope"
              value={scope}
              onChange={(event) => setScope(event.target.value as CanvasTreemapScope)}
            >
              <option value="mapped">Mapped ranges</option>
              <option value="files">Referenced files</option>
            </select>
          </label>
          <button onClick={() => setAttempt((value) => value + 1)}>Refresh sources</button>
        </div>
      }
      notice={
        data && (
          <div className="treemap-notice" aria-live="polite">
            <span>
              {format(data.mapped)} mapped / {format(data.total)} file LOC ·{' '}
              {format(data.total ? (100 * data.mapped) / data.total : 0)}% coverage
            </span>
            {data.issues.length > 0 && (
              <details>
                <summary>
                  {data.issues.length} source {data.issues.length === 1 ? 'issue' : 'issues'} · totals exclude
                  unresolved mappings or unavailable files
                </summary>
                <ul>
                  {data.issues.map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )
      }
    />
  );
}
