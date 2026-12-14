import { z } from 'zod';

/** Feature keys. */
export const FEATURE_KEY = {
  STAGE_4: 'stage4',
  CHAT: 'chat',
  VIDEO_CALL: 'videoCall',
  VIEW_LCG: 'viewLcg',
  POSTPARTUM_REPORT: 'postpartumReport',
} as const;

/** `dic_config` key, and so the bundle property, the features are published under. */
export const FEATURES_BUNDLE_KEY = 'features';

/** Message kept from IH so clients that show it read the same. */
export const FEATURE_NOT_FOUND = 'Feature field not found';

/** `/:id` of `updateIsEnabled`. */
export const FeatureIdParam = z.object({ id: z.coerce.number().int().positive() });

/** `/:key` of `getByKey`. */
export const FeatureKeyParam = z.object({ key: z.string().trim().min(1).max(100) });

export const UpdateIsEnabledSchema = z.object({ isEnabled: z.boolean() });

/** A feature's fixed settings, published next to `isEnabled` (`{ paperSize: 'A4' }`). */
export type FeatureSettings = Record<string, unknown>;

/** One feature as `GET /api/feature/all` and `getByKey` return it. */
export interface FeatureItem {
  id: number;
  key: string;
  name: string;
  isEnabled: boolean;
  settings: FeatureSettings | null;
  platform: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** The bundle's `features` entry: `{ chat: { isEnabled: false }, viewLcg: { isEnabled: true, paperSize: 'A4' } }`. */
export type FeaturesBundle = Record<string, { isEnabled: boolean } & FeatureSettings>;
