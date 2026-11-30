import { useEffect, useState, type ReactNode } from 'react';

export function RepositoryTreeGroup({ id, name, reveal, children, projectGroup }: { projectGroup?: boolean; id: string; name: string; reveal: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  useEffect(() => { if (reveal) setOpen(true); }, [reveal]);
  return <li data-project-group={projectGroup ? id : undefined} data-repository-group={projectGroup ? undefined : id}><details open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="repository-heading">{name}</summary><ul>{children}</ul>
  </details></li>;
}
