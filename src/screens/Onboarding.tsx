/**
 * The opening, in two acts, and then straight into the first Gate.
 *   1. The Association's desk: the scan, the grade, the name, the kit. Valcorde does not know the System exists.
 *   2. The cut: the Arrival (ui/arrival.ts) takes the office away, and the System speaks for the
 *      first time.
 * What follows is the Practice Gate itself, with him beside the hunter: no screen, tour or brief stands
 * between becoming a Player and the first fight. The Gates screen opens to them when they walk out.
 */
import '@/styles/story.css';
import type { ComponentChildren } from 'preact';
import { RankCrest } from '@/ui/rankcrest';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { enterGate } from '@/app/flow';
import { sfx } from '@/audio/audio';
import { regNo } from '@/core/gates';
import { issueKit } from '@/core/gear';
import * as story from '@/core/story';
import { ASSESSMENT, HANDOVER, NAME_PROMPT } from '@/data/narrative';
import { PRACTICE_GATE } from '@/data/special';
import * as store from '@/store';
import { useSave } from '@/store';
import { arrival, T, type ArrivalCtl } from '@/ui/arrival';
import { Btn, CoachHead } from '@/ui/components';
import { useTyped } from '@/ui/typed';
import { flash } from '@/ui/feedback';
import { Sigil } from '@/ui/icons';
import { sys } from '@/ui/overlays';

/** How fast he types, in ms a character: a line is whole in under a second. */
const TYPE = 7;

/** Valcorde saying one line. The line that waits for a tap says so. */
function Coach({ line, waits, onTyped, skip }: { line: string; waits: boolean; onTyped?: () => void; skip: { current: () => boolean } }) {
  const { shown, done, skip: whole } = useTyped(line, { speed: TYPE });
  // True if the tap only finished the line.
  skip.current = () => { if (done) return false; whole(); return true; };
  useEffect(() => { if (done) onTyped?.(); }, [done]);
  return (
    <div class="coachcard coachframe is-hot office__say" aria-live="polite">
      <CoachHead speaking={!done} size={48} />
      <p class="coachcard__line"><span class="sr-only">{line}</span><span aria-hidden="true">{shown}{!done && <span class="caret" />}</span></p>
      {waits && <button type="button" class={`cue office__cue ${done ? 'is-on' : ''}`}>Continue ▸</button>}
    </div>
  );
}

/** The licence, filled in as he speaks. `graded` stamps the grade; `lifted` hides its plate while the Arrival carries its copy away. */
function Licence({ name, reg, graded, lifted }: { name?: string; reg?: string; graded: boolean; lifted?: boolean }) {
  return (
    <div class={`licence office__licence ${graded ? 'is-graded' : ''} ${lifted ? 'is-lifted' : ''}`}>
      {/* The grade's letter behind, as the Licence window's card carries it. */}
      {graded && <RankCrest rank="E" class="licence__crest" />}
      <header>
        <div><span class="label">Hunter Association</span><b>Hunter Licence</b></div>
        <span class="office__grade">{graded && <Sigil rank="E" size={40} />}</span>
      </header>
      <dl>
        <dt>Name</dt><dd class={name ? '' : 'is-none'}>{name || '-- --'}</dd>
        <dt>Guild</dt><dd class="is-none">-- --</dd>
        <dt>Registry No.</dt><dd class={`num ${reg ? '' : 'is-none'}`}>{reg || '-- --'}</dd>
      </dl>
    </div>
  );
}

// ------------------------------------------------------------------ act 1 and 2

type Step = 'splash' | 'desk' | 'handover' | 'cut';

/** What he says before the name: the assessment, then the question the form answers. */
const DESK = [...ASSESSMENT, NAME_PROMPT];
/** The line the grade is stamped on. */
const GRADED = 2;

export function Awakening() {
  const s = useSave();
  const [step, setStep] = useState<Step>(story.seen(s, 'ob-licence') ? 'handover' : 'splash');
  // Once the Arrival's dark has closed over the office, the office goes.
  const [dark, setDark] = useState(false);
  if (step === 'splash') return <Splash onDone={() => setStep('desk')} />;
  // The office stays under the cut until the dark has covered it, so the plate lifts off a real licence.
  return (
    <>
      {!dark && <Office step={step} onIssued={() => setStep('handover')} onLeave={() => setStep('cut')} />}
      {step === 'cut' && <Cut onDark={() => setDark(true)} />}
    </>
  );
}

/** The desk, one place from the first line to the last: the licence over him, and what he waits for under him. A tap anywhere moves him on. */
function Office({ step, onIssued, onLeave }: { step: Step; onIssued: () => void; onLeave: () => void }) {
  const s = useSave();
  const [i, setI] = useState(0);
  const [name, setName] = useState('');
  const [said, setSaid] = useState(false);
  const skip = useRef<() => boolean>(() => false);
  const desk = step === 'desk';
  const asking = desk && i === DESK.length - 1;
  const waits = desk && !asking;
  const tap = () => {
    if (skip.current() || !waits) return;
    sfx.tap();
    if (i + 1 === GRADED) { sfx.ping(); flash(); }
    setI(i + 1);
  };
  const issue = (e: Event) => {
    e.preventDefault();
    const n = name.trim().toUpperCase();
    if (!n) return;
    sfx.success();
    flash();
    store.update((x) => { x.hunter.name = n; x.hunter.regNo = regNo(n); issueKit(x); story.markOnce(x, 'ob-licence'); });
    onIssued();
  };
  let foot: ComponentChildren = null;
  if (asking) {
    foot = (
      <form class="office__form reveal" onSubmit={issue} onClick={(e) => e.stopPropagation()}>
        <label class="label" for="hunter-name">Name for the licence</label>
        <input id="hunter-name" class="input" maxLength={18} placeholder="Enter your name" autoComplete="off" spellcheck={false} enterkeyhint="done"
          value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} autoFocus />
        <Btn kind="primary" size="lg" block type="submit" disabled={!name.trim()} sound="blip">Issue Licence</Btn>
      </form>
    );
  } else if (!desk && said) {
    foot = <Btn kind="primary" size="lg" block class="reveal" disabled={step === 'cut'} onClick={onLeave}>Leave The Office</Btn>;
  }
  return (
    <main class="awaken office" onClick={tap}>
      {/* The name fills in on the licence as it is typed. */}
      <Licence name={desk ? name.trim().toUpperCase() : s.hunter.name} reg={desk ? '' : s.hunter.regNo} graded={!desk || i >= GRADED} lifted={step === 'cut'} />
      <Coach line={desk ? DESK[i] : HANDOVER[0]} waits={waits} skip={skip} onTyped={() => setSaid(!desk)} />
      <div class="office__foot">{foot}</div>
    </main>
  );
}

function Splash({ onDone }: { onDone: () => void }) {
  const [line, setLine] = useState(0);
  const a = useTyped(line >= 1 ? 'Awakening registered.' : '', { speed: 18 });
  const b = useTyped(line >= 2 ? 'Assessment pending.' : '', { speed: 18 });
  useEffect(() => {
    const t = [setTimeout(() => { sfx.blip(); setLine(1); }, 700), setTimeout(() => { sfx.blip(); setLine(2); }, 1500), setTimeout(onDone, 2600)];
    return () => t.forEach(clearTimeout);
  }, []);
  return (
    <main class="awaken awaken--splash" onClick={onDone}>
      <div class="awaken__sigil" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#eafaff" /><stop offset="55%" stop-color="#4fd6ff" /><stop offset="100%" stop-color="#9b6bff" /></linearGradient></defs>
          <polygon points="60,6 107,33 107,87 60,114 13,87 13,33" fill="none" stroke="url(#sg)" stroke-width="3" />
          <polygon points="60,24 91,42 91,78 60,96 29,78 29,42" fill="none" stroke="url(#sg)" stroke-width="1.5" opacity=".55" />
          <path d="M60 36 79 72H41Z" fill="url(#sg)" />
        </svg>
      </div>
      <h1 class="wordmark" aria-label="Arise">ARISE</h1>
      <p class="awaken__sub"><b>Awakening Assessment</b>Hunter Association Regional Office</p>
      <div class="awaken__type"><p>{a.shown}</p><p>{b.shown}</p></div>
    </main>
  );
}

/**
 * The Arrival, then the System's first two windows over what it leaves behind. The hold drives the
 * light: each gong brightens the lock, the seal blows it apart. A hunter who has watched it to the
 * end once may tap through it to the breach.
 */
function Cut({ onDark }: { onDark: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ctl = useRef<ArrivalCtl | null>(null);
  // Before paint, so the plate on the licence and the one the Arrival lifts never show together or not at all.
  useLayoutEffect(() => {
    const plate = document.querySelector('.licence .sigil')?.getBoundingClientRect();
    const from = plate?.width ? { x: plate.left + plate.width / 2, y: plate.top + plate.height / 2, size: plate.width } : null;
    const a = arrival(ref.current!, { from, skippable: story.seen(store.get(), 'ob-arrival') });
    ctl.current = a;
    const gone = setTimeout(onDark, T.dark);
    let live = true;
    (async () => {
      await a.ready;
      if (!live) return;
      store.update((x) => { story.markOnce(x, 'ob-arrival'); });
      await sys({
        title: 'Notification', kind: 'system', center: true,
        lines: ['You have acquired the qualifications to be a <em>Player</em>. Will you accept?'],
        hold: {
          label: 'Hold To Accept', ms: 2600, ticks: 4, holding: 'Accepting…', done: 'Accepted', after: 1100,
          tick: (n, of) => { sfx.awakenGong(n, of); a.charge(n, of); },
          seal: () => { sfx.awakenSeal(); a.seal(); },
        },
      });
      if (!live) return;
      await sys({ title: 'Notification', kind: 'system', center: true, lines: ['Congratulations on becoming a <em>Player</em>.'], actions: [{ label: 'Close', value: true, primary: true }] });
      if (!live) return;
      await a.leave();
      if (!live) return;
      // A Player from here on, and straight into the Practice Gate: the Gates screen waits behind it, with no tour.
      // The Gate opens first, in the same breath, so the Gates screen never shows between.
      void enterGate(PRACTICE_GATE);
      store.update((x) => { x.onboarded = true; story.markOnce(x, 'gates-visited'); story.markOnce(x, story.TOLD); });
    })();
    return () => { live = false; clearTimeout(gone); a.stop(); };
  }, []);
  return <canvas ref={ref} class="arrival" aria-hidden="true" onPointerDown={() => ctl.current?.skip()} />;
}
