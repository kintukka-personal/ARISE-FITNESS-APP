import { describe, expect, it } from 'vitest';
import { defaults } from '@/core/save';
import * as shop from '@/core/shop';
import * as vitals from '@/core/vitals';

const HOUR = 36e5;

describe('carried out', () => {
  const downed = () => {
    const s = defaults();
    const now = Date.UTC(2026, 10, 17, 12);
    vitals.settle(s, now);
    s.vitals.hp = 0;
    s.vitals.fatigue = 20;
    return { s, now };
  };

  it('patches the hunter up to a share of their HP by grade, tires them, and locks nothing', () => {
    for (const rank of ['E', 'D', 'C', 'S']) {
      const { s, now } = downed();
      const cost = vitals.wipe(s, rank, false, now);
      const v = vitals.read(s, now);
      expect(v.hp).toBe(Math.round(vitals.maxima(s).hp * vitals.CARRIED.hp[rank]));
      expect(v.fatigue).toBe(20 + vitals.CARRIED.fatigue);
      expect(cost).toEqual({ hp: v.hp, fatigue: vitals.CARRIED.fatigue });
      expect(vitals.canRaid(s, now)).toEqual({ ok: true });
      // An hour on, both have eased as they always do.
      const later = vitals.read(s, now + HOUR);
      expect(later.hp).toBeGreaterThan(v.hp);
      expect(later.fatigue).toBeLessThan(v.fatigue);
    }
  });

  it('costs no Fatigue the first time, and never takes HP a hunter still has', () => {
    const { s, now } = downed();
    expect(vitals.wipe(s, 'E', true, now).fatigue).toBe(0);
    expect(vitals.read(s, now).fatigue).toBe(20);
    s.vitals.hp = vitals.maxima(s).hp;
    vitals.wipe(s, 'S', false, now);
    expect(vitals.read(s, now).hp).toBe(vitals.maxima(s).hp);
  });

  it('lifts an older save\'s lockout as it is read', () => {
    const s = defaults();
    const now = Date.UTC(2026, 10, 17, 12);
    vitals.settle(s, now);
    s.vitals.lockedUntil = now + 12 * HOUR;
    expect(vitals.canRaid(s, now)).toEqual({ ok: true });
    vitals.settle(s, now);
    expect(s.vitals.lockedUntil).toBeNull();
  });

  it('a hunter who leaves a Gate downed leaves alive', () => {
    const s = defaults();
    const now = Date.UTC(2026, 10, 17, 12);
    vitals.setHpFraction(s, 0, now);
    expect(vitals.read(s, now).hp).toBe(0);
    vitals.standUp(s, now);
    expect(vitals.read(s, now).hp).toBe(vitals.WIPE_HP);
  });

  it('sells no potion that lifts a lockout, for there is none', () => {
    expect(shop.POTIONS.map((p) => p.id)).toEqual(['hp', 'mp', 'fatigue']);
  });
});
