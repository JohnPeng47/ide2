import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from '../../../http/http';

export async function sendEvalList(request: IncomingMessage, response: ServerResponse, collection: string,
  version: (() => Promise<string>) | undefined, load: () => Promise<unknown>) {
  if (!version) return sendJson(response, 200, await load());
  const before = await version();
  const tag = `"${collection}-${before}"`;
  const validator = `W/${tag}`;
  response.setHeader('Cache-Control', 'private, no-cache');
  const matches = request.headers['if-none-match']?.split(',').some(value => value.trim().replace(/^W\//, '') === tag);
  if (matches) {
    response.setHeader('ETag', validator);
    response.writeHead(304);
    response.end();
    return;
  }
  const payload = await load();
  // Reconciliation or a concurrent writer can change the inputs during assembly.
  // Only attach a reusable validator to a stable read.
  if (before === await version()) response.setHeader('ETag', validator);
  if (request.headers['if-none-match']?.trim() === '*') {
    response.writeHead(304);
    response.end();
    return;
  }
  sendJson(response, 200, payload);
}
