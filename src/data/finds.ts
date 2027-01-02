/**
 * What a cache, a vault and an event's find can hold (`raid.haulFind`), after the owner's call that every one held the
 * same alloy and the same part. A cache draws one kind from its table, and now and then a second; a vault always holds the
 * Gate's alloy, and two kinds more. Numbers here are rules, and the Guide quotes them.
 */
export type FindKind = 'alloy' | 'parts' | 'shards' | 'supply' | 'survey' | 'ember' | 'trophy' | 'whole';

/** How often each kind comes up, in parts of 100. A trophy or Ember the Gate has none of comes as parts instead. */
export const FINDS: Record<'cache' | 'vault', Record<FindKind, number>> = {
  cache: { alloy: 30, parts: 17, shards: 22, supply: 14, survey: 3, ember: 4, trophy: 0, whole: 10 },
  vault: { alloy: 0, parts: 26, shards: 20, supply: 14, survey: 6, ember: 12, trophy: 12, whole: 10 },
};
/** A cache holds a second kind this often; a vault always holds this many besides its alloy. */
export const SECOND = 0.35;
export const VAULT_KINDS = 2;

/** How much of each: the least, and the most. Shards are a share of a clear's. */
export const FIND_SIZE = {
  alloy: { cache: [2, 5], vault: [4, 8] },
  parts: { cache: [2, 4], vault: [2, 5] },
  shards: { cache: [0.2, 0.6], vault: [0.4, 0.9] },
  supply: { cache: [1, 1], vault: [1, 2] },
} as const;

/** What a supply can be: a potion carried, or a throwable. */
export const SUPPLIES = ['hp', 'mp', 'fatigue', 'flash', 'cord', 'ember'] as const;
