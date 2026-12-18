'use strict';

const { PHASE1_CONFIG, flattenFields, nestChildren } = require('./phase1-config.cjs');

/**
 * Default visit details: the sections and fields of the Phase 1 config
 * (`screens.visitDetails` in `phase1-config.json`), dependent fields included, with every
 * published value unchanged, and its `parityVsAge` rule (published as it is; not
 * configurable yet).
 *
 * Not published, per field: `name` (the English name admins see) and `isLocked` (the
 * configurability matrix's 'Locked ON'). A field's `section` is the key of the config section
 * it is in.
 */
const ADMIN = {
  admissionDate: { name: 'Admission Date', isLocked: true },
  admissionTime: { name: 'Admission Time', isLocked: true },
  totalBirth: { name: 'Parity', isLocked: true },
  totalAbortion: { name: 'Total Abortions', isLocked: true },
  gravida: { name: 'Gravida', isLocked: true },
  labourOnset: { name: 'Labour Onset', isLocked: true },
  lmp: { name: 'LMP', isLocked: true },
  edd: { name: 'EDD', isLocked: true },
  activeLabourDate: { name: 'Active Labour Date', isLocked: true },
  activeLabourTime: { name: 'Active Labour Time', isLocked: true },
  ruptureMembraneStatus: { name: 'Rupture of Membranes', isLocked: true },
  rupturedMembranesDate: { name: 'Ruptured Membranes Date', isLocked: true },
  rupturedMembranesTime: { name: 'Ruptured Membranes Time', isLocked: true },
  riskFactors: { name: 'Risk Factors', isLocked: false },
  riskFactorsOther: { name: 'Risk Factors (Other)', isLocked: false },
  hospitalId: { name: 'Hospital ID', isLocked: false },
  bedNumber: { name: 'Bed Number', isLocked: false },
  primaryDoctor: { name: 'Primary Doctor', isLocked: true },
  secondaryDoctor: { name: 'Secondary Doctor', isLocked: false },
};

const VISIT_DETAILS = PHASE1_CONFIG.screens.visitDetails;

/** The parity-vs-age warning rule, published next to the fields. */
const PARITY_VS_AGE = VISIT_DETAILS.parityVsAge;

const VISIT_DETAILS_SECTIONS = VISIT_DETAILS.sections.map((s) => ({
  key: s.key,
  label: s.label,
  isEnabled: s.isEnabled,
}));

const VISIT_DETAILS_DEFAULTS = VISIT_DETAILS.sections.flatMap((section) =>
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
 * The bundle's `screens.visitDetails` entry, built the way the service builds it: the
 * sections, each with its fields (dependent fields under the option that reveals them),
 * then the parity-vs-age rule.
 */
function toBundleVisitDetails() {
  return {
    sections: VISIT_DETAILS_SECTIONS.map((s) => ({
      key: s.key,
      label: s.label,
      isEnabled: s.isEnabled,
      fields: nestChildren(
        VISIT_DETAILS_DEFAULTS.filter((f) => f.section === s.key).map((f) => ({
          ...f,
          item: toField(f),
        })),
      ),
    })),
    parityVsAge: PARITY_VS_AGE,
  };
}

module.exports = {
  VISIT_DETAILS_SECTIONS,
  VISIT_DETAILS_DEFAULTS,
  PARITY_VS_AGE,
  toBundleVisitDetails,
};
