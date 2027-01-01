/**
 * A row of tiles that never wraps: centred while it fits, and past that swiped through, the next one showing at the edge
 * (`.carousel`, styles/gear.css). A mouse has no swipe, so the row's head carries two arrows wherever there is one.
 * `at`, when it changes, is the tile to bring into view.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import { reducedMotion } from './feedback';
import { Glyph } from './icons';

export function Carousel({ label, n, at, children }: { label: string; n: number; at?: number; children: ComponentChildren }) {
  const row = useRef<HTMLDivElement>(null);
  const [end, setEnd] = useState({ over: false, left: true, right: true });
  const read = () => {
    const el = row.current;
    if (!el) return;
    const most = el.scrollWidth - el.clientWidth;
    const now = { over: most > 2, left: el.scrollLeft < 4, right: el.scrollLeft > most - 4 };
    setEnd((was) => (was.over === now.over && was.left === now.left && was.right === now.right ? was : now));
  };
  const behavior = () => (reducedMotion() ? 'auto' as const : 'smooth' as const);
  const go = (way: 1 | -1) => { sfx.tap(); row.current?.scrollBy({ left: way * row.current.clientWidth * 0.8, behavior: behavior() }); };
  useEffect(() => {
    read();
    const see = new ResizeObserver(read);
    if (row.current) see.observe(row.current);
    return () => see.disconnect();
  }, [n]);
  useEffect(() => {
    const el = row.current, tile = at === undefined ? null : el?.children[at] as HTMLElement | undefined;
    if (el && tile) el.scrollTo({ left: tile.offsetLeft - (el.clientWidth - tile.offsetWidth) / 2, behavior: behavior() });
  }, [at]);
  return (
    <>
      <header class="exsec__head carousel__head">
        <span class="label">{label}</span><i aria-hidden="true" />
        {end.over && (
          <span class="carousel__go">
            <button type="button" aria-label={`${label}: back`} disabled={end.left} onClick={() => go(-1)}><Glyph name="chevron" /></button>
            <button type="button" aria-label={`${label}: more`} disabled={end.right} onClick={() => go(1)}><Glyph name="chevron" /></button>
          </span>
        )}
      </header>
      <div class={`carousel ${end.over && !end.left ? 'is-more-left' : ''} ${end.over && !end.right ? 'is-more-right' : ''}`} ref={row} onScroll={read}>{children}</div>
    </>
  );
}
