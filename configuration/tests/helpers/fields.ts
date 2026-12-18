type Json = Record<string, unknown>;

/**
 * Every field of a published (or admin) field list, dependent fields included: each field,
 * then the fields nested under its options (`options[].children`), depth first.
 */
export function allFields(fields: Json[]): Json[] {
  return fields.flatMap((field) => {
    const options = (field.options as Array<{ children?: Json[] }> | undefined) ?? [];
    return [field, ...allFields(options.flatMap((option) => option.children ?? []))];
  });
}

/** A field anywhere in a field list, nested ones included. */
export function findField(fields: Json[], key: string): Json | undefined {
  return allFields(fields).find((field) => field.key === key);
}
