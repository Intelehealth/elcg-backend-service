import { Op, Sequelize } from 'sequelize';
import { OpenmrsUser } from '@/modules/users/openmrs-user.model';
import { Person } from '@/modules/users/person.model';
import { PersonName } from '@/modules/users/person-name.model';
import { Provider } from '@/modules/users/provider.model';
import { Role } from '@/modules/users/role.model';
import { UserRole } from '@/modules/users/user-role.model';
import { RolePrivilege } from '@/modules/users/role-privilege.model';
import { RoleRole } from '@/modules/users/role-role.model';
import {
  ProviderAttribute,
  ProviderAttributeType,
} from '@/modules/users/provider-attribute.model';

/**
 * Everything the consolidated login answers with, assembled from OpenMRS.
 *
 * The legacy mobile flow paid three round-trips for this: `/auth/login` for a
 * token, `/session` for the user and its roles/privileges, and
 * `/provider?user={uuid}` for the provider profile. Here it is a handful of
 * indexed reads inside one request.
 */
export interface OpenmrsIdentity {
  user: OpenmrsUser;
  display: string;
  /** First and last name (preferred name), or the login handle without one: the token's `name`. */
  fullName: string;
  personUuid: string;
  gender: string | null;
  birthdate: string | null;
  roles: string[];
  privileges: string[];
  provider: {
    uuid: string;
    identifier: string | null;
    display: string | null;
    person: {
      uuid: string;
      display: string;
      gender: string | null;
      age: number | null;
      birthdate: string | null;
      preferredName: string;
    };
    attributes: Record<string, string>;
  } | null;
}

/** OpenMRS accepts either `username` or `system_id` at the login prompt. */
export async function findUserByLogin(login: string): Promise<OpenmrsUser | null> {
  return OpenmrsUser.findOne({
    where: {
      retired: false,
      [Op.or]: [{ username: login }, { systemId: login }],
    },
    include: [
      {
        model: Person,
        as: 'person',
        required: false,
        include: [{ model: PersonName, as: 'names', required: false, where: { voided: false } }],
      },
    ],
  });
}

export async function findUserByUuid(uuid: string): Promise<OpenmrsUser | null> {
  return OpenmrsUser.findOne({
    where: { uuid, retired: false },
    include: [
      {
        model: Person,
        as: 'person',
        required: false,
        include: [{ model: PersonName, as: 'names', required: false, where: { voided: false } }],
      },
    ],
  });
}

/** Mirrors OpenMRS' own `person.age` virtual property — whole years since birthdate. */
function calculateAge(birthdate: string | null): number | null {
  if (!birthdate) return null;
  const dob = new Date(birthdate);
  if (Number.isNaN(dob.getTime())) return null;

  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const hasHadBirthdayThisYear =
    now.getUTCMonth() > dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() >= dob.getUTCDate());
  if (!hasHadBirthdayThisYear) age -= 1;

  return age;
}

function pickDisplayName(user: OpenmrsUser): string {
  const names = user.person?.names ?? [];
  const chosen = names.find((name) => name.preferred) ?? names[0];
  const display = chosen?.display.trim();
  // Fall back to the login handle rather than returning an empty string.
  return display && display.length > 0 ? display : (user.username ?? user.systemId);
}

/**
 * First and last name from the preferred name (no middle name), as other services show
 * who did something (configuration's `publishedBy`, audit entries). Falls back to the
 * login handle, like the display name.
 */
function pickFullName(user: OpenmrsUser): string {
  const names = user.person?.names ?? [];
  const chosen = names.find((name) => name.preferred) ?? names[0];
  const fullName = [chosen?.givenName, chosen?.familyName]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(' ');
  return fullName.length > 0 ? fullName : (user.username ?? user.systemId);
}

async function findRoles(userId: number): Promise<string[]> {
  const rows = await UserRole.findAll({ where: { userId } });
  return rows.map((row) => row.role);
}

/** Depth guard — OpenMRS does not forbid a cycle in `role_role`. */
const MAX_ROLE_DEPTH = 10;

/**
 * Walks `role_role` upwards to collect every role a user effectively holds.
 *
 * Assigned roles carry no privileges directly in this database: `Organizational:
 * Nurse` inherits from `Application: …` roles, which inherit from
 * `Privilege Level: …`, where the privileges actually live.
 */
async function expandRoles(assignedRoles: string[]): Promise<string[]> {
  const seen = new Set(assignedRoles);
  let frontier = assignedRoles;

  for (let depth = 0; depth < MAX_ROLE_DEPTH && frontier.length > 0; depth++) {
    const rows = await RoleRole.findAll({ where: { childRole: { [Op.in]: frontier } } });
    const parents = rows.map((row) => row.parentRole).filter((role) => !seen.has(role));
    parents.forEach((role) => seen.add(role));
    frontier = [...new Set(parents)];
  }

  return [...seen];
}

async function findPrivileges(roles: string[]): Promise<string[]> {
  if (roles.length === 0) return [];
  const effectiveRoles = await expandRoles(roles);
  const rows = await RolePrivilege.findAll({ where: { role: { [Op.in]: effectiveRoles } } });
  return [...new Set(rows.map((row) => row.privilege))].sort();
}

async function findProviderAttributes(providerId: number): Promise<Record<string, string>> {
  const rows = await ProviderAttribute.findAll({
    where: { providerId, voided: false },
    include: [{ model: ProviderAttributeType, as: 'attributeType', required: false }],
  });

  const attributes: Record<string, string> = {};
  for (const row of rows) {
    const name = row.attributeType?.name;
    if (name && row.valueReference !== null) {
      attributes[name] = row.valueReference;
    }
  }
  return attributes;
}

export interface AccountByPhone {
  user: OpenmrsUser;
  /** The phone/country code actually on file — may differ from the value that matched below. */
  phoneNumber: string | null;
  countryCode: string | null;
}

/**
 * OTP's account lookup (`requestOtp`/`verifyOtp`) — the real client has no
 * username/email at this point, only a phone number (see `otp/README.md`).
 * Mirrors legacy's `provider_attribute` lookup (`pat.name = 'phoneNumber' AND
 * pa.value_reference = phoneNumber`) exactly.
 *
 * Resolves the `Provider` row once and derives both the user and its phone
 * attributes from it — `requestOtp` needs both, and re-querying `Provider` a
 * second time (as an earlier version of this function did, via a separate
 * `findUserPhone` helper) was pure waste: the row is already in hand here.
 */
export async function findAccountByPhoneNumber(phoneNumber: string): Promise<AccountByPhone | null> {
  const attribute = await ProviderAttribute.findOne({
    where: { valueReference: phoneNumber, voided: false },
    include: [
      {
        model: ProviderAttributeType,
        as: 'attributeType',
        where: { name: 'phoneNumber' },
        required: true,
      },
    ],
  });
  if (!attribute) return null;

  const provider = await Provider.findOne({ where: { providerId: attribute.providerId, retired: false } });
  if (!provider) return null;

  const [user, attributes] = await Promise.all([
    OpenmrsUser.findOne({
      where: { personId: provider.personId, retired: false },
      include: [
        {
          model: Person,
          as: 'person',
          required: false,
          include: [{ model: PersonName, as: 'names', required: false, where: { voided: false } }],
        },
      ],
    }),
    findProviderAttributes(provider.providerId),
  ]);
  if (!user) return null;

  return {
    user,
    phoneNumber: attributes.phoneNumber ?? null,
    countryCode: attributes.countryCode ?? null,
  };
}

export interface AccountContact {
  user: OpenmrsUser;
  phoneNumber: string | null;
  countryCode: string | null;
  email: string | null;
  providerUuid: string;
  /**
   * The account's OpenMRS `user_role` roles — the same ones `loadIdentity`
   * (login) returns as `user.roles`. `role`/`roleUuid` are the first of them,
   * like login's own token `role` claim.
   */
  roles: string[];
  role: string | null;
  roleUuid: string | null;
}

/** Shared by findAccountByContact/findAccountByUsername below — resolves the rest of an account's contact details once its `Provider` row is known. */
async function loadAccountContact(provider: Provider): Promise<AccountContact | null> {
  const [user, attributes] = await Promise.all([
    OpenmrsUser.findOne({
      where: { personId: provider.personId, retired: false },
      include: [
        {
          model: Person,
          as: 'person',
          required: false,
          include: [{ model: PersonName, as: 'names', required: false, where: { voided: false } }],
        },
      ],
    }),
    findProviderAttributes(provider.providerId),
  ]);
  if (!user) return null;

  const roles = await findRoles(user.userId);
  const role = roles[0] ?? null;
  const roleRow = role ? await Role.findOne({ where: { role } }) : null;

  return {
    user,
    phoneNumber: attributes.phoneNumber ?? null,
    countryCode: attributes.countryCode ?? null,
    email: attributes.emailId ?? null,
    providerUuid: provider.uuid,
    roles,
    role,
    roleUuid: roleRow?.uuid ?? null,
  };
}

/**
 * OTP's phone-OR-email account lookup — mirrors legacy's combined
 * `provider_attribute` query exactly (`WHERE (pat.name = 'emailId' OR
 * pat.name = 'phoneNumber') AND pa.value_reference = ?`), used by:
 * - `otpFor: 'username'` (the real client only ever supplies a phone or an
 *   email at that point — there's no username to look up by yet).
 * - `otpFor: 'password'` when no `username` was given (legacy's own
 *   fallback path when the client only has a phone/email on hand).
 *
 * Whichever value matched, the returned `AccountContact` carries ALL contact
 * details on file for that account (not just the one that matched) — e.g. a
 * phone-number match still returns the account's email too, since
 * `otpFor: 'password'` sends to both channels when both exist.
 */
export async function findAccountByContact(value: string): Promise<AccountContact | null> {
  // The same phone/email can sit on several providers (a retired or user-less
  // duplicate, or an old attribute row left behind by a profile edit), so
  // taking only the first match could land on a dead account while the live
  // one is never tried. Newest attribute first, first *usable* account wins.
  const attributes = await ProviderAttribute.findAll({
    where: { valueReference: value, voided: false },
    include: [
      {
        model: ProviderAttributeType,
        as: 'attributeType',
        where: { name: { [Op.in]: ['phoneNumber', 'emailId'] } },
        required: true,
      },
    ],
    order: [['providerAttributeId', 'DESC']],
  });

  for (const attribute of attributes) {
    const provider = await Provider.findOne({ where: { providerId: attribute.providerId, retired: false } });
    if (!provider) continue;
    const account = await loadAccountContact(provider);
    if (account) return account;
  }
  return null;
}

/**
 * OTP's username-based account lookup for `otpFor: 'password'` — mirrors
 * legacy's `WHERE u.username = ? OR u.system_id = ?` query, reusing the same
 * `username`-or-`system_id` match `findUserByLogin` already does for the
 * regular login prompt.
 */
export async function findAccountByUsername(login: string): Promise<AccountContact | null> {
  const user = await findUserByLogin(login);
  if (!user) return null;

  const provider = await Provider.findOne({
    where: { personId: user.personId, retired: false },
    order: [[Sequelize.literal('provider_role_id IS NULL'), 'ASC']],
  });
  if (!provider) return null;

  return loadAccountContact(provider);
}

/**
 * Legacy `checkProviderAttribute`'s query: is this email/phone already on file
 * (non-voided) for a non-retired provider OTHER than `providerUuid`?
 */
export async function isProviderAttributeTaken(
  attributeType: string,
  attributeValue: string,
  providerUuid: string,
): Promise<boolean> {
  const attributes = await ProviderAttribute.findAll({
    where: { valueReference: attributeValue, voided: false },
    include: [
      {
        model: ProviderAttributeType,
        as: 'attributeType',
        where: { name: attributeType },
        required: true,
      },
    ],
  });
  if (attributes.length === 0) return false;

  const other = await Provider.findOne({
    where: {
      providerId: { [Op.in]: attributes.map((attribute) => attribute.providerId) },
      retired: false,
      uuid: { [Op.ne]: providerUuid },
    },
  });
  return other !== null;
}

/**
 * Loads the provider profile hanging off the same `person_id` as the user.
 *
 * `provider.name` is NULL for 436 of the 438 active providers in this database,
 * so it cannot be the display source on its own. The legacy endpoint did not use
 * it either — `v=custom:(uuid,person:(uuid,display,gender,age,birthdate,
 * preferredName),attributes)` returned the *person's* demographics. Since the
 * provider shares `person_id` with the user, that is exactly what we already
 * resolved for `UserPayload` — passed in here rather than re-queried.
 */
async function findProvider(
  personId: number,
  person: { uuid: string; display: string; gender: string | null; birthdate: string | null },
): Promise<OpenmrsIdentity['provider']> {
  const provider = await Provider.findOne({
    where: { personId, retired: false },
    order: [[Sequelize.literal('provider_role_id IS NULL'), 'ASC']],
  });
  if (!provider) return null;

  const name = provider.name?.trim();

  return {
    uuid: provider.uuid,
    identifier: provider.identifier,
    display: name && name.length > 0 ? name : person.display,
    person: {
      uuid: person.uuid,
      display: person.display,
      gender: person.gender,
      age: calculateAge(person.birthdate),
      birthdate: person.birthdate,
      preferredName: person.display,
    },
    attributes: await findProviderAttributes(provider.providerId),
  };
}

/**
 * Assembles the full identity for an already-authenticated user. Roles,
 * privileges and the provider profile are independent reads, so they run
 * concurrently rather than in sequence.
 */
export async function loadIdentity(user: OpenmrsUser): Promise<OpenmrsIdentity> {
  const display = pickDisplayName(user);
  const personUuid = user.person?.uuid ?? '';
  const gender = user.person?.gender ?? null;
  const birthdate = user.person?.birthdate ?? null;

  const roles = await findRoles(user.userId);
  const [privileges, provider] = await Promise.all([
    findPrivileges(roles),
    findProvider(user.personId, { uuid: personUuid, display, gender, birthdate }),
  ]);

  return {
    user,
    display,
    fullName: pickFullName(user),
    personUuid,
    gender,
    birthdate,
    roles,
    privileges,
    provider,
  };
}
