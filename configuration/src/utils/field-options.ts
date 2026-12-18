import { z } from 'zod';
import { HttpError } from '@/middleware/error-handler';
import { canonicalJson } from '@/utils/canonical-json';
import { LabelSchema, type Label } from '@/utils/label';

/**
 * One choice of a field's option list, as the config publishes it. `isAlert` (Stage 4)
 * marks the answer that raises an alert; it is not configurable and is kept on every change.
 */
export interface FieldOption {
  value: string;
  label: Label;
  isEnabled: boolean;
  isAlert?: boolean;
  /**
   * Published only: the dependent fields this answer reveals (see `utils/dependent-fields`).
   * Never stored in a field's `options`.
   */
  children?: object[];
}

/** One option to change: show / hide it or relabel it. */
export const UpdateOptionSchema = z
  .object({
    value: z.string().min(1).max(200),
    isEnabled: z.boolean().optional(),
    label: LabelSchema.optional(),
  })
  .refine((v) => v.isEnabled !== undefined || v.label !== undefined, 'Give isEnabled or label');

export type OptionChange = z.infer<typeof UpdateOptionSchema>;

/** Every option value of the field, in the new order. */
export const UpdateOptionOrderSchema = z.object({
  values: z.array(z.string().min(1).max(200)).min(1),
});

/**
 * Applies a change to one existing option; the stored `value` never changes (adding and
 * deleting options are Phase 2). Returns null when nothing changes.
 */
export function changeOption(
  options: FieldOption[],
  change: OptionChange,
  fieldName: string,
): { before: FieldOption; after: FieldOption; options: FieldOption[] } | null {
  const before = options.find((option) => option.value === change.value);
  if (!before) {
    throw new HttpError(404, 'OPTION_NOT_FOUND', `"${fieldName}" has no option "${change.value}"`);
  }
  const after: FieldOption = {
    ...before,
    label: change.label ?? before.label,
    isEnabled: change.isEnabled ?? before.isEnabled,
  };
  if (canonicalJson(after) === canonicalJson(before)) return null;
  return {
    before,
    after,
    options: options.map((option) => (option.value === change.value ? after : option)),
  };
}

/**
 * The options in the order `values` gives; `values` must list every existing option
 * exactly once. Returns null when the order is unchanged.
 */
export function reorderOptions(options: FieldOption[], values: string[]): FieldOption[] | null {
  const existing = options.map((option) => option.value);
  const sameSet =
    values.length === existing.length &&
    new Set(values).size === values.length &&
    values.every((value) => existing.includes(value));
  if (!sameSet) {
    throw new HttpError(
      400,
      'OPTION_ORDER_INVALID',
      'values must list every existing option exactly once',
    );
  }
  if (values.every((value, index) => value === existing[index])) return null;

  const byValue = new Map(options.map((option) => [option.value, option]));
  return values.map((value) => byValue.get(value) as FieldOption);
}
