import { parseAsciiTree } from './asciiTree';
import type { DiagramContent, DiagramContentNode } from './diagramContent';
import { diagramContentNodes } from './diagramContentNodes';

const cache = new WeakMap<DiagramContent, ReadonlyMap<string, DiagramContentNode>>();

/** Stored graph revisions can contain an ordinary ASCII tree. Use the existing
 * graph anchors for identity and the tree parser for branch columns and row spans. */
export function diagramFolds(content: DiagramContent): ReadonlyMap<string, DiagramContentNode> {
  const previous = cache.get(content);
  if (previous) return previous;
  const folds = new Map<string, DiagramContentNode>();
  if (content.structure.kind === 'tree') {
    for (const node of Object.values(content.structure.nodes)) if (node.foldRanges.length) folds.set(node.id, node);
  } else {
    const lines = content.ascii.split('\n');
    // Hiding entire rows is safe for a single tree, but would erase neighboring graph columns.
    if (lines.length > 1 && lines.slice(1).every(line => /^[ |]*(?:(?:[+|`]-{2}) +.*)?$/.test(line))) {
      const nodes = diagramContentNodes(content);
      const byLine = new Map(nodes.map(node => [node.line, node]));
      if (byLine.size === nodes.length) {
        const tree = parseAsciiTree(content.ascii);
        for (const branch of tree) {
          const node = byLine.get(branch.line);
          if (!node?.childIds.length || !branch.descendantLines.length || node.startColumn !== branch.textColumn) continue;
          const endLine = tree.find(next => next.line > branch.line && next.branchColumn <= branch.branchColumn)?.line;
          folds.set(node.id, { ...node, branchColumn: branch.branchColumn,
            foldRanges: [{ startLine: branch.line + 1, endLine: endLine === undefined ? lines.length : endLine - 1 }] });
        }
      }
    }
  }
  cache.set(content, folds);
  return folds;
}
