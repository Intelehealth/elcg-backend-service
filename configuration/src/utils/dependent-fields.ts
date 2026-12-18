import type { FieldOption } from '@/utils/field-options';

/** A field's link to the parent option that reveals it; nulls for a top-level field. */
export interface ParentLink {
  parentKey: string | null;
  parentValue: string | null;
}

interface Nestable {
  key: string;
  options?: FieldOption[];
}

/**
 * Puts each dependent field under its parent's option that reveals it
 * (`options[].children`), as the Phase 1 config publishes them, and returns the top-level
 * fields in order. `entries` is one section's fields in order with their parent links;
 * children keep that order, and a child may itself be a parent. A field whose parent or
 * option is missing stays at the top level. Parents' option lists are copied before
 * children are added, so the stored rows are not changed.
 *
 * Mirrors `nestChildren` in `src/db/seed-data/phase1-config.cjs`; each module's test
 * checks the two agree.
 */
export function nestChildren<F extends Nestable>(
  entries: Array<{ link: ParentLink; item: F }>,
): F[] {
  const byKey = new Map(entries.map(({ item }) => [item.key, item]));
  const copied = new Set<F>();
  const top: F[] = [];
  for (const { link, item } of entries) {
    const parent = link.parentKey ? byKey.get(link.parentKey) : undefined;
    const index = parent?.options?.findIndex((o) => o.value === link.parentValue) ?? -1;
    if (!parent?.options || index < 0) {
      top.push(item);
      continue;
    }
    if (!copied.has(parent)) {
      parent.options = parent.options.map((option) => ({ ...option }));
      copied.add(parent);
    }
    const option = parent.options[index];
    option.children = [...(option.children ?? []), item];
  }
  return top;
}
