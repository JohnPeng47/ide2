import path from 'node:path';
import ts from 'typescript';
import { normalizePath, type Plugin } from 'vite';

// The public client deliberately shares rendering primitives, not feature or service barrels.
const sharedFiles = new Set([
  'src/features/mapping/changes/treemapLayout.ts', 'src/shared/diagrams/PanelConnector.tsx', 'src/shared/diagrams/diagramText.css',
  'src/app/styles/foundations.css', 'src/app/styles/themes.css', 'domain/core/diagrams/diagramCanvas.ts'
]);

const transports = new Set(['fetch', 'WebSocket', 'WebTransport', 'EventSource', 'XMLHttpRequest', 'sendBeacon', 'serviceWorker']);

function directTransport(file: string, code: string) {
  const ast = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  function find(node: ts.Node): string | undefined {
    if (ts.isIdentifier(node) && transports.has(node.text)) {
      if (node.text !== 'fetch' || file !== 'src/viewer/assets.ts') return node.text;
    }
    return ts.forEachChild(node, find);
  }
  return find(ast);
}

export function staticBoundary(projectRoot: string, inspectedModules?: Set<string>): Plugin {
  return {
    name: 'static-client-boundary',
    moduleParsed(module) {
      const id = module.id.split('?')[0];
      if (!path.isAbsolute(id)) return; // Vite and CommonJS virtual modules.
      const file = normalizePath(path.relative(projectRoot, id));
      inspectedModules?.add(file);
      if (file.startsWith('node_modules/')) {
        if (/(?:^|\/)node_modules\/(?:@earendil-works\/|@modelcontextprotocol\/|@tldraw\/|tldraw\/)/.test(file)) {
          this.error('Static client imported an authoring dependency: ' + file);
        }
        return;
      }
      if (!file.startsWith('src/viewer/') && file !== 'viewer/index.html' && !sharedFiles.has(file)) {
        this.error('Static client imported an unapproved module: ' + file);
      }
      if (module.code && /\.[cm]?[jt]sx?$/.test(file)) {
        const transport = directTransport(file, module.code);
        if (transport) this.error('Static client used ' + transport + ' in ' + file + '. Load publication data through the asset reader.');
      }
    },
    generateBundle(_, outputs) {
      for (const output of Object.values(outputs)) {
        if (output.type !== 'chunk') continue;
        for (const referenced of [...output.imports, ...output.dynamicImports]) {
          if (!Object.hasOwn(outputs, referenced)) this.error('External static client module: ' + referenced);
        }
      }
    }
  };
}
