/**
 * A side on the brief, one row: its name and its power at the left, everyone in it as faces at the right, the
 * strongest the largest. Each is one button that opens a window with everything about them.
 */
import { powerText } from './power';
import type { ComponentChildren } from 'preact';
import { sfx } from '@/audio/audio';
import { Glyph, PowerMark } from './icons';

export interface VFace { key: string; kind: string; face: ComponentChildren }
export interface VGroup { key: string; label: string; faces: VFace[]; extra?: ComponentChildren }

export function VersusCard({ side, title, power, note, groups, said, open, tour }: {
  side: 'foes' | 'party'; title: string; power: number | null; note?: ComponentChildren; groups: VGroup[]; said: string; open: () => void; tour?: string;
}) {
  return (
    <button type="button" class={`vcard vcard--${side}`} data-tour={tour} aria-haspopup="dialog" aria-label={said} onClick={() => { sfx.tap(); open(); }}>
      <span class="vcard__head">
        <small>{title}</small>
        <b class="vcard__power num"><PowerMark />{power === null ? '?' : powerText(power)}</b>
        {note}
      </span>
      <span class="vcard__faces">
        {groups.flatMap((g) => [...g.faces.map((f) => <i key={f.key} class={`vcard__face is-${f.kind}`}>{f.face}</i>), g.extra])}
      </span>
      <Glyph name="chevron" class="vcard__go" />
    </button>
  );
}
