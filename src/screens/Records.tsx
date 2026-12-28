/**
 * RECORDS: everything said to the hunter so far, kept to be read again. A book more than a list: the
 * chapters down one thread, each telling a bead on it in its speaker's colour, its words folded under its
 * name in its speaker's hand. What is still ahead is a count, and nothing else.
 *
 * The interface keeps it, so it stands in the interface's own window, never the System's frame.
 */
import '@/styles/story.css';
import { useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import * as story from '@/core/story';
import type { Save } from '@/core/types';
import { BEATS, CHAPTERS, OPENING, type Beat, type WindowKind } from '@/data/narrative';
import * as store from '@/store';
import { useSave } from '@/store';
import { Glyph } from '@/ui/icons';
import { openSheet } from '@/ui/overlays';

export function openRecords() {
  openSheet({ title: 'Records', render: () => <Records /> });
}

/** How many tellings Records holds that the hunter has not read: put there by an older save catching up. */
export const unread = (s: Save) => BEATS.filter((b) => s.story.includes(b.id) && story.isFresh(s, b.id)).length;

/** Whose bead, whose hand. A rank is the System's, in advancement's gold. */
const hand = (kind: WindowKind) => (kind === 'coach' ? 'coach' : kind === 'danger' ? 'other' : kind === 'gold' ? 'gold' : 'system');

function speaker(s: Save, b: Pick<Beat, 'kind' | 'title' | 'named'>) {
  if (b.kind === 'coach') return 'Ryn Valcorde';
  if (b.kind === 'danger') return b.named && s.story.includes(b.named.id) ? b.named.name : b.title;
  return 'The System';
}

type Told = Pick<Beat, 'id' | 'name' | 'kind' | 'title' | 'lines' | 'named' | 'notice' | 'brief'>;

function Records() {
  const s = useSave();
  const [open, setOpen] = useState<string | null>(null);
  const heard = BEATS.filter((b) => s.story.includes(b.id));
  const ahead = BEATS.length - heard.length;
  const toggle = (id: string) => {
    sfx.tap();
    if (open !== id && story.isFresh(s, id)) store.update((x) => story.read(x, id));
    setOpen(open === id ? null : id);
  };
  return (
    <div class="records">
      {CHAPTERS.map((title, i) => {
        const told: Told[] = [...(i === 0 ? OPENING : []), ...heard.filter((b) => b.chapter === i + 1)];
        if (!told.length) return null;
        return (
          <section key={title} class="rchap" aria-label={`Chapter ${i + 1}: ${title}`}>
            <header class="rchap__head">
              <span class="rchap__no num" aria-hidden="true">{i + 1}</span>
              <h3>{title}</h3>
            </header>
            <ol class="rthread">
              {told.map((b) => <Telling key={b.id} s={s} b={b} open={open === b.id} onTap={() => toggle(b.id)} />)}
            </ol>
          </section>
        );
      })}
      {ahead > 0 && <p class="records__ahead"><i aria-hidden="true" /><span>Still ahead: <b class="num">{ahead}</b></span></p>}
    </div>
  );
}

function Telling({ s, b, open, onTap }: { s: Save; b: Told; open: boolean; onTap: () => void }) {
  const fresh = story.isFresh(s, b.id);
  return (
    <li class={`rtell rtell--${hand(b.kind)} ${b.notice || b.brief ? 'is-small' : ''} ${open ? 'is-open' : ''}`}>
      <button type="button" class="rtell__head" aria-expanded={open} onClick={onTap}>
        <i class="rtell__bead" aria-hidden="true" />
        <b>{b.name}</b>
        {fresh && <span class="rtell__new">New</span>}
        <small>{speaker(s, b)}</small>
        <Glyph name="chevron" class="rtell__chev" />
      </button>
      {open && (
        <div class="rtell__said">
          {b.lines.map((l, i) => <p key={i} style={`--i: ${i}`} dangerouslySetInnerHTML={{ __html: l }} />)}
        </div>
      )}
    </li>
  );
}
