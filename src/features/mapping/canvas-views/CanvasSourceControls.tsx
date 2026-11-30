import { useEffect, useState } from 'react';
import type { CanvasViewCommand, CanvasViewState } from '../../../../domain/core/diagrams/canvasView';
import { gitCommitSchema, type Repository, type RepositoryBranch } from '../../../../domain/core/repositories/repository';
import { repositoryBranches } from '../workspace/mappingProjectApi';

interface Props {
  state: CanvasViewState;
  repositories: Repository[];
  preferredRepositoryId?: string;
  onCommand: (command: CanvasViewCommand) => void;
}

export function CanvasSourceControls({ state, repositories, preferredRepositoryId, onCommand }: Props) {
  const { activeViewId, source, baseTracking } = state;
  const [open, setOpen] = useState(false);
  const [selectedRepositoryId, setRepositoryId] = useState(baseTracking?.repositoryId ?? source?.repositoryId ?? preferredRepositoryId);
  const repositoryId = repositories.find(repo => repo.id === selectedRepositoryId)?.id ?? repositories[0]?.id;
  const [fixed, setFixed] = useState(!!source && !baseTracking);
  const [commit, setCommit] = useState(source?.commit ?? '');
  const [branches, setBranches] = useState<RepositoryBranch[]>();
  const [ref, setRef] = useState('');
  const [error, setError] = useState('');
  const active = activeViewId ? state.saved[activeViewId] : undefined;
  useEffect(() => {
    if (!open || fixed || activeViewId || !repositoryId) return;
    let stale = false;
    setBranches(undefined); setError('');
    repositoryBranches(repositoryId).then(list => {
      if (stale) return;
      setBranches(list);
      setRef(list.find(branch => branch.ref === baseTracking?.ref && baseTracking.repositoryId === repositoryId)?.ref
        ?? list.find(branch => branch.current)?.ref ?? list[0]?.ref ?? '');
    }).catch(error => { if (!stale) setError(String(error)); });
    return () => { stale = true; };
  }, [open, fixed, activeViewId, repositoryId, baseTracking?.repositoryId, baseTracking?.ref]);
  const name = (id: string) => repositories.find(repo => repo.id === id)?.name ?? id;
  const branch = branches?.find(item => item.ref === ref);
  const recorded = !!source && source.repositoryId === repositoryId && source.commit === branch?.commit && baseTracking?.ref === ref && baseTracking.repositoryId === repositoryId;
  return <details className="canvas-source-controls" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Code source · {active ? (active.tracking === 'follow-base' ? 'Follow Base' : 'Pinned') : baseTracking ? baseTracking.ref.slice(11) : source ? 'Pinned' : 'Unbound'}</summary>
    {open && <fieldset disabled={!!state.recording}>
      <p>Recorded commit {source ? <code title={source.commit}>{name(source.repositoryId)} @ {source.commit.slice(0, 12)}</code> : 'unknown'}</p>
      {active ? <>
        <label>Tracking preference
          <select value={active.tracking ?? 'pinned'} onChange={event => onCommand({ operation: 'set-tracking', viewId: active.id,
            tracking: event.target.value === 'follow-base' ? 'follow-base' : 'pinned' })}>
            <option value="pinned">Pinned</option><option value="follow-base" disabled={!baseTracking}>Follow Base</option>
          </select>
        </label>
        <p>{baseTracking ? `Base tracks ${name(baseTracking.repositoryId)} / ${baseTracking.ref.slice(11)}.` : active.tracking === 'follow-base' ? 'Waiting for Base to track a branch.' : 'Bind Base to a branch to enable tracking.'}</p>
      </> : <>
        {baseTracking && <p>Tracking {name(baseTracking.repositoryId)} / {baseTracking.ref.slice(11)}</p>}
        {repositoryId ? <>
          <label>Repository<select value={repositoryId} onChange={event => { setBranches(undefined); setRepositoryId(event.target.value); }}>
            {repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.name}</option>)}
          </select></label>
          <label>Bind to<select value={fixed ? 'commit' : 'branch'} onChange={event => setFixed(event.target.value === 'commit')}>
            <option value="branch">Branch tip</option><option value="commit">Specific commit</option>
          </select></label>
          {fixed ? <>
            <label>Commit SHA<input value={commit} spellCheck={false} placeholder="Full commit SHA" onChange={event => setCommit(event.target.value.trim().toLowerCase())} /></label>
            <button type="button" disabled={!gitCommitSchema.safeParse(commit).success || (!baseTracking && source?.commit === commit && source.repositoryId === repositoryId)}
              onClick={() => onCommand({ operation: 'bind-source', source: { repositoryId, commit } })}>Pin Base to commit</button>
          </> : error ? <p role="alert">{error}</p> : !branches ? <p>Loading branches…</p> : !branches.length ? <p>No local branches with commits.</p> : <>
            <label>Branch<select value={ref} onChange={event => setRef(event.target.value)}>
              {branches.map(item => <option key={item.ref} value={item.ref}>{item.ref.slice(11)}</option>)}
            </select></label>
            {branch && <button type="button" disabled={recorded} title={branch.commit}
              onClick={() => onCommand({ operation: 'bind-source', ref, source: { repositoryId, commit: branch.commit } })}>
              Bind Base to {branch.commit.slice(0, 12)}
            </button>}
          </>}
        </> : <p>No registered repositories.</p>}
        {baseTracking && <button type="button" onClick={() => onCommand({ operation: 'unbind-source' })}>Stop tracking branch</button>}
      </>}
    </fieldset>}
  </details>;
}
