import { useEffect, useState, type RefObject } from 'react';
import { loadCanvas } from './assets';
import type { Catalog, PublicCanvas } from './format';
import { boxTitle, rowText, type Focus } from './navigation';

export function DiagramSearch({
  inputRef,
  canvas,
  catalog,
  slug,
  global,
  setGlobal,
  open,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  canvas: PublicCanvas;
  catalog: Catalog;
  slug: string;
  global: boolean;
  setGlobal: (v: boolean) => void;
  open: (slug: string, target: Focus) => void;
}) {
  const [query, setQuery] = useState(''),
    [sensitive, setSensitive] = useState(false);
  const [others, setOthers] = useState<{ slug: string; canvas: PublicCanvas }[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    if (global)
      void Promise.all(
        catalog.canvases
          .filter((c) => c.slug !== slug)
          .map(async (item) => ({ slug: item.slug, canvas: await loadCanvas(item.snapshotUrl) })),
      )
        .then((items) => {
          if (live) setOthers(items);
        })
        .catch((e) => {
          if (live) setError(String(e));
        });
    return () => {
      live = false;
    };
  }, [catalog, slug, global]);
  const term = sensitive ? query.trim() : query.trim().toLowerCase();
  const matches = term
    ? [{ slug, canvas }, ...(global ? others : [])].flatMap((item) =>
        item.canvas.boxes.flatMap((box) =>
          box.rows.flatMap((row, i) => {
            const text = rowText(row);
            return (sensitive ? text : text.toLowerCase()).includes(term)
              ? [{ slug: item.slug, title: boxTitle(box), text, diagram: box.id, line: i + 1 }]
              : [];
          }),
        ),
      )
    : [];
  return (
    <section aria-label="Diagram search">
      <h2>Find in diagrams</h2>
      <input
        ref={inputRef}
        type="search"
        aria-label="Search diagram text"
        placeholder="Search diagram text…"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && matches[0]) open(matches[0].slug, matches[0]);
        }}
      />
      <label>
        Scope
        <select value={global ? 'project' : 'canvas'} onChange={(e) => setGlobal(e.target.value === 'project')}>
          <option value="canvas">This canvas</option>
          <option value="project">Entire project</option>
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={sensitive} onChange={(e) => setSensitive(e.target.checked)} />
        Match case
      </label>
      {error && <p role="alert">{error}</p>}
      {term && <p role="status">{matches.length} matching lines</p>}
      <ul className="result-list">
        {matches.map((m) => (
          <li key={JSON.stringify([m.slug, m.diagram, m.line])}>
            <button onClick={() => open(m.slug, m)}>
              <small>
                {m.title} · Line {m.line}
              </small>
              <code>{m.text.trim()}</code>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
