'use strict';

/**
 * Default patient registration, shaped as the eZazi Phase 1 config
 * (`screens.registration.sections`): keys, labels, input types and settings from
 * "Config response revamp - phase1 (latest).json".
 *
 * Validation is the JSON's. `pattern: null` puts no character rule on a text field, as the
 * app does today: names, village and address lines accept any script, spaces and
 * punctuation, which settles the matrix's "Fix First" 1-3. A `Number` input takes digits
 * only. Under the minimum age the app warns (`softWarning`) instead of blocking ("Fix
 * First" 4). Gender offers Female only (Male is switched off): the app registers women.
 * The postal code length is the default (India) client's; Nepal sets 5 through the admin API.
 *
 * `profilePhoto` is not in the Phase 1 JSON: it comes from the admin design (Personal, first
 * row), optional, with no validation or settings. The apps keep the photo as the patient's
 * `patient_photo`.
 *
 * `name` is the English name admins see; the apps show `label`. `sortOrder` is the order
 * the apps render the fields in (seed order).
 */
const MOBILE = { minLength: 10, maxLength: 10, pattern: null, callingCode: '+91' };

const PATIENT_REGISTRATION_SECTIONS = [
  { key: 'personal', label: { en: 'Personal' }, isEnabled: true, isLocked: true },
  { key: 'address', label: { en: 'Address' }, isEnabled: true, isLocked: false },
];

const PATIENT_REGISTRATION_DEFAULTS = [
  {
    key: 'profilePhoto', name: 'Profile Photo', section: 'personal', label: 'Profile Photo', inputType: 'Image upload',
    isEnabled: true, isMandatory: false, isEditable: true, isLocked: false,
  },
  {
    key: 'firstName', name: 'First Name', section: 'personal', label: 'First Name', inputType: 'Text',
    isEnabled: true, isMandatory: true, isEditable: true, isLocked: true, validation: { pattern: null, minLength: 1 },
  },
  {
    key: 'middleName', name: 'Middle Name', section: 'personal', label: 'Middle Name', inputType: 'Text',
    isEnabled: true, isMandatory: false, isEditable: true, isLocked: false, validation: { minLength: 1 },
  },
  {
    key: 'lastName', name: 'Last Name', section: 'personal', label: 'Last Name', inputType: 'Text',
    isEnabled: true, isMandatory: true, isEditable: true, isLocked: false, validation: { pattern: null, minLength: 1 },
  },
  {
    key: 'gender', name: 'Gender', section: 'personal', label: 'Gender', inputType: 'Radio buttons',
    isEnabled: true, isMandatory: true, isEditable: null, isLocked: true,
    options: [
      { value: 'Female', label: { en: 'Female' }, isEnabled: true },
      { value: 'Male', label: { en: 'Male' }, isEnabled: false },
    ],
  },
  {
    key: 'dateOfBirth', name: 'Date of Birth', section: 'personal', label: 'Date of birth', inputType: 'Date picker',
    isEnabled: true, isMandatory: true, isEditable: true, isLocked: true,
    validation: { maxDate: { value: -13, unit: 'years' }, belowMinAge: 'softWarning' },
    settings: { captureMode: 'dob' },
  },
  {
    key: 'age', name: 'Age', section: 'personal', label: 'Age (years)', inputType: 'Number',
    isEnabled: true, isMandatory: true, isEditable: true, isLocked: true,
    validation: { min: 13, max: 99, unit: 'years', belowMinAge: 'softWarning' },
    settings: { derivedFrom: 'dateOfBirth' },
  },
  {
    key: 'mobileNumber', name: 'Mobile Number', section: 'personal', label: 'Mobile No.', inputType: 'Number',
    isEnabled: true, isMandatory: false, isEditable: true, isLocked: false, validation: MOBILE,
  },
  {
    key: 'alternateMobileNumber', name: 'Alternate Mobile Number', section: 'personal', label: 'Alternate Mobile No.', inputType: 'Number',
    isEnabled: true, isMandatory: false, isEditable: true, isLocked: false, validation: MOBILE,
  },
  {
    key: 'country', name: 'Country', section: 'address', label: 'Country', inputType: 'Dropdown', isHierarchyLevel: true,
    isEnabled: true, isMandatory: true, isEditable: null, isLocked: false,
    settings: { source: 'masterData', defaultValue: 'India', hideWhenSingleOption: false },
  },
  {
    key: 'province', name: 'Province/State', section: 'address', label: 'Province/State', inputType: 'Dropdown', isHierarchyLevel: true,
    isEnabled: true, isMandatory: true, isEditable: null, isLocked: false,
    settings: { source: 'masterData' },
  },
  {
    key: 'district', name: 'District', section: 'address', label: 'District', inputType: 'Dropdown', isHierarchyLevel: true,
    isEnabled: true, isMandatory: true, isEditable: null, isLocked: false,
    settings: { source: 'masterData' },
  },
  {
    key: 'villageTownCity', name: 'Village/Town/City', section: 'address', label: 'Village / Town / City', inputType: 'Text',
    isEnabled: true, isMandatory: true, isEditable: true, isLocked: false, validation: { pattern: null, minLength: 1 },
    settings: { source: 'freeText' },
  },
  {
    key: 'addressLine1', name: 'Address Line 1', section: 'address', label: 'Address Line 1', inputType: 'Text',
    isEnabled: true, isMandatory: false, isEditable: true, isLocked: false, validation: { minLength: 1 },
  },
  {
    key: 'addressLine2', name: 'Address Line 2', section: 'address', label: 'Address Line 2', inputType: 'Text',
    isEnabled: true, isMandatory: false, isEditable: true, isLocked: false, validation: { minLength: 1 },
  },
  {
    key: 'postalCode', name: 'Postal Code', section: 'address', label: 'Postal code', inputType: 'Number',
    isEnabled: true, isMandatory: false, isEditable: true, isLocked: false,
    validation: { minLength: 6, maxLength: 6, pattern: null },
  },
].map((field, index) => ({
  isHierarchyLevel: false,
  validation: null,
  options: null,
  settings: null,
  ...field,
  label: { en: field.label },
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
