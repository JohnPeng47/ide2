import { reactor, unsafe__withoutCapture, type Editor } from 'tldraw';

/** Apply pending geometry once, when camera movement can no longer expose more shapes. */
export function whenCameraIdle(editor: Editor | undefined, apply: () => void) {
  const idle = () => !editor || (editor.getCameraState() === 'idle'
    && !editor.inputs.getIsPanning() && !editor.isIn('hand.dragging'));
  if (idle()) {
    apply();
    return;
  }
  const pending = reactor('publish geometry after camera movement', () => {
    if (!idle()) return;
    pending.stop();
    unsafe__withoutCapture(apply);
  });
  pending.start();
  return () => pending.stop();
}
