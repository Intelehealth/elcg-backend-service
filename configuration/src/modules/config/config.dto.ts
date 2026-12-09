/** How a `dic_config.value` is parsed into the bundle. Same set as IH. */
export const CONFIG_VALUE_TYPES = ['string', 'number', 'boolean', 'array', 'json'] as const;
export type ConfigValueType = (typeof CONFIG_VALUE_TYPES)[number];

/** Every `dic_config` key with its parsed value: the body of `getApplicationConfig`. */
export type ConfigBundle = Record<string, unknown>;

/**
 * A published bundle: every key plus the version it was published as. `published_at`
 * (ISO 8601) and `published_by` (the publisher's display name) are not in IH. The
 * bundle is public, so it never carries the publisher's user id; that stays in the
 * audit trail.
 */
export type PublishedConfig = ConfigBundle & {
  version: number;
  published_at: string;
  published_by: string;
};

/** Messages kept from IH so existing clients that show them read the same. */
export const NOTHING_TO_PUBLISH = 'There are no any changes to publish';
export const NOTHING_PUBLISHED = 'There are no any published config';
