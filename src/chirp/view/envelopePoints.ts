/**
 * envelopePoints.ts
 *
 * Reduces a dense time series to a polyline that covers the same pixels. Keeping every
 * n-th sample would alias: a chirp faster than the drawn rate would seem to slow down.
 */

type Samples = Float64Array | readonly number[];

export type EnvelopePoints = { readonly t: readonly number[]; readonly y: readonly number[] };

/**
 * For each of `columns` equal time bins between tMin and tMax, keeps the first, lowest,
 * highest and last samples in time order, so oscillations too fast to resolve are drawn as
 * a filled band of the right height. Series already sparser than that pass through whole.
 */
export function envelopePoints(t: Samples, y: Samples, tMin: number, tMax: number, columns: number): EnvelopePoints {
  const outT: number[] = [];
  const outY: number[] = [];
  const n = Math.min(t.length, y.length);
  const keep = (i: number) => {
    outT.push(t[i] ?? 0);
    outY.push(y[i] ?? 0);
  };
  const isUsable = (i: number) => Number.isFinite(t[i]) && Number.isFinite(y[i]);

  if (n <= 4 * columns || !(tMax > tMin)) {
    for (let i = 0; i < n; i++) {
      if (isUsable(i)) {
        keep(i);
      }
    }
    return { t: outT, y: outY };
  }

  let column = Number.NaN;
  let first = -1;
  let last = -1;
  let low = -1;
  let high = -1;
  const flush = () => {
    if (first < 0) {
      return;
    }
    const picked = [first, Math.min(low, high), Math.max(low, high), last];
    picked.forEach((index, k) => {
      if (k === 0 || index !== picked[k - 1]) {
        keep(index);
      }
    });
  };
  for (let i = 0; i < n; i++) {
    if (!isUsable(i)) {
      continue;
    }
    const value = y[i] ?? 0;
    const sampleColumn = Math.floor((((t[i] ?? 0) - tMin) / (tMax - tMin)) * columns);
    if (sampleColumn !== column) {
      flush();
      column = sampleColumn;
      first = i;
      low = i;
      high = i;
    } else {
      if (value < (y[low] ?? 0)) {
        low = i;
      }
      if (value > (y[high] ?? 0)) {
        high = i;
      }
    }
    last = i;
  }
  flush();
  return { t: outT, y: outY };
}
