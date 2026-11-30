import { loadCanvas, loadCatalog } from './assets';
import './library.css';

const main = document.querySelector<HTMLElement>('#viewer')!;
function element<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function libraryLink() {
  const link = element('a', 'Canvas library');
  link.href = location.pathname;
  return link;
}
async function open() {
  const catalog = await loadCatalog(document.querySelector<HTMLMetaElement>('[name=canvas-catalog]')!.content);
  const query = new URLSearchParams(location.search), slug = query.get('canvas');
  if (slug === null) {
    main.className = 'library';
    main.replaceChildren(element('h1', 'Canvas library'));
    for (const group of new Set(catalog.canvases.map(c => c.group))) {
      const list = document.createElement('ul');
      main.append(element('h2', group), list);
      for (const item of catalog.canvases.filter(c => c.group === group)) {
        const li = document.createElement('li'), link = element('a', item.title);
        link.href = '?canvas=' + encodeURIComponent(item.slug);
        li.append(link); list.append(li);
      }
    }
    return;
  }
  const item = catalog.canvases.find(c => c.slug === slug);
  if (!item) throw Error('Canvas not found');
  const [canvas, { mountCanvas }] = await Promise.all([loadCanvas(item.snapshotUrl), import('./surface')]);
  document.title = item.title + ' · Canvas library';
  main.removeAttribute('aria-live');
  main.replaceChildren();
  mountCanvas(main, canvas, query);
}
open().catch(error => {
  main.className = 'library';
  main.replaceChildren(element('h1', 'Canvas unavailable'), element('p', error.message), libraryLink());
});
