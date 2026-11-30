import { checkVariantBindings, renderVariantStages, type PromptVariant, type RunVariant } from '../../../domain/mapping/evals/promptVariants';
import { readFile } from 'node:fs/promises';
import { authoredStages, expandPromptStage, promptTemplateIds, validPromptTemplateId, type PromptTemplateSources } from '../../../domain/mapping/evals/promptTemplateIncludes';
import { defaultPromptTemplateBase, legacyPromptTemplateBase, parsePromptSections } from '../../../domain/mapping/evals/promptTemplateBase';
import type { PromptProjectSnapshot } from '../../../domain/mapping/evals/evalPrompt';
import { randomUUID } from 'node:crypto';
import { ApplicationError } from '../../core/errors';
import { sha256 } from '../../../domain/core/sha256';
import { evalWorkflowIds, evalWorkflows, templateAlternativePrompt, promptHasErrors, validatePromptStages, type EvalWorkflowId } from '../../../domain/mapping/evals/evalWorkflows';
import { attestPromptVersionSchema, latestVersion, saveEvalPromptSchema, trackPromptLineageSchema, type PromptAttestation, type PromptDerivation, type PromptVersionRef, type EvalPrompt } from '../../../domain/mapping/evals/evalPrompt';
import type { EvalRunPrompt } from '../../../domain/mapping/evals/evalRun';
import { templateReferences } from '../../../domain/mapping/evals/promptTemplate';
import type { EvalReferenceService } from './evalReferenceService';

export interface EvalPromptStore { list(): Promise<EvalPrompt[]>; read(id: string): Promise<EvalPrompt | null>; save(prompt: EvalPrompt): Promise<void> }

export const promptContentHash = (stages: Record<string, string>) => sha256(JSON.stringify(Object.fromEntries(Object.entries(stages).sort(([a], [b]) => a.localeCompare(b)))));

export function runVariantId(variant: RunVariant) {
  // A dot keeps this namespace disjoint from library variant IDs.
  return 'run.' + sha256(JSON.stringify([variant.name, promptContentHash(variant.bindings)]));
}

function versionHash(stages: Record<string, string>, variants?: PromptVariant[]) {
  if (!variants?.length) return promptContentHash(stages);
  return sha256(JSON.stringify([promptContentHash(stages), variants.map(v => [v.id, v.name, promptContentHash(v.bindings)])]));
}

export class EvalPromptService {
  private writes: Promise<unknown> = Promise.resolve();
  private serialize<T>(work: () => Promise<T>): Promise<T> {
    const pending = this.writes.then(work); this.writes = pending.catch(() => {}); return pending;
  }
  private async validateDerivation(derivation: PromptDerivation, workflow: EvalWorkflowId, target?: PromptVersionRef) {
    const visit = async (ref: PromptVersionRef, path: Set<string>): Promise<void> => {
      const key = `${ref.promptId}:${ref.version}`;
      if (path.has(key)) throw new ApplicationError('invalid-input', 'Prompt lineage cannot contain a cycle.');
      const prompt = await this.read(ref.promptId), version = prompt.versions.find(v => v.version === ref.version);
      const historyAdaptation = workflow === 'diagram-history' && prompt.workflow === 'diagram-change-proposal';
      if ((!historyAdaptation && prompt.workflow !== workflow) || !version) throw new ApplicationError('invalid-input', 'Parent must be an existing version in the same workflow (diagram histories may derive from diagram-change proposals).');
      const next = new Set(path); next.add(key);
      for (const parent of version.parents?.length ? version.parents : version.derivation ? [version.derivation.parent] : []) await visit(parent, next);
    };
    await visit(derivation.parent, new Set(target ? [`${target.promptId}:${target.version}`] : []));
  }

  /** Resolves attestation targets; wired after construction like EvalRunService.experiments. */
  experiments?: { read(id: string): Promise<{ phases?: { id: string }[] }> };
  private async attestation(input?: { experimentId: string; phaseId?: string }, now = new Date().toISOString()): Promise<PromptAttestation | undefined> {
    if (!input) return undefined;
    if (!this.experiments) throw new ApplicationError('invalid-input', 'Experiments are unavailable for attestation.');
    const experiment = await this.experiments.read(input.experimentId);
    if (input.phaseId && !experiment.phases?.some(phase => phase.id === input.phaseId)) throw new ApplicationError('invalid-input', `Experiment ${input.experimentId} has no phase "${input.phaseId}".`);
    return { experimentId: input.experimentId, ...(input.phaseId ? { phaseId: input.phaseId } : {}), recordedAt: now };
  }
  /** Appends empirical evidence to an existing version. Text and identity never change; repeats are no-ops. */
  attest(id: string, version: number, raw: unknown) {
    const input = attestPromptVersionSchema.parse(raw);
    return this.serialize(async () => {
      const prompt = await this.read(id), pinned = prompt.versions.find(v => v.version === version);
      if (!pinned) throw new ApplicationError('invalid-input', `${prompt.name} has no v${version}.`);
      const same = (a: { experimentId: string; phaseId?: string }) => a.experimentId === input.attestation.experimentId && a.phaseId === input.attestation.phaseId;
      if (pinned.attestations?.some(same)) return prompt;
      const now = new Date().toISOString(), attestation = (await this.attestation(input.attestation, now))!;
      const next = { ...prompt, updatedAt: now, versions: prompt.versions.map(v => v.version === version ? { ...v, attestations: [...v.attestations ?? [], attestation] } : v) };
      await this.store.save(next); return next;
    });
  }

  /** One-time provenance backfill for legacy records. Text and version identities never change. */
  trackLineage(id: string, raw: unknown) {
    const input = trackPromptLineageSchema.parse(raw);
    return this.serialize(async () => {
      const prompt = await this.read(id), version = prompt.versions.find(v => v.version === input.version);
      if (!version || versionHash(version.stages, version.variants) !== input.expectedContentHash) throw new ApplicationError('conflict', 'Prompt version text does not match the migration.');
      if (version.derivation) {
        if (JSON.stringify(version.derivation) !== JSON.stringify(input.derivation)) throw new ApplicationError('conflict', 'This version already has immutable lineage.');
        return prompt;
      }
      await this.validateDerivation(input.derivation, prompt.workflow, { promptId: id, version: input.version });
      const now = new Date().toISOString();
      const next = { ...prompt, updatedAt: now, versions: prompt.versions.map(v => v.version === input.version ? { ...v, contentHash: input.expectedContentHash, derivation: input.derivation, lineageRecordedAt: now } : v) };
      await this.store.save(next); return next;
    });
  }
  async bindTemplates(bodies: Record<string, string>, parent?: PromptTemplateSources, attemptId?: string): Promise<PromptTemplateSources> {
    const templateSources = Object.fromEntries(Object.entries(bodies).filter(([, body]) => promptTemplateIds(body).length));
    if (!Object.keys(templateSources).length) return { stages: bodies };
    // A retry can arrive after the fork was saved but before the run was persisted.
    if (attemptId) parent = (await this.store.read(`attempt-${attemptId}`))?.versions[0] ?? parent;
    const ids = new Set(Object.entries(templateSources).flatMap(([stage, body]) =>
      parent?.templateSources?.[stage] === body ? [] : promptTemplateIds(body)));
    const templates = new Map<string, string>();
    for (const id of ids) {
      if (!validPromptTemplateId(id)) throw new ApplicationError('invalid-input', `Invalid prompt template ID "${id}".`);
      try { templates.set(id, await this.loadTemplate(id)); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        throw new ApplicationError('invalid-input', `Unknown prompt template "${id}".`);
      }
    }
    try {
      const stages = { ...bodies };
      for (const [stage, body] of Object.entries(templateSources)) stages[stage] = expandPromptStage(stage, body, templates, parent);
      return { stages, templateSources };
    } catch (error) { throw new ApplicationError('invalid-input', (error as Error).message); }
  }
  /** A separate, immutable prompt copy for a relaunch; deterministic identity makes retries safe. */
  forkForAttempt(requestId: string, workflow: EvalWorkflowId, source: EvalRunPrompt, bodies: Record<string, string>) {
    return this.serialize(async () => {
    const id = `attempt-${requestId}`, projectId = await this.projectId();
    const existing = await this.store.read(id);
    const bound = await this.bindTemplates(bodies, existing?.versions[0] ?? source);
    const { stages } = bound;
    if (existing) {
      if (promptContentHash(existing.versions[0].templateSources ?? {}) !== promptContentHash(bound.templateSources ?? {}) || existing.projectId !== projectId || existing.workflow !== workflow || promptContentHash(existing.versions[0].stages) !== promptContentHash(stages)
        || (existing.versions[0].derivation && JSON.stringify(existing.versions[0].derivation.parent) !== JSON.stringify({ promptId: source.promptId, version: source.version })))
        throw new ApplicationError('conflict', 'Relaunch request ID already used for a different prompt.');
      return existing;
    }
    const derivation: PromptDerivation | undefined = source.version ? { parent: { promptId: source.promptId, version: source.version }, kind: 'relaunch' } : undefined;
    if (derivation) await this.validateDerivation(derivation, workflow);
    const templateBase = source.templateBase ?? legacyPromptTemplateBase(stages);
    const issues = Object.values(stages).flatMap(text => parsePromptSections(text, templateBase).issues);
    if (issues.length) throw new ApplicationError('invalid-input', issues.map(i => i.message).join(' '));
    const now = new Date().toISOString();
    const fork: EvalPrompt = { schemaVersion: 1, id, projectId, workflow, name: `${source.name} · edited attempt`.slice(0, 120), createdAt: now, updatedAt: now,
      versions: [{ version: 1, templateBase: source.templateBase ?? legacyPromptTemplateBase(stages), parents: source.version ? [{ promptId: source.promptId, version: source.version, relation: 'relaunch' }] : [], format: 'explicit-v1', createdAt: now, note: `Relaunched from ${source.promptId} v${source.version ?? 'unknown'}.`, contentHash: promptContentHash(stages), ...(derivation ? { derivation } : {}), ...bound }] };
    await this.store.save(fork); return fork;
    });
  }
  /** Retry state for in-flight saves; like other request IDs it does not survive restarts. */
  private saves = new Map<string, { hash: string; result: Promise<EvalPrompt> }>();
  private seeding?: Promise<void>;
  constructor(private store: EvalPromptStore, private projects: { loadProject(): Promise<{ id: string } | null> },
    readonly references?: Pick<EvalReferenceService, 'ids' | 'read'> & Partial<Pick<EvalReferenceService, 'create'>>,
    private snapshots?: { save(value: PromptProjectSnapshot): Promise<void>; read(id: string): Promise<PromptProjectSnapshot | null>; list(): Promise<PromptProjectSnapshot[]> },
    private loadTemplate = (id: string) => readFile(new URL('../../../public/' + id, import.meta.url), 'utf8')) {}
  private async projectId() {
    const project = await this.projects.loadProject();
    if (!project) throw new ApplicationError('invalid-input', 'Open a project first.');
    return project.id;
  }
  /** Each workflow starts with its original built-in prompt as v1. */
  private async seed(projectId: string) {
    const existing = await this.store.list(), now = new Date().toISOString();
    const seeds = [...evalWorkflowIds.map(workflow => ({ workflow, id: `builtin-${workflow}`, defaultPrompt: evalWorkflows[workflow].defaultPrompt })),
      { workflow: 'alternatives' as const, id: 'builtin-template-alternatives', defaultPrompt: templateAlternativePrompt }];
    for (const { workflow, id, defaultPrompt } of seeds) {
      const builtin = existing.find(prompt => prompt.id === id && prompt.projectId === projectId);
      if (builtin) {
        // Workflow inputs changed (e.g. Alternatives now reads an AgentContext): keep history, add a valid version.
        const latest = latestVersion(builtin);
        if (latest.variants?.length) continue;
        if (latest.format !== 'explicit-v1' || Object.values(latest.stages).some(body => /\{\{\s*passes?\s*\}\}/.test(body) || body.includes('Read few-shot.json: five synthetic')) || promptHasErrors(validatePromptStages(evalWorkflows[workflow], latest.stages)))
          await this.store.save({ ...builtin, updatedAt: now, versions: [...builtin.versions, { version: latest.version + 1, createdAt: now,
            templateBase: legacyPromptTemplateBase(defaultPrompt.stages), contentHash: promptContentHash(defaultPrompt.stages), derivation: { parent: { promptId: builtin.id, version: latest.version }, kind: 'revision' }, format: 'explicit-v1', note: 'All instructions are now explicit in the prompt; run-level task variables are removed.', stages: defaultPrompt.stages }] });
        continue;
      }
      await this.store.save({ schemaVersion: 1, id, projectId, workflow, name: defaultPrompt.name, description: defaultPrompt.description,
        builtin: true, createdAt: now, updatedAt: now, versions: [{ version: 1, templateBase: legacyPromptTemplateBase(defaultPrompt.stages), format: 'explicit-v1', createdAt: now, contentHash: promptContentHash(defaultPrompt.stages), stages: defaultPrompt.stages }] });
    }
  }
  private async seeded() {
    const projectId = await this.projectId();
    this.seeding ??= this.seed(projectId).finally(() => { this.seeding = undefined; });
    await this.seeding;
    return projectId;
  }
  async list() {
    const projectId = await this.seeded();
    return (await this.store.list()).filter(prompt => prompt.projectId === projectId)
      .sort((a, b) => Number(!!b.builtin) - Number(!!a.builtin) || a.createdAt.localeCompare(b.createdAt));
  }
  async read(id: string) {
    const projectId = await this.seeded(), prompt = await this.store.read(id);
    if (!prompt || prompt.projectId !== projectId) throw new ApplicationError('invalid-input', 'Prompt not found.');
    return prompt;
  }
  async save(raw: unknown) {
    const input = saveEvalPromptSchema.parse(raw), hash = sha256(JSON.stringify(input));
    const prior = this.saves.get(input.requestId);
    if (prior) {
      if (prior.hash !== hash) throw new ApplicationError('conflict', 'Request ID already used for another prompt save.');
      return prior.result;
    }
    const result = this.serialize(() => this.write(input));
    this.saves.set(input.requestId, { hash, result });
    result.catch(() => this.saves.delete(input.requestId));
    if (this.saves.size > 200) this.saves.delete(this.saves.keys().next().value!);
    return result;
  }
  private async write(input: ReturnType<typeof saveEvalPromptSchema.parse>) {
    const workflow = evalWorkflows[input.workflow];
    const source = input.promptId ? await this.read(input.promptId) : undefined;
    const templateBase = input.templateBase ?? (source ? latestVersion(source).templateBase ?? legacyPromptTemplateBase(latestVersion(source).stages) : defaultPromptTemplateBase);
    const existing = !source ? await this.store.read(input.requestId) : undefined;
    const parentRef = input.derivation?.parent ?? input.parents?.[0];
    const parent = parentRef ? (source?.id === parentRef.promptId ? source : await this.read(parentRef.promptId)).versions.find(v => v.version === parentRef.version)
      : source?.versions.find(v => v.version === input.baseVersion);
    const bound = await this.bindTemplates(input.stages, existing?.versions[0] ?? parent);
    const variants = input.variants ?? (source ? parent?.variants : undefined);
    const referenceIds = await this.references?.ids() ?? new Set<string>();
    try {
      checkVariantBindings(bound.stages, variants ?? []);
      for (const variant of variants?.length ? variants : [undefined]) {
        const stages = variant ? renderVariantStages(bound.stages, variant) : bound.stages;
        const tagIssues = Object.values(stages).flatMap(text => parsePromptSections(text, templateBase).issues);
        if (tagIssues.length) throw Error(tagIssues.map(i => i.message).join(' '));
        if (promptHasErrors(validatePromptStages(workflow, stages, referenceIds))) throw Error('Fix the prompt errors before saving.');
      }
    } catch (error) { throw new ApplicationError('invalid-input', (error as Error).message); }
    const contentHash = versionHash(bound.stages, variants);
    const variantFields = variants?.length ? { variants } : {};
    const parents = input.parents ?? (input.derivation ? [{ ...input.derivation.parent, relation: input.derivation.kind }] : source ? [{ promptId: source.id, version: input.baseVersion!, relation: 'revision' as const }] : []);
    if (parents.some(p => p.relation === 'merge') && parents.length < 2) throw new ApplicationError('invalid-input', 'A merge requires at least two parent versions.');
    for (const parent of parents) await this.validateDerivation({ parent, kind: parent.relation }, input.workflow, input.promptId ? { promptId: input.promptId, version: input.baseVersion! + 1 } : undefined);
    const now = new Date().toISOString(), stages = bound.stages;
    const attestation = await this.attestation(input.attestation, now), attestationFields = attestation ? { attestations: [attestation] } : {};
    if (input.derivation) await this.validateDerivation(input.derivation, input.workflow);
    if (!input.promptId) {
      if (existing) {
        const first = existing.versions[0];
        if (existing.projectId !== await this.projectId() || existing.name !== input.name || existing.workflow !== input.workflow || versionHash(first.stages, first.variants) !== contentHash
          || promptContentHash(first.templateSources ?? {}) !== promptContentHash(bound.templateSources ?? {}) || JSON.stringify(first.parents) !== JSON.stringify(parents) || JSON.stringify(first.templateBase) !== JSON.stringify(templateBase)
          || first.attestations?.[0]?.experimentId !== input.attestation?.experimentId || first.attestations?.[0]?.phaseId !== input.attestation?.phaseId) throw new ApplicationError('conflict', 'Request ID already used for another prompt.');
        return existing;
      }
      const prompt: EvalPrompt = { schemaVersion: 1, id: input.requestId, projectId: await this.projectId(), workflow: input.workflow, name: input.name,
        ...(input.description ? { description: input.description } : {}), createdAt: now, updatedAt: now,
        versions: [{ version: 1, templateBase, parents, format: 'explicit-v1', createdAt: now, ...(input.note ? { note: input.note } : {}), contentHash, ...variantFields, ...attestationFields, ...(input.derivation ? { derivation: input.derivation } : {}), ...bound }] };
      await this.store.save(prompt); return prompt;
    }
    const prompt = await this.read(input.promptId), latest = latestVersion(prompt);
    if (prompt.workflow !== input.workflow) throw new ApplicationError('invalid-input', 'A prompt cannot change workflow.');
    if (latest.version !== input.baseVersion) throw new ApplicationError('conflict', `This prompt was saved as v${latest.version} since you opened it. Reload it before saving.`);
    const derivation: PromptDerivation = input.derivation ?? { parent: { promptId: prompt.id, version: latest.version }, kind: 'revision' };
    await this.validateDerivation(derivation, input.workflow, { promptId: prompt.id, version: latest.version + 1 });
    const changed = promptContentHash(latest.templateSources ?? {}) !== promptContentHash(bound.templateSources ?? {}) || versionHash(latest.stages, latest.variants) !== contentHash || JSON.stringify(latest.templateBase) !== JSON.stringify(templateBase) || !!input.parents;
    if (attestation && !changed) throw new ApplicationError('invalid-input', `Nothing changed, so no version was created to attest. Attest v${latest.version} directly instead.`);
    const description = input.description === undefined ? prompt.description : input.description || undefined;
    const proposed = { version: latest.version + 1, templateBase, parents, format: 'explicit-v1' as const, createdAt: now,
      ...(input.note ? { note: input.note } : {}), contentHash, ...variantFields, ...attestationFields, derivation, ...bound };
    let next: EvalPrompt;
    if (input.saveAsDraft) {
      if (prompt.draft) throw new ApplicationError('conflict', 'Review the pending draft before proposing another.');
      if (!changed && input.name === prompt.name && description === prompt.description)
        throw new ApplicationError('invalid-input', 'The draft has no changes.');
      next = { ...prompt, draft: { id: input.requestId, baseVersion: latest.version, baseName: prompt.name,
        baseDescription: prompt.description, name: input.name, description, proposed } };
    } else {
      next = { ...prompt, name: input.name, description, updatedAt: now,
        versions: changed ? [...prompt.versions, proposed] : prompt.versions };
    }
    await this.store.save(next); return next;
  }
  reviewDraft(id: string, draftId: string, action: 'accept' | 'discard'): Promise<EvalPrompt> {
    return this.serialize(async () => {
      const prompt = await this.read(id), draft = prompt.draft;
      if (!draft || draft.id !== draftId) throw new ApplicationError('conflict', 'This draft is no longer pending.');
      const { draft: _draft, ...accepted } = prompt;
      if (action === 'discard') { await this.store.save(accepted); return accepted; }
      if (latestVersion(prompt).version !== draft.baseVersion || prompt.name !== draft.baseName || prompt.description !== draft.baseDescription)
        throw new ApplicationError('conflict', 'The accepted prompt changed after this draft was saved. Create a fresh draft to accept these edits.');
      const now = new Date().toISOString();
      const next = { ...accepted, name: draft.name, description: draft.description, updatedAt: now,
        versions: [...prompt.versions, { ...draft.proposed, createdAt: now }] };
      await this.store.save(next); return next;
    });
  }
  async fork(id: string, version: number, requestId: string, name: string) {
    const source = await this.read(id), pinned = source.versions.find(v => v.version === version);
    if (!pinned) throw new ApplicationError('invalid-input', 'Parent version not found.');
    return this.save({ requestId, workflow: source.workflow, name, stages: authoredStages(pinned), variants: pinned.variants,
      templateBase: pinned.templateBase ?? legacyPromptTemplateBase(pinned.stages),
      derivation: { parent: { promptId: id, version }, kind: 'fork' } });
  }
  async snapshot(requestId: string, name: string) {
    if (!this.snapshots) throw Error('Snapshot storage unavailable.');
    return this.serialize(async () => {
      const projectId = await this.projectId(), existing = await this.snapshots!.read(requestId);
      if (existing) { if (existing.projectId !== projectId || existing.name !== name) throw new ApplicationError('conflict', 'Snapshot request ID already used.'); return existing; }
      const prompts = structuredClone(await this.list());
      const snapshot = { id: requestId, projectId, name, createdAt: new Date().toISOString(), prompts };
      await this.snapshots!.save(snapshot); return snapshot;
    });
  }
  async readSnapshot(id: string) {
    const snapshot = await this.snapshots?.read(id);
    if (!snapshot || snapshot.projectId !== await this.projectId()) throw new ApplicationError('invalid-input', 'Snapshot not found.');
    return snapshot;
  }
  async listSnapshots() { const projectId = await this.projectId(); return (await this.snapshots?.list() ?? []).filter(s => s.projectId === projectId); }
  setArchived(id: string, archived: boolean) {
    return this.serialize(async () => {
    const prompt = await this.read(id), next = { ...prompt, archivedAt: archived ? new Date().toISOString() : undefined };
    await this.store.save(next); return next;
    });
  }
  async resolve(promptId: string, version: number, workflow?: string, variantId?: string, runVariant?: RunVariant): Promise<EvalRunPrompt> {
    const prompt = await this.read(promptId), pinned = prompt.versions.find(item => item.version === version);
    if (workflow !== undefined && prompt.workflow !== workflow) throw new ApplicationError('invalid-input', `${prompt.name} belongs to another workflow.`);
    if (!pinned) throw new ApplicationError('invalid-input', `${prompt.name} has no v${version}.`);
    const variant = runVariant ? { ...runVariant, id: runVariantId(runVariant) } : pinned.variants?.find(item => item.id === variantId);
    if (variantId && runVariant) throw new ApplicationError('invalid-input', 'Choose either a saved variant or run bindings.');
    if (variantId !== undefined && !variant) throw new ApplicationError('invalid-input', `Unknown variant "${variantId}" on ${prompt.name} v${version}.`);
    if (pinned.variants?.length && !variant) throw new ApplicationError('invalid-input', `Choose a variant of ${prompt.name} v${version}.`);
    let stages = pinned.stages;
    if (variant) {
      try {
        checkVariantBindings(stages, [variant]);
        stages = renderVariantStages(stages, variant);
        if (runVariant) {
          const base = pinned.templateBase ?? legacyPromptTemplateBase(pinned.stages);
          const issues = Object.values(stages).flatMap(text => parsePromptSections(text, base).issues);
          if (issues.length || promptHasErrors(validatePromptStages(evalWorkflows[prompt.workflow], stages)))
            throw Error(issues[0]?.message ?? 'Invalid prompt after applying run bindings.');
        }
      } catch (error) { throw new ApplicationError('invalid-input', (error as Error).message); }
    }
    const templateSources = variant && pinned.templateSources ? renderVariantStages(pinned.templateSources, variant) : pinned.templateSources;
    // Cited reference text is frozen into the run with the prompt.
    const ids = [...new Set(Object.values(stages).flatMap(templateReferences))];
    const references = ids.length ? Object.fromEntries(await Promise.all(ids.map(async id => {
      const reference = await this.references?.read(id).catch(() => undefined);
      if (!reference) throw new ApplicationError('invalid-input', `${prompt.name} v${version} cites reference ${id}, which no longer exists.`);
      return [id, { name: reference.name, ascii: reference.ascii, ...(reference.comment ? { comment: reference.comment } : {}) }] as const;
    }))) : undefined;
    return {
      promptId, version, name: prompt.name, stages, contentHash: promptContentHash(stages),
      templateBase: pinned.templateBase ?? legacyPromptTemplateBase(pinned.stages), parents: pinned.parents,
      ...(templateSources && { templateSources }), ...(references && { references }), ...(pinned.derivation && { derivation: pinned.derivation }),
      ...(variant && { variant, variantTemplate: {
        stages: pinned.stages, templateSources: pinned.templateSources, contentHash: pinned.contentHash ?? versionHash(pinned.stages, pinned.variants)
      } })
    };
  }
}
