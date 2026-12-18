'use strict';

const { PHASE1_CONFIG, flattenFields } = require('./phase1-config.cjs');

/**
 * Default patient registration: the sections and fields of the Phase 1 config
 * (`screens.registration` in `phase1-config.json`), with every published value unchanged.
 * Address hierarchy levels (`addressHierarchy.levels`: country, state, district) are rows
 * with `isHierarchyLevel`.
 *
 * Not published: per section, `isLocked`; per field, `name` (the English name admins see),
 * `isLocked` (cannot be hidden or made optional) and `sortOrder` (the order the apps render
 * the fields in).
 */
const ADMIN_SECTIONS = {
  personal: { isLocked: true },
  address: { isLocked: false },
};

const ADMIN = {
  profilePhoto: { name: 'Profile Photo', isLocked: false },
  firstName: { name: 'First Name', isLocked: true },
  middleName: { name: 'Middle Name', isLocked: false },
  lastName: { name: 'Last Name', isLocked: false },
  gender: { name: 'Gender', isLocked: true },
  dateOfBirth: { name: 'Date of Birth', isLocked: true },
  age: { name: 'Age', isLocked: true },
  mobileNumber: { name: 'Mobile Number', isLocked: false },
  alternateMobileNumber: { name: 'Alternate Mobile Number', isLocked: false },
  country: { name: 'Country', isLocked: false },
  state: { name: 'Province/State', isLocked: false },
  district: { name: 'District', isLocked: false },
  villageTownCity: { name: 'Village/Town/City', isLocked: false },
  addressLine1: { name: 'Address Line 1', isLocked: false },
  addressLine2: { name: 'Address Line 2', isLocked: false },
  postalCode: { name: 'Postal Code', isLocked: false },
};

const REGISTRATION = PHASE1_CONFIG.screens.registration;

const PATIENT_REGISTRATION_SECTIONS = REGISTRATION.sections.map((s) => ({
  key: s.key,
  label: s.label,
  isEnabled: s.isEnabled,
  ...ADMIN_SECTIONS[s.key],
}));

const PATIENT_REGISTRATION_DEFAULTS = REGISTRATION.sections
  .flatMap((section) => [
    ...flattenFields(section.addressHierarchy ? section.addressHierarchy.levels : []).map(
      (field) => ({ ...field, section: section.key, isHierarchyLevel: true }),
    ),
    ...flattenFields(section.fields).map((field) => ({
      ...field,
      section: section.key,
      isHierarchyLevel: false,
    })),
  ])
  .map(({ parentKey, parentValue, ...field }, index) => ({
    // eslint-disable-line no-unused-vars
    ...field,
    ...ADMIN[field.key],
    platform: 'Mobile',
    sortOrder: index + 1,
  }));

/** One field as published, built the way the service builds it. */
function toField(f) {
  const out = {
    key: f.key,
    label: f.label,
    inputType: f.inputType,
    isEnabled: f.isEnabled,
    isMandatory: f.isMandatory,
  };
  if (f.isEditable !== null) out.isEditable = f.isEditable;
  if (f.validation) out.validation = f.validation;
  if (f.options) out.options = f.options;
  return { ...out, ...(f.settings || {}) };
}

/** The bundle's `screens.registration` entry, built the way the service builds it. */
function toBundleRegistration() {
  return {
    sections: PATIENT_REGISTRATION_SECTIONS.map((s) => {
      const inSection = PATIENT_REGISTRATION_DEFAULTS.filter((f) => f.section === s.key);
      const levels = inSection.filter((f) => f.isHierarchyLevel).map(toField);
      return {
        key: s.key,
        label: s.label,
        isEnabled: s.isEnabled,
        ...(levels.length ? { addressHierarchy: { levels } } : {}),
        fields: inSection.filter((f) => !f.isHierarchyLevel).map(toField),
      };
    }),
  };
}

module.exports = {
  PATIENT_REGISTRATION_SECTIONS,
  PATIENT_REGISTRATION_DEFAULTS,
  toBundleRegistration,
};
