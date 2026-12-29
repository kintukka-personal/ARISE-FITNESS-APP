/** The chrome around every screen: the light behind it, the top bar and the nav. */
import { sfx } from '@/audio/audio';
import { classById } from '@/data/classes';
import { upgradeCount } from '@/core/gear';
import { rankOf, xpToNext } from '@/core/progression';
import { canSpend } from '@/core/skilltree';
import { waiting as questsWaiting } from '@/core/quests';
import { licensedRank } from '@/core/licence';
import { waitingAll } from '@/core/shadows';
import { compact } from '@/core/util';
import { useSave } from '@/store';
import { Glyph, Icon, Shard, Sigil } from '@/ui/icons';
import { go, isOpen, route, type Route } from './router';
import { openExchange } from '@/screens/Exchange';
import { openSettings } from '@/screens/Settings';
import { openStatus } from '@/screens/Inventory';
import { Facts } from '@/ui/components';

export function Fx() {
  return (
    <>
      <div class="fx-grid" aria-hidden="true" />
      <div id="fx-flash" class="fx-flash" aria-hidden="true" />
    </>
  );
}

export function TopBar() {
  const s = useSave();
  const need = xpToNext(s.hunter.level);
  const cls = classById(s.hunter.classId);
  const rank = rankOf(s).key;
  const shown = rank === 'N' ? 'N' : licensedRank(s);
  return (
    <header class="topbar">
      <button type="button" class="topbar__rank" aria-label="Open Status" onClick={() => { sfx.tap(); go('inventory'); openStatus(); }}>
        <Sigil rank={shown} size={42} />
      </button>
      <div class="topbar__mid">
        <div class="topbar__who">
          <div class="topbar__name"><Facts items={[s.hunter.name, cls?.name]} /></div>
          <div class="xpbar" role="progressbar" aria-label="XP" aria-valuenow={s.hunter.xp} aria-valuemax={need}>
            <b class="num">Lv.{s.hunter.level}</b>
            <span class="xpbar__track"><i class="xpbar__fill" style={{ transform: `scaleX(${Math.min(1, s.hunter.xp / need)})` }} /></span>
          </div>
        </div>
          <button type="button" class="topbar__purse" aria-label={`${s.wallet.shards} Mana Shards. Open the Exchange`} onClick={() => { sfx.blip(); openExchange(); }}>
            <Shard size={15} /><span class="num">{compact(s.wallet.shards)}</span>
          </button>
          <button type="button" class="topbar__cog" aria-label="Settings" onClick={() => { sfx.blip(); openSettings(); }}>
            <Glyph name="cog" />
          </button>
      </div>
    </header>
  );
}

const TABS: { key: Route; label: string; icon: string }[] = [
  { key: 'inventory', label: 'Inventory', icon: 'bag' },
  { key: 'gates', label: 'Gates', icon: 'gates' },
  { key: 'quests', label: 'Quests', icon: 'quest' },
  { key: 'shadows', label: 'Shadows', icon: 'shadows' },
];

export function NavBar() {
  const s = useSave();
  const r = route.use();
  const badge = (k: Route): string | null => {
    if (k === 'inventory') {
      const n = s.hunter.points + (upgradeCount(s) > 0 ? 1 : 0) + (canSpend(s) ? 1 : 0);
      return n > 0 ? String(n) : null;
    }
    // The day's Daily Quests until the Quests screen has shown them, and a Trial with today's attempt unused.
    if (k === 'quests' && questsWaiting(s)) return String(questsWaiting(s));
    // Shadows that joined since the last visit, and every one waiting to be promoted.
    if (k === 'shadows' && s.shadows.fresh.length + waitingAll(s).length) return String(s.shadows.fresh.length + waitingAll(s).length);
    return null;
  };
  const lock = (k: Route) => !isOpen(s, k);
  const beckon = (k: Route) => (k === 'gates' && !s.seen.includes('gates-visited')) || (k === 'shadows' && isOpen(s, k) && !s.seen.includes('shadows-visited'));
  return (
    <nav class="navbar" aria-label="Main">
      {TABS.map((t) => (
        <button type="button" key={t.key} data-nav={t.key}
          class={`nav__btn ${r === t.key ? 'is-active' : ''} ${lock(t.key) ? 'is-locked' : ''} ${beckon(t.key) ? 'is-beckon' : ''}`}
          aria-current={r === t.key ? 'page' : undefined}
          aria-label={lock(t.key) ? `${t.label}, locked` : t.label}
          onClick={() => { sfx.tap(); go(t.key); }}>
          <Icon name={t.icon} />
          {lock(t.key) && <Glyph name="lock" class="nav__lock" />}
          {badge(t.key) && <span class={`badge ${t.key === 'quests' ? '' : 'is-dot'}`}><span class={t.key === 'quests' ? '' : 'sr-only'}>{badge(t.key)}</span></span>}
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
