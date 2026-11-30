import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chapters } from './experimentNarrative';

const MarkdownIt = createRequire(import.meta.url)('markdown-it');
const md = new MarkdownIt({ html: false, linkify: false });
const css = `
:root{color-scheme:dark;font:16px/1.65 system-ui,sans-serif;background:#101419;color:#e1e7eb}
*{box-sizing:border-box}body{margin:0}main,nav{max-width:62rem;margin:auto;padding:1rem clamp(1rem,4vw,3rem)}
nav{border-bottom:1px solid #35414a}main{padding-bottom:4rem}h1{font-size:clamp(1.8rem,4vw,3rem);line-height:1.15;margin:1rem 0 1.5rem}
h2{font-size:1.3rem;line-height:1.4;margin:2rem 0 .5rem}p{max-width:80ch}a{color:#97dce4}a:focus-visible{outline:2px solid currentColor}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:.4rem;border-bottom:1px solid #35414a}
pre{background:#171e24;border:1px solid #35414a;padding:1rem;overflow:auto;font:14px/1.45 ui-monospace,monospace}
p,td,h1,h2{overflow-wrap:anywhere}pre:focus-visible{outline:2px solid #97dce4}
`;

// Follow only local links from the curated index. Raw experiment stores and authoring
// modules are never inputs to the web renderer. Each page works with JavaScript disabled.
export async function buildExperimentPages(stage: string) {
  const input = path.resolve('docs/experiments');
  const pending = new Set(['README.md']);
  const pages: string[] = [];
  const ids = new Set(chapters.map(c => c.id));
  const filename = (source: string) => source === 'README.md' ? 'index.html' : source.replace(/\.md$/, '.html');
  for (const source of pending) {
    const relative = 'experiments/' + filename(source);
    const markdown = await readFile(path.join(input, source), 'utf8');
    const body = md.render(markdown).replace(/href="([^"]+)"/g, (original: string, href: string) => {
      if (href.startsWith('https://github.com/JohnPeng47/ide2/blob/')) return original;
      const dest = path.posix.join(path.posix.dirname(source), href);
      if (dest !== 'README.md' && (!/^(E\d+)(\/[\w-]+)?\.md$/.test(dest) || !ids.has(dest.split(/[/.]/)[0]))) {
        throw Error('Invalid experiment link in ' + source + ': ' + href);
      }
      pending.add(dest);
      return 'href="' + path.posix.relative(path.posix.dirname(source), filename(dest)) + '"';
    });
    const heading = md.utils.escapeHtml(markdown.split('\n',1)[0].replace(/^# /,''));
    const home = path.posix.relative(path.posix.dirname(relative), '.') + '/';
    const doc = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + heading + ' · Experiments</title><style>' + css + '</style></head><body>' +
      '<nav aria-label="Workspace"><a href="' + home + '">Canvas</a></nav><main>' + body + '</main></body></html>';
    await mkdir(path.dirname(path.join(stage,relative)), {recursive:true});
    await writeFile(path.join(stage,relative), doc);
    pages.push(relative);
  }
  for (const id of ids) if (!pending.has(id + '.md')) throw Error('Missing experiment ' + id);
  return pages;
}

export async function publishExperimentPages(stage: string, out: string, pages: string[]) {
  for (const name of pages.slice().reverse()) {
    await mkdir(path.dirname(path.join(out, name)), {recursive:true});
    await rename(path.join(stage, name), path.join(out, name));
  }
}
