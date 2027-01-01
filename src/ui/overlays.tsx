/**
 * Everything that sits above a screen: System windows (queued, one at a
 * time), sheets (stacked), the spotlight tour, and toasts. The Android back
 * button unwinds them top-down through one stack.
 */
import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import { createStore } from '@/store';
import * as store from '@/store';
import { buzz, flash } from './feedback';
import { Rail, SysHead, type FrameKind } from './frame';
import { CoachHead } from './components';
import { Glyph, SystemMark, Sign } from './icons';
import { SYSTEM_KINDS } from './system';

// ------------------------------------------------------------------ back stack

const backStack: { id: number; fn: () => boolean | void }[] = [];
let backSeq = 0;

export function pushBack(fn: () => boolean | void): () => void {
  const id = ++backSeq;
  backStack.push({ id, fn });
  return () => {
    const i = backStack.findIndex((b) => b.id === id);
    if (i >= 0) backStack.splice(i, 1);
  };
}

/** Unwind one layer. False when there was nothing to close. */
export function back(): boolean {
  const top = backStack[backStack.length - 1];
  if (!top) return false;
  top.fn();
  return true;
}

function useBack(fn: () => boolean | void, active = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => (active ? pushBack(() => ref.current()) : undefined), [active]);
}

// ------------------------------------------------------------------ System windows

export type Kind = 'system' | 'coach' | 'danger' | 'gold' | 'gates' | 'shadow' | 'gear' | 'redgate' | 'app';

export interface Action { label: string; value: unknown; primary?: boolean; danger?: boolean }

export interface Hold {
  label: string;
  ms?: number;
  ticks?: number;
  holding?: string;
  done?: string;
  /** What the button finishes on when `decide` says the act did not take. */
  failed?: string;
  tick?: (step: number, of: number) => void;
  /** How far the hold has got, 0 to 1, as it goes and as it falls back: what stands behind it moves with it. */
  charge?: (f: number) => void;
  seal?: () => void;
  /** The sound of it not taking. */
  fail?: () => void;
  after?: number;
  /** The value the window resolves with once the hold completes. */
  value?: unknown;
}

export interface WinOpts {
  title?: string;
  kind?: Kind;
  lines?: string[];
  center?: boolean;
  actions?: Action[];
  hold?: Hold;
  /** Extra content under the lines; receives `close`. */
  body?: (close: (v: unknown) => void) => VNode | null;
  glyph?: string;
  /** Whether the lines type out. Default true. */
  typed?: boolean;
}

/** `above`: opened from a sheet that itself stands over a window, so it is told there, before the one beneath. */
interface Queued extends WinOpts { id: number; above: boolean; resolve: (v: unknown) => void }

/** What a linked name in a window opens (`system.blueprintLink`). The app sets it: a window knows no screen. */
export const links: { blueprint?: (defId: string) => void } = {};

const windows = createStore<Queued[]>([]);
let winSeq = 0;

export function sys(o: WinOpts): Promise<unknown> {
  return new Promise((resolve) => windows.set([...windows.get(), { ...o, id: ++winSeq, above: sheets.get().some((s) => s.over), resolve }]));
}

export async function confirm(title: string, html: string, ok = 'Confirm', danger = false): Promise<boolean> {
  const v = await sys({
    title, kind: 'app', lines: [html], typed: false,
    actions: [{ label: 'Cancel', value: false }, { label: ok, value: true, primary: !danger, danger }],
  });
  return v === true;
}

export const windowOpen = () => windows.get().length > 0;

/** Resolves once no System window is showing or queued. */
export function whenIdle(): Promise<void> {
  if (!windows.get().length) return Promise.resolve();
  return new Promise((resolve) => {
    const off = windows.subscribe(() => {
      if (windows.get().length) return;
      off();
      // Let anything chained after the last window queue its own first.
      setTimeout(() => (windows.get().length ? whenIdle().then(resolve) : resolve()), 250);
    });
  });
}

const BUZZ: Partial<Record<Kind, number[]>> = {
  danger: [40, 60, 120], gold: [20, 40, 20, 40, 60], gear: [14, 30, 22, 30, 70], gates: [26, 40, 20, 40, 90], shadow: [60, 90, 30, 60, 140], redgate: [60, 40, 160],
};

const strip = (html: string) => html.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

function Typed({ lines, fast, onDone, skipRef }: { lines: string[]; fast: boolean; onDone: () => void; skipRef: { current: () => void } }) {
  const [at, setAt] = useState(0);
  const [chars, setChars] = useState(0);
  const plain = lines.map(strip);
  useEffect(() => {
    if (at >= lines.length) { sfx.stopTicker(); onDone(); return; }
    sfx.startTicker();
    const speed = fast ? 1 : 15;
    const len = plain[at].length;
    let n = 0;
    const t = setInterval(() => {
      n += fast ? 8 : 1;
      if (n >= len) { clearInterval(t); setChars(0); setAt((a) => a + 1); return; }
      setChars(n);
    }, speed);
    skipRef.current = () => { clearInterval(t); setChars(0); setAt((a) => a + 1); };
    return () => { clearInterval(t); sfx.stopTicker(); };
  }, [at]);
  // Every line holds its place from the first letter, so the window never grows as it speaks.
  return (
    <>
      {lines.map((l, i) => (
        <p key={i} class={`syswin__line ${i === at ? 'is-typing' : i > at ? 'is-unsaid' : ''}`}>
          <span class="syswin__whole" dangerouslySetInnerHTML={{ __html: l }} />
          {i === at && <span class="syswin__typed" aria-hidden="true">{plain[i].slice(0, chars)}<span class="caret" /></span>}
        </p>
      ))}
    </>
  );
}

/**
 * Hold to confirm. `decide`, when given, settles the act the moment the hold completes, so the button
 * can finish on what happened: lit green on `done`, or red and shaken on `failed`. `onFire` follows a
 * beat later either way.
 */
export function HoldButton({ hold, onFire, disabled, decide }: { hold: Hold; onFire: () => void; disabled?: boolean; decide?: () => boolean }) {
  const [p, setP] = useState(0);
  const [state, setState] = useState<'idle' | 'holding' | 'done' | 'failed'>('idle');
  const raf = useRef(0);
  const ms = hold.ms ?? 2400;
  const ticks = hold.ticks ?? 6;
  const start = (e: Event) => {
    e.preventDefault();
    if (disabled || state === 'done' || state === 'failed') return;
    // Capture the pointer so a layout shift under the finger cannot cancel the hold.
    const pe = e as PointerEvent;
    if (pe.pointerId !== undefined) (e.currentTarget as Element).setPointerCapture?.(pe.pointerId);
    setState('holding');
    const t0 = performance.now();
    let ticked = 0;
    const step = (now: number) => {
      const f = Math.min(1, (now - t0) / ms);
      setP(f);
      hold.charge?.(f);
      const n = Math.floor(f * ticks);
      while (ticked < n && ticked < ticks) {
        ticked++;
        (hold.tick ?? sfx.signTick)(ticked, ticks);
        buzz(7);
      }
      if (f >= 1) {
        const took = decide ? decide() : true;
        setState(took ? 'done' : 'failed');
        if (took) {
          (hold.seal ?? sfx.sealed)();
          buzz([24, 44, 130]);
          flash();
        } else {
          (hold.fail ?? sfx.shadowLost)();
          buzz([70, 50, 70, 50, 160]);
          flash('danger');
        }
        setTimeout(onFire, hold.after ?? 620);
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  const stop = () => {
    if (state !== 'holding') return;
    cancelAnimationFrame(raf.current);
    setState('idle');
    setP(0);
    hold.charge?.(0);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <button
      type="button"
      class={`holdbtn ${state === 'done' ? 'is-done' : ''} ${state === 'failed' ? 'is-failed' : ''} ${state === 'holding' ? 'is-holding' : ''}`}
      disabled={disabled}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && start(e)}
      onKeyUp={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span class="holdbtn__fill" style={{ transform: `scaleX(${p})` }} />
      <span class="holdbtn__label">{state === 'done' ? hold.done ?? 'Done' : state === 'failed' ? hold.failed ?? 'Failed' : state === 'holding' ? hold.holding ?? 'Hold…' : hold.label}</span>
    </button>
  );
}

function SysWindow({ w }: { w: Queued }) {
  const [typedDone, setTypedDone] = useState(w.typed === false);
  const skip = useRef<() => void>(() => {});
  const fast = store.get().settings.fastText;
  const kind = w.kind ?? 'system';
  const close = (v: unknown) => {
    windows.set(windows.get().filter((x) => x.id !== w.id));
    w.resolve(v);
  };
  useEffect(() => {
    sfx.window(kind);
    const pattern = BUZZ[kind];
    buzz(pattern ?? [18, 30, 60]);
    if (kind === 'danger') flash('danger');
  }, []);
  useBack(() => {
    if (!typedDone) { skip.current(); return; }
    if (w.hold) return;
    const acts = w.actions ?? [{ label: 'Close', value: true }];
    const out = acts.find((a) => a.value === false) ?? (acts.length === 1 ? acts[0] : null);
    // A window whose body holds its own buttons closes on back with nothing chosen.
    if (out) close(out.value);
    else if (!acts.length) close(null);
  });
  const actions = w.actions ?? [{ label: 'Close', value: true, primary: true }];
  const body = (
    <>
      <div class="syswin__body">
        {w.typed === false
          ? (w.lines ?? []).map((l, i) => <p key={i} class="syswin__line" dangerouslySetInnerHTML={{ __html: l }} />)
          : <Typed lines={w.lines ?? []} fast={fast} onDone={() => setTypedDone(true)} skipRef={skip} />}
        {w.body && <div key={String(typedDone)} class={`syswin__more ${typedDone ? '' : 'is-unsaid'}`} inert={!typedDone}>{w.body(close)}</div>}
      </div>
      {(w.hold || actions.length > 0) && (
        <footer class={`syswin__foot ${typedDone ? '' : 'is-unsaid'}`} inert={!typedDone}>
          {w.hold
            ? <HoldButton hold={w.hold} onFire={() => close(w.hold!.value ?? true)} />
            : actions.map((a) => (
              <button type="button" key={a.label} class={`btn ${a.primary ? 'btn--primary' : ''} ${a.danger ? 'btn--danger' : ''}`}
                onClick={(e) => { e.stopPropagation(); sfx.tap(); close(a.value); }}>{a.label}</button>
            ))}
        </footer>
      )}
    </>
  );
  const onTap = (e: MouseEvent) => {
    const to = (e.target as Element).closest<HTMLElement>('[data-blueprint]')?.dataset.blueprint;
    if (to) { sfx.tap(); links.blueprint?.(to); } else if (!typedDone) skip.current();
  };
  return (
    <div class={`sysgate ${w.above ? 'is-above' : ''}`} role="dialog" aria-modal="true" aria-label={w.title ?? 'Notification'}>
      <div class="sysgate__scrim" />
      {SYSTEM_KINDS.includes(kind)
        // The System's own window: its frame, its icon box and header box, its glass.
        ? (
          <div class={`syswin sysframe sysframe--${kind} ${w.center ? 'is-center' : ''}`} onClick={onTap}>
            <Rail at="top" />
            <div class="sysframe__glass syswin__glass">
              <SysHead title={w.title ?? 'Notification'} icon={w.glyph ? <Sign name={w.glyph} /> : undefined} />
              {body}
            </div>
            <Rail at="bottom" />
          </div>
        )
        // Valcorde, the app and the other voices keep frames of their own.
        : (
          <div class={`syswin syswin--${kind} ${kind === 'coach' ? 'coachframe' : ''} ${w.center ? 'is-center' : ''}`} onClick={onTap}>
            {kind === 'coach'
              // Valcorde's channel: his head, no header word, never the System's circled mark.
              ? <CoachHead speaking={!typedDone} size={44} />
              : (
                <header class="syswin__head">
                  <span class="syswin__glyph" aria-hidden="true">{w.glyph ? <Sign name={w.glyph} /> : '!'}</span>
                  <h2 class="syswin__title">{w.title ?? 'Notification'}</h2>
                </header>
              )}
            {body}
          </div>
        )}
    </div>
  );
}

function WindowHost() {
  const q = windows.use();
  const top = q.find((w) => !w.above);
  const above = q.find((w) => w.above);
  return <>{top && <SysWindow key={top.id} w={top} />}{above && <SysWindow key={above.id} w={above} />}</>;
}

// ------------------------------------------------------------------ sheets

export type Tone = 'mana' | 'verdant' | 'ember' | 'arcane' | 'gold';

interface SheetOpts {
  /** Its header. A function is read on every render, for a header that counts something the sheet changes. */
  title: string | (() => string);
  tone?: Tone;
  render: (close: () => void) => ComponentChildren;
  onClose?: () => void;
  action?: { label: string; icon: string; onClick: () => void };
  /**
   * A System screen (Inventory, an item card) is drawn in the System's frame, its title in a header
   * box. `icon` fills the icon box beside it; null leaves the box out.
   */
  system?: { icon?: ComponentChildren; kind?: FrameKind };
  /** In a System sheet, what stands inside its header box at the far right: a hunter's favourite star. */
  extra?: () => ComponentChildren;
  /**
   * A System sheet headed by a banner of its own in place of its header box (the brief's, the hunter and
   * their condition), the close beside it. The title still names the sheet to a screen reader.
   */
  banner?: () => ComponentChildren;
  /** A moment, not a page: the whole screen, dark, with nothing of what is behind it (a Shadow raised, a piece forged). */
  stage?: boolean;
}
/** `over`: opened from a System window, and so standing over it, as does every sheet opened from that one. */
interface OpenSheet extends SheetOpts { id: number; over: boolean }

const sheets = createStore<OpenSheet[]>([]);
let sheetSeq = 0;

export function openSheet(o: SheetOpts): () => void {
  const id = ++sheetSeq;
  sheets.set([...sheets.get(), { ...o, id, over: windowOpen() }]);
  return () => closeSheet(id);
}

function closeSheet(id: number) {
  const s = sheets.get().find((x) => x.id === id);
  sheets.set(sheets.get().filter((x) => x.id !== id));
  s?.onClose?.();
}

export const closeAllSheets = () => sheets.get().forEach((s) => closeSheet(s.id));

function Sheet({ s, top }: { s: OpenSheet; top: boolean }) {
  const close = () => { sfx.tap(); closeSheet(s.id); };
  useBack(close, top);
  // Re-render with the save so sheet contents stay live.
  store.useSave();
  const title = typeof s.title === 'function' ? s.title() : s.title;
  const tools = (
    <>
      {s.action && <button type="button" class="iconbtn" aria-label={s.action.label} title={s.action.label} onClick={s.action.onClick}><Glyph name={s.action.icon} /></button>}
      <button type="button" class="iconbtn" aria-label="Close" onClick={close}><Glyph name="close" /></button>
    </>
  );
  if (s.system) {
    return (
      <div class={`sheet ${top ? 'is-top' : ''} ${s.stage ? 'is-stage' : ''} ${s.over ? 'is-over' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div class="sheet__scrim" onClick={close} />
        <section class={`sheet__panel sysframe sysframe--${s.system.kind ?? 'system'}`}>
          <Rail at="top" />
          <div class="sysframe__glass sheet__glass">
            {s.banner
              ? <header class="sysbanner">{s.banner()}<span class="sysbanner__tools">{tools}</span></header>
              : <SysHead title={title} icon={s.system.icon} tools={tools} extra={s.extra?.()} />}
            <div class="sheet__body">{s.render(close)}</div>
          </div>
          <Rail at="bottom" />
        </section>
      </div>
    );
  }
  return (
    <div class={`sheet ${top ? 'is-top' : ''}`} data-tone={s.tone ?? 'mana'} role="dialog" aria-modal="true" aria-label={title}>
      <div class="sheet__scrim" onClick={close} />
      <section class="sheet__panel">
        <header class="sheet__head">
          <h2 class="sheet__title">{title}</h2>
          {tools}
        </header>
        <div class="sheet__body">{s.render(close)}</div>
      </section>
    </div>
  );
}

function SheetHost() {
  const list = sheets.use();
  return <>{list.map((s, i) => <Sheet key={s.id} s={s} top={i === list.length - 1} />)}</>;
}

// ------------------------------------------------------------------ toasts

type ToastKind = 'good' | 'bad' | 'warn' | 'xp';
const toasts = createStore<{ id: number; msg: string; kind?: ToastKind }[]>([]);
let toastSeq = 0;

export function toast(msg: string, kind?: ToastKind) {
  const id = ++toastSeq;
  toasts.set([...toasts.get().slice(-5), { id, msg, kind }]);
  if (toasts.get()[0].id === id) said = performance.now();
  sayNext();
}

/** One at a time: each stands `STAYS` alone, and gives way after `BRIEFLY` to one waiting behind it. */
const STAYS = 2600;
const BRIEFLY = 1100;
let said = 0;
let due = 0;
function sayNext() {
  clearTimeout(due);
  const [t, ...rest] = toasts.get();
  if (!t) return;
  due = window.setTimeout(() => {
    toasts.set(toasts.get().filter((x) => x.id !== t.id));
    said = performance.now();
    sayNext();
  }, Math.max(0, said + (rest.length ? BRIEFLY : STAYS) - performance.now()));
}

function ToastHost() {
  const [t] = toasts.use();
  // Over a window, it is said at the foot, clear of the window's name and its close.
  const low = sheets.use().length > 0;
  return (
    <div class={`toasts ${low ? 'is-low' : ''}`} aria-live="polite">
      {t && <div key={t.id} class={`toast toast--${t.kind ?? 'info'}`}>{t.msg}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ spotlight tour

export interface TourStep { at?: string; say: string }
/** Who walks the player through: the System, Valcorde, or the interface teaching (`app`), as its own windows do. */
export interface Tour { who: 'system' | 'coach' | 'app'; title: string; steps: TourStep[] }

const tours = createStore<(Tour & { resolve: () => void }) | null>(null);

/** A spotlight walkthrough. It waits for any System window to finish first. */
export async function tour(t: Tour): Promise<void> {
  await whenIdle();
  if (tours.get()) return;
  return new Promise((resolve) => tours.set({ ...t, resolve }));
}

function TourView({ t }: { t: Tour & { resolve: () => void } }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = t.steps[i];
  const end = () => { tours.set(null); t.resolve(); };
  const next = () => { sfx.tap(); if (i + 1 >= t.steps.length) end(); else setI(i + 1); };
  useBack(end);
  useLayoutEffect(() => {
    const el = step.at ? (document.querySelector(`.sheet.is-top [data-tour="${step.at}"]`) ?? document.querySelector(`[data-tour="${step.at}"]`)) : null;
    if (!el) { setRect(null); return; }
    el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    const measure = () => setRect(el.getBoundingClientRect());
    measure();
    const r = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(r); window.removeEventListener('resize', measure); };
  }, [i]);
  useEffect(() => { sfx.blip(); buzz(10); }, []);
  const pad = 8;
  const vh = window.innerHeight;
  const below = rect ? rect.bottom + pad + 14 : 0;
  const cardTop = !rect ? undefined : below + 200 < vh ? below : undefined;
  const cardBottom = rect && cardTop === undefined ? Math.max(12, vh - rect.top + pad + 14) : undefined;
  return (
    <div class="tour" onClick={next} role="dialog" aria-label={t.title}>
      <div class={`tour__mask tour__mask--${t.who}`} style={rect
        ? { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }
        : { left: '50%', top: '40%', width: 0, height: 0 }} />
      <div class={`tour__card tour__card--${t.who} ${t.who === 'coach' ? 'coachframe' : ''}`} style={rect ? { top: cardTop, bottom: cardBottom } : { bottom: 'calc(var(--nav-h) + 24px)' }}>
        {t.who === 'coach'
          ? <div class="tour__head tour__head--coach"><CoachHead speaking size={32} />{t.steps.length > 1 && <span class="tour__count">{i + 1}/{t.steps.length}</span>}</div>
          : t.who === 'app'
          ? <header class="tour__head tour__head--app"><b>Tutorial</b>{t.steps.length > 1 && <span class="tour__count">{i + 1}/{t.steps.length}</span>}</header>
          : (
            <header class="tour__head">
              <SystemMark size={28} />
              <b>Notification</b>
              {t.steps.length > 1 && <span class="tour__count">{i + 1}/{t.steps.length}</span>}
            </header>
          )}
        <h3 class="tour__title">{t.title}</h3>
        <p class="tour__say">{step.say}</p>
        <footer class="tour__foot">
          <button type="button" class="btn btn--sm btn--ghost" onClick={(e) => { e.stopPropagation(); end(); }}>Close</button>
          <span class="tour__cue">{i + 1 >= t.steps.length ? 'Tap to finish' : 'Tap to continue'} ▸</span>
        </footer>
      </div>
    </div>
  );
}

function TourHost() {
  const t = tours.use();
  return t ? <TourView key={t.title} t={t} /> : null;
}

export const tourOpen = () => !!tours.get();

export function Overlays() {
  return (
    <>
      <SheetHost />
      <TourHost />
      <WindowHost />
      <ToastHost />
    </>
  );
}
