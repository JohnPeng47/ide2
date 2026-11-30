import { Fragment, memo, useMemo } from 'react';
import { gridCell, type PublicLink, type PublicRun } from './format';
import { statKey, type Box } from './navigation';

function href(link: PublicLink) {
  const query = new URLSearchParams({ canvas: link.slug! });
  if (link.diagram) query.set('diagram', link.diagram);
  if (link.node) query.set('node', link.node);
  return '?' + query;
}
function Run({ run }: { run: PublicRun }) {
  if (typeof run === 'string') return run;
  const text = (
    <span
      className={run.syntax && 'syntax-' + run.syntax}
      style={{
        color: run.color,
        background: run.background,
        textDecoration: run.underline ? 'underline' : undefined,
        fontWeight: run.definition ? 600 : undefined,
      }}
    >
      {run.text}
    </span>
  );
  if (!run.links) return text;
  const link = (t: PublicLink, label: React.ReactNode, i: number) =>
    t.slug ? (
      <a key={i} href={href(t)}>
        {label}
      </a>
    ) : (
      <span key={i} title="Outside this publication">
        {label} (unavailable)
      </span>
    );
  if (run.links.length === 1) return link(run.links[0], text, 0);
  return (
    <details className="jump-choices">
      <summary>{text}</summary>
      <span>{run.links.map((t, i) => link(t, t.diagram ?? t.slug ?? 'Canvas', i))}</span>
    </details>
  );
}
type OwnedText = { node?: string; runs: PublicRun[] };

// Older snapshots retained grid bounds but omitted owners from their styled runs.
// Recover text offsets once, before layout, so these labels also follow the font.
function groupText(box: Box): OwnedText[][] {
  const hasOwners = box.rows.some(row => row.some(run => typeof run !== 'string' && run.node));
  const legacy = hasOwners ? [] : Object.entries(box.anchors ?? {}).map(([node, a]) => ({
    node, top: Math.round(a.y / gridCell.height), bottom: Math.round((a.y + a.h) / gridCell.height),
    start: Math.round(a.x / gridCell.width), end: Math.round((a.x + a.w) / gridCell.width),
  }));
  return box.rows.map((row, i) => {
    const groups: OwnedText[] = [];
    const ranges = legacy.filter(r => r.top <= i && i < r.bottom);
    const append = (node: string | undefined, run: PublicRun) => {
      const last = groups.at(-1);
      if (last && last.node === node) last.runs.push(run);
      else groups.push({node, runs: [run]});
    };
    let column = 0;
    for (const run of row) {
      if (!ranges.length) { append(typeof run === 'string' ? undefined : run.node, run); continue; }
      const text = typeof run === 'string' ? run : run.text;
      const end = column + text.length;
      const boundaries = [...new Set([column, ...ranges.flatMap(r => [r.start, r.end]).filter(c => column < c && c < end), end])].sort((a,b) => a-b);
      for (let j = 1; j < boundaries.length; j++) {
        const start = boundaries[j-1], stop = boundaries[j];
        const owners = ranges.filter(r => r.start <= start && stop <= r.end);
        const fragment = text.slice(start-column, stop-column);
        append(owners.length === 1 ? owners[0].node : undefined, typeof run === 'string' ? fragment : {...run, text: fragment});
      }
      column = end;
    }
    return groups;
  });
}

export const BoxContent = memo(function BoxContent({
  box,
  colors,
  max,
  collapsed,
  selected,
  line,
}: {
  box: Box;
  colors: Record<string, number>;
  max: number;
  collapsed: boolean;
  selected?: string;
  line?: number;
}) {
  const rows = useMemo(() => groupText(box), [box]);
  return (
    <div
      className={'published-box' + (selected !== undefined ? ' selected-box' : '')}
      data-box={box.id}
      style={{ left: box.x, top: box.y, width: box.w, height: collapsed ? 18 : box.h }}
    >
      {!!box.rows.length && (
        <pre>
          {(collapsed ? rows.slice(0, 1) : rows).map((row, i) => (
            <Fragment key={i}>
              <span className={line === i + 1 ? 'matched-row' : undefined}>
                {row.map(({node, runs}, j) => {
                  const text = runs.map((run, k) => <Run key={k} run={run}/>);
                  if (!node || collapsed) return <Fragment key={j}>{text}</Fragment>;
                  const value = colors[statKey(box.id, node)];
                  const marked = value !== undefined || selected === node;
                  return <span key={j} data-viewer-node={node}
                    className={marked ? 'node-mark' + (selected === node ? ' current' : '') : undefined}
                    style={value === undefined ? undefined : {backgroundColor: 'rgba(68, 201, 171,' + (0.16 + 0.59 * (max ? value / max : 0)) + ')'}}>
                    {text}
                  </span>;
                })}
              </span>
              {!collapsed && i + 1 < box.rows.length && '\n'}
            </Fragment>
          ))}
        </pre>
      )}
    </div>
  );
});
