'use strict';

/**
 * Default patient registration fields: today's eZazi registration form
 * (apps/mobile `features/patient`, ported from the legacy elcg app), so nothing changes
 * for a deployment until an admin changes it.
 *
 * Keys and names are IH's; `p_alternate_phone_number` is new. `label.en` is the text
 * the app shows today. No field is editable: eZazi cannot edit a registered patient.
 *
 * Validations follow the configurability matrix: today's values with its "Fix First"
 * defects fixed. Names and village accept letters of any script plus space, hyphen and
 * apostrophe (1, 2); address lines accept local script and punctuation (3); under the
 * minimum age the app warns instead of blocking (4). The postal code length is the
 * default (India) client's; Nepal sets 5 through the admin API.
 */
const LETTERS = { charset: 'letters', allowedSymbols: " -'", minLength: 1 };
const PHONE = { charset: 'digits', minLength: 10, maxLength: 10, callingCode: '+91' };
const ADDRESS_LINE = { charset: 'lettersDigits', allowedSymbols: " ,./-#'", minLength: 1 };

const PATIENT_REGISTRATION_DEFAULTS = [
  { key: 'p_profile_photo', name: 'Profile Photo', section: 'Personal', isEnabled: true, isMandatory: false, isLocked: false, validations: null, label: 'Profile Photo' },
  { key: 'p_first_name', name: 'First Name', section: 'Personal', isEnabled: true, isMandatory: true, isLocked: true, validations: LETTERS, label: 'First Name' },
  { key: 'p_middle_name', name: 'Middle Name', section: 'Personal', isEnabled: true, isMandatory: false, isLocked: false, validations: LETTERS, label: 'Middle Name' },
  { key: 'p_last_name', name: 'Last Name', section: 'Personal', isEnabled: true, isMandatory: true, isLocked: false, validations: LETTERS, label: 'Last Name' },
  { key: 'p_gender', name: 'Gender', section: 'Personal', isEnabled: true, isMandatory: true, isLocked: true, validations: null, label: 'Gender' },
  {
    key: 'p_date_of_birth', name: 'Date of Birth', section: 'Personal', isEnabled: true, isMandatory: true, isLocked: true,
    validations: { captureMode: 'either', minAgeYears: 13, belowMinAge: 'warn', maxAgeYears: 99 },
    label: 'Date of Birth',
  },
  { key: 'p_age', name: 'Age', section: 'Personal', isEnabled: true, isMandatory: true, isLocked: true, validations: null, label: 'Age' },
  { key: 'p_phone_number', name: 'Phone Number', section: 'Personal', isEnabled: true, isMandatory: false, isLocked: false, validations: PHONE, label: 'Mobile Number' },
  { key: 'p_alternate_phone_number', name: 'Alternate Phone Number', section: 'Personal', isEnabled: true, isMandatory: false, isLocked: false, validations: PHONE, label: 'Alternate Mobile Number' },
  { key: 'a_country', name: 'Country', section: 'Address', isEnabled: true, isMandatory: true, isLocked: false, validations: { defaultValue: 'India' }, label: 'Country' },
  { key: 'a_state', name: 'State', section: 'Address', isEnabled: true, isMandatory: true, isLocked: false, validations: null, label: 'Province/State' },
  { key: 'a_district', name: 'District', section: 'Address', isEnabled: true, isMandatory: true, isLocked: false, validations: null, label: 'District' },
  {
    key: 'a_village_town_city', name: 'Village/Town/City', section: 'Address', isEnabled: true, isMandatory: true, isLocked: false,
    validations: LETTERS,
    label: 'Village/Town/City',
  },
  { key: 'a_corresponding_address_1', name: 'Corresponding Address 1', section: 'Address', isEnabled: true, isMandatory: false, isLocked: false, validations: ADDRESS_LINE, label: 'Address Line 1' },
  { key: 'a_corresponding_address_2', name: 'Corresponding Address 2', section: 'Address', isEnabled: true, isMandatory: false, isLocked: false, validations: ADDRESS_LINE, label: 'Address Line 2' },
  { key: 'a_postal_address', name: 'Postal Code', section: 'Address', isEnabled: true, isMandatory: false, isLocked: false, validations: { charset: 'digits', minLength: 6, maxLength: 6 }, label: 'Postal Code' },
].map((field) => ({ ...field, isEditable: false, platform: 'Mobile', label: { en: field.label } }));

/**
 * The bundle's `patientRegistration` entry, built the way the service builds it:
 * fields grouped by lower-cased section, in seed order.
 */
function toBundlePatientRegistration() {
  const grouped = {};
  for (const f of PATIENT_REGISTRATION_DEFAULTS) {
    const section = f.section.toLowerCase();
    (grouped[section] = grouped[section] || []).push({
      name: f.name,
      key: f.key,
      isMandatory: f.isMandatory,
      isEditable: f.isEditable,
      isEnabled: f.isEnabled,
      validations: f.validations,
      label: f.label,
    });
  }
  return grouped;
}

module.exports = { PATIENT_REGISTRATION_DEFAULTS, toBundlePatientRegistration };
