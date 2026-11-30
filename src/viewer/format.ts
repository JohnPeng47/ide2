import { z } from 'zod';

export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const point = z.strictObject({ x: z.number(), y: z.number() });
const bounds = point.extend({ w: z.number().positive(), h: z.number().positive() });
const paint = z.string().regex(/^(#[0-9a-f]{6,8}|var\(--diagram-marker-color, #ebcb8b\))$/i);
const link = z.strictObject({ slug: slug.nullable(), diagram: z.string().optional(), node: z.string().optional() });
const run = z.union([z.string(), z.strictObject({
  text: z.string(), syntax: z.enum(['type', 'function', 'variable', 'keyword', 'string', 'number', 'reference', 'structure']).optional(),
  definition: z.literal(true).optional(), color: paint.optional(), background: paint.optional(),
  underline: z.literal(true).optional(), links: z.array(link).min(1).optional(),
})]);
export const snapshotSchema = z.strictObject({
  version: z.literal(1), title: z.string().min(1),
  camera: z.strictObject({ x: z.number(), y: z.number(), z: z.number().positive() }).optional(),
  boxes: z.array(bounds.extend({ id: z.string(), rows: z.array(z.array(run)),
    anchors: z.record(z.string(), bounds).optional() })).min(1),
  edges: z.array(z.strictObject({ id: z.string(), color: paint, dashed: z.boolean(),
    status: z.enum(['resolved', 'proxy', 'stale', 'pending', 'blocked']),
    path: z.string().optional(), target: point.extend({ side: z.enum(['left', 'right', 'top', 'bottom']) }).optional(),
    label: z.strictObject({ text: z.string(), position: point }).optional() })),
});
export type PublicCanvas = z.infer<typeof snapshotSchema>;
export type PublicRun = z.infer<typeof run>;
export type PublicLink = z.infer<typeof link>;
export const gridCell = { width: 8.4, height: 18 };

export const catalogPath = /^data\/catalog\.[a-f0-9]{64}\.json$/;
export const canvasPath = /^data\/canvas\.[a-f0-9]{64}\.json$/;
export const catalogSchema = z.strictObject({
  version: z.literal(1),
  canvases: z.array(z.strictObject({
    group: z.string(), slug, title: z.string().min(1), snapshotUrl: z.string().regex(canvasPath)
  }))
});
export type Catalog = z.infer<typeof catalogSchema>;
