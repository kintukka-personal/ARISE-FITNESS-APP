/**
 * The picture a move is shown by. A hunter's skill has its own (`SKILL_GLYPH`); a creature's is read off its name, the
 * same word always the same picture (every Bite a set of fangs), and failing a word, off how it reaches and what it is.
 */
import type { Ability } from '@/core/types';
import { painted } from './art';
import { SKILL_GLYPH } from './icons';

/** Read in order: the first that is in the move's name gives its picture. */
const WORDS: [RegExp, string][] = [
  [/^strike$/i, 'strike'],
  [/bite|fang|gnaw|snap\b|maw|devour|gore\b|jaws/i, 'pv-bloodthirst'],
  [/engulf|envelop|drown|tidal|tide|wave|flood|brine|undertow/i, 'pv-overflow'],
  [/spore|venom|poison|toxic|acid|spit|ichor|blight|plague|miasma|rot/i, 'venom'],
  [/howl|roar|screech|shriek|wail|cry|alarm|warcry|bellow|scream|dirge/i, 'maw'],
  [/flame|fire|torch|ember|burn|inferno|pyre|magma|ash|hell|brimstone|cinder|scorch|breath/i, 'lash'],
  [/frost|ice|chill|glacial|winter|hail|vapor/i, 'frost'],
  [/lightning|thunder|storm|spark|surge|arc\b|static|volt/i, 'bn-storm'],
  [/root|vine|thorn|bramble|spine/i, 'bn-thornward'],
  [/web|net\b|snare|bind|chain|constrict|coil|grasp|shackle/i, 'trapNet'],
  [/leech|drain|siphon|blood|sap\b|lifetap/i, 'bn-siphon'],
  [/claw|rake|talon|rend|maul|shred|scratch/i, 'claws'],
  [/horn|ram\b|charge|rush|stampede|trample|gallop/i, 'bn-jugg'],
  [/pounce|lunge|leap|dive|swoop|burrow/i, 'dash'],
  [/tail|whip|lash|tentacle/i, 'cuts'],
  [/wing|gust|gale|pulse|dust|wind|cyclone|tempest/i, 'bn-gale'],
  [/quake|tremor|stomp|earth|rubble|boulder|stone|rock|avalanche/i, 'quake'],
  [/hammer|slam|smash|crush|club|mace|bash|pound|crash/i, 'hammer'],
  [/fist|punch|knuckle|blow\b/i, 'bn-grudge'],
  [/axe|chop|execut|behead|cleaver|butcher/i, 'bn-butcher'],
  [/scythe|reap|harvest|cull/i, 'pv-cull'],
  [/shot|arrow|volley|barrage|bolt\b.*(bow|cross)|sling|snipe|crossbow/i, 'arrow'],
  [/lance|spear|pierc|impal|thrust|stinger|skewer|pike|harpoon/i, 'bn-snap'],
  [/knife|shiv|jab|stab|dagger|backstab|tusk|needle|razor/i, 'dagger'],
  [/slash|cleave|cut\b|sever|blade|sword|edge|swing|scyth/i, 'sunder'],
  [/hex|curse|doom|bane|ruin|wither|sigil|ritual|rune|brand/i, 'hex'],
  [/soul|spirit|spectral|ghost|grave|phantom|hollow|crypt|mourn/i, 'pv-not-there'],
  [/shadow|dark|night|void|abyss|eclipse|umbra|black/i, 'bn-sun'],
  [/gaze|glare|stare|eye|petrif/i, 'bn-gaze'],
  [/mind|psychic|madness|whisper|dream|charm|lure|beguil/i, 'mindbreak'],
  [/star|meteor|comet|heaven|judg|radian|holy|light|sun/i, 'starfall'],
  [/shield|ward|guard|wall|aegis/i, 'shieldwall'],
  [/flask|bomb|powder|blast|explo|burst|detonat|nova|erupt/i, 'burst'],
  [/bolt|beam/i, 'spark'],
  [/branch|totem/i, 'mace'],
  [/challenge|decree/i, 'challenge'],
  [/onslaught|assault|pursuit/i, 'pv-flurry'],
  [/breaker|skyfall/i, 'titanfall'],
  [/bone|skull|marrow/i, 'bn-shatter'],
  [/rally|command|banner|order|muster|horde|bulwark/i, 'pv-rallying-wall'],
  [/heal|mend|renew|bless|prayer|chant|song|hymn/i, 'sprout'],
];
const REACH: Record<string, string> = { cleave: 'sunder', volley: 'scatter', wild: 'cuts', burst: 'burst', all: 'burst', spread: 'scatter', support: 'pv-rallying-wall', taunt: 'challenge' };

/** A hunter's passive, by its name. */
export const passiveGlyph = (name: string) => { const g = `pv-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`; return painted(g, 'gifts') ? g : 'star'; };

export function moveGlyph(name: string, a?: Pick<Ability, 'type' | 'profile'>): string {
  return SKILL_GLYPH[name] ?? WORDS.find(([r]) => r.test(name))?.[1] ?? (a?.type === 'magic' ? 'foeMagic' : REACH[a?.profile ?? ''] ?? 'foeBlade');
}
