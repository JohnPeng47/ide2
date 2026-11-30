import { z } from 'zod';
import type { Repository } from '../repositories/repository';

export const mountPath = z.string().min(1).max(512).refine(path =>
  !/[\\\x00-\x1f]/.test(path) && path.split('/').every(part => !!part && part !== '.' && part !== '..'),
'Expected a relative workspace path');

const source = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('repository'), repositoryId: z.string().min(1), mountPath }),
  z.object({ kind: z.literal('folder'), target: z.string().startsWith('/').refine(path => !path.includes('\0')), mountPath })
]);
export const projectGroupSchema = z.object({
  id: z.string().regex(/^group-[a-zA-Z0-9-]+$/), name: z.string().trim().min(1).max(120),
  sources: z.array(source).max(128)
}).refine(group => group.sources.every((entry, index) => !group.sources.some((other, j) =>
  j !== index && (entry.mountPath === other.mountPath || entry.mountPath.startsWith(other.mountPath + '/')))),
'Source mount paths overlap');
export type ProjectGroup = z.infer<typeof projectGroupSchema>;
export type AgentSourceDefinition = ProjectGroup['sources'][number];

export function repositoryGroupId(repositoryId?: string) {
  return repositoryId ? 'group-' + repositoryId : undefined;
}

export function singleGroupRepository(group: ProjectGroup | undefined) {
  const ids = new Set(group?.sources.flatMap(source => source.kind === 'repository' ? [source.repositoryId] : []));
  return ids.size === 1 ? [...ids][0] : undefined;
}

export function defaultProjectGroup(repo: Repository): ProjectGroup {
  const checkoutName = repo.checkoutRoots[0]?.split('/').filter(Boolean).at(-1) || repo.id;
  return { id: repositoryGroupId(repo.id)!, name: repo.name,
    sources: [{ kind: 'repository', repositoryId: repo.id, mountPath: 'repo_src/' + checkoutName }] };
}

export type AgentSourceEntry = { kind: 'directory'; path: string } | { kind: 'symlink'; path: string; target: string };
export interface AgentSourceProvider {
  tree(): Promise<AgentSourceEntry[]>;
}
export interface AgentSourceWorkspace {
  groupId: string;
  entries: AgentSourceEntry[];
}

/** Parents precede their children so the same manifest can be rendered or materialized. */
export function mergeSourceTrees(trees: readonly AgentSourceEntry[][]): AgentSourceEntry[] {
  const entries = new Map<string, AgentSourceEntry>();
  function add(entry: AgentSourceEntry) {
    const previous = entries.get(entry.path);
    if (!previous) entries.set(entry.path, entry);
    else if (previous.kind !== 'directory' || entry.kind !== 'directory') throw Error('Conflicting source mount: ' + entry.path);
  }
  for (const tree of trees) for (const entry of tree) {
    const parts = mountPath.parse(entry.path).split('/');
    for (let i = 1; i < parts.length; i++) add({ kind: 'directory', path: parts.slice(0, i).join('/') });
    add(entry);
  }
  return [...entries.values()];
}
