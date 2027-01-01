/**
 * Equipment Power beside what is worn, as the Item Bag marks it: ▲ in green for what it gains, ▼ in red for what it
 * loses, `=` for neither. A piece not yet made has a range (`lo` to `hi`): all of it above or below what is worn says so
 * in one mark, and one that could land either way says both.
 */
import { powerGap } from '@/ui/power';

const Mark = ({ up, from, to }: { up: boolean; from: number; to?: number }) => {
  const [a, b] = [powerGap(from), powerGap(to ?? from)];
  return <span class={`piecehero__vs num ${up ? 'is-up' : 'is-down'}`}>{up ? '▲' : '▼'} {a === b || !from ? b : `${a}-${b}`}</span>;
};

export function Versus({ lo, hi = lo, worn }: { lo: number; hi?: number; worn: number }) {
  const [a, b] = [lo - worn, hi - worn];
  const said = a === 0 && b === 0 ? 'the same as what you wear' : a >= 0 ? `${powerGap(b)} above what you wear` : b <= 0 ? `${powerGap(a)} below what you wear` : `between ${powerGap(a)} below and ${powerGap(b)} above what you wear`;
  return (
    <span class="versus" role="img" aria-label={said}>
      {a === 0 && b === 0 ? <span class="piecehero__vs num">=</span>
        : a >= 0 ? <Mark up from={a} to={b} />
          : b <= 0 ? <Mark up={false} from={-b} to={-a} />
            : <><Mark up={false} from={-a} /><Mark up from={b} /></>}
    </span>
  );
}
