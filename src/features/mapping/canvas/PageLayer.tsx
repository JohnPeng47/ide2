import { createContext, useContext, type CSSProperties, type ReactNode, type SVGProps } from 'react';
import { createPortal } from 'react-dom';

type Point = { x: number; y: number };
export type PageRect = Point & { width: number; height: number };
const PageScale = createContext(1);
export const usePageScale = () => useContext(PageScale);

// A portal inherits the caller's React context. Features placed here share the
// host's DOM transform without inheriting tldraw's editor or runtime context.
export function PageLayer({ target, scale, children }: { target: HTMLElement; scale: number; children: ReactNode }) {
  return createPortal(<PageScale.Provider value={scale}>
    <div style={{ '--mapping-inverse-scale': 1 / scale } as CSSProperties}>{children}</div>
  </PageScale.Provider>, target);
}

export function PageAnchor({ at, children }: { at: Point; children: ReactNode }) {
  return <div className="mapping-page-anchor" style={{ left: at.x, top: at.y }}>{children}</div>;
}

export function PageOutline({ rect, padding = 0, radius = 0, ...props }: SVGProps<SVGRectElement> & { rect: PageRect; padding?: number; radius?: number }) {
  const scale = usePageScale();
  const inset = padding / scale;
  return <rect {...props} x={rect.x - inset} y={rect.y - inset}
    width={rect.width + inset * 2} height={rect.height + inset * 2}
    rx={radius / scale} vectorEffect="non-scaling-stroke" />;
}
