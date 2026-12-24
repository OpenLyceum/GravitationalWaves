/**
 * fitWaveform.ts
 *
 * Lines a model waveform up with measured data: finds the arrival time and phase that
 * match best, as a matched filter does (see doc/model.md, "Model overlay on real events").
 */

export type SampledSeries = {
  readonly sampleRate: number;
  /** Time of the first sample (s). */
  readonly startTime: number;
  readonly values: Float64Array;
};

export type WaveformFit = {
  /** Add this to a model time to get the data time (s). */
  readonly timeShift: number;
  /** Phase by which the model is rotated (rad); π means the detector recorded it inverted. */
  readonly phase: number;
  /** Correlation of the fitted model with the data over the model's duration (0–1). */
  readonly correlation: number;
};

/** Linear interpolation of a series; zero outside its span. */
function sampleAt(series: SampledSeries, time: number): number {
  const x = (time - series.startTime) * series.sampleRate;
  const i = Math.floor(x);
  if (i < 0 || i + 1 >= series.values.length) {
    return 0;
  }
  const fraction = x - i;
  return (series.values[i] ?? 0) * (1 - fraction) + (series.values[i + 1] ?? 0) * fraction;
}

/** The model rotated by `phase`: cos φ · in-phase + sin φ · quadrature. */
export function rotateWaveform(inPhase: Float64Array, quadrature: Float64Array, phase: number): Float64Array {
  const cos = Math.cos(phase);
  const sin = Math.sin(phase);
  return inPhase.map((value, i) => cos * value + sin * (quadrature[i] ?? 0));
}

/**
 * Best time shift within ±maxShift (one data sample at a time) and best phase for a model
 * given by its in-phase and 90° components, which must share one time axis.
 */
export function fitWaveform(
  data: SampledSeries,
  inPhase: SampledSeries,
  quadrature: SampledSeries,
  maxShift: number,
): WaveformFit {
  const n = data.values.length;
  const dt = 1 / data.sampleRate;
  const maxLag = Math.floor(maxShift * data.sampleRate);

  // The model on the data's time grid, with room to slide by ±maxLag samples.
  const modelI = new Float64Array(n + 2 * maxLag);
  const modelQ = new Float64Array(n + 2 * maxLag);
  let first = modelI.length;
  let last = -1;
  for (let i = 0; i < modelI.length; i++) {
    const time = data.startTime + (i - maxLag) * dt;
    const a = sampleAt(inPhase, time);
    const b = sampleAt(quadrature, time);
    modelI[i] = a;
    modelQ[i] = b;
    if (a !== 0 || b !== 0) {
      first = Math.min(first, i);
      last = i;
    }
  }

  let best: WaveformFit = { timeShift: 0, phase: 0, correlation: 0 };
  let bestPower = 0;
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let di = 0;
    let dq = 0;
    let ii = 0;
    let qq = 0;
    let iq = 0;
    let dd = 0;
    // Data sample k lines up with model sample k + maxLag − lag.
    const offset = maxLag - lag;
    for (let k = Math.max(0, first - offset); k <= Math.min(n - 1, last - offset); k++) {
      const d = data.values[k] ?? 0;
      const a = modelI[k + offset] ?? 0;
      const b = modelQ[k + offset] ?? 0;
      di += d * a;
      dq += d * b;
      ii += a * a;
      qq += b * b;
      iq += a * b;
      dd += d * d;
    }
    // Both components have the same amplitude, so rotate them as a pair.
    const phase = Math.atan2(dq, di);
    const cos = Math.cos(phase);
    const sin = Math.sin(phase);
    const overlap = cos * di + sin * dq;
    const norm = cos * cos * ii + 2 * cos * sin * iq + sin * sin * qq;
    const power = norm > 0 ? (overlap * overlap) / norm : 0;
    if (power > bestPower && dd > 0) {
      bestPower = power;
      best = { timeShift: lag * dt, phase, correlation: Math.sqrt(power / dd) };
    }
  }
  return best;
}
