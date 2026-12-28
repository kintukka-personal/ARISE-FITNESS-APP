/** Story beats: each fires once, the first time its condition holds. */
import { BEATS, type Beat } from '@/data/narrative';
import type { Save } from './types';

export function pending(s: Save): Beat[] {
  return BEATS.filter((b) => !s.story.includes(b.id) && safe(b, s));
}

function safe(b: Beat, s: Save) {
  try { return b.when(s); } catch { return false; }
}

export function markSeen(s: Save, id: string) {
  if (!s.story.includes(id)) s.story.push(id);
}

/** One-shot flags for walkthroughs and notices. */
export const seen = (s: Save, key: string) => s.seen.includes(key);
export function markOnce(s: Save, key: string): boolean {
  if (s.seen.includes(key)) return false;
  s.seen.push(key);
  return true;
}

// ------------------------------------------------------------------ an older save, caught up

/** Set as a hunter becomes a Player: their story is told as it happens. A hunter from before the longer story has none, once. */
export const TOLD = 'story-2';
/** A beat put in Records without being told, and not yet read there. */
export const freshKey = (id: string) => `record-new:${id}`;
export const isFresh = (s: Save, id: string) => seen(s, freshKey(id));

/**
 * A hunter from before the longer story has already passed much of it. Every beat whose moment has gone is
 * put in Records, marked unread, so none of it is told at once; what is still ahead is told as it comes.
 * Runs once a save. Returns how many are there to read. Mutates.
 */
export function catchUp(s: Save): number {
  if (!s.onboarded || !markOnce(s, TOLD)) return 0;
  let n = 0;
  // A beat can wait on another (`valcorde_dessa` on `valcorde_past`), so it goes round until nothing more holds.
  for (let more = pending(s); more.length; more = pending(s)) {
    for (const b of more) {
      markSeen(s, b.id);
      // News of what is open is no longer news; a voice not yet heard is.
      if (b.notice || b.brief) continue;
      s.seen.push(freshKey(b.id));
      n += 1;
    }
  }
  return n;
}

/** Read in Records. Mutates. */
export function read(s: Save, id: string) {
  s.seen = s.seen.filter((k) => k !== freshKey(id));
}
