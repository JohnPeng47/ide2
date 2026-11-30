import { expect, it } from 'vitest';
import { EvalPromptService, promptContentHash } from './evalPromptService';
import type { EvalPrompt, PromptDerivation } from '../../../domain/mapping/evals/evalPrompt';

function fixture() {
  const records = new Map<string, EvalPrompt>();
  const store = { list: async () => structuredClone([...records.values()]), read: async (id: string) => structuredClone(records.get(id) ?? null), save: async (p: EvalPrompt) => { records.set(p.id, structuredClone(p)); } };
  const service = new EvalPromptService(store, { loadProject: async () => ({ id: 'project' }) });
  const create = (name = 'Baseline', derivation?: PromptDerivation) => service.save({ requestId: crypto.randomUUID(), name, workflow: 'alternatives', stages: { alternative: 'Read context.json. Generate ASCII trees.' }, ...(derivation ? { derivation } : {}) });
  return { service, create, records, store };
}
it('pins a diagram-history adaptation to the exact proposal version without permitting unrelated cross-workflow ancestry', async () => {
  const f = fixture();
  const parent = await f.service.save({ requestId: crypto.randomUUID(), name: 'Proposal rules', workflow: 'diagram-change-proposal', stages: { proposal: 'Choose patch or redraw.' } });
  const derivation = { parent: { promptId: parent.id, version: 1 }, kind: 'variation' as const };
  const history = await f.service.save({ requestId: crypto.randomUUID(), name: 'History', workflow: 'diagram-history', stages: { plan: 'Plan all batches.', execute: 'Execute serially.' }, derivation });
  expect(history.versions[0].derivation).toEqual(derivation);
  await expect(f.create('Unrelated', derivation)).rejects.toThrow('same workflow');
});
it('pins variation ancestry and content while parents are edited, renamed, and archived', async () => {
  const f = fixture(), baseline = await f.create();
  const derivation: PromptDerivation = { parent: { promptId: baseline.id, version: 1 }, kind: 'variation', dimension: { id: 'expression', name: 'Expression', value: 'Code' } };
  const child = await f.create('Code', derivation);
  const before = await f.service.resolve(child.id, 1, 'alternatives');
  const edited = await f.service.save({ requestId: crypto.randomUUID(), promptId: baseline.id, baseVersion: 1, workflow: 'alternatives', name: 'Renamed baseline', stages: { alternative: 'New instructions' } });
  expect(edited.versions[1].derivation).toEqual({ parent: { promptId: baseline.id, version: 1 }, kind: 'revision' });
  await f.service.setArchived(baseline.id, true);
  expect(await f.service.resolve(child.id, 1, 'alternatives')).toEqual(before);
  expect(before.derivation).toEqual(derivation); expect(before.contentHash).toEqual(promptContentHash(before.stages));
  expect((await f.service.resolve(baseline.id, 1, 'alternatives')).stages).toEqual(baseline.versions[0].stages);
});
it('serializes competing revisions so one edit cannot silently overwrite another', async () => {
  const f = fixture(), baseline = await f.create();
  const results = await Promise.allSettled(['First', 'Second'].map(text => f.service.save({ requestId: crypto.randomUUID(), promptId: baseline.id, baseVersion: 1, workflow: 'alternatives', name: 'Baseline', stages: { alternative: text } })));
  expect(results.map(r => r.status)).toEqual(['fulfilled', 'rejected']);
  expect((await f.service.read(baseline.id)).versions).toHaveLength(2);
});
it('rejects unknown, foreign-project, and incompatible workflow parents', async () => {
  const f = fixture(), baseline = await f.create();
  for (const parent of [{ promptId: 'missing', version: 1 }, { promptId: baseline.id, version: 99 }, { promptId: 'builtin-roll-up', version: 1 }])
    await expect(f.create('Child', { parent, kind: 'variation' })).rejects.toThrow();
  f.records.set('foreign', { ...baseline, id: 'foreign', projectId: 'other-project' });
  await expect(f.create('Child', { parent: { promptId: 'foreign', version: 1 }, kind: 'variation' })).rejects.toThrow();
});
it('backfills legacy provenance once, verifies text, and prevents cycles even across concurrent requests', async () => {
  const f = fixture(), a = await f.create('A'), b = await f.create('B');
  const track = (child: EvalPrompt, parent: EvalPrompt, expectedContentHash = promptContentHash(child.versions[0].stages)) => f.service.trackLineage(child.id, { requestId: crypto.randomUUID(), version: 1, expectedContentHash, derivation: { parent: { promptId: parent.id, version: 1 }, kind: 'variation' } });
  await expect(track(a, b, '0'.repeat(64))).rejects.toThrow('text');
  const results = await Promise.allSettled([track(a, b), track(b, a)]);
  expect(results.map(r => r.status)).toEqual(['fulfilled', 'rejected']);
  const saved = await f.service.read(a.id);
  expect(saved.versions[0].stages).toEqual(a.versions[0].stages);
  expect(saved.versions[0].lineageRecordedAt).toBeTruthy();
  expect(await track(a, b)).toEqual(saved);
  await expect(track(a, a)).rejects.toThrow('immutable lineage');
});
it('records relaunch parent versions durably and rejects reuse with a different source', async () => {
  const f = fixture(), baseline = await f.create(), other = await f.create('Other');
  const source = await f.service.resolve(baseline.id, 1, 'alternatives'), requestId = crypto.randomUUID(), stages = { alternative: 'Edited' };
  const fork = await f.service.forkForAttempt(requestId, 'alternatives', source, stages);
  expect(fork.versions[0].derivation).toEqual({ parent: { promptId: baseline.id, version: 1 }, kind: 'relaunch' });
  const restarted = new EvalPromptService(f.store, { loadProject: async () => ({ id: 'project' }) });
  expect(await restarted.forkForAttempt(requestId, 'alternatives', source, stages)).toEqual(fork);
  await expect(restarted.forkForAttempt(requestId, 'alternatives', { ...source, promptId: other.id }, stages)).rejects.toThrow('different prompt');
});

it('forks exact content, stays independent, records merge parents and rejects unsupported tags', async () => {
  const f = fixture(), source = await f.create();
  const fork = await f.service.fork(source.id, 1, crypto.randomUUID(), 'Fork');
  expect(fork.versions[0].stages).toEqual(source.versions[0].stages);
  expect(fork.versions[0].parents).toEqual([{ promptId: source.id, version: 1, relation: 'fork' }]);
  await f.service.save({ requestId: crypto.randomUUID(), promptId: source.id, baseVersion: 1, workflow: 'alternatives', name: source.name, stages: { alternative: '<task>Changed</task>' } });
  expect((await f.service.read(fork.id)).versions[0].stages).toEqual(source.versions[0].stages);
  const merged = await f.service.save({ requestId: crypto.randomUUID(), promptId: fork.id, baseVersion: 1, workflow: 'alternatives', name: fork.name, stages: { alternative: '<task>Merged</task>' }, parents: [{ promptId: fork.id, version: 1, relation: 'merge' }, { promptId: source.id, version: 2, relation: 'merge' }] });
  expect(merged.versions[1].parents).toHaveLength(2);
  await expect(f.service.save({ requestId: crypto.randomUUID(), workflow: 'alternatives', name: 'Invalid', stages: { alternative: '<unsupported>Oops</unsupported>' } })).rejects.toThrow('Unsupported tag');
});

it('persists a project snapshot and keeps its exact prompt versions after later edits', async () => {
 const f = fixture(); const snapshots = new Map<string, import('../../../domain/mapping/evals/evalPrompt').PromptProjectSnapshot>();
 const store = { save: async (s: import('../../../domain/mapping/evals/evalPrompt').PromptProjectSnapshot) => { snapshots.set(s.id, structuredClone(s)); }, read: async (id: string) => structuredClone(snapshots.get(id) ?? null), list: async () => structuredClone([...snapshots.values()]) };
 const service = new EvalPromptService(f.store, { loadProject: async () => ({ id: 'project' }) }, undefined, store);
 const source = await f.create(), id = crypto.randomUUID(), snapshot = await service.snapshot(id, 'Before edits');
 await f.service.save({ requestId: crypto.randomUUID(), promptId: source.id, baseVersion: 1, workflow: 'alternatives', name: source.name, stages: { alternative: '<task>New version</task>' } });
 expect(await service.snapshot(id, 'Before edits')).toEqual(snapshot);
 const restarted = new EvalPromptService(f.store, { loadProject: async () => ({ id: 'project' }) }, undefined, store);
 expect((await restarted.listSnapshots())[0].prompts.find(p => p.id === source.id)?.versions).toHaveLength(1);
});

it('pins template references per stage and preserves exact expansions for forks, retries, and runs', async () => {
  const { store } = fixture();
  const id = 'prompt-snippets/canvas-style-guidance.txt', token = `{{template:${id}}}`;
  let current = 'First guidance';
  const service = new EvalPromptService(store, { loadProject: async () => ({ id: 'project' }) }, undefined, undefined, async key => {
    if (key !== id) throw Object.assign(Error('missing'), { code: 'ENOENT' });
    return current;
  });
  const bodies = { plan: `<task>${token}\n${token}</task>`, execute: token };
  const input = { workflow: 'diagram-history', name: 'Template use', stages: bodies, requestId: crypto.randomUUID() };
  const prompt = await service.save(input);
  const snapshot = await service.resolve(prompt.id, 1, input.workflow);
  expect(snapshot.templateSources).toEqual(bodies);
  expect(snapshot.stages).toEqual({ plan: '<task>First guidance\nFirst guidance</task>', execute: 'First guidance' });
  expect(snapshot.contentHash).toBe(promptContentHash(snapshot.stages));
  current = 'Updated guidance';
  expect(await service.resolve(prompt.id, 1, input.workflow)).toEqual(snapshot);
  const fork = await service.fork(prompt.id, 1, crypto.randomUUID(), 'Exact fork');
  expect(fork.versions[0].stages).toEqual(snapshot.stages);
  expect(fork.versions[0].templateSources).toEqual(bodies);
  const edit = await service.save({ ...input, requestId: crypto.randomUUID(), promptId: prompt.id, baseVersion: 1, stages: { ...bodies, execute: 'Use ' + token } });
  expect(edit.versions[1].stages).toEqual({ plan: snapshot.stages.plan, execute: 'Use Updated guidance' });
  const literal = await service.save({ ...input, requestId: crypto.randomUUID(), promptId: prompt.id, baseVersion: 2, stages: { ...bodies, execute: 'Use Updated guidance' } });
  expect(literal.versions[2].templateSources).toEqual({ plan: bodies.plan });
  expect(literal.versions[2].contentHash).toBe(edit.versions[1].contentHash);
  for (const invalid of ['prompt-snippets/missing.txt', 'prompt-snippets/../outside.txt']) {
    await expect(service.save({ ...input, requestId: crypto.randomUUID(), stages: { ...bodies, execute: `{{template:${invalid}}}` } })).rejects.toThrow(/prompt template/i);
  }
  expect((await service.save(input)).id).toBe(prompt.id);
  const relaunch = await service.forkForAttempt(crypto.randomUUID(), 'diagram-history', snapshot, bodies);
  expect(relaunch.versions[0].templateSources).toEqual(bodies);
  expect(relaunch.versions[0].stages).toEqual(snapshot.stages);
});

it('versions named bindings and pins repeated, empty and multiline substitutions across stages and snippets', async () => {
  const { service, store } = fixture();
  const stages = { r2: '{{variant:focus}}\n{{template:prompt-snippets/diagrams-style.txt}}', g2: '{{variant:focus}}!{{variant:extra}}' };
  const bindings = { focus: '$&\nDetails', extra: '' };
  const input = { requestId: crypto.randomUUID(), workflow: 'roll-up', name: 'Lenses', stages,
    variants: [{ id: 'detail', name: 'Detail', bindings }] };
  const prompt = await service.save(input);
  const resolved = await service.resolve(prompt.id, 1, 'roll-up', 'detail');
  expect(resolved.stages.g2).toBe('$&\nDetails!');
  expect(resolved.stages.r2).toContain('Incremental compiler');
  expect(resolved.templateSources?.r2).toBe('$&\nDetails\n{{template:prompt-snippets/diagrams-style.txt}}');
  expect(resolved.variantTemplate?.templateSources?.r2).toBe(stages.r2);
  expect(resolved.variantTemplate?.contentHash).toBe(prompt.versions[0].contentHash);
  expect(resolved.contentHash).toBe(promptContentHash(resolved.stages));
  await expect(service.resolve(prompt.id, 1, 'roll-up')).rejects.toThrow('Choose a variant');
  await expect(service.resolve(prompt.id, 1, 'roll-up', 'unknown')).rejects.toThrow('Unknown variant');
  const variants = [{ ...input.variants[0], bindings: { ...bindings, focus: 'New' } }];
  const updated = await service.save({ ...input, requestId: crypto.randomUUID(), promptId: prompt.id, baseVersion: 1, variants });
  expect(updated.versions[1].contentHash).not.toBe(prompt.versions[0].contentHash);
  expect(await service.resolve(prompt.id, 1, 'roll-up', 'detail')).toEqual(resolved);
  expect((await service.fork(prompt.id, 1, crypto.randomUUID(), 'Copy')).versions[0].variants).toEqual(input.variants);
  const restarted = new EvalPromptService(store, { loadProject: async () => ({ id: 'project' }) });
  await expect(restarted.save(input)).resolves.toMatchObject({ id: prompt.id });
  await expect(restarted.save({ ...input, variants })).rejects.toThrow('Request ID');
});

it('rejects incomplete, ambiguous and oversized variants before persisting a version', async () => {
  const { service } = fixture();
  const input = { workflow: 'alternatives', name: 'Selection', stages: { alternative: '{{variant:focus}}{{variant:focus}}' } };
  const v = { id: 'first', name: 'First', bindings: { focus: 'A' } };
  for (const variants of [[], [v, v], [{ ...v, bindings: {} }], [{ ...v, bindings: { focus: '', typo: 'unused' } }],
    [{ ...v, bindings: { focus: '{{variant:focus}}' } }], [{ ...v, bindings: { focus: 'a'.repeat(25001) } }]]) {
    await expect(service.save({ ...input, requestId: crypto.randomUUID(), variants })).rejects.toThrow();
  }
  await expect(service.save({ ...input, requestId: crypto.randomUUID(), stages: { alternative: '{{task}} {{variant:focus}}' }, variants: [v] })).rejects.toThrow();
});
it('attaches experiment attestations to new versions and appends them to existing ones', async () => {
  const f = fixture(), baseline = await f.create();
  f.service.experiments = { read: async (id: string) => { if (id !== 'exp-1') throw Error('Experiment not found.'); return { phases: [{ id: 'phase-a' }] }; } };
  const edit = (attestation: unknown, text = 'Revised') => f.service.save({ requestId: crypto.randomUUID(), promptId: baseline.id, baseVersion: 1, workflow: 'alternatives', name: 'Baseline', stages: { alternative: text }, attestation });
  await expect(edit({ experimentId: 'exp-1', phaseId: 'missing' })).rejects.toThrow('no phase');
  await expect(edit({ experimentId: 'missing' })).rejects.toThrow('not found');
  const revised = await edit({ experimentId: 'exp-1', phaseId: 'phase-a' });
  expect(revised.versions[1].attestations).toEqual([{ experimentId: 'exp-1', phaseId: 'phase-a', recordedAt: expect.any(String) }]);
  await expect(f.service.save({ requestId: crypto.randomUUID(), promptId: baseline.id, baseVersion: 2, workflow: 'alternatives', name: 'Baseline', stages: { alternative: 'Revised' }, attestation: { experimentId: 'exp-1' } })).rejects.toThrow('Nothing changed');
  const attested = await f.service.attest(baseline.id, 1, { requestId: crypto.randomUUID(), attestation: { experimentId: 'exp-1' } });
  expect(attested.versions[0].attestations).toHaveLength(1);
  expect(attested.versions[0].stages).toEqual(baseline.versions[0].stages);
  const repeated = await f.service.attest(baseline.id, 1, { requestId: crypto.randomUUID(), attestation: { experimentId: 'exp-1' } });
  expect(repeated.versions[0].attestations).toHaveLength(1);
  await expect(f.service.attest(baseline.id, 9, { requestId: crypto.randomUUID(), attestation: { experimentId: 'exp-1' } })).rejects.toThrow('no v9');
});

it('keeps a draft separate from accepted versions and publishes the exact reviewed expansion once', async () => {
  const f = fixture(), prompt = await f.create();
  let snippet = 'Reviewed text';
  const service = new EvalPromptService(f.store, { loadProject: async () => ({ id: 'project' }) }, undefined, undefined, async () => snippet);
  const input = { requestId: crypto.randomUUID(), saveAsDraft: true, promptId: prompt.id, baseVersion: 1,
    workflow: prompt.workflow, name: 'Proposed name', stages: { alternative: '{{template:prompt-snippets/example.txt}}' } };
  const registered = await service.save(input);
  expect(registered.versions).toEqual(prompt.versions);
  expect(registered.name).toBe(prompt.name);
  await expect(service.resolve(prompt.id, 2)).rejects.toThrow('no v2');
  expect((await service.save(input)).draft?.id).toBe(input.requestId);
  await expect(service.save({ ...input, requestId: crypto.randomUUID() })).rejects.toThrow('pending draft');
  snippet = 'Changed later';
  const restarted = new EvalPromptService(f.store, { loadProject: async () => ({ id: 'project' }) });
  const accepted = await restarted.reviewDraft(prompt.id, input.requestId, 'accept');
  expect(accepted.name).toBe(input.name);
  expect(accepted.versions[1].stages.alternative).toBe('Reviewed text');
  expect(accepted.draft).toBeUndefined();
  await expect(restarted.reviewDraft(prompt.id, input.requestId, 'accept')).rejects.toThrow('no longer pending');
  expect((await restarted.read(prompt.id)).versions).toHaveLength(2);
});

it('keeps newer edits when a stale draft is reviewed and discarded', async () => {
  const f = fixture(), prompt = await f.create();
  const update = { promptId: prompt.id, baseVersion: 1, name: prompt.name, workflow: prompt.workflow };
  const draft = await f.service.save({ ...update, saveAsDraft: true, requestId: crypto.randomUUID(), stages: { alternative: 'Draft' } });
  const current = await f.service.save({ ...update, requestId: crypto.randomUUID(), stages: { alternative: 'Published' } });
  await expect(f.service.reviewDraft(prompt.id, draft.draft!.id, 'accept')).rejects.toThrow('changed');
  const result = await f.service.reviewDraft(prompt.id, draft.draft!.id, 'discard');
  expect(result.versions).toEqual(current.versions);
  expect(result.draft).toBeUndefined();
});
