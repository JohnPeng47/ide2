import { useState } from 'react';
import { treemapLayout } from '../features/mapping/changes/treemapLayout';
import type { Endpoint, PublicEvidence, StatTree } from './format';
import { destinationLabel, type Box } from './navigation';

export const metrics = {
  treemap: 'Treemap',
  source: 'Source lines',
  covered: 'Lines under test',
  percent: 'Test coverage',
  self: 'Self CPU time',
  inclusive: 'Inclusive CPU time',
} as const;
export type Metric = keyof typeof metrics;
export const unit = (m: Metric) => (m === 'percent' ? '%' : m === 'self' || m === 'inclusive' ? 'ms' : 'LOC');
export const number = (n: number) =>
  n.toLocaleString(undefined, { maximumFractionDigits: n > 0 && n < 1 ? 3 : 1 });
export function statValues(data: PublicEvidence | undefined, metric: Metric, workload: string) {
  if (!data || metric === 'treemap') return {};
  return metric === 'source' ? data.source : (data.workloads.find((w) => w.id === workload)?.[metric] ?? {});
}
function MapChart({
  root,
  navigate,
  source,
}: {
  root: StatTree;
  navigate: (p: Endpoint) => void;
  source: (file: string) => void;
}) {
  const [path, setPath] = useState<StatTree[]>([]);
  const node = path.at(-1) ?? root;
  const select = (child: StatTree) => {
    if (child.children.length) setPath([...path, child]);
    else if (child.target) navigate(child.target);
    else if (child.file) source(child.file);
  };
  const tiles = treemapLayout(node.children, 300, 210);
  return (
    <>
      <div className="map-crumb">
        <button
          disabled={!path.length}
          aria-label="Up one treemap level"
          onClick={() => setPath(path.slice(0, -1))}
        >
          ↑
        </button>
        <strong>{node.label}</strong>
      </div>
      <div className="stat-map" aria-label="Source line treemap">
        {tiles.map(({ node: child, rect }, i) => (
          <button
            key={i}
            title={child.label + ' · ' + number(child.value) + ' LOC'}
            aria-label={child.label}
            onClick={() => select(child)}
            style={{
              left: rect.x / 3 + '%',
              top: rect.y / 2.1 + '%',
              width: rect.width / 3 + '%',
              height: rect.height / 2.1 + '%',
              backgroundColor: 'hsl(' + (169 + (i % 5) * 9) + ' 34% ' + (23 + (i % 4) * 5) + '%)',
            }}
          >
            {child.label}
          </button>
        ))}
      </div>
      {node.target && <button onClick={() => navigate(node.target!)}>Show on canvas</button>}
      <ul className="result-list">
        {node.children.map((child, i) => (
          <li key={i}>
            <button onClick={() => select(child)}>
              {child.label}
              <small>{number(child.value)} LOC</small>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
export function Stats({
  data,
  boxes,
  metric,
  change,
  workload,
  selectWorkload,
  navigate,
  source,
}: {
  data?: PublicEvidence;
  boxes: Box[];
  metric: Metric;
  change: (m: Metric) => void;
  workload: string;
  selectWorkload: (s: string) => void;
  navigate: (p: Endpoint) => void;
  source: (file: string) => void;
}) {
  const [kind, setKind] = useState<'diagrams' | 'files'>('diagrams'),
    [scope, setScope] = useState<'mapped' | 'files'>('mapped');
  const values = statValues(data, metric, workload);
  return (
    <section>
      <h2>Stats</h2>
      {!data ? (
        <p>No measurements were published for this view.</p>
      ) : (
        <>
          <label>
            Show
            <select aria-label="Canvas stat" value={metric} onChange={(e) => change(e.target.value as Metric)}>
              {Object.entries(metrics).map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          {metric === 'treemap' ? (
            <>
              <label>
                Group by
                <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                  <option value="diagrams">Diagrams</option>
                  <option value="files">Files</option>
                </select>
              </label>
              <label>
                Count
                <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
                  <option value="mapped">Mapped ranges</option>
                  <option value="files">Referenced files</option>
                </select>
              </label>
              <MapChart key={kind + scope} root={data.treemaps[scope][kind]} navigate={navigate} source={source} />
            </>
          ) : (
            <>
              {metric !== 'source' && (
                <label>
                  Test workload
                  <select value={workload} onChange={(e) => selectWorkload(e.target.value)}>
                    {data.workloads.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p>
                {Object.keys(values).length} measured nodes · {unit(metric)}
              </p>
              <ul className="result-list">
                {Object.entries(values)
                  .sort((a, b) => b[1] - a[1])
                  .map(([key, v]) => {
                    const [diagram, node] = JSON.parse(key),
                      target = { diagram, node };
                    return (
                      <li key={key}>
                        <button onClick={() => navigate(target)}>
                          {destinationLabel(boxes, target)}
                          <small>
                            {number(v)} {unit(metric)}
                          </small>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
