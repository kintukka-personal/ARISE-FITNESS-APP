/**
 * The hunter's condition in one line: HP, MP and Fatigue, a mark, a figure and a thin bar each. A tap drinks the potion
 * for it, held or bought. HP is the figure a fight uses, so the two always agree.
 */
import type { ComponentChildren } from 'preact';
import { sfx } from '@/audio/audio';
import * as raid from '@/core/raid';
import * as shop from '@/core/shop';
import type { Save } from '@/core/types';
import * as vitals from '@/core/vitals';
import { useSave } from '@/store';
import { Glyph, Shard, Sign } from './icons';
import { drinkFlow } from '@/screens/Inventory';

/** The hunter's HP as a fight counts it: the share left, of the most their stats, class and gear give. */
export function fightHp(s: Save): { hp: number; max: number } {
  const v = vitals.read(s);
  const spec = raid.heroSpec(s);
  const max = raid.readout(spec).hp;
  return { hp: v.hp <= 0 ? 0 : Math.max(1, Math.round((v.hp / Math.max(1, v.hpMax)) * max)), max };
}

export function VitalsStrip({ quick = false }: { quick?: boolean }) {
  const s = useSave();
  const v = vitals.read(s);
  const h = fightHp(s);
  const one = (id: shop.PotionId, name: string, glyph: string, share: number, tone: string, text: ComponentChildren) => {
    const p = shop.POTIONS.find((x) => x.id === id)!;
    const idle = shop.potionIdle(s, id);
    const have = shop.held(s, id);
    return (
      <button type="button" class={`vital is-${tone}`} data-vital={id} disabled={!!idle}
        aria-label={`${name} ${share}. ${idle ? `${p.name}: ${idle}` : have ? `Drink a ${p.name}, ${have} held` : `Buy and drink a ${p.name}, ${p.price} shards`}`}
        onClick={() => { sfx.tap(); void drinkFlow(id, quick); }}>
        <span class="vital__top"><Sign name={glyph} /><b class="num">{text}</b>
          {!idle && <span class={`vital__drink ${have ? 'is-held' : ''}`}>{have ? <><Glyph name="potion" />{have}</> : <><Glyph name="plus" /><Shard size={9} /></>}</span>}
        </span>
        <span class="vital__bar"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, share / 100))})` }} /></span>
      </button>
    );
  };
  return (
    <div class="vitalstrip" role="group" aria-label="Condition" data-tour="vitals">
      {one('hp', 'HP', 'hp', Math.round((h.hp / Math.max(1, h.max)) * 100), h.hp < h.max * 0.5 ? 'low' : 'hp', <>{h.hp}<small>/{h.max}</small></>)}
      {one('mp', 'MP', 'mp', Math.round((v.mp / Math.max(1, v.mpMax)) * 100), 'mp', <>{v.mp}<small>/{v.mpMax}</small></>)}
      {one('fatigue', 'Fatigue', 'bolt', v.fatigue, v.fatigue >= 35 ? 'tired' : 'fatigue', <>{v.fatigue}<small>%</small></>)}
    </div>
  );
}
