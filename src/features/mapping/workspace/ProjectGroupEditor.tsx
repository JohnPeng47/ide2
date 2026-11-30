import { useState } from 'react';
import { defaultProjectGroup, projectGroupSchema, type AgentSourceDefinition, type ProjectGroup } from '../../../../domain/core/projects/projectGroup';
import type { Repository } from '../../../../domain/core/repositories/repository';

export function ProjectGroupEditor({ groups, initialGroupId, repositories, save, close }: {
  groups: ProjectGroup[]; initialGroupId?: string; repositories: Repository[];
  save: (group: ProjectGroup, expected: ProjectGroup | null) => Promise<void>; close: () => void;
}) {
  const blank = (): ProjectGroup => ({ id: 'group-' + crypto.randomUUID(), name: '', sources: [] });
  const [original, setOriginal] = useState<ProjectGroup | null>(() => groups.find(group => group.id === initialGroupId) ?? groups[0] ?? null);
  const [draft, setDraft] = useState<ProjectGroup>(() => original ?? blank());
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  function change(index: number, source: AgentSourceDefinition) {
    setDraft({ ...draft, sources: draft.sources.map((old, i) => i === index ? source : old) });
  }
  return <form className="project-group-editor" aria-label="Project group settings" onSubmit={async event => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const parsed = projectGroupSchema.safeParse(draft);
      if (!parsed.success) throw Error(parsed.error.issues[0].message);
      await save(parsed.data, original); close();
    } catch (e) { setError(String(e)); } finally { setBusy(false); }
  }}><fieldset disabled={busy}>
    <legend>Project group settings</legend>
    <label>Group<select value={original?.id ?? ''} onChange={event => {
      const selected = groups.find(group => group.id === event.target.value) ?? null;
      setOriginal(selected); setDraft(selected ?? blank()); setError('');
    }}><option value="">New group</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
    <label>Group name<input required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
    {draft.sources.map((source, i) => <fieldset key={i}><legend>{source.kind === 'repository' ? 'Repository' : 'Folder'}</legend>
      {source.kind === 'folder' ? <label>Server folder<input required placeholder="/path/to/folder" value={source.target} onChange={event => change(i, { ...source, target: event.target.value })} /></label>
        : <label>Checkout<select value={source.repositoryId} onChange={event => {
          const repo = repositories.find(r => r.id === event.target.value)!;
          change(i, defaultProjectGroup(repo).sources[0]);
        }}>{repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.name}</option>)}</select></label>}
      <label>Path in chat<input required value={source.mountPath} onChange={event => change(i, { ...source, mountPath: event.target.value })} /></label>
      <button type="button" onClick={() => setDraft({ ...draft, sources: draft.sources.filter((_, j) => j !== i) })}>Remove source</button>
    </fieldset>)}
    <button type="button" onClick={() => setDraft({ ...draft, sources: [...draft.sources, { kind: 'folder', target: '', mountPath: '' }] })}>Add folder</button>
    {repositories.length > 0 && <button type="button" onClick={() => setDraft({ ...draft, sources: [...draft.sources, defaultProjectGroup(repositories[0]).sources[0]] })}>Add repository</button>}
    {error && <p role="alert">{error}</p>}
    <button type="submit">Save group</button><button type="button" onClick={close}>Cancel</button>
  </fieldset></form>;
}
