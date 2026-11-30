import { useMemo, useState } from 'react';
import { latestVersion, type EvalPrompt, type EvalPromptDraft } from '../../../../domain/mapping/evals/evalPrompt';
import { evalWorkflows } from '../../../../domain/mapping/evals/evalWorkflows';
import { lineDiff } from '../../../../domain/mapping/evals/lineDiff';
import { authoredStages } from '../../../../domain/mapping/evals/promptTemplateIncludes';
import { CodexMarkdown } from '../agent-chat/markdown/CodexMarkdown';
import { ExperimentOutputPanel } from './ExperimentOutputPanel';
import { reviewPromptDraft } from './evalsApi';
import { errorMessage } from './evalsFormat';

function reviewMarkdown(prompt: EvalPrompt, draft: EvalPromptDraft) {
  const before = prompt.versions.find(version => version.version === draft.baseVersion)!;
  const after = draft.proposed;
  const sections: string[] = [];
  const compare = (heading: string, left = '', right = '') => {
    if (left === right) return;
    const diff = lineDiff(left, right).map(({ kind, text }) => (kind === 'added' ? '+' : kind === 'removed' ? '-' : ' ') + text).join('\n');
    // Prompt text can itself contain Markdown fences.
    const longest = Array.from(diff.matchAll(/`+/g)).reduce((n, match) => Math.max(n, match[0].length), 0);
    const fence = '`'.repeat(Math.max(3, longest + 1));
    sections.push(`## ${heading}\n\n${fence}diff\n${diff}\n${fence}`);
  };
  const authoredBefore = authoredStages(before), authoredAfter = authoredStages(after);
  for (const stage of evalWorkflows[prompt.workflow].stages) {
    compare(stage.label, authoredBefore[stage.id], authoredAfter[stage.id]);
    if (before.templateSources?.[stage.id] || after.templateSources?.[stage.id])
      compare(`${stage.label} · expanded prompt`, before.stages[stage.id], after.stages[stage.id]);
  }
  compare('Name', draft.baseName, draft.name);
  compare('Description', draft.baseDescription, draft.description);
  compare('Version note', '', after.note);
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  compare('Variants', json(before.variants), json(after.variants));
  compare('Template structure', json(before.templateBase), json(after.templateBase));
  if (after.parents?.some(parent => parent.relation !== 'revision' || parent.version !== before.version || parent.promptId !== prompt.id))
    compare('Proposed parents', '', json(after.parents));
  if (after.derivation && (after.derivation.kind !== 'revision' || after.derivation.dimension || after.derivation.parent.version !== before.version || after.derivation.parent.promptId !== prompt.id))
    compare('Derivation', '', json(after.derivation));
  if (after.attestations?.length) compare('Attestations', '', json(after.attestations));
  return sections.join('\n\n') || 'The proposed prompt text matches the accepted version.';
}

export function PromptDraftReview({ prompt, draft, onSaved }: {
  prompt: EvalPrompt; draft: EvalPromptDraft; onSaved: (prompt: EvalPrompt) => void;
}) {
  const markdown = useMemo(() => reviewMarkdown(prompt, draft), [prompt, draft]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const stale = latestVersion(prompt).version !== draft.baseVersion || prompt.name !== draft.baseName || prompt.description !== draft.baseDescription;
  const review = async (action: 'accept' | 'discard') => {
    setBusy(true); setError('');
    try { onSaved(await reviewPromptDraft(prompt.id, draft.id, action)); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  };
  return <>
    <header className="evals-view-header">
      <h2>{prompt.name} · Draft v{draft.proposed.version}</h2>
      <div className="evals-actions">
        <a href={`?prompt=${encodeURIComponent(prompt.id)}`}>Open accepted prompt</a>
        <button type="button" disabled={busy} onClick={() => void review('discard')}>Discard draft</button>
        <button type="button" className="is-primary" disabled={busy || stale} onClick={() => void review('accept')}>Accept draft</button>
      </div>
    </header>
    {stale && <p role="status">The accepted prompt has changed since this draft was saved. Start a fresh draft to propose changes to the current prompt.</p>}
    {error && <p role="alert">{error}</p>}
    <ExperimentOutputPanel title={`Changes from v${draft.baseVersion} to draft v${draft.proposed.version}`} markdownId={draft.id}>
      <CodexMarkdown text={markdown} />
    </ExperimentOutputPanel>
  </>;
}
