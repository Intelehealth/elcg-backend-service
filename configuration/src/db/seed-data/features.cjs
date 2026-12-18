'use strict';

const { PHASE1_CONFIG } = require('./phase1-config.cjs');

/**
 * Default features: on / off and settings from the Phase 1 config (`features` in
 * `phase1-config.json`); every feature is on. `name` and `platform` are for admins.
 * `settings` is published next to `isEnabled`.
 */
const ADMIN = [
  { key: 'stage4', name: 'Stage 4', platform: 'Both' },
  { key: 'chat', name: 'Chat', platform: 'Both' },
  { key: 'videoCall', name: 'Video Call', platform: 'Both' },
  { key: 'viewLcg', name: 'View LCG', platform: 'Both' },
  { key: 'postpartumReport', name: 'Postpartum Report', platform: 'Both' },
];

const FEATURE_DEFAULTS = ADMIN.map((admin) => {
  const { isEnabled, ...settings } = PHASE1_CONFIG.features[admin.key];
  return {
    key: admin.key,
    name: admin.name,
    isEnabled,
    settings: Object.keys(settings).length ? settings : null,
    platform: admin.platform,
  };
});

/** The bundle's `features` entry, built the way the service builds it. */
function toBundleFeatures() {
  const bundle = {};
  for (const f of FEATURE_DEFAULTS) {
    bundle[f.key] = { isEnabled: f.isEnabled, ...(f.settings || {}) };
  }
  return bundle;
}

module.exports = { FEATURE_DEFAULTS, toBundleFeatures };
