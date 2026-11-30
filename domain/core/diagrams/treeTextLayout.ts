import type { DiagramContent } from './diagramContent';

/** Half-open offsets into one original line. Column is the offset on the displayed row. */
export interface TextFragment { start: number; end: number; column: number }
export interface VisualTextRow { line: number; text: string; fragments: TextFragment[] }

const cache = new WeakMap<DiagramContent, VisualTextRow[] | null>();
const branch = /^[ |]*(?:\+--|\|--|`--) +/;
const guide = /^[ |]*$/;
const annotationWidth = 40;

function parseTreeLayout(ascii: string): VisualTextRow[] | null {
  const lines = ascii.split('\n');
  const branches = lines.map(line => line.match(branch)?.[0].length ?? 0);
  const last = branches.reduce((end, length, i) => length ? i : end, -1);
  if (last < 1 || lines.slice(1, last + 1).some((line, i) => !branches[i + 1] && !guide.test(line))) return null;

  // A repeated right-hand column distinguishes annotations from spaces inside labels.
  const gaps = lines.map((line, i) => {
    if (!branches[i]) return [];
    return Array.from(line.slice(branches[i]).matchAll(/\S( {2,})(?=\S)/g),
      m => branches[i] + m.index! + m[0].length);
  });
  const counts = new Map<number, number>();
  for (const offsets of gaps) for (const col of offsets) counts.set(col, (counts.get(col) ?? 0) + 1);
  const support = (col: number) => (counts.get(col - 1) ?? 0) + (counts.get(col) ?? 0) + (counts.get(col + 1) ?? 0);
  const axis = [...counts.keys()].sort((a, b) => support(b) - support(a) || counts.get(b)! - counts.get(a)!)[0];
  const wideGaps = gaps.map((offsets, i) => offsets.filter(col => lines[i].slice(col - 4, col) === '    '));
  const repeatedPadding = wideGaps.filter(offsets => offsets.length === 1).length >= 2;
  const annotations = gaps.map((offsets, i) => {
    if (!branches[i]) return undefined;
    if (repeatedPadding && offsets.length === 1 && wideGaps[i].length === 1) return wideGaps[i][0];
    if (axis === undefined || support(axis) < 2) return undefined;
    // Require padding on this row, even when an ordinary word boundary lines up with other notes.
    const nearby = offsets.filter(col => Math.abs(col - axis) <= 4);
    return nearby.length === 1 ? nearby[0] : undefined;
  });
  // The footer follows the entire tree. Blank lines between branches do not end it.
  const tail = lines.slice(last + 1);
  const footer = tail[0]?.trim() === '' && tail.some(l => /^[A-Za-z].*\s+\S/.test(l)) &&
    tail.every(l => !l || /^[A-Za-z0-9./_]/.test(l) && !/ {3,}/.test(l));
  if (!footer && annotations.every(col => col === undefined)) return null;
  const left = Math.max(...lines.slice(0, last + 1).map((line, i) => line.slice(0, annotations[i]).trimEnd().length));
  const right = Math.min(annotationWidth, Math.max(0, ...annotations.map((col, i) => col === undefined ? 0 : lines[i].length - col)));
  const width = Math.max(24, left + (right ? 2 + right : 0));
  const rows: VisualTextRow[] = [];
  lines.forEach((line, i) => {
    const emit = (fragments: TextFragment[]) => {
      let text = '';
      for (const f of fragments) text = text.padEnd(f.column) + line.slice(f.start, f.end);
      rows.push({ line: i + 1, text, fragments });
    };
    const comment = annotations[i];
    if (comment === undefined && !(footer && i > last && line.length > width)) {
      emit([{ start: 0, end: line.length, column: 0 }]);
      return;
    }
    let start = comment ?? 0;
    const column = comment === undefined ? 0 : left + 2;
    let fragments: TextFragment[] = comment === undefined ? [] : [{ start: 0, end: line.slice(0, comment).trimEnd().length, column: 0 }];
    while (start < line.length) {
      let end = Math.min(line.length, start + width - column);
      if (end < line.length && line[end] !== ' ') {
        const space = line.lastIndexOf(' ', end);
        if (space > start) end = space;
      }
      fragments.push({ start, end, column });
      emit(fragments);
      fragments = [];
      start = end;
      while (line[start] === ' ') start++;
    }
  });
  return rows;
}

/** Derived at creation, or on first display of a deserialized revision. */
export function treeTextLayout(content: DiagramContent) {
  if (!cache.has(content)) cache.set(content, parseTreeLayout(content.ascii));
  return cache.get(content)!;
}

/** Intersect source ranges with the displayed fragments and translate their offsets. */
export function visualRanges<T extends { start: number; end: number }>(row: VisualTextRow, ranges: readonly T[]) {
  return row.fragments.flatMap(f => ranges.flatMap(range => {
    const start = Math.max(f.start, range.start), end = Math.min(f.end, range.end);
    const offset = f.column - f.start;
    return end > start ? [{ ...range, start: start + offset, end: end + offset, offset }] : [];
  }));
}
