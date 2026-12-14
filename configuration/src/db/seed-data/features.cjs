'use strict';

/**
 * Default features. Chat and video call start switched off until they are ready;
 * everything else is on. `settings` is published next to `isEnabled`.
 */
const FEATURE_DEFAULTS = [
  { key: 'stage4', name: 'Stage 4', isEnabled: true, settings: null, platform: 'Both' },
  { key: 'chat', name: 'Chat', isEnabled: false, settings: null, platform: 'Both' },
  { key: 'videoCall', name: 'Video Call', isEnabled: false, settings: null, platform: 'Both' },
  { key: 'viewLcg', name: 'View LCG', isEnabled: true, settings: { paperSize: 'A4' }, platform: 'Both' },
  { key: 'postpartumReport', name: 'Postpartum Report', isEnabled: true, settings: null, platform: 'Both' },
];

/** The bundle's `features` entry, built the way the service builds it. */
function toBundleFeatures() {
  const bundle = {};
  for (const f of FEATURE_DEFAULTS) {
    bundle[f.key] = { isEnabled: f.isEnabled, ...(f.settings || {}) };
  }
  return bundle;
}

module.exports = { FEATURE_DEFAULTS, toBundleFeatures };
