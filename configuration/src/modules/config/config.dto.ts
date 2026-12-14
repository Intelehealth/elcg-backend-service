/** How a `dic_config.value` is parsed into the bundle. Same set as IH. */
export const CONFIG_VALUE_TYPES = ['string', 'number', 'boolean', 'array', 'json'] as const;
export type ConfigValueType = (typeof CONFIG_VALUE_TYPES)[number];

/** Every `dic_config` key with its parsed value: the body of `getApplicationConfig`. */
export type ConfigBundle = Record<string, unknown>;

/**
 * The bundle's schema version, hardcoded for now (the Phase 1 config's `schemaVersion`).
 * Raise it when the bundle's shape changes in a way old apps cannot read.
 */
export const CONFIG_SCHEMA_VERSION = 1;

/**
 * The deployment profile, hardcoded for now as the Phase 1 config has it. It becomes
 * configurable when country / facility levels are built (Phase 2 in the matrix).
 */
export const CONFIG_PROFILE = {
  id: 'default',
  clientName: 'India',
  countryCode: 'IN',
  updatedAt: '2026-11-26T00:00:00Z',
} as const;

/**
 * A published bundle: `schemaVersion`, the version it was published as, `profile`, then
 * every key. `publishedAt`
 * (ISO 8601) and `publishedBy` (the publisher's display name) are not in IH. The
 * bundle is public, so it never carries the publisher's user id; that stays in the
 * audit trail.
 */
export type PublishedConfig = ConfigBundle & {
  schemaVersion: number;
  version: number;
  profile: typeof CONFIG_PROFILE;
  publishedAt: string;
  publishedBy: string;
};

/** Messages kept from IH so existing clients that show them read the same. */
export const NOTHING_TO_PUBLISH = 'There are no any changes to publish';
export const NOTHING_PUBLISHED = 'There are no any published config';
