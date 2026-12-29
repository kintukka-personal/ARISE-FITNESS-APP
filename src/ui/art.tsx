/**
 * The painted icons: every creature, move, status, room, medal, material and good, one picture to each, laid in sheets
 * by `scripts/art/icons.py` and read here by name. A name drawn as a picture is an `Art`; a plain sign beside words is
 * a `Glyph` (`ui/icons.tsx`), the same shape in the colour of its line. docs/ICONS.md lists them all.
 */
import foes from '@/assets/icons/foes.webp';
import foesAt from '@/assets/icons/foes.json';
import goods from '@/assets/icons/goods.webp';
import goodsAt from '@/assets/icons/goods.json';
import gifts from '@/assets/icons/gifts.webp';
import giftsAt from '@/assets/icons/gifts.json';
import marks from '@/assets/icons/marks.webp';
import marksAt from '@/assets/icons/marks.json';
import people from '@/assets/icons/people.webp';
import peopleAt from '@/assets/icons/people.json';
import plates from '@/assets/icons/plates.webp';
import platesAt from '@/assets/icons/plates.json';
import shades from '@/assets/icons/shades.webp';
import shadesAt from '@/assets/icons/shades.json';
import type { JSX } from 'preact';

declare module 'preact' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX { interface IntrinsicElements { 'x-art': HTMLAttributes<HTMLElement> & { 'data-art'?: string } } }
}

/** Pictures to a row of every sheet: `COLS` in scripts/art/icons.py. */
const COLS = 12;
const at = (names: string[]) => new Map(names.map((n, i) => [n, i]));
const SHEETS = {
  foes: { src: foes, at: at(foesAt) }, shades: { src: shades, at: at(shadesAt) }, people: { src: people, at: at(peopleAt) },
  gifts: { src: gifts, at: at(giftsAt) }, marks: { src: marks, at: at(marksAt) }, goods: { src: goods, at: at(goodsAt) }, plates: { src: plates, at: at(platesAt) },
};
export type Sheet = keyof typeof SHEETS;

/** Whether a sheet holds a picture of that name. */
export const painted = (name: string, sheet: Sheet = 'marks') => SHEETS[sheet].at.has(name);
export const paintedNames = (sheet: Sheet) => [...SHEETS[sheet].at.keys()];

const px = (n: number | string | undefined) => (typeof n === 'number' ? `${n}px` : n);

/** One picture, in a tag of its own so no rule written for a place's lines or labels reaches it. Without a `size` it takes the one its place gives any icon there. */
export function Art({ name, sheet = 'marks', size, class: cls, style, label }: { name: string; sheet?: Sheet; size?: number | string; class?: string; style?: JSX.CSSProperties; label?: string }) {
  const { src, at: names } = SHEETS[sheet];
  const i = names.get(name) ?? 0;
  const rows = Math.ceil(names.size / COLS);
  return (
    <x-art class={`painted ${cls ?? ''}`} data-art={name} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}
      style={{
        ...(size === undefined ? {} : { '--a': px(size) }), backgroundImage: `url(${src})`, backgroundSize: `${COLS * 100}% ${rows * 100}%`,
        backgroundPosition: `${((i % COLS) / (COLS - 1)) * 100}% ${rows > 1 ? (Math.floor(i / COLS) / (rows - 1)) * 100 : 0}%`, ...style,
      }} />
  );
}
