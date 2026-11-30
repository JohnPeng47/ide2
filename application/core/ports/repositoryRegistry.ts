import type { Repository, RepositoryBranch, RepositoryContext } from '../../../domain/core/repositories/repository';
export interface RepositoryRegistry {
  list(): Promise<Repository[]>;
  listBranches?(repositoryId: string): Promise<RepositoryBranch[]>;
  register(input: { path: string; name?: string }): Promise<Repository>;
  captureHunks?(context: RepositoryContext): Promise<import('../../../domain/core/diffs/gitDiffHunk').GitDiffHunk[]>;
  resolveContext(input: { repositoryId?: string; commits?: string[]; head?: string; comparisonBase?: string | null }): Promise<RepositoryContext>;
}
