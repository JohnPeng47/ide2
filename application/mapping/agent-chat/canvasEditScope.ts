import { AsyncLocalStorage } from 'node:async_hooks';
import type { ChatCanvasEdit, ChatCanvasTarget } from '../../../domain/mapping/agent-chat/agentChat';

export interface ChatEditResult { edit: ChatCanvasEdit | null; error?: string }

/** Shared by native tools and the chat's bound MCP calls until turn/completed. */
export interface ChatEditTransaction {
  id: string;
  target: ChatCanvasTarget;
  closed?: boolean;
  finish?: (commit: boolean) => Promise<ChatEditResult | null>;
}
export const canvasEditScope = new AsyncLocalStorage<ChatEditTransaction>();
