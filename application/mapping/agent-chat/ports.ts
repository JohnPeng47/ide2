import type { AgentSourceWorkspace } from '../../../domain/core/projects/projectGroup';
import type { ChatSession } from '../../../domain/mapping/agent-chat/agentChat';
import type { ProjectedLiveContext } from '../../../domain/mapping/agent/liveCanvasStatus';
import type { ProjectionType } from '../../../domain/mapping/projections/projectionType';

export interface ChatCanvasReader {
  projectedContextForCanvas(workspaceInstanceId: string, documentId: string, type: ProjectionType): Promise<ProjectedLiveContext & {
    workspaceInstanceId: string; documentId: string; canvasEpoch: string;
  }>;
}

export interface CodexMessage { method: string; params: Record<string, unknown>; id?: string | number }
export interface CodexConnection {
  request<T>(method: string, params: Record<string, unknown>): Promise<T>;
  respond(id: string | number, result: unknown): void;
  reject(id: string | number, message: string): void;
  subscribe(listener: (message: CodexMessage) => void, onExit: (error: string) => void): () => void;
  dispose(): void;
}
export interface ChatStore { list(): Promise<ChatSession[]>; save(session: ChatSession): Promise<void> }
export type ChatToolSession = Pick<ChatSession, 'id' | 'settings' | 'canvasContext'> & { toolCallId?: string };
export interface ChatTools {
  definitions: { type: 'function'; name: string; description: string; inputSchema: Record<string, unknown> }[];
  call(name: string, input: unknown, session: ChatToolSession): Promise<unknown>;
}

export interface ChatMcpBinding {
  chatId(token: string): string | undefined;
  setOrigin(origin: string): void;
  config(chatId: string, refreshTools?: boolean): Record<string, unknown>;
  bind(chatId: string, target: import('../../../domain/mapping/agent-chat/agentChat').ChatCanvasTarget | undefined, readOnly: boolean): void;
  clear(chatId: string): void;
}

export interface ChatSourceWorkspaces {
  create(groupId: string): Promise<{ cwd: string; workspace: AgentSourceWorkspace }>;
  restore(cwd: string, workspace: AgentSourceWorkspace): Promise<void>;
  discard(cwd: string): Promise<void>;
}
