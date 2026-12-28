/** The story's rules: what is told when, how an older save catches up, and that Records can hold all of it. */
import { describe, expect, it } from 'vitest';
import { RANK_LADDER } from '@/core/progression';
import { defaults } from '@/core/save';
import * as story from '@/core/story';
import type { Save } from '@/core/types';
import { BEATS, CHAPTERS, FIGHT_COACH, OPENING, rankBeat } from '@/data/narrative';

const hunter = (edit: (s: Save) => void) => { const s = defaults(); s.onboarded = true; edit(s); return s; };
const ids = (s: Save) => story.pending(s).map((b) => b.id);

describe('the beats', () => {
  it('are each one of a kind, named, and in a chapter, the chapters in order', () => {
    expect(new Set(BEATS.map((b) => b.id)).size).toBe(BEATS.length);
    expect(new Set([...BEATS, ...OPENING].map((b) => b.name)).size).toBe(BEATS.length + OPENING.length);
    expect(BEATS.map((b) => b.chapter)).toEqual([...BEATS.map((b) => b.chapter)].sort());
    expect(new Set(BEATS.map((b) => b.chapter)).size).toBe(CHAPTERS.length);
  });

  it('answer a beat told before them', () => {
    for (const b of BEATS) if (b.follows) expect(BEATS.findIndex((x) => x.id === b.follows), b.id).toBeLessThan(BEATS.indexOf(b));
    for (const b of BEATS) if (b.follows) expect(BEATS.some((x) => x.id === b.follows), b.id).toBe(true);
  });

  it('give every rank claimed a window of its own', () => {
    for (const r of RANK_LADDER.slice(1)) expect(rankBeat(r.key)?.when(hunter((s) => { s.hunter.rank = r.key; })), r.key).toBe(true);
  });

  it('have Valcorde react the first time a grade that never moves moves', () => {
    expect(ids(hunter((s) => { s.hunter.rank = 'D'; }))).toEqual(expect.arrayContaining(['rank_d', 'valcorde_regrade']));
  });

  it('end the Throne with the Monarch, the System and Valcorde, in that order, at once', () => {
    const end = story.pending(hunter((s) => { s.gates.cleared = ['DNG-HOLLOW']; })).filter((b) => b.now);
    expect(end.map((b) => b.id)).toEqual(['monarch_end', 'monarch_slain', 'valcorde_dawn']);
    expect(end.map((b) => b.follows)).toEqual([undefined, 'monarch_end', 'monarch_slain']);
  });

  it('keep Dessa until Valcorde has told what the knee is', () => {
    const s = hunter((x) => { x.hunter.level = 50; });
    expect(ids(s)).not.toContain('valcorde_dessa');
    story.markSeen(s, 'valcorde_past');
    expect(ids(s)).toContain('valcorde_dessa');
    expect(ids(hunter((x) => { x.hunter.level = 60; x.story = ['valcorde_dessa']; }))).toContain('monarch_dessa');
  });
});

describe('a save from before the longer story', () => {
  const veteran = () => hunter((s) => { s.hunter.level = 65; s.hunter.rank = 'A'; s.gates.clears = 200; s.gates.cleared = ['DNG-000']; s.story = ['gates_unlocked', 'lv3', 'rank_d', 'rank_c', 'rank_b', 'rank_a', 'valcorde_past']; });

  it('is told none of what it has passed, and keeps it to read', () => {
    const s = veteran();
    expect(story.catchUp(s)).toBeGreaterThan(5);
    expect(ids(s)).toEqual([]);
    // The ones that wait on another are put away with it.
    for (const id of ['valcorde_regrade', 'valcorde_knee', 'valcorde_dessa', 'monarch_dessa', 'valcorde_file']) {
      expect(s.story, id).toContain(id);
      expect(story.isFresh(s, id), id).toBe(true);
    }
    story.read(s, 'valcorde_knee');
    expect(story.isFresh(s, 'valcorde_knee')).toBe(false);
  });

  it('is told what is still ahead as it comes', () => {
    const s = veteran();
    story.catchUp(s);
    s.gates.cleared.push('DNG-HOLLOW');
    expect(story.catchUp(s)).toBe(0);
    expect(ids(s)).toContain('monarch_end');
  });

  it('leaves a new hunter alone', () => {
    const s = hunter((x) => { story.markOnce(x, story.TOLD); x.gates.clears = 3; });
    expect(story.catchUp(s)).toBe(0);
    expect(ids(s)).toContain('lv3');
    expect(story.catchUp(defaults())).toBe(0);
  });
});

describe('what a fight teaches', () => {
  it('says each thing in a line, plainly, with no number and no contraction', () => {
    for (const [k, t] of Object.entries(FIGHT_COACH)) {
      expect(t.length, k).toBeLessThanOrEqual(90);
      expect(t.split(/(?<=\.) /).length, k).toBeLessThanOrEqual(2);
      expect(t, k).not.toMatch(/\d|\b\w+(’|')(t|re|ve|ll|d|m|s)\b/);
    }
  });
});
