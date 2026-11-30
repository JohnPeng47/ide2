import type { Paragraph, Root } from 'mdast';
import { visit } from 'unist-util-visit';

export interface ReportDiagramRef { src: string; diagramId: string; lines?: string }

function diagramRef(tag: string): ReportDiagramRef | undefined {
  const match = /^<diagram\s+([^<>]*?)\s*\/>$/.exec(tag);
  if (!match) return;
  const attributes = new Map<string, string>();
  let rest = match[1];
  while (rest) {
    const attribute = /^(src|diagram-id|lines)\s*=\s*(?:"([^"]+)"|'([^']+)')(?:\s+|$)/.exec(rest);
    if (!attribute || attributes.has(attribute[1])) return;
    attributes.set(attribute[1], (attribute[2] ?? attribute[3]).replaceAll('&amp;', '&'));
    rest = rest.slice(attribute[0].length);
  }
  const src = attributes.get('src'), diagramId = attributes.get('diagram-id');
  if (src && diagramId) return { src, diagramId, lines: attributes.get('lines') };
}

// Transform only standalone Markdown HTML blocks. Examples inside code remain literal.
export function remarkReportDiagrams() {
  return (tree: Root) => {
    visit(tree, 'html', (node, index, parent) => {
      if (index === undefined || !parent || parent.type === 'paragraph' || !/^<diagram(?:\s|>|-compare\b)/.test(node.value.trimStart())) return;
      const blocks: Paragraph[] = [];
      let rest = node.value.trim();
      while (rest) {
        const pair = /^<diagram-compare>\s*(<diagram\s+[^<>]*?\/>)\s*(<diagram\s+[^<>]*?\/>)\s*<\/diagram-compare>/.exec(rest);
        const block = pair ?? /^(<diagram\s+[^<>]*?\/>)/.exec(rest);
        const refs = block?.slice(1).map(diagramRef);
        if (!block || !refs?.every(ref => ref !== undefined)) {
          blocks.push({ type: 'paragraph', children: [{ type: 'text', value: 'Invalid diagram tag. Use a diagram with src and diagram-id, or a diagram-compare containing two diagrams.' }] });
          break;
        }
        blocks.push({ type: 'paragraph', children: [], data: { hName: 'figure', hProperties: { dataReportDiagrams: JSON.stringify(refs) } } });
        rest = rest.slice(block[0].length).trimStart();
      }
      parent.children.splice(index, 1, ...blocks);
      return index + blocks.length;
    });
  };
}
