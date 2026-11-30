import { loadCanvas, loadCatalog } from './assets';
import './library.css';

const main = document.querySelector<HTMLElement>('#viewer')!;
async function open() {
  const catalog = await loadCatalog(document.querySelector<HTMLMetaElement>('[name=canvas-catalog]')!.content);
  const query = new URLSearchParams(location.search);
  const slug = query.get('canvas') ?? catalog.canvases[0]?.slug;
  const item = catalog.canvases.find(c => c.slug === slug);
  if (!item) throw Error('Canvas not found');
  const [canvas, {mountCanvas}] = await Promise.all([loadCanvas(item.snapshotUrl), import('./surface')]);
  document.title = canvas.title + ' · Canvas';
  main.removeAttribute('aria-live');
  main.replaceChildren();
  mountCanvas(main, canvas, catalog, item.slug);
}
open().catch(error => {
  const heading = document.createElement('h1'), message = document.createElement('p'), back = document.createElement('a');
  heading.textContent = 'Canvas unavailable';
  message.textContent = error.message;
  back.href = location.pathname;
  back.textContent = 'Open Canvas Explorer';
  main.className = 'library';
  main.replaceChildren(heading, message, back);
});
