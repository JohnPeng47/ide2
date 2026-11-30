import { useState } from 'react';

export function CopyId({ id, label, hover = false }: { id: string; label: string; hover?: boolean }) {
  const [status, setStatus] = useState('');
  return <>
    <button type="button" className={`experiment-copy-id experiment-output-copy-id${hover ? ' experiment-hover-action' : ''}`} aria-label={label} title={`${label}: ${id}`} onBlur={() => setStatus('')}
      onClick={async () => {
        try { await navigator.clipboard.writeText(id); setStatus('Copied'); }
        catch { setStatus('Copy failed'); }
      }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>
    </button><span className="evals-muted" role="status">{status}</span>
  </>;
}
