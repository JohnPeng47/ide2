import { diagramSceneText } from '../diagramSceneText';
import { expect, it } from 'vitest';
import { singleDiagramScene } from '../../../core/diagrams/projectDiagramCanvas';
import { projectDiagramContent, resolveDiagramView } from '../diagramViewState';
import { visualRanges } from '../../../core/diagrams/treeTextLayout';
import { selectCanvasMarquee } from '../../selection/canvasSelection';

it('aligns neighboring notes and wraps prose while preserving coordinates through save and reopen', () => {
  const lines = ['Worker', '|-- init() -> spawn()    owns the worker', '`-- handle                stable address', '',
    'This paragraph explains why the worker keeps its handle alive across callback and shutdown boundaries.',
    'Source: src/worker.zig'];
  const scene = structuredClone(singleDiagramScene(lines.join('\n')));
  const content = scene.contents.overview.content;
  const view = projectDiagramContent(content);
  const rows = view.visualRows!;
  expect(rows[1].text.indexOf('owns')).toBe(rows[2].text.indexOf('stable'));
  expect(rows[1].text).toContain('init() -> spawn()');
  expect(rows.filter(row => row.line === 5).length).toBeGreaterThan(1);
  const box = resolveDiagramView(scene).children[0];
  expect(box.bounds.columns).toBe(Math.max(...rows.map(row => row.text.length)));
  expect(box.bounds.rows).toBe(rows.length);
  expect(box.bounds.columns).toBeLessThan(lines[4].length);
  const footer = rows.at(-1)!;
  expect(footer.text).toBe(lines[5]);
  const start = lines[2].indexOf('stable');
  const [span] = visualRanges(rows[2], [{ start, end: start + 6 }]);
  const rect = { startLine: 3, endLine: 3, startColumn: start + 1, endColumn: start + 6 };
  expect(view.rect(rect)).toEqual({ ...rect, startColumn: span.start + 1, endColumn: span.end });
  expect(selectCanvasMarquee(scene, undefined, { top: 2, bottom: 2, left: span.start, right: span.end - 1 }).regions[0].rect).toEqual(rect);
  expect(view.lineForRow(rows.length - 1)).toBe(6);
  expect(content.ascii).toBe(lines.join('\n'));
});

it('keeps a free-form graph and a tree with one ambiguous space run literal', () => {
  for (const ascii of ['[A]      [B]\n |------> |', 'Header\n|-- one   label\n`-- another label']) {
    const content = singleDiagramScene(ascii).contents.overview.content;
    expect(projectDiagramContent(content).visualRows).toBeNull();
  }
});

it('keeps field types and call chains together when a single space falls in the notes column', () => {
  const lines = ['MappingPage',
    '|   |       |   `-- items[]               unified diagram / region membership',
    '|   |       |-- diagramViews             per-diagram folding state',
    '|   |       |-- display: DisplayState    floating objects only -> [C]',
    '|   |           `-- surfaces[ownerId]: SelectionSurfaceState',
    '|   |   `-- historyService.exportContext() / forkContext()',
  ];
  const rows = projectDiagramContent(singleDiagramScene(lines.join('\n')).contents.overview.content).visualRows!;
  expect(rows.slice(4).map(row => row.text)).toEqual(lines.slice(4));
  expect(rows.slice(1, 4).map(row => row.fragments[1].column)).toEqual(Array(3).fill(lines[4].length + 2));
});

it('keeps jumps on their original span across a wrap and moves a following box below the paragraph', () => {
  const scene = singleDiagramScene('Worker\n|-- init                      start\n`-- handle                    stable\n\n' +
    'The background worker reads its own queue and keeps resources alive until the stop signal arrives.');
  const content = scene.contents.overview.content;
  if (scene.root.kind !== 'container') throw Error('Expected fixture container');
  const first = scene.root.children[0];
  scene.root.children = [first, { ...first, id: 'next', position: { column: 0, row: 5 } }];
  const start = content.ascii.split('\n')[4].indexOf('stop signal') + 1;
  const composed = diagramSceneText(scene, {}, [{ id: 'stop', sourceDisplayNodeId: 'grid:overview',
    source: { line: 5, startColumn: start, endColumn: start + 3, revisionId: content.revisionId, contentHash: content.asciiSha256 },
    target: { representationId: 'destination' } }]);
  const run = composed.rows.flatMap(row => row.runs).find(run => run.jump?.id === 'stop')!;
  expect(run.text).toBe('stop');
  expect(run.start - run.owner!.columnOffset + 1).toBe(start);
  const [a, b] = resolveDiagramView(scene).children;
  expect(b.bounds.row).toBeGreaterThanOrEqual(a.bounds.rows);
  expect(scene.root.children[1].position.row).toBe(5);
});
