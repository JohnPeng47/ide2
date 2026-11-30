// Export verified source intervals for an existing generated canvas and its mapped copy.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { mappingContentNodeId } from '../../domain/core/presentation/diagramText';
import { sourceLines } from '../../domain/mapping/treemap/canvasTreemap';
import type { ResolvedCanvasDocument } from '../../domain/core/diagrams/canvasHistory';
const [originalUrl, mappedUrl, out] = process.argv.slice(2);
async function document(url: string): Promise<ResolvedCanvasDocument> {
  const r = await fetch(url);
  assert.ok(r.ok);
  const data = await r.json();
  assert.equal(data.canvases.length, 1);
  return data.canvases[0].proposed.document;
}
const [original, mapped] = await Promise.all([document(originalUrl), document(mappedUrl)]);
const diagrams = [],
  files = new Map<string, { path: string; lineCount: number; hash: string }>(),
  texts = new Map<string, string[]>();
let binding;
for (const [contentId, diagram] of Object.entries(mapped.scene.contents)) {
  const ctx = diagram.sourceContext;
  if (!ctx.mappings.length) continue;
  const base = original.scene.contents[contentId];
  assert.deepEqual(base.content, diagram.content);
  assert.ok(ctx.binding && ctx.binding.corpus.kind === 'git-worktree' && ctx.binding.corpus.revision);
  if (binding) assert.deepEqual(ctx.binding, binding);
  binding = ctx.binding;
  const ranges = [];
  for (const m of ctx.mappings) {
    const r = ctx.evidence[m.entityId].sourceRanges[m.sourceRangeIndex],
      node = mappingContentNodeId(base.content, m);
    assert.ok(node);
    if (!texts.has(r.path)) {
      const bytes = execFileSync('git', ['show', binding.corpus.revision + ':' + r.path], {
        cwd: binding.corpus.root,
        maxBuffer: 32 * 1024 * 1024,
      });
      const lines = sourceLines(bytes.toString());
      texts.set(r.path, lines);
      files.set(r.path, {
        path: r.path,
        lineCount: lines.length,
        hash: createHash('sha256').update(bytes).digest('hex'),
      });
    }
    assert.deepEqual(texts.get(r.path)!.slice(r.startLine - 1, r.endLine), r.originalLines);
    ranges.push([node, r.path, r.startLine, r.endLine]);
  }
  diagrams.push({
    diagramId: base.diagramId,
    revisionId: base.revisionId,
    contentHash: base.content.asciiSha256,
    ranges,
  });
}
writeFileSync(
  out,
  JSON.stringify({ schemaVersion: 1, originalUrl, mappedUrl, binding, files: [...files.values()], diagrams }),
);
console.log(
  diagrams.map((d) => [d.diagramId, d.ranges.length]),
  files.size,
);
