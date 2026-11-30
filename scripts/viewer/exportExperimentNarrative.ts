// Run from the release checkout: node --import tsx scripts/viewer/exportExperimentNarrative.ts
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FileCanvasTimeline } from '../../infrastructure/mapping/history/fileCanvasTimeline';
import { documentFromHistory, type ResolvedCanvasDocument } from '../../domain/core/diagrams/canvasHistory';
import type { EvalExperiment } from '../../domain/mapping/evals/experiment';
import type { EvalRun, EvalRunCell } from '../../domain/mapping/evals/evalRun';
import { chapters, introduction, title } from './experimentNarrative';

const archive = process.argv[2] ?? '.diagrams';
const out = process.argv[3] ?? 'docs/experiments';
const github = 'https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/';
const timeline = new FileCanvasTimeline(archive);
const map = JSON.parse(await readFile('artifacts/experiment-map-2026-11-20/links.json', 'utf8'));
const read = async <T>(dir: string, id: string): Promise<T> =>
  JSON.parse(await readFile(path.join(archive, dir, id + '.json'), 'utf8'));
const save = (name: string, lines: string[]) => writeFile(path.join(out, name + '.md'), lines.join('\n\n') + '\n');
const plain = (s: string) => s.replace(/[\\`*_\[\]<>|]/g, '\\$&').replace(/\s+/g, ' ').trim();
function block(s: string) {
  const fence = '`'.repeat(Math.max(3, ...Array.from(s.matchAll(/`+/g), m => m[0].length + 1)));
  return fence + '\n' + s.trimEnd() + '\n' + fence;
}
function diagrams(name: string, doc: ResolvedCanvasDocument) {
  return ['## ' + plain(name), ...Object.values(doc.scene.contents).map(d => block(d.content.ascii))];
}
async function output(run: EvalRun, cell: EvalRunCell) {
  if (cell.status !== 'finished') return ['## Recorded outcome', block(cell.error ?? cell.status)];
  const r = cell.historyArtifact ? await timeline.result(cell.historyArtifact.timelineId, cell.historyArtifact.stepId)
    : run.outputResults?.[cell.key];
  if (r && 'markdown' in r) return ['## Saved report', block(r.markdown)];
  if (r && 'canvases' in r && r.canvases.length) return r.canvases.flatMap(c => diagrams(c.name, c.proposed.document));
  const snap = cell.canvasId && run.outputSnapshots?.[cell.canvasId];
  if (snap) return diagrams(snap.name, documentFromHistory(snap.history, cell.checkpointId ?? snap.history.headId));
  throw Error('Missing saved output ' + run.id + ' ' + cell.key);
}
const overview = ['# ' + title, introduction,
  'Read the saved trees, reports and canvases in order, or compare E29 and E30 side by side. Both received the same four Ghostty checkpoints. Each experiment links to its recorded samples and the archived experiment definition.'];
for (const { id, title: question, text } of chapters) {
  const record = await read<EvalExperiment>('eval-experiments', map.experiments[id].experimentId);
  await mkdir(path.join(out, id), { recursive: true });
  const linked = text.replace(/\bE\d+\b/g, alias => alias !== id && chapters.some(c => c.id === alias) ? '[' + alias + '](' + alias + '.md)' : alias);
  const page = ['# ' + id + ' · ' + question, '[Experiment overview](README.md)', linked,
    'Recorded as **' + plain(record.name) + '** on ' + record.createdAt.slice(0,10) + '. [Experiment definition](' + github + 'eval-experiments/' + record.id + '.json)'];
  const statuses = new Map<string,number>();
  if (!record.phases?.length) throw Error('Expected recorded phases for ' + id);
  for (const phase of record.phases) {
    const rows: string[] = [];
    for (const sample of record.samples.filter(sample => sample.phaseId === phase.id)) {
      for (const o of sample.outputs) {
        const run = await read<EvalRun>('eval-runs', o.runId);
        const cell = run.cells.find(c => c.key === o.cellKey);
        if (!cell) throw Error('Unresolved cell ' + o.runId);
        if (![sample.id, o.stageId].every(s => /^[\w-]+$/.test(s))) throw Error('Invalid output filename');
        const file = id + '/' + sample.id + '-' + o.stageId;
        const label = plain(record.cases.find(c => c.id === sample.caseId)!.name) + ' · ' +
          plain(record.conditions.find(c => c.id === sample.conditionId)!.name) + ' · sample ' + sample.number;
        statuses.set(cell.status, 1 + (statuses.get(cell.status) ?? 0));
        rows.push('| [' + label + '](' + file + '.md) | ' + plain(o.stageId) + ' | ' + cell.status + ' |');
        const result = await output(run, cell);
        const prompt = run.prompts.find(p => p.promptId === cell.promptId);
        await save(file, ['# ' + label, '[' + id + ' · ' + question + '](../' + id + '.md) · [Experiment overview](../README.md)',
          plain(phase.name) + ' · ' + cell.status + ' · attempt ' + sample.attempt,
          '[Run record](' + github + 'eval-runs/' + run.id + '.json) · Cell ' + '`' + cell.key + '`',
          ...(prompt ? ['Pinned prompt **' + plain(prompt.name) + '**' + (cell.promptVersion ? ' (v' + cell.promptVersion + ')' : '') + '.'] : []),
          ...result]);
      }
    }
    if (rows.length) page.push('## ' + plain(phase.name), ['| Sample | Stage | Status |','| --- | --- | --- |', ...rows].join('\n'));
  }
  const counts = [...statuses].map(([status,n]) => n + ' ' + status).join(', ');
  page.splice(3,0,'Recorded output cells: ' + counts + '.');
  overview.push('## [' + id + ' · ' + question + '](' + id + '.md)', linked, '**Recorded output cells:** ' + counts + '.');
  await save(id,page);
}
overview.push('## What the record establishes', 'The series produced inspectable intermediate artifacts at three scales: the repository tree, successive expansions of a canvas, and a projection for a chosen topic. E29 and E30 isolate a change in deliverable. E31 makes topic selection visible. E32 makes it possible to revisit fixed topics. Completion counts include saved reports and reused outputs where present. They do not measure diagram accuracy or establish a winning prompt.');
await save('README',overview);
