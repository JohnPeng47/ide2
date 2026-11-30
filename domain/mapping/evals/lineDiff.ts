export interface DiffLine { kind: 'same' | 'added' | 'removed'; text: string }

/** LCS line diff, sized for prompts (a few hundred lines). */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n'), b = after.split('\n');
  // Protect the reader from quadratic allocation on a large multiline prompt.
  // Preserve its common prefix and suffix and show the intervening block as a replacement.
  if ((a.length + 1) * (b.length + 1) > 4_000_000) {
    let start = 0, endA = a.length, endB = b.length;
    while (start < endA && start < endB && a[start] === b[start]) start++;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    return [
      ...a.slice(0, start).map(text => ({ kind: 'same' as const, text })),
      ...a.slice(start, endA).map(text => ({ kind: 'removed' as const, text })),
      ...b.slice(start, endB).map(text => ({ kind: 'added' as const, text })),
      ...a.slice(endA).map(text => ({ kind: 'same' as const, text }))
    ];
  }
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const lines: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { lines.push({ kind: 'same', text: a[i] }); i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) lines.push({ kind: 'removed', text: a[i++] });
    else lines.push({ kind: 'added', text: b[j++] });
  }
  while (i < a.length) lines.push({ kind: 'removed', text: a[i++] });
  while (j < b.length) lines.push({ kind: 'added', text: b[j++] });
  return lines;
}
