import { Fragment, memo } from 'react';
import type { PublicLink, PublicRun } from './format';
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
  return (
    <div
      className={'published-box' + (selected !== undefined ? ' selected-box' : '')}
      data-box={box.id}
      style={{ left: box.x, top: box.y, width: box.w, height: collapsed ? 18 : box.h }}
    >
      {!collapsed &&
        Object.entries(box.anchors ?? {}).map(([id, a]) => {
          const value = colors[statKey(box.id, id)];
          if (value === undefined && selected !== id) return null;
          return (
            <i
              key={id}
              className={'node-mark' + (selected === id ? ' current' : '')}
              style={{
                left: a.x,
                top: a.y,
                width: a.w,
                height: a.h,
                backgroundColor:
                  value === undefined
                    ? undefined
                    : 'rgba(68, 201, 171,' + (0.16 + 0.59 * (max ? value / max : 0)) + ')',
              }}
            />
          );
        })}
      {!!box.rows.length && (
        <pre>
          {(collapsed ? box.rows.slice(0, 1) : box.rows).map((row, i) => (
            <Fragment key={i}>
              <span className={line === i + 1 ? 'matched-row' : undefined}>
                {row.map((r, j) => (
                  <Run key={j} run={r} />
                ))}
              </span>
              {!collapsed && i + 1 < box.rows.length && '\n'}
            </Fragment>
          ))}
        </pre>
      )}
    </div>
  );
});
