'use strict';

const {
  PHASE1_CONFIG,
  flattenFields,
  nestChildren,
  sectionSettings,
} = require('./phase1-config.cjs');

/**
 * Default Stage 4 (early postpartum monitoring) form: the sections and fields of the Phase 1
 * config (`screens.stage4` in `phase1-config.json`), dependent fields included, with every
 * published value unchanged. Keys repeat across the two sections (`respiratoryRate`,
 * `temperature`, …); a field is unique by section and key. Temperatures are stored in °F,
 * as the config gives them, and published in the deployment's unit.
 *
 * Not published, per field (keyed `section.key`): `name` (the English name admins see, with
 * the section in brackets) and the configurability matrix's locks: no field is locked;
 * `followsParent` fields are shown / required only when the parent answer asks for it, so
 * neither can be set on its own.
 */
const ADMIN = {
  'womanMonitoring.pulse': {
    name: 'Pulse (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.systolicBp': {
    name: 'Systolic BP (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.diastolicBp': {
    name: 'Diastolic BP (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.temperature': {
    name: 'Temperature (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.respiratoryRate': {
    name: 'Respiratory rate (per min) (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.bloodLoss': {
    name: 'Blood loss (ml) (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.uterusContracted': {
    name: 'Uterus contracted (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.urinePassedIn2Hours': {
    name: 'Urine passed in 2 hours (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.hematoma': {
    name: 'Hematoma (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.complicationSigns': {
    name: 'Any signs of complications (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.complicationSignsType': {
    name: 'Any signs of complications: specify (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  'womanMonitoring.complicationSignsOther': {
    name: 'Any signs of complications: Other (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  'womanMonitoring.assessment': {
    name: 'Assessment (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'womanMonitoring.plan': {
    name: 'Plan (woman)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.grunting': {
    name: 'Grunting (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.chestIndrawing': {
    name: 'Chest indrawing (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.fastBreathing': {
    name: 'Fast breathing (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.respiratoryRate': {
    name: 'Respiratory rate (per min) (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.spo2': {
    name: 'SpO2 (%) (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.feetWarm': {
    name: 'Feet (warm) (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.temperature': {
    name: 'Temperature (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.skinCyanosed': {
    name: 'Colour of the skin (cyanosed) (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.umbilicalCordOozing': {
    name: 'Umbilical cord oozing (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.sucklingFeeding': {
    name: 'Suckling & feeding (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.complicationSigns': {
    name: 'Any signs of complications (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.complicationSignsType': {
    name: 'Any signs of complications: specify (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  'newbornMonitoring.complicationSignsOther': {
    name: 'Any signs of complications: Other (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  'newbornMonitoring.assessment': {
    name: 'Assessment (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  'newbornMonitoring.plan': {
    name: 'Plan (newborn)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
};

const STAGE4 = PHASE1_CONFIG.screens.stage4;

const STAGE4_SECTIONS = STAGE4.sections.map((s) => ({
  key: s.key,
  label: s.label,
  isEnabled: s.isEnabled,
  settings: sectionSettings(s),
}));

const STAGE4_DEFAULTS = STAGE4.sections.flatMap((section) =>
  flattenFields(section.fields).map((field) => ({
    ...field,
    ...ADMIN[`${section.key}.${field.key}`],
    section: section.key,
    platform: 'Mobile',
  })),
);

/** One field as published, built the way the service builds it. */
function toField(f) {
  const out = {
    key: f.key,
    label: f.label,
    inputType: f.inputType,
    isEnabled: f.isEnabled,
    isMandatory: f.isMandatory,
    isEditable: f.isEditable,
  };
  if (f.validation) out.validation = f.validation;
  Object.assign(out, f.settings || {});
  if (f.options) out.options = f.options;
  return out;
}

/**
 * The bundle's `screens.stage4` entry, built the way the service builds it (in °F, the
 * default unit): dependent fields under the option that reveals them.
 */
function toBundleStage4() {
  return {
    sections: STAGE4_SECTIONS.map((s) => ({
      key: s.key,
      label: s.label,
      isEnabled: s.isEnabled,
      ...(s.settings || {}),
      fields: nestChildren(
        STAGE4_DEFAULTS.filter((f) => f.section === s.key).map((f) => ({ ...f, item: toField(f) })),
      ),
    })),
  };
}

module.exports = { STAGE4_SECTIONS, STAGE4_DEFAULTS, toBundleStage4 };
