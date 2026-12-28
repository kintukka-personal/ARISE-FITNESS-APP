/**
 * A Gate's scene, painted: the place behind its card on the board, its brief and its fights. Every Gate has one of
 * its own, drawn from what lives in it (`biomeOf`) and its id, so the same Gate looks the same everywhere and no two
 * look alike. Layers on a canvas, far to near, each darker than the one behind it, over one light source; no image
 * files. Pure drawing: it reads nothing of the save, and no rule reads it.
 */
import type { Dungeon } from '@/core/types';
import { rng, type Rand } from '@/core/util';

export type Shape = 'crypt' | 'cavern' | 'wood' | 'hall' | 'forge' | 'hive' | 'rift';

export interface Biome {
  shape: Shape;
  /** The air at the top, the haze at the horizon, the light itself, and the ground: `r,g,b`. */
  air: string; haze: string; light: string; ground: string;
}

/** What each leading family's Gates look like. */
const BIOMES: Record<string, Biome> = {
  Undead: { shape: 'crypt', air: '10,16,30', haze: '58,92,122', light: '156,214,236', ground: '22,30,44' },
  Beast: { shape: 'wood', air: '8,16,26', haze: '46,84,92', light: '204,226,214', ground: '18,30,32' },
  Goblinoid: { shape: 'cavern', air: '24,13,10', haze: '132,72,30', light: '255,184,96', ground: '42,26,18' },
  Orc: { shape: 'cavern', air: '28,11,9', haze: '140,56,30', light: '255,150,84', ground: '44,22,17' },
  Insectoid: { shape: 'hive', air: '20,16,6', haze: '118,96,28', light: '244,212,94', ground: '38,30,14' },
  Slime: { shape: 'cavern', air: '6,20,18', haze: '34,108,84', light: '136,255,204', ground: '14,36,32' },
  Aquatic: { shape: 'cavern', air: '5,15,28', haze: '28,92,128', light: '126,222,255', ground: '12,30,44' },
  Plant: { shape: 'wood', air: '10,20,12', haze: '62,112,54', light: '210,246,150', ground: '22,34,20' },
  Construct: { shape: 'hall', air: '10,14,30', haze: '56,80,140', light: '150,190,255', ground: '24,30,50' },
  Humanoid: { shape: 'hall', air: '18,14,22', haze: '104,76,92', light: '255,206,170', ground: '34,27,36' },
  Giantkin: { shape: 'hall', air: '14,18,24', haze: '84,104,122', light: '226,238,250', ground: '34,40,48' },
  Chimera: { shape: 'cavern', air: '20,10,24', haze: '108,50,110', light: '248,166,236', ground: '36,20,40' },
  Demon: { shape: 'forge', air: '26,6,9', haze: '146,34,26', light: '255,112,64', ground: '40,14,14' },
  Dragonkin: { shape: 'forge', air: '24,9,6', haze: '156,62,20', light: '255,168,72', ground: '42,20,12' },
  Elemental: { shape: 'rift', air: '10,10,34', haze: '72,70,168', light: '186,196,255', ground: '24,24,56' },
  Aberration: { shape: 'rift', air: '16,6,30', haze: '102,42,150', light: '216,150,255', ground: '30,16,50' },
};

/** The Pale Spire, bone white in the cold, and a Trial, the System's own dark. */
const SPIRE: Biome = { shape: 'hall', air: '14,18,32', haze: '120,140,178', light: '240,246,255', ground: '42,50,68' };
const TRIAL: Biome = { shape: 'rift', air: '14,10,4', haze: '128,92,30', light: '255,222,136', ground: '34,26,14' };

/** The look of a Gate: its leading creatures' (`identity`), the Spire's or a Trial's own. */
export function biomeOf(d: Pick<Dungeon, 'id' | 'identity'> & { trial?: number }): Biome {
  if (d.trial) return TRIAL;
  if (d.id.startsWith('SPR')) return SPIRE;
  return BIOMES[(d.identity ?? '').split('-')[0]] ?? BIOMES.Undead;
}

type G = CanvasRenderingContext2D;
const rgba = (c: string, a: number) => `rgba(${c},${a})`;
/** A colour part of the way to another. */
const mix = (a: string, b: string, k: number) => {
  const x = a.split(',').map(Number), y = b.split(',').map(Number);
  return x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',');
};

/** A pointed arch's outline between two pillars, for a crypt. */
function arch(g: G, x: number, w: number, top: number, base: number) {
  g.beginPath();
  g.moveTo(x, base);
  g.lineTo(x, top + w * 0.6);
  g.quadraticCurveTo(x, top + w * 0.12, x + w / 2, top);
  g.quadraticCurveTo(x + w, top + w * 0.12, x + w, top + w * 0.6);
  g.lineTo(x + w, base);
  g.closePath();
}

/** One layer of the place: `k` 0 is the farthest, 1 the nearest. Drawn in `fill`, out to both edges. */
function layer(g: G, b: Biome, W: number, H: number, hz: number, k: number, fill: string, r: Rand) {
  g.fillStyle = fill;
  const s = H * (0.5 + k * 0.75);
  if (b.shape === 'crypt') {
    // A wall of arches, cut through to the light behind it.
    const w = W * (0.2 + k * 0.24), gap = w * 0.34;
    const off = -r() * w;
    const top = hz - s * (0.62 + k * 0.1);
    g.beginPath();
    g.rect(0, 0, W, hz + 2);
    for (let x = off; x < W + w; x += w + gap) {
      const t = top + r() * s * 0.05;
      // Wound against the wall, so even-odd cuts it out.
      g.moveTo(x, hz + 3); g.lineTo(x, t + w * 0.7);
      g.quadraticCurveTo(x, t + w * 0.16, x + w / 2, t);
      g.quadraticCurveTo(x + w, t + w * 0.16, x + w, t + w * 0.7);
      g.lineTo(x + w, hz + 3); g.closePath();
    }
    g.fill('evenodd');
    // Tombs along the foot.
    for (let i = 0; i < 4 + k * 3; i++) {
      const x = r() * W, tw = H * (0.03 + k * 0.045), th = tw * (1.1 + r());
      arch(g, x, tw, hz - th, hz + 3); g.fill();
    }
  } else if (b.shape === 'wood') {
    // Trunks, leaning, their boughs meeting overhead.
    const n = Math.round(9 - k * 5);
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * W + (r() - 0.5) * W * 0.12;
      const tw = W * (0.018 + k * 0.05) * (0.7 + r() * 0.8), lean = (r() - 0.5) * W * 0.1;
      g.beginPath();
      g.moveTo(x - tw * 1.5, hz + 4);
      g.quadraticCurveTo(x - tw * 0.5, hz - H * 0.12, x - tw * 0.45 + lean, -4);
      g.lineTo(x + tw * 0.45 + lean, -4);
      g.quadraticCurveTo(x + tw * 0.5, hz - H * 0.12, x + tw * 1.5, hz + 4);
      g.closePath(); g.fill();
      for (let j = 0; j < 3; j++) {
        const y = r() * hz * 0.6, d = r() < 0.5 ? -1 : 1, len = W * (0.08 + r() * 0.16);
        g.beginPath(); g.moveTo(x + lean * 0.6, y + tw);
        g.quadraticCurveTo(x + d * len * 0.5 + lean * 0.6, y - tw * 0.4, x + d * len + lean, y - len * 0.45);
        g.quadraticCurveTo(x + d * len * 0.5 + lean * 0.6, y + tw * 0.3, x + lean * 0.6, y + tw * 2);
        g.fill();
      }
    }
    g.beginPath(); g.moveTo(0, 0);
    for (let x = 0; x <= W; x += W / 14) g.lineTo(x, H * (0.03 + k * 0.05) + r() * H * 0.07);
    g.lineTo(W, 0); g.fill();
  } else if (b.shape === 'hall') {
    // Square pillars under a lintel, some broken short.
    const w = W * (0.05 + k * 0.08), gap = W * (0.13 + k * 0.17);
    const lintel = hz - s * 0.78;
    for (let x = -r() * gap; x < W + w; x += w + gap) {
      const broken = r() < 0.24;
      const t = broken ? hz - s * (0.2 + r() * 0.3) : Math.max(-4, lintel);
      g.fillRect(x, t, w, hz - t + 3);
      g.fillRect(x - w * 0.22, hz - H * 0.022, w * 1.44, H * 0.03);
      if (broken) { g.beginPath(); g.moveTo(x, t); g.lineTo(x + w * 0.35, t - w * 0.6); g.lineTo(x + w * 0.6, t - w * 0.1); g.lineTo(x + w, t - w * 0.35); g.lineTo(x + w, t); g.fill(); } else g.fillRect(x - w * 0.25, t, w * 1.5, H * 0.028);
    }
    g.fillRect(0, 0, W, Math.max(0, lintel));
  } else if (b.shape === 'hive') {
    // Webs of resin: tall cells torn open, strands between them.
    const w = W * (0.13 + k * 0.17);
    g.beginPath(); g.rect(0, 0, W, hz + 2);
    for (let y = hz + w * 0.1, row = 0; y > -w; y -= w * 0.92, row++) for (let x = (row % 2 ? -w / 2 : 0) - r() * 6; x < W + w; x += w * 1.12) {
      if (r() < 0.1 + k * 0.08) continue;
      const q = w * (0.4 + r() * 0.13);
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52; const px = x + Math.cos(a) * q * (0.9 + r() * 0.2), py = y + Math.sin(a) * q * 1.12; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
      g.closePath();
    }
    g.fill('evenodd');
  } else {
    // Rock, above and below: a cavern's teeth, a forge's crags, a rift's shards hanging in the air.
    const n = Math.round(12 - k * 5);
    const spike = (up: boolean) => {
      const base = up ? -2 : hz + 3;
      g.beginPath(); g.moveTo(-4, base);
      g.lineTo(-4, up ? H * (0.05 + k * 0.05) : hz - H * 0.03);
      for (let i = 0; i <= n; i++) {
        const x = (i / n) * W;
        const edge = Math.abs(x / W - 0.5) * 2;
        const len = H * (0.05 + edge * edge * (0.2 + k * 0.26) + r() * 0.12) * (up ? 1 : 0.72);
        const a = x - (W / n) * 0.42, z = x + (W / n) * 0.42;
        const y0 = up ? H * (0.03 + k * 0.03) : hz - H * 0.02;
        g.lineTo(a, y0 + (up ? 1 : -1) * r() * H * 0.03);
        g.lineTo(x + (r() - 0.5) * W * 0.03, up ? y0 + len : y0 - len);
        g.lineTo(z, y0 + (up ? 1 : -1) * r() * H * 0.03);
      }
      g.lineTo(W + 4, base); g.closePath(); g.fill();
    };
    spike(true); spike(false);
    if (b.shape === 'rift') for (let i = 0; i < 7; i++) {
      const x = r() * W, y = hz * (0.12 + r() * 0.7), q = H * (0.015 + r() * 0.04) * (0.6 + k);
      g.beginPath(); g.moveTo(x, y - q * 1.8); g.lineTo(x + q, y); g.lineTo(x + q * 0.2, y + q * 2.4); g.lineTo(x - q * 0.8, y + q * 0.3); g.fill();
    }
  }
}

/** The ground: stones running to the light in perspective, cracks where the place burns, water where it is wet. */
function floor(g: G, b: Biome, W: number, H: number, hz: number, cx: number, r: Rand) {
  const f = g.createLinearGradient(0, hz, 0, H);
  f.addColorStop(0, rgba(mix(b.ground, b.haze, 0.62), 1));
  f.addColorStop(0.24, rgba(mix(b.ground, b.haze, 0.2), 1));
  f.addColorStop(1, rgba(mix(b.ground, '0,0,0', 0.55), 1));
  g.fillStyle = f; g.fillRect(0, hz, W, H - hz);
  g.lineWidth = Math.max(1, H * 0.0016);
  g.strokeStyle = rgba(b.light, 0.04);
  for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(cx + i * W * 0.045, hz); g.lineTo(cx + i * W * 0.36, H); g.stroke(); }
  for (let i = 1; i < 9; i++) { const y = hz + (H - hz) * (i / 9) ** 2; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (r() - 0.5) * 3); g.stroke(); }
  if (b.shape === 'forge') {
    for (let i = 0; i < 6; i++) {
      let x = r() * W, y = hz + (H - hz) * (0.12 + r() * 0.8);
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 5; j++) { x += (r() - 0.5) * W * 0.22; y += (r() - 0.3) * H * 0.03; g.lineTo(x, y); }
      g.strokeStyle = rgba(b.light, 0.22); g.lineWidth = H * 0.009; g.stroke();
      g.strokeStyle = rgba('255,232,190', 0.6); g.lineWidth = H * 0.002; g.stroke();
    }
  }
  // The light lying on the floor.
  g.save(); g.translate(cx, hz); g.scale(1, 0.42);
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, W * 0.75);
  pool.addColorStop(0, rgba(b.light, 0.42)); pool.addColorStop(0.4, rgba(b.light, 0.1)); pool.addColorStop(1, rgba(b.light, 0));
  g.fillStyle = pool; g.fillRect(-W, 0, W * 2, H * 2); g.restore();
}

/** Shafts of the light through the haze, behind whatever stands nearest: each many faint wedges, so none has an edge. */
function shafts(g: G, b: Biome, H: number, cx: number, ly: number, r: Rand) {
  g.save(); g.globalCompositeOperation = 'screen';
  const L = H * 1.2;
  const s = g.createRadialGradient(cx, ly, 0, cx, ly, L);
  s.addColorStop(0, rgba(b.light, 0.055)); s.addColorStop(0.55, rgba(b.light, 0.012)); s.addColorStop(1, rgba(b.light, 0));
  g.fillStyle = s;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.14 + r() * 0.72), w = 0.05 + r() * 0.07;
    for (let j = 1; j <= 7; j++) { const q = (w * j) / 7; g.beginPath(); g.moveTo(cx, ly); g.lineTo(cx + Math.cos(a - q) * L, ly + Math.sin(a - q) * L); g.lineTo(cx + Math.cos(a + q) * L, ly + Math.sin(a + q) * L); g.fill(); }
  }
  g.restore();
}

export interface SceneOpts {
  /** Where the ground meets the place, 0 at the top to 1. */
  horizon?: number;
  /** The Gate has turned: its light goes red. */
  red?: boolean;
  /** The boss's chamber: a wound in the air where the light was, and darker for it. */
  boss?: boolean;
}

/** Paint a Gate's scene over the whole of a canvas. */
export function paintScene(c: HTMLCanvasElement, d: Pick<Dungeon, 'id' | 'identity'> & { trial?: number }, o: SceneOpts = {}) {
  const g = c.getContext('2d');
  if (!g || !c.width || !c.height) return;
  const W = c.width, H = c.height;
  const r = rng(`scene|${d.id}`);
  let b = biomeOf(d);
  if (o.red) b = { ...b, air: '26,3,8', haze: '150,16,32', light: '255,72,86', ground: '38,8,14' };
  const hz = H * (o.horizon ?? 0.56);
  const cx = W * (0.36 + r() * 0.28);
  // The air, and the light at its heart.
  const sky = g.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, rgba(b.air, 1)); sky.addColorStop(0.55, rgba(mix(b.air, b.haze, 0.45), 1)); sky.addColorStop(1, rgba(mix(b.haze, b.light, 0.14), 1));
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const ly = hz * (0.5 + r() * 0.18), lr = Math.min(W, H) * (o.boss ? 0.19 : 0.085);
  const glow = g.createRadialGradient(cx, ly, 0, cx, ly, Math.max(W, H) * 0.6);
  glow.addColorStop(0, rgba(b.light, 0.75)); glow.addColorStop(0.16, rgba(b.light, 0.34)); glow.addColorStop(0.5, rgba(b.light, 0.08)); glow.addColorStop(1, rgba(b.light, 0));
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  if (o.boss || b.shape === 'rift') {
    // A wound in the air: a tall sliver, black at its heart, its edge burning.
    for (const [k, a] of [[1.35, 0.25], [1.12, 0.55], [1, 1]] as const) {
      g.beginPath(); g.moveTo(cx, ly - lr * 2.1 * k);
      g.quadraticCurveTo(cx + lr * 0.95 * k, ly - lr * 0.2, cx + lr * 0.1, ly + lr * 2.1 * k);
      g.quadraticCurveTo(cx - lr * 0.95 * k, ly + lr * 0.2, cx, ly - lr * 2.1 * k);
      g.fillStyle = k === 1 ? rgba(mix(b.air, '0,0,0', 0.5), 1) : rgba(b.light, a); g.fill();
    }
  } else {
    const moon = b.shape === 'wood' || b.shape === 'crypt';
    const m = g.createRadialGradient(cx, ly, moon ? lr * 0.92 : 0, cx, ly, lr * (moon ? 1.04 : 1.5));
    m.addColorStop(0, rgba(mix(b.light, '255,255,255', 0.5), moon ? 0.95 : 0.7)); m.addColorStop(1, rgba(b.light, 0));
    g.fillStyle = m; g.beginPath(); g.arc(cx, ly, lr * 1.6, 0, 7); g.fill();
  }
  // The place, far to near.
  for (const k of [0, 0.5, 1]) {
    if (k === 1) shafts(g, b, H, cx, ly, r);
    layer(g, b, W, H, hz, k, rgba(mix(mix(b.haze, b.air, 0.3 + k * 0.45), '0,0,0', k * 0.42), k === 0 ? 0.55 : k === 0.5 ? 0.8 : 0.96), r);
    if (k < 1) { const mist = g.createLinearGradient(0, hz * 0.45, 0, hz); mist.addColorStop(0, rgba(b.haze, 0)); mist.addColorStop(1, rgba(mix(b.haze, b.light, 0.25), 0.42)); g.fillStyle = mist; g.fillRect(0, 0, W, hz + 2); }
  }
  floor(g, b, W, H, hz, cx, r);
  // Mist where the ground meets the place, so no line shows.
  const seam = g.createLinearGradient(0, hz - H * 0.07, 0, hz + H * 0.06);
  const mc = mix(b.haze, b.light, 0.18);
  seam.addColorStop(0, rgba(mc, 0)); seam.addColorStop(0.52, rgba(mc, 0.4)); seam.addColorStop(1, rgba(mc, 0));
  g.fillStyle = seam; g.fillRect(0, hz - H * 0.07, W, H * 0.13);
  // Dust, or sparks where it burns.
  for (let i = 0; i < 46; i++) { g.fillStyle = rgba(b.light, 0.1 + r() * 0.4); g.beginPath(); g.arc(r() * W, r() * H, Math.max(0.5, r() * H * 0.0032), 0, 7); g.fill(); }
  const v = g.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.74);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(1,2,8,0.72)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}
