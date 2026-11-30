import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { AgentChatService } from '../../../application/mapping/agent-chat/agentChatService';
import type { CodexConnection } from '../../../application/mapping/agent-chat/ports';
import type { ProjectGroup } from '../../../domain/core/projects/projectGroup';
import { FileChatStore } from './chatStore';
import { FileChatSourceWorkspaces } from './sourceWorkspace';

it('starts chats in distinct mounted workspaces and rebuilds the saved layout after restart', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'mapping-source-test-'));
  const group: ProjectGroup = { id: 'group-example', name: 'Example', sources: [
    { kind: 'repository', repositoryId: 'ghostty', mountPath: 'repo_src/ghostty' },
    { kind: 'folder', mountPath: 'other_folder', target: root }
  ] };
  const workspaces = new FileChatSourceWorkspaces(async () => group, async () => path.join(root, 'ghostty'));
  const requests: { method: string; params: Record<string, unknown> }[] = [];
  const connection: CodexConnection = { request: async <T>(method: string, params: Record<string, unknown>) => {
    requests.push({ method, params });
    return { thread: { id: crypto.randomUUID() }, turn: { id: 'turn' } } as T;
  }, respond() {}, reject() {}, dispose() {}, subscribe: () => () => {} };
  const store = new FileChatStore(root);
  const start = () => new AgentChatService(connection, store, root, undefined, undefined, undefined, undefined, undefined, workspaces);
  const folders: string[] = [];
  let service = start();
  try {
    await mkdir(path.join(root, 'ghostty'));
    await writeFile(path.join(root, 'ghostty', 'main.zig'), 'source');
    await writeFile(path.join(root, 'notes'), 'reference');
    const chat = await service.create({ projectGroupId: group.id });
    folders.push(chat.cwd);
    expect(requests[0].params.cwd).toBe(chat.cwd);
    expect(requests[0].params.developerInstructions).toContain('repo_src/ghostty/ -> ');
    expect(requests[0].params.developerInstructions).toContain('other_folder/ -> ');
    expect(await readFile(path.join(chat.cwd, 'repo_src/ghostty/main.zig'), 'utf8')).toBe('source');
    expect(await readFile(path.join(chat.cwd, 'other_folder/notes'), 'utf8')).toBe('reference');
    group.sources.pop();
    const next = await service.create({ projectGroupId: group.id });
    folders.push(next.cwd);
    expect(next.cwd).not.toBe(chat.cwd);
    await expect(readFile(path.join(next.cwd, 'other_folder/notes'))).rejects.toMatchObject({ code: 'ENOENT' });
    await rm(chat.cwd, { recursive: true });
    service.dispose();
    service = start();
    await service.send(chat.id, { text: 'Continue', requestId: crypto.randomUUID() });
    expect(requests.find(call => call.method === 'thread/resume')?.params.developerInstructions).toContain('other_folder/');
    expect(await readFile(path.join(chat.cwd, 'other_folder/notes'), 'utf8')).toBe('reference');
    group.sources.push({ kind: 'folder', mountPath: 'repo_src/ghostty/nested', target: root });
    await expect(service.create({ projectGroupId: group.id })).rejects.toThrow('overlap');
    group.sources[1].mountPath = '../outside';
    await expect(service.create({ projectGroupId: group.id })).rejects.toThrow('relative');
  } finally {
    service.dispose();
    await Promise.all([...folders, root].map(dir => rm(dir, { recursive: true, force: true })));
  }
});
