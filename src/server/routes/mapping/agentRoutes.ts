import { projectChangeDocument } from '../../../../domain/mapping/projections/savedCanvasProjection';
import { queryProjection } from '../../../../domain/mapping/projections/projectionType';
import type { ServerResponse } from 'node:http';
import type { Connect } from 'vite';
import { z } from 'zod';
import type { AgentDiagrammingSessionService } from '../../../../application/mapping/agent/sessionService';
import { agentToolSchemas, type AgentToolName } from '../../../../domain/mapping/agent/contracts';
import { readBody, sendJson, RequestTooLarge } from '../../http/http';
const attachment = z.object({ canvasId: z.string().uuid(), documentId: z.string().min(1) }).strict();
const registration = z.object({ canvasId: z.string().uuid(), stableWorkspaceId: z.string().uuid().optional(), projectId: z.string().optional(), documents: z.array(z.object({ documentId: z.string().min(1), name: z.string(), projectGroupId: z.string().min(1).max(200).optional(), repositoryId: z.string().min(1).max(200).optional(), representationId: z.string().optional() })).max(100) }).strict();
export async function handleAgentRoutes(request: Connect.IncomingMessage, response: ServerResponse, url: URL, service: AgentDiagrammingSessionService, chat?: import('../../../../application/mapping/agent-chat/agentChatService').AgentChatService) {
  const path = url.pathname.slice('/api/mapping/agent'.length);
  try {
    // Browser operations have fixed contracts; they never accept arbitrary exec code.
    if (path === '/attachments' && request.method === 'POST') {
      const input = attachment.parse(await readBody(request));
      const result = await service.call('exec', { requestId: crypto.randomUUID(),
        code: `return canvas.attach(${JSON.stringify(input)});` });
      return sendJson(response, 200, result);
    }
    if (path === '/diagram-edits' && request.method === 'POST') {
      return sendJson(response, 200, await service.call('edit-diagram', await readBody(request)));
    }
    const cancelEdit = path.match(/^\/diagram-edits\/([^/]+)\/cancel$/);
    if (cancelEdit && request.method === 'POST') {
      return sendJson(response, 200, await service.call('cancel-diagram-edit', { runId: decodeURIComponent(cancelEdit[1]) }));
    }
    const accept = path.match(/^\/change-sessions\/([^/]+)\/accept$/);
    if (accept && request.method === 'POST') {
      const body = z.object({ expectedVersion: z.number().int().nonnegative(), requestId: z.string().min(1) }).strict().parse(await readBody(request));
      return sendJson(response, 200, await service.call('accept_diagram_change_session', { ...body, changeSessionId: decodeURIComponent(accept[1]) }));
    }
    if (path === '/change-sessions' && request.method === 'GET') return sendJson(response, 200, await service.changes?.list() ?? []);
    const treemaps = path.match(/^\/change-sessions\/([^/]+)\/treemaps$/);
    if (treemaps && request.method === 'GET' && service.changes) {
      const version = url.searchParams.has('version') ? Number(url.searchParams.get('version')) : undefined;
      if (version !== undefined && (!Number.isSafeInteger(version) || version < 0)) throw Error('Invalid session version');
      response.setHeader('cache-control', 'no-store');
      return sendJson(response, 200, await service.changes.readTreemaps(decodeURIComponent(treemaps[1]), version));
    }
    const preview = path.match(/^\/change-sessions\/([^/]+)\/preview$/);
    if (preview && request.method === 'GET' && service.changes) {
      const documentId = url.searchParams.get('documentId'); if (!documentId) throw Error('documentId is required');
      const version = url.searchParams.has('version') ? Number(url.searchParams.get('version')) : undefined;
      if (version !== undefined && (!Number.isSafeInteger(version) || version < 0)) throw Error('Invalid session version');
      response.setHeader('cache-control', 'no-store');
      const type = queryProjection(url);
      const result = await service.changes.preview(decodeURIComponent(preview[1]), documentId, version);
      return sendJson(response, 200, type && result ? { ...result, document: projectChangeDocument(result.document, type) } : result);
    }
    const changeSession = path.match(/^\/change-sessions\/([^/]+)$/);
    if (changeSession && request.method === 'GET' && service.changes) {
      const { receipts, ...session } = await service.changes.get(decodeURIComponent(changeSession[1]));
      const type = queryProjection(url);
      return sendJson(response, 200, type ? { ...session, documents: session.documents.map(doc => projectChangeDocument(doc, type, doc.history?.diagramRevisions)) } : session);
    }
    if (path === '/canvases') {
      if (request.method === 'GET') return sendJson(response, 200, service.bridge.list());
      if (request.method !== 'POST') return sendJson(response, 405, { error: 'method not allowed' });
      service.bridge.register(registration.parse(await readBody(request))); return sendJson(response, 200, { registered: true });
    }
    const canvas = path.match(/^\/canvases\/([^/]+)(?:\/(commands|reply))?$/);
    if (canvas) {
      const id = decodeURIComponent(canvas[1]);
      if (!canvas[2] && request.method === 'DELETE') { service.bridge.unregister(id); return sendJson(response, 200, {}); }
      if (canvas[2] === 'commands' && request.method === 'GET') return sendJson(response, 200, await service.bridge.poll(id));
      if (canvas[2] === 'reply' && request.method === 'POST') {
        const body = z.object({ commandId: z.string(), value: z.unknown().optional(), error: z.string().optional() }).parse(await readBody(request, 64 * 1024 * 1024));
        service.bridge.reply(id, body.commandId, body); return sendJson(response, 200, {});
      }
      return sendJson(response, 405, { error: 'method not allowed' });
    }
    const tool = path.match(/^\/tools\/([^/]+)$/);
    if (tool && request.method === 'POST' && Object.hasOwn(agentToolSchemas, tool[1])) {
      const input = await readBody(request), token = request.headers['x-canvas-chat-binding'];
      const run = () => typeof token === 'string' ? service.callBound(token, tool[1] as AgentToolName, input) : service.call(tool[1] as AgentToolName, input);
      return sendJson(response, 200, await (chat && typeof token === 'string' ? chat.trackBoundCanvasEdits(token, run) : run()));
    }
    return sendJson(response, 404, { error: 'Unknown agent endpoint' });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof RequestTooLarge) {
      const canvas = path.match(/^\/canvases\/([^/]+)\/reply$/);
      const commandId = request.headers['x-canvas-command-id'];
      if (canvas && typeof commandId === 'string') service.bridge.reply(decodeURIComponent(canvas[1]), commandId, { error: `CANVAS_REPLY_REJECTED: ${message}; retry the identical requestId if this was a mutation` });
      return sendJson(response, 413, { error: message });
    }
    return sendJson(response, message.includes('VERSION_CONFLICT') || message.includes('REQUEST_ID_CONFLICT') || message.includes('CONTENT_HASH_CONFLICT') ? 409 : message.includes('UNAVAILABLE') ? 503 : 400, { error: message });
  }
}
