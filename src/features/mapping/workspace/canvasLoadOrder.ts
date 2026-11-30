import { repositoryGroupId } from '../../../../domain/core/projects/projectGroup';
import type { CanvasType } from '../../../../domain/core/diagrams/canvasType';

export interface CanvasListing { id: string; projectGroupId?: string; repositoryId?: string; canvasProjectId?: string; type?: CanvasType; hidden?: boolean }

function group(canvas: CanvasListing) {
  if (canvas.canvasProjectId) return 'project/' + canvas.canvasProjectId;
  if (canvas.type === 'projection' || canvas.type === 'generated') return canvas.type;
  return 'group/' + (canvas.projectGroupId ?? repositoryGroupId(canvas.repositoryId) ?? '');
}

function recent(projectId: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('mapping.recent.' + projectId) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch { return []; }
}

export function rememberCanvas(projectId: string, id: string) {
  try { localStorage.setItem('mapping.recent.' + projectId, JSON.stringify([id, ...recent(projectId).filter(other => other !== id)].slice(0, 200))); }
  catch { /* Storage can be unavailable in a private browser. */ }
}

export function canvasLoadOrder(items: CanvasListing[], requested: string | undefined, restored: string | undefined, projectId: string) {
  const history = recent(projectId);
  const rank = new Map(history.map((id, i) => [id, i]));
  const visible = items.filter(item => !item.hidden);
  const first = [requested, restored, ...history].map(id => visible.find(item => item.id === id)).find(Boolean) ?? visible[0];
  return [...items].sort((a, b) => Number(b === first) - Number(a === first)
    || Number(!!a.hidden) - Number(!!b.hidden)
    || (first ? Number(group(b) === group(first)) - Number(group(a) === group(first)) : 0)
    || (rank.get(a.id) ?? history.length) - (rank.get(b.id) ?? history.length)).map(item => item.id);
}
