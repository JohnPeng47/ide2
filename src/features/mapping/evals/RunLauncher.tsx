import { renderVariantStages } from '../../../../domain/mapping/evals/promptVariants';
import { generationModelPresets, generationModelPreset } from '../../../../domain/mapping/evals/generationSettings';
import type { LayoutTemplate } from '../../../../domain/core/diagrams/layoutTemplate';
import { LayoutPreview } from './LayoutTemplates';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompareCandidate } from '../../../../domain/mapping/compare/comparePageSession';
import type { ProjectRepresentationRecord } from '../../../../domain/core/representations/projectCatalog';
import { latestVersion, type EvalPrompt } from '../../../../domain/mapping/evals/evalPrompt';
import { type EvalRunRequest, type EvalRunSummary } from '../../../../domain/mapping/evals/evalRun';
import { evalWorkflowIds, evalWorkflows, type EvalWorkflowId } from '../../../../domain/mapping/evals/evalWorkflows';
import { templateVariables } from '../../../../domain/mapping/evals/promptTemplate';
import { listCompareCandidates } from './compareApi';
import { listReferences, listLayoutTemplates, listContexts, listGenerated, startRun, type AgentContextSummary } from './evalsApi';
import { errorMessage, promptLabel, relativeTime, runNumbers } from './evalsFormat';
import { CanvasPicker, candidateKey, sourceOf } from './CanvasPicker';
import { Drawer } from './Drawer';
import { SourceTree, type TreeNode } from './SourceTree';

/** `contextId` and `canvasKeys` preselect tree rows, e.g. from an AgentContext's right-click menu.
 *  `rerun` fills the whole form from that run; the new run is filed under it. */
export interface RunLaunch { workflow: EvalWorkflowId; promptIds?: string[]; variantId?: string; contextId?: string; canvasKeys?: string[]; rerun?: EvalRunSummary }
const MAX_PREVIOUS = 6;
const ROLES = ['child', 'parent'] as const;

export function RunLauncher({ prompts, runs, initial, onClose, onStarted }: {
  prompts: EvalPrompt[]; runs: EvalRunSummary[]; initial: RunLaunch; onClose: () => void; onStarted: (run: EvalRunSummary) => void;
}) {
  const rerun = initial.rerun, request = rerun?.request;
  // A run is the authority for its pinned text even while the prompt catalog refreshes.
  prompts = [...prompts];
  for (const pinned of rerun?.prompts ?? []) {
    if (pinned.version === undefined) continue;
    const index = prompts.findIndex(prompt => prompt.id === pinned.promptId);
    const version = { version: pinned.version, stages: pinned.variantTemplate?.stages ?? pinned.stages, variants: pinned.variant && [pinned.variant], createdAt: rerun!.createdAt };
    if (index < 0) prompts.push({ schemaVersion: 1, id: pinned.promptId, projectId: rerun!.projectId, workflow: rerun!.workflow,
      name: pinned.name, createdAt: rerun!.createdAt, updatedAt: rerun!.createdAt, versions: [version] });
    else if (!prompts[index].versions.some(v => v.version === pinned.version)) prompts[index] = { ...prompts[index], versions: [...prompts[index].versions, version] };
    else if (pinned.variant && request?.prompts.find(p => p.promptId === pinned.promptId)?.runVariant) {
      prompts[index] = { ...prompts[index], versions: prompts[index].versions.map(v => v.version === pinned.version
        ? { ...v, variants: [...v.variants ?? [], pinned.variant!] } : v) };
    }
  }
  const [workflowId, setWorkflowId] = useState(rerun?.workflow ?? initial.workflow);
  const workflow = evalWorkflows[workflowId];
  const fewShot = workflowId === 'few-shot-refinement';
  const proposal = workflowId === 'diagram-change-proposal';
  const linked = workflowId === 'linked-canvases' || workflowId === 'canvas-layout';
  const [canvasKeys, setCanvasKeys] = useState<string[]>(rerun?.canvasInputs?.map(copy => candidateKey(copy.source)) ?? []);
  const [targetKey, setTargetKey] = useState(rerun?.inputs.target ? candidateKey(rerun.inputs.target.source) : '');
  // A rerun keeps the exact prompt versions it used, even if a prompt was archived since.
  const [selected, setSelected] = useState<Record<string, number>>(() => rerun
    ? Object.fromEntries(rerun.prompts.filter(pinned => pinned.version !== undefined && prompts.some(prompt => prompt.id === pinned.promptId)).map(pinned => [pinned.promptId, pinned.version!]))
    : Object.fromEntries(prompts.filter(prompt => initial.promptIds?.includes(prompt.id)).map(prompt => [prompt.id, latestVersion(prompt).version])));
  const [variantIds, setVariantIds] = useState<Record<string, string>>(() => Object.fromEntries(rerun
    ? rerun.prompts.flatMap(p => p.variant ? [[`${p.promptId}:${p.version}`, p.variant.id]] : [])
    : (initial.promptIds ?? []).flatMap(id => initial.variantId ? [[`${id}:${selected[id]}`, initial.variantId]] : [])));
  const selectedVersion = (p: EvalPrompt) => p.versions.find(v => v.version === selected[p.id]);
  const selectedVariant = (p: EvalPrompt) => selectedVersion(p)?.variants?.find(v => v.id === variantIds[`${p.id}:${selected[p.id]}`]);
  const promptSelection = (prompt: EvalPrompt) => {
    const version = selected[prompt.id], variant = selectedVariant(prompt);
    const original = request?.prompts.find(p => p.promptId === prompt.id && p.version === version);
    if (original?.runVariant && rerun?.prompts.find(p => p.promptId === prompt.id)?.variant?.id === variant?.id) return original;
    return { promptId: prompt.id, version, variantId: variant?.id };
  };
  const selectedStages = (p: EvalPrompt) => {
    const stages = selectedVersion(p)?.stages ?? {}, variant = selectedVariant(p);
    return variant ? renderVariantStages(stages, variant) : stages;
  };
  const available = prompts.filter(prompt => prompt.workflow === workflowId && (!prompt.archivedAt || selected[prompt.id] !== undefined));
  /** A rerun's canvas inputs, which may be older checkpoints than the canvases now offer. */
  const pinned = useMemo(() => new Map([...Object.values(rerun?.inputs ?? {}), ...(rerun?.canvasInputs ?? [])].map(input => [candidateKey(input.source), input])), [rerun]);
  const [candidates, setCandidates] = useState<CompareCandidate[]>();
  const [contexts, setContexts] = useState<AgentContextSummary[]>(), [generated, setGenerated] = useState<ProjectRepresentationRecord[]>();
  /** Roll-up: ticked canvases in order; the first is the child, the second the parent. */
  const [picked, setPicked] = useState<string[]>(rerun ? ROLES.flatMap(role => rerun.inputs[role] ? [candidateKey(rerun.inputs[role].source)] : []) : initial.canvasKeys ?? []);
  /** Alternatives: one source AgentContext plus earlier alternatives from it. */
  const [contextId, setContextId] = useState<string | undefined>(rerun?.contexts?.context?.agentContextId ?? initial.contextId);
  const [templates, setTemplates] = useState<LayoutTemplate[]>();
  const [layoutTemplateId, setLayoutTemplateId] = useState(request?.layoutTemplateId ?? '');
  const [templateError, setTemplateError] = useState('');
  const layoutTemplate = (rerun?.layoutTemplate?.id === layoutTemplateId ? rerun.layoutTemplate : templates?.find(item => item.id === layoutTemplateId));
  const [previous, setPrevious] = useState<string[]>(request?.previous ?? []);
  const [references, setReferences] = useState<import('../../../../domain/mapping/evals/evalReference').EvalReference[]>([]);
  const [referenceIds, setReferenceIds] = useState<string[]>(request?.referenceIds ?? []);
  const [passes, setPasses] = useState(request?.passes ?? workflow.defaultPasses);
  const [model, setModel] = useState(request?.model ?? (fewShot ? 'gpt-6-astra' : 'gpt-6.1-sol')), [effort, setEffort] = useState<EvalRunRequest['effort']>(request?.effort ?? 'high');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pending = useRef<{ signature: string; requestId: string }>(undefined);
  useEffect(() => {
    let closed = false;
    const fail = (error: unknown) => { if (!closed) setError(errorMessage(error)); };
    void listCompareCandidates().then(items => {
      if (closed) return;
      setCandidates(items);
      // Preselected canvases may have been saved again since; keep only those still pinned.
      setPicked(current => current.filter(key => pinned.has(key) || items.some(item => candidateKey(item) === key)));
    }).catch(fail);
    void listLayoutTemplates().then(items => { if (!closed) setTemplates(items); }).catch(error => { if (!closed) setTemplateError(errorMessage(error)); });
    void listReferences().then(items => { if (!closed) setReferences(items); }).catch(fail);
    void listContexts().then(result => { if (!closed) setContexts(result.items); }).catch(fail);
    void listGenerated().then(items => {
      if (closed) return;
      setGenerated(items);
      // Deleted earlier alternatives can't be attached again.
      setPrevious(current => current.filter(id => rerun?.previousInputs?.some(input => input.source.documentId === id) || items.some(item => item.id === id)));
    }).catch(fail);
    return () => { closed = true; };
  }, []);
  const switchWorkflow = (id: EvalWorkflowId) => {
    setWorkflowId(id); setCanvasKeys([]); if (id === 'diagram-change-proposal' || id === 'linked-canvases' || id === 'canvas-layout') setLayoutTemplateId(''); if (id === 'few-shot-refinement') { setModel('gpt-6-astra'); setEffort('high'); } setSelected({}); setPicked([]); setContextId(undefined); setPrevious([]); setPasses(evalWorkflows[id].defaultPasses);
  };

  const numbers = useMemo(() => runNumbers(runs), [runs]);
  const rollUpTree = useMemo<TreeNode[]>(() => {
    if (!candidates) return [];
    const node = (candidate: CompareCandidate): TreeNode => {
      const key = candidateKey(candidate), role = picked.indexOf(key);
      return { id: key, selectable: true, disabled: role < 0 && picked.length >= 2,
        label: candidate.name,
        meta: `${candidate.diagrams.length} diagram${candidate.diagrams.length === 1 ? '' : 's'}`,
        badge: role >= 0 ? <span className={`source-role is-${ROLES[role]}`}>{ROLES[role]}</span> : undefined };
    };
    const saved = candidates.filter(candidate => !candidate.generated), made = candidates.filter(candidate => candidate.generated);
    const older = [...pinned].filter(([key]) => !candidates.some(candidate => candidateKey(candidate) === key));
    return [
      ...(older.length ? [{ id: 'rerun-inputs', label: `Run #${numbers.get(rerun!.id) ?? '?'} inputs`, meta: 'older checkpoints',
        children: older.map(([key, input]) => {
          const role = picked.indexOf(key);
          return { id: key, selectable: true, disabled: role < 0 && picked.length >= 2, label: input.name, detail: input.canvasName,
            badge: role >= 0 ? <span className={`source-role is-${ROLES[role]}`}>{ROLES[role]}</span> : undefined };
        }) }] : []),
      ...[...new Set(saved.map(candidate => candidate.canvasName))].map(name => ({ id: `canvas:${name}`, label: name, meta: 'canvas',
        children: saved.filter(candidate => candidate.canvasName === name).map(node) })),
      ...[...new Set(made.map(candidate => candidate.generated!.agentContextId))].map(id => ({ id: `generated:${id}`, label: made.find(candidate => candidate.generated!.agentContextId === id)!.generated!.contextName, meta: 'generated',
        children: made.filter(candidate => candidate.generated!.agentContextId === id).map(node) }))
    ];
  }, [candidates, picked, pinned, numbers, rerun]);
  const alternativesTree = useMemo<TreeNode[]>(() => {
    if (!contexts || !generated) return [];
    const full = previous.length >= MAX_PREVIOUS;
    const pinnedPrevious: TreeNode[] = (rerun?.previousInputs ?? []).filter(input => !generated.some(canvas => canvas.id === input.source.documentId)).map(input => ({
      id: `alt:${input.source.documentId}`, label: input.name, detail: `${input.generated?.contextName ?? input.canvasName} · pinned checkpoint`, selectable: true, disabled: full && !previous.includes(input.source.documentId) }));
    return [...(pinnedPrevious.length ? [{ id: 'pinned-previous', label: 'Pinned earlier inputs', children: pinnedPrevious }] : []), ...contexts.map(context => {
      const outputs = generated.filter(canvas => canvas.generated?.agentContextId === context.agentContextId && ['alternative', 'legacy'].includes(canvas.generated.stage));
      const groups = [...new Set(outputs.map(canvas => canvas.generated!.runId ?? 'migrated'))];
      return { id: `ctx:${context.agentContextId}`, label: context.name, detail: context.description || undefined, selectable: true,
        meta: `${context.messageCount} msg${context.messageCount === 1 ? '' : 's'} · ${relativeTime(context.createdAt)}`,
        children: groups.map(runId => {
          const items = outputs.filter(canvas => (canvas.generated!.runId ?? 'migrated') === runId);
          const label = runId === 'migrated' ? 'Migrated alternatives' : `Run #${numbers.get(runId) ?? '?'}`;
          return { id: `run:${context.agentContextId}:${runId}`, label, group: true, meta: `${items.length} canvas${items.length === 1 ? '' : 'es'}`,
            children: items.map(canvas => ({ id: `alt:${canvas.id}`, label: canvas.generated!.pass && canvas.generated!.prompt ? `${promptLabel(canvas.generated!.prompt)} · sample ${canvas.generated!.pass}` : canvas.name,
              detail: canvas.generated!.pass ? undefined : promptLabel(canvas.generated!.prompt), selectable: true,
              disabled: full && !previous.includes(canvas.id), meta: relativeTime(canvas.createdAt) })) };
        }) };
    })];
  }, [contexts, generated, previous, numbers, rerun]);

  const contextOf = (canvasId: string) => generated?.find(canvas => canvas.id === canvasId)?.generated?.agentContextId ?? rerun?.previousInputs?.find(input => input.source.documentId === canvasId)?.generated?.agentContextId;
  const toggleRollUp = (node: TreeNode, on: boolean) => setPicked(current => on ? [...current, node.id].slice(0, 2) : current.filter(key => key !== node.id));
  const toggleAlternative = (node: TreeNode, on: boolean) => {
    if (node.id.startsWith('ctx:')) {
      const id = node.id.slice(4);
      if (on) { setContextId(id); setPrevious(current => current.filter(canvas => contextOf(canvas) === id)); }
      else { setContextId(undefined); setPrevious([]); }
      return;
    }
    // Ticking an earlier alternative also selects its context as the run's source.
    const ids = node.id.startsWith('alt:') ? [node.id.slice(4)] : (node.children ?? []).filter(child => !child.disabled || !on).map(child => child.id.slice(4));
    const owner = contextOf(ids[0]);
    if (on && owner && owner !== contextId) { setContextId(owner); setPrevious(ids.slice(0, MAX_PREVIOUS)); return; }
    setPrevious(current => on ? [...new Set([...current, ...ids])].slice(0, MAX_PREVIOUS) : current.filter(id => !ids.includes(id)));
  };
  const checked = useMemo(() => new Set(workflowId === 'roll-up' ? picked : [...(contextId ? [`ctx:${contextId}`] : []), ...previous.map(id => `alt:${id}`)]),
    [workflowId, picked, contextId, previous]);

  const chosen = available.filter(prompt => selected[prompt.id] !== undefined);
  const uses = (name: string) => chosen.some(prompt => Object.values(prompt.versions.find(item => item.version === selected[prompt.id])?.stages ?? {})
    .some(body => templateVariables(body).includes(name)));
  const candidate = (key: string) => candidates?.find(item => candidateKey(item) === key) ?? (pinned.has(key) ? { ...pinned.get(key)!.source, name: pinned.get(key)!.name, canvasName: pinned.get(key)!.canvasName } : undefined);
  const context = contexts?.find(item => item.agentContextId === contextId);
  const modelPreset = generationModelPreset(model, effort);
  const problems = [
    !modelPreset && 'Choose one of the three model options.',
    referenceIds.length > 0 && chosen.some(p => !Object.values(p.versions.find(v => v.version === selected[p.id])?.stages ?? {}).some(body => templateVariables(body).includes('references'))) && 'Add {{references}} to each selected prompt.',
    !chosen.length && 'Select at least one prompt.',
    chosen.some(p => selectedVersion(p)?.variants?.length && !selectedVariant(p)) && 'Choose a variant for each template prompt.',
    fewShot && chosen.length !== 1 && 'Select exactly one refinement prompt.',
    fewShot && !targetKey && 'Select the target canvas.',
    fewShot && !!layoutTemplate && (layoutTemplate.geometry.slots.length !== 1 || !layoutTemplate.geometry.slots[0].title) && 'Use one titled layout slot or automatic capture.',
    chosen.length > 6 && 'Select at most six prompts.',
    workflowId === 'roll-up' && picked.length < 2 && `Tick ${picked.length ? 'a parent' : 'a child and a parent'} canvas in the tree.`,
    workflowId !== 'roll-up' && !contextId && 'Tick an AgentContext in the tree.',
    rerun?.contexts?.context && contextId && contextId !== rerun.contexts.context.agentContextId && `A rerun must use ${rerun.contexts.context.name}.`,
    workflowId === 'alternatives' && !!layoutTemplateId && !layoutTemplate && 'The selected layout template is unavailable.',
    workflowId === 'alternatives' && chosen.some(p => !!layoutTemplateId !== !!selectedStages(p).alternative?.includes('layout-template.json'))
      && (layoutTemplateId ? 'Select a prompt with explicit layout-template.json instructions, such as Template alternative.' : 'The selected template prompt requires a layout template.')
  ].filter((problem): problem is string => !!problem);
  const outputs = fewShot ? 9 : chosen.length * passes * workflow.stages.length;
  const submit = async () => {
    const inputs: EvalRunRequest['inputs'] = workflowId === 'roll-up'
      ? { child: sourceOf(candidate(picked[0])!), parent: sourceOf(candidate(picked[1])!) } : { context: { agentContextId: contextId! }, ...(fewShot ? { target: sourceOf(candidate(targetKey)!) } : {}) };
    const body = { referenceIds, workflow: workflowId, prompts: chosen.map(promptSelection), passes: fewShot ? 3 : passes, model: model.trim(), effort,
      inputs, ...(linked ? { canvasSources: canvasKeys.map(key => sourceOf(candidate(key)!)) } : {}), ...(proposal && request?.contextDelivery ? { contextDelivery: request.contextDelivery } : {}),
      ...((workflowId === 'alternatives' || fewShot) && layoutTemplateId ? { layoutTemplateId } : {}), ...(workflowId === 'alternatives' && previous.length ? { previous } : {}), ...(rerun ? { parentRunId: rerun.id } : {}) };
    const signature = JSON.stringify(body);
    if (pending.current?.signature !== signature) pending.current = { signature, requestId: crypto.randomUUID() };
    setBusy(true); setError('');
    try { const run = await startRun({ requestId: pending.current.requestId, ...body }); pending.current = undefined; onStarted(run); }
    catch (error) { setError(errorMessage(error)); } finally { setBusy(false); }
  };
  const loading = workflowId === 'roll-up' ? !candidates : !contexts || !generated;
  const name = (id: string) => generated?.find(canvas => canvas.id === id)?.name ?? rerun?.previousInputs?.find(input => input.source.documentId === id)?.name ?? id;

  return <Drawer title={rerun ? `Rerun #${numbers.get(rerun.id) ?? '?'}` : 'New run'} wide onClose={onClose}>
    <form className="evals-form run-launcher" onSubmit={event => { event.preventDefault(); if (!problems.length) void submit(); }}>
      <div role="radiogroup" aria-label="Workflow" className="evals-segmented">
        {evalWorkflowIds.map(id => <label key={id}><input type="radio" name="workflow" checked={id === workflowId} disabled={!!rerun && id !== workflowId} onChange={() => switchWorkflow(id)} />{evalWorkflows[id].label}</label>)}
      </div>
      {rerun && <p className="evals-notice" role="status">Filled in from Run #{numbers.get(rerun.id) ?? '?'}. Outputs are filed under Run #{numbers.get(rerun.parentRunId ?? rerun.id) ?? '?'}.</p>}
      <div className="run-launcher-body">
        <section className="run-launcher-tree" aria-label="Inputs">
          <h3>{workflowId === 'roll-up' ? 'Canvases' : 'AgentContexts'} <small>{workflowId === 'roll-up' ? 'tick a child, then a parent' : proposal || linked ? 'tick one context' : 'tick one context, plus earlier alternatives'}</small></h3>
          {loading && !error ? <p role="status" className="evals-muted">Loading…</p>
            : workflowId === 'roll-up'
              ? <SourceTree key="roll-up" label="Canvases" nodes={rollUpTree} checked={checked} onToggle={toggleRollUp} empty="Save a canvas or view in Mapping first." />
              : <SourceTree key="alternatives" label="AgentContexts" nodes={fewShot || proposal || linked ? alternativesTree.filter(node => node.id.startsWith('ctx:')).map(node => ({ ...node, children: undefined })) : alternativesTree} checked={checked} onToggle={toggleAlternative} empty="No saved AgentContexts yet. Save one from Agent Chat." />}
          {linked && <section aria-label="Input canvases"><h3>Input canvases <small>optional · up to 20</small></h3>
            <SourceTree label="Input canvases" nodes={[
              ...[...pinned].filter(([key]) => !candidates?.some(c => candidateKey(c) === key)).map(([key, copy]) => ({ id: key, label: copy.name, selectable: true })),
              ...(candidates ?? []).map(c => ({ id: candidateKey(c), label: c.name, meta: c.canvasName, selectable: true,
                disabled: canvasKeys.length >= 20 && !canvasKeys.includes(candidateKey(c)) }))
            ]} checked={new Set(canvasKeys)} onToggle={(node, on) => setCanvasKeys(current => on ? [...new Set([...current, node.id])].slice(0, 20) : current.filter(key => key !== node.id))} empty="No saved canvases. Generate a new set from the AgentContext." />
            <p>{canvasKeys.length} pinned canvas inputs</p>
          </section>}
          <p className="run-launcher-count" aria-live="polite">{checked.size} selected</p>
        </section>
        <div className="run-launcher-form">
          <fieldset disabled={busy}>
            <p className="evals-muted">{workflow.description}</p>
            <section aria-label="Prompt context" className="prompt-context"><h3>Prompt context</h3>
              {workflowId === 'roll-up' ? <>
                {ROLES.map((role, i) => <div key={role} className="prompt-context-slot">
                  <code>{`{{${role}}}`}</code>
                  {picked[i] ? <><span title={candidate(picked[i])?.canvasName}>{candidate(picked[i])?.name}</span>
                    <small>{role === 'child' ? 'child.json' : 'parent-*.json'}</small>
                    <button type="button" className="evals-link" aria-label={`Remove ${role}`} onClick={() => setPicked(current => current.filter(key => key !== picked[i]))}>×</button></>
                    : <span className="evals-muted">Tick a canvas</span>}
                </div>)}
                {picked.length === 2 && <button type="button" onClick={() => setPicked(([a, b]) => [b, a])}>⇅ Swap child and parent</button>}
              </> : <>
                <div className="prompt-context-slot"><code>{'{{context}}'}</code>
                  {context ? <><span>{context.name}</span><small>context.json · {context.messageCount} msgs</small></> : <span className="evals-muted">Tick an AgentContext</span>}</div>
                {!proposal && !linked && <div className="prompt-context-slot"><code>{'{{previous}}'}</code>
                  {previous.length ? <span>{previous.length} earlier alternative{previous.length === 1 ? '' : 's'}</span> : <span className="evals-muted">none</span>}</div>}
                {previous.length > 0 && <ul className="prompt-context-files">{previous.map((id, i) => <li key={id}>
                  <code>previous-{i + 1}.json</code><span>{name(id)}{rerun?.previousInputs?.some(input => input.source.documentId === id) ? ' · pinned' : ''}</span>
                  <button type="button" className="evals-link" aria-label={`Remove ${name(id)}`} onClick={() => setPrevious(current => current.filter(item => item !== id))}>×</button></li>)}</ul>}
                {previous.length > 0 && chosen.length > 0 && !uses('previous') && <p className="evals-warning">The selected prompts don't use {'{{previous}}'}; the files are still attached.</p>}
              </>}
            </section>
            {fewShot && candidates && <CanvasPicker label="Target canvas" candidates={candidates} value={targetKey} onChange={setTargetKey} disabled={busy} />}
            {(workflowId === 'alternatives' || fewShot) && <section aria-label="Layout template"><h3>Layout template <small>optional</small></h3>
              <label>Layout template<select aria-label="Layout template" value={layoutTemplateId} onChange={event => setLayoutTemplateId(event.target.value)}>
                <option value="">{fewShot ? "Capture first target diagram: title and size" : "No template"}</option>
                {rerun?.layoutTemplate && <option value={rerun.layoutTemplate.id}>{rerun.layoutTemplate.name} · pinned from run</option>}
                {templates?.filter(item => item.id !== rerun?.layoutTemplate?.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></label>
              {templateError && <p className="evals-warning">{templateError}</p>}
              {layoutTemplate && <LayoutPreview geometry={layoutTemplate.geometry} />}
              <p className="evals-muted">Save layouts from a canvas or the Layout templates menu in Evals. New content may expand right/down.</p>
            </section>}
            <section aria-label="Prompts"><h3>Prompts <small>{chosen.length} of {available.length} selected</small></h3>
              {!available.length && <p className="evals-muted">No prompts for this workflow yet.</p>}
              <ul className="run-prompt-list">{available.map(prompt => {
                const on = selected[prompt.id] !== undefined;
                return <li key={prompt.id} className={on ? 'is-selected' : undefined}>
                  <label><input type="checkbox" checked={on} onChange={event => setSelected(previous => {
                    const next = { ...previous }; if (event.target.checked) next[prompt.id] = latestVersion(prompt).version; else delete next[prompt.id]; return next;
                  })} />{prompt.name}</label>
                  <select aria-label={`${prompt.name} version`} disabled={!on} value={selected[prompt.id] ?? latestVersion(prompt).version}
                    onChange={event => setSelected(previous => ({ ...previous, [prompt.id]: Number(event.target.value) }))}>
                    {[...prompt.versions].reverse().map(item => <option key={item.version} value={item.version}>v{item.version}</option>)}
                  </select>
                  {on && !!selectedVersion(prompt)?.variants?.length && <select aria-label={`${prompt.name} variant`}
                    value={selectedVariant(prompt)?.id ?? ''} onChange={event => setVariantIds(current => ({
                      ...current, [`${prompt.id}:${selected[prompt.id]}`]: event.target.value
                    }))}>
                    <option value="">Choose variant</option>
                    {selectedVersion(prompt)!.variants!.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </select>}
                </li>;
              })}</ul>
            </section>
            {!fewShot && <section aria-label="References"><h3>References</h3>
              <p>Select examples to insert at {'{{references}}'} in the prompt.</p>
              {references.map(reference => <label key={reference.id}><input type="checkbox" checked={referenceIds.includes(reference.id)} onChange={event => setReferenceIds(ids => event.target.checked ? [...ids, reference.id] : ids.filter(id => id !== reference.id))} />{reference.name}</label>)}
            </section>}
            <section aria-label="Settings" className="run-settings"><h3>Settings</h3>
              {!fewShot && <label>Samples<input type="number" aria-label="Samples" min={1} max={20} value={passes} onChange={event => setPasses(Math.min(20, Math.max(1, Number(event.target.value) || 1)))} /></label>}
              <label>Model<select aria-label="Model" value={modelPreset?.id ?? ''} onChange={event => {
                const preset = generationModelPresets.find(p => p.id === event.target.value)!;
                setModel(preset.model); setEffort(preset.effort);
              }}>
                {!modelPreset && <option value="" disabled>Choose a model (currently {model} / {effort})</option>}
                {generationModelPresets.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select></label>
            </section>
          </fieldset>
          <footer className="evals-drawer-footer">
            <p aria-live="polite">{fewShot ? <>3 rounds × 3 alternatives = <strong>9 canvases</strong> · one progress Judgement</> : <>{chosen.length} prompt{chosen.length === 1 ? '' : 's'} × {passes} sample{passes === 1 ? '' : 's'}{workflow.stages.length > 1 ? ` × ${workflow.stages.length} stages` : ''} = <strong>{outputs} {workflowId === 'canvas-layout' ? `layout${outputs === 1 ? '' : 's'}` : linked ? `linked set${outputs === 1 ? '' : 's'}` : `canvas${outputs === 1 ? '' : 'es'}`}</strong></>}</p>
            {problems.length > 0 && <ul className="evals-problems">{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>}
            {error && <p role="alert" className="evals-error">{error}</p>}
            <div className="evals-actions"><button type="button" onClick={onClose}>Cancel</button>
              <button type="submit" className="is-primary" disabled={busy || !!problems.length || !model.trim()}>{busy ? 'Starting…' : rerun ? 'Start rerun' : 'Start run'}</button></div>
          </footer>
        </div>
      </div>
    </form>
  </Drawer>;
}
