import { lstat, mkdir, mkdtemp, readlink, realpath, rm, stat, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mergeSourceTrees, mountPath, projectGroupSchema, type AgentSourceDefinition, type AgentSourceProvider, type AgentSourceWorkspace, type ProjectGroup } from '../../../domain/core/projects/projectGroup';
import type { ChatSourceWorkspaces } from '../../../application/mapping/agent-chat/ports';

function provider(source: AgentSourceDefinition, checkout: (id: string) => Promise<string>): AgentSourceProvider {
  return {
    async tree() {
      const folder = source.kind === 'repository' ? await checkout(source.repositoryId) : source.target;
      const target = await realpath(folder);
      if (!(await stat(target)).isDirectory()) throw Error('Expected a source directory at ' + target);
      return [{ kind: 'symlink', path: source.mountPath, target }];
    }
  };
}

export class FileChatSourceWorkspaces implements ChatSourceWorkspaces {
  constructor(private readonly groupFor: (groupId: string) => Promise<ProjectGroup>,
    private readonly checkout: (repoId: string) => Promise<string>) {}

  async create(groupId: string) {
    const group = projectGroupSchema.parse(await this.groupFor(groupId));
    const providers = group.sources.map(source => provider(source, this.checkout));
    const workspace = { groupId, entries: mergeSourceTrees(await Promise.all(providers.map(source => source.tree()))) };
    const cwd = await mkdtemp(path.join(tmpdir(), 'mapping-chat-'));
    try {
      await this.restore(cwd, workspace);
      return { cwd, workspace };
    } catch (error) {
      await this.discard(cwd);
      throw error;
    }
  }

  async discard(cwd: string) {
    this.checkLocation(cwd);
    await rm(cwd, { recursive: true, force: true });
  }

  private checkLocation(cwd: string) {
    if (path.dirname(cwd) !== tmpdir() || !/^mapping-chat-[A-Za-z0-9]{6}$/.test(path.basename(cwd)))
      throw Error('Invalid AgentChat workspace directory');
  }

  async restore(cwd: string, workspace: AgentSourceWorkspace) {
    this.checkLocation(cwd);
    const directory = async (folder: string) => {
      try { await mkdir(folder, { mode: 0o700 }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
      const info = await lstat(folder);
      if (!info.isDirectory() || (process.getuid && info.uid !== process.getuid()))
        throw Error('Unexpected workspace directory at ' + folder);
    };
    await directory(cwd);
    for (const entry of workspace.entries) {
      const location = path.join(cwd, mountPath.parse(entry.path));
      if (entry.kind === 'directory') await directory(location);
      else {
        try { await symlink(entry.target, location, 'dir'); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
          if (await readlink(location) !== entry.target) throw Error('Workspace mount changed at ' + location);
        }
      }
    }
  }
}
