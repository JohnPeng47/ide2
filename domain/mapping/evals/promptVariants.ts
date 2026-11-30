import { z } from 'zod';
import { tokenizeTemplate } from './promptTemplate';

const slot = /^[a-z][a-z0-9_]{0,79}$/;
export const variantIdSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/);
export const promptVariantSchema = z.object({
  id: variantIdSchema,
  name: z.string().trim().min(1).max(120),
  bindings: z.record(z.string().regex(slot), z.string().max(50000)
    .refine(value => !value.includes('{{'), 'Variant values must be plain text without template tokens.'))
}).strict();
export const runVariantSchema = promptVariantSchema.omit({ id: true });
export type RunVariant = z.infer<typeof runVariantSchema>;
export const promptVariantsSchema = z.array(promptVariantSchema).max(100)
  .refine(items => new Set(items.map(item => item.id)).size === items.length, 'Variant IDs must be unique.');
export type PromptVariant = z.infer<typeof promptVariantSchema>;

export function variantSlots(stages: Record<string, string>) {
  return [...new Set(Object.values(stages).flatMap(text => tokenizeTemplate(text)
    .flatMap(token => token.name?.startsWith('variant:') ? [token.name.slice(8)] : [])))];
}

export function checkVariantBindings(stages: Record<string, string>, variants: PromptVariant[]) {
  const names = variantSlots(stages);
  if (names.some(name => !slot.test(name))) throw Error('Use lowercase letters, digits and underscores for variant slots.');
  if (names.length && !variants.length) throw Error('Define a named variant for the variant slots.');
  if (!names.length && variants.length) throw Error('Add a {{variant:name}} slot to the prompt.');
  for (const variant of variants) {
    for (const name of names) {
      if (!Object.hasOwn(variant.bindings, name)) throw Error(`Variant "${variant.id}" is missing a binding for "${name}".`);
    }
    for (const name of Object.keys(variant.bindings)) {
      if (!names.includes(name)) throw Error(`Variant "${variant.id}" binds unused slot "${name}".`);
    }
  }
}

export function renderVariantStages(stages: Record<string, string>, variant: PromptVariant) {
  return Object.fromEntries(Object.entries(stages).map(([stage, body]) => {
    let length = 0;
    const text = tokenizeTemplate(body).map(token => {
      const value = token.name?.startsWith('variant:') ? variant.bindings[token.name.slice(8)] : token.text;
      if (value === undefined) throw Error(`Missing binding for ${token.text}.`);
      length += value.length;
      if (length > 50000) throw Error(`Variant "${variant.id}" exceeds 50,000 characters in stage "${stage}".`);
      return value;
    }).join('');
    return [stage, text];
  }));
}
