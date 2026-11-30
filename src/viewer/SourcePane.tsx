import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadSource } from './assets';
import type { PublicEvidence } from './format';

export type SourceSelection = { file: string; start?: number; end?: number };
export function SourcePane({
  data,
  selection,
  select,
  close,
  ranges,
}: {
  data: PublicEvidence;
  selection: SourceSelection;
  select: (s: SourceSelection) => void;
  close: () => void;
  ranges: PublicEvidence['ranges'];
}) {
  const file = data.files.find((f) => f.path === selection.file);
  const [result, setResult] = useState<{ hash: string; text?: string; error?: string }>();
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    if (file)
      void loadSource(file.hash)
        .then((text) => {
          if (live) setResult({ hash: file.hash, text });
        })
        .catch((e) => {
          if (live) setResult({ hash: file.hash, error: String(e) });
        });
    return () => {
      live = false;
    };
  }, [file]);
  useLayoutEffect(() => {
    target.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [selection, result]);
  const actual = result?.hash === file?.hash ? result : undefined;
  return (
    <aside className="source-reader" aria-label="Source code">
      <header>
        <strong>Source</strong>
        <button onClick={close} aria-label="Close source">
          ×
        </button>
      </header>
      <label>
        File
        <select aria-label="Source file" value={selection.file} onChange={(e) => select({ file: e.target.value })}>
          {data.files.map((f) => (
            <option key={f.path}>{f.path}</option>
          ))}
        </select>
      </label>
      {!!ranges.length && (
        <label>
          Mapped range
          <select
            aria-label="Mapped source range"
            value={ranges.findIndex(
              (r) => r.file === selection.file && r.start === selection.start && r.end === selection.end,
            )}
            onChange={(e) => {
              const r = ranges[Number(e.target.value)];
              if (r) select(r);
            }}
          >
            <option value="-1" disabled>
              Select a range
            </option>
            {ranges.map((r, i) => (
              <option key={i} value={i}>
                {r.file} · {r.start}–{r.end}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="source-pin">
        <code>{data.commit.slice(0, 8)}</code>
        {selection.start
          ? ' · Lines ' + selection.start + '–' + selection.end
          : file && ' · ' + file.lines + ' lines'}
      </p>
      <div className="source-scroll" tabIndex={0}>
        {actual?.error ? (
          <p role="alert">{actual.error}</p>
        ) : actual?.text === undefined ? (
          <p role="status">Loading source…</p>
        ) : (
          <pre>
            {actual.text
              .replace(/\n$/, '')
              .split('\n')
              .map((line, i) => (
                <div
                  key={i}
                  ref={i + 1 === selection.start ? target : undefined}
                  data-source-line={i + 1}
                  className={
                    selection.start && i + 1 >= selection.start && i + 1 <= (selection.end ?? selection.start)
                      ? 'mapped-line'
                      : undefined
                  }
                >
                  <span>{i + 1}</span>
                  <code>{line || ' '}</code>
                </div>
              ))}
          </pre>
        )}
      </div>
    </aside>
  );
}
