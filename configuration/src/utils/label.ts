import { z } from 'zod';
import { MstLanguage } from '@/db/models/mst-language.model';
import { HttpError } from '@/middleware/error-handler';

/** A label per language. English is required: the apps fall back to it. */
export const LabelSchema = z
  .record(
    z.string().regex(/^[a-z]{2,3}$/, 'language codes are ISO 639 codes such as en'),
    z.string().trim().min(1).max(100),
  )
  .refine((label) => typeof label.en === 'string', 'label.en is required');

export type Label = z.infer<typeof LabelSchema>;

/** Refuses a label in a language that is not active in master data (`/config/languages`). */
export async function assertActiveLanguages(label: Label): Promise<void> {
  const rows = await MstLanguage.findAll({ attributes: ['code'], where: { isActive: true } });
  const active = new Set(rows.map((row) => row.code));
  const unknown = Object.keys(label).filter((code) => !active.has(code));
  if (unknown.length) {
    throw new HttpError(
      400,
      'LABEL_LANGUAGE_NOT_SUPPORTED',
      `Not an active language: ${unknown.join(', ')}`,
    );
  }
}
