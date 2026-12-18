'use strict';

const {
  PHASE1_CONFIG,
  flattenFields,
  nestChildren,
  sectionSettings,
} = require('./phase1-config.cjs');

/**
 * Default Stage 3 (delivery) form: the sections and fields of the Phase 1 config
 * (`screens.stage3` in `phase1-config.json`), dependent fields included, with every
 * published value unchanged.
 *
 * Not published, per field: `name` (the English name admins see) and the configurability
 * matrix's locks ("3 Stage 3 & 4"): `isLocked` (Locked ON: cannot be hidden),
 * `isMandatoryLocked` (Locked mandatory) and `followsParent` (shown / required only when the
 * parent answer asks for it, so neither can be set on its own).
 */
const ADMIN = {
  deliveryDate: {
    name: 'Date of delivery',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
  deliveryTime: {
    name: 'Time of delivery',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
  modeOfDelivery: {
    name: 'Mode of delivery',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
  modeOfDeliveryOther: {
    name: 'Mode of delivery: Other (specify)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  perinealTear: {
    name: 'Perineal tear',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  perinealTearDegree: {
    name: 'Perineal tear: select degree',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  placentaStatus: {
    name: 'Placenta & membrane status',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  placentaDeliveryDate: {
    name: 'Date of placenta delivery',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  placentaDeliveryTime: {
    name: 'Time of placenta delivery',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  placentaCordAbnormality: {
    name: 'Placental or cord abnormality',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  placentaCordAbnormalityDetails: {
    name: 'Placental or cord abnormality: specify',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  amtslMedications: {
    name: 'Medications for AMTSL',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  amtslMedicationsOther: {
    name: 'Medications for AMTSL: Other',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  typeOfBirth: {
    name: 'Type of birth',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
  sex: { name: 'Sex', isLocked: true, isMandatoryLocked: true, followsParent: false },
  apgar1: {
    name: 'APGAR score at 1 minute',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
  apgar5: {
    name: 'APGAR score at 5 minutes',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
  resuscitation: {
    name: 'Resuscitation',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  birthWeight: {
    name: 'Birth weight (g)',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
  skinToSkinContact: {
    name: 'Skin-to-skin contact',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  breastfedWithin1Hour: {
    name: 'Breastfed within 1 hour of delivery',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  gestation: {
    name: 'Gestation (weeks)',
    isLocked: true,
    isMandatoryLocked: false,
    followsParent: false,
  },
  congenitalAnomalies: {
    name: 'Congenital anomalies',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: false,
  },
  congenitalAnomalyType: {
    name: 'Congenital anomalies: specify',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  congenitalAnomalyOther: {
    name: 'Congenital anomalies: specify (Other)',
    isLocked: false,
    isMandatoryLocked: false,
    followsParent: true,
  },
  typeOfStillbirth: {
    name: 'Type of still birth',
    isLocked: true,
    isMandatoryLocked: true,
    followsParent: false,
  },
};

const STAGE3 = PHASE1_CONFIG.screens.stage3;

const STAGE3_SECTIONS = STAGE3.sections.map((s) => ({
  key: s.key,
  label: s.label,
  isEnabled: s.isEnabled,
  settings: sectionSettings(s),
}));

const STAGE3_DEFAULTS = STAGE3.sections.flatMap((section) =>
  flattenFields(section.fields).map((field) => ({
    ...field,
    ...ADMIN[field.key],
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
 * The bundle's `screens.stage3` entry, built the way the service builds it: dependent
 * fields under the option that reveals them.
 */
function toBundleStage3() {
  return {
    sections: STAGE3_SECTIONS.map((s) => ({
      key: s.key,
      label: s.label,
      isEnabled: s.isEnabled,
      ...(s.settings || {}),
      fields: nestChildren(
        STAGE3_DEFAULTS.filter((f) => f.section === s.key).map((f) => ({ ...f, item: toField(f) })),
      ),
    })),
  };
}

module.exports = { STAGE3_SECTIONS, STAGE3_DEFAULTS, toBundleStage3 };
