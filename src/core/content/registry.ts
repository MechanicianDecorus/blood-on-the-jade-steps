/**
 * @module core/content/registry
 * createRegistry: id-indexed, frozen content collections with loud failures.
 */
import type { Registry } from '../schema/content.ts';

export function createRegistry<Id extends string, T extends { readonly id: Id }>(
  name: string,
  entries: readonly T[],
): Registry<Id, T> {
  const byId = new Map<string, T>();
  for (const entry of entries) {
    if (byId.has(entry.id)) throw new Error(`[registry:${name}] duplicate id "${entry.id}"`);
    byId.set(entry.id, entry);
  }
  const all = Object.freeze(entries.slice());
  return Object.freeze({
    name,
    all,
    has: (id: string): id is Id => byId.has(id),
    get(id: Id): T {
      const found = byId.get(id);
      if (found === undefined) {
        const known = all
          .slice(0, 8)
          .map((e) => e.id)
          .join(', ');
        throw new Error(`[registry:${name}] unknown id "${id}" (known: ${known}${all.length > 8 ? ', …' : ''})`);
      }
      return found;
    },
    find: (id: string): T | undefined => byId.get(id),
  });
}
