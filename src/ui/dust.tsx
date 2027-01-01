/** Dust rising through a light, each mote its own place, size and moment (`.dust`, styles/alive.css); `--dust` colours it. */
const MOTES = Array.from({ length: 12 }, (_, k) => `--x:${24 + ((k * 37) % 53)};--z:${1.5 + (k % 3) * 0.8}px;--t:${7 + (k % 5) * 1.3}s;--w:${-((k * 2.9) % 11)}s`);

export const Dust = ({ n = MOTES.length, color }: { n?: number; color?: string }) => (
  <span class="dust" aria-hidden="true" style={color ? `--dust: ${color}` : undefined}>{MOTES.slice(0, n).map((m, k) => <i key={k} style={m} />)}</span>
);
