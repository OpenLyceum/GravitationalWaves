/**
 * MatchedFilter.ts
 *
 * Stationary-phase optimal SNR and template match (see doc/model.md, Screen 3).
 */

import { iscoFrequency } from "./Chirp.js";
import { logFrequencyGrid } from "./NoiseModel.js";
import { C, MPC, T_SUN } from "./PhysicalConstants.js";

function chirpTime(mcSolar: number): number {
  return T_SUN * mcSolar;
}

/** Stationary-phase Fourier amplitude |h̃(f)|. */
function stationaryPhaseAmplitude(f: number, mcSolar: number, distanceMpc: number): number {
  const tMc = chirpTime(mcSolar);
  const D = distanceMpc * MPC;
  return Math.sqrt(5 / 24) * Math.PI ** (-2 / 3) * (C / D) * tMc ** (5 / 6) * f ** (-7 / 6);
}

/** Stationary-phase phase Ψ(f; ℳ) = (3/128) (π T_ℳ f)^{-5/3}. */
function stationaryPhase(f: number, mcSolar: number): number {
  return (3 / 128) * (Math.PI * chirpTime(mcSolar) * f) ** (-5 / 3);
}

/** Trapezoidal integral of y over a (possibly irregular) x grid. */
function trapz(x: Float64Array, y: Float64Array): number {
  let sum = 0;
  for (let i = 1; i < x.length; i++) {
    const x0 = x[i - 1] ?? 0;
    const x1 = x[i] ?? 0;
    const y0 = y[i - 1] ?? 0;
    const y1 = y[i] ?? 0;
    sum += 0.5 * (y0 + y1) * (x1 - x0);
  }
  return sum;
}

/**
 * Optimal SNR ρ_opt from the stationary-phase inspiral, integrating on a log
 * grid of at least 400 points from fLow to f_ISCO.
 */
export function optimalSnr(
  mcSolar: number,
  totalMassSolar: number,
  distanceMpc: number,
  asd: (f: number) => number,
  fLow = 20,
): number {
  const fIsco = iscoFrequency(totalMassSolar);
  if (!(fIsco > fLow)) {
    return 0;
  }
  const freqs = logFrequencyGrid(fLow, fIsco, 400);
  const integrand = new Float64Array(freqs.length);
  for (let i = 0; i < freqs.length; i++) {
    const f = freqs[i] ?? fLow;
    const hTilde = stationaryPhaseAmplitude(f, mcSolar, distanceMpc);
    const hn = asd(f);
    integrand[i] = (hTilde * hTilde) / (hn * hn);
  }
  return Math.sqrt(4 * trapz(freqs, integrand));
}

/** Noise-weighted norm ∫_{fLow}^{fUpper} f^{-7/3} / h_n² df of a leading-order inspiral (amplitude dropped). */
function inspiralNorm(fUpper: number, asd: (f: number) => number, fLow: number): number {
  if (!(fUpper > fLow)) {
    return 0;
  }
  const freqs = logFrequencyGrid(fLow, fUpper, 300);
  const weight = new Float64Array(freqs.length);
  for (let i = 0; i < freqs.length; i++) {
    const f = freqs[i] ?? fLow;
    const hn = asd(f);
    weight[i] = f ** (-7 / 3) / (hn * hn);
  }
  return trapz(freqs, weight);
}

/** Fewest and most frequency nodes used by the match integral. */
const MATCH_MIN_NODES = 160;
const MATCH_MAX_NODES = 2400;

/** Largest departure (rad) of the template phase from its straight-line segments. */
const MATCH_PHASE_TOLERANCE = 0.1;

/** Trial arrival-time offsets, then golden-section steps around the best one. */
const MATCH_OFFSET_TRIALS = 48;
const MATCH_OFFSET_REFINEMENTS = 18;

const GOLDEN = (Math.sqrt(5) - 1) / 2;

/**
 * |∫ w(f) e^{i φ(f)} df| with w and φ linear between nodes and each segment integrated
 * exactly, so the result stays right when φ turns through many cycles within a segment.
 */
function oscillatoryIntegral(freqs: Float64Array, weight: Float64Array, phase: Float64Array, slope: number): number {
  let re = 0;
  let im = 0;
  let f0 = freqs[0] ?? 0;
  let w0 = weight[0] ?? 0;
  let p0 = (phase[0] ?? 0) + slope * f0;
  let c0 = Math.cos(p0);
  let s0 = Math.sin(p0);
  for (let i = 1; i < freqs.length; i++) {
    const f1 = freqs[i] ?? 0;
    const w1 = weight[i] ?? 0;
    const p1 = (phase[i] ?? 0) + slope * f1;
    const c1 = Math.cos(p1);
    const s1 = Math.sin(p1);
    const df = f1 - f0;
    const delta = p1 - p0;
    if (Math.abs(delta) < 1e-3) {
      re += 0.5 * df * (w0 * c0 + w1 * c1);
      im += 0.5 * df * (w0 * s0 + w1 * s1);
    } else {
      // ∫₀¹ (w₀ + Δw s) e^{i(p₀ + δ s)} ds = (w₁E₁ − w₀E₀)/(iδ) + Δw (E₁ − E₀)/δ²
      const dw = (w1 - w0) / (delta * delta);
      re += df * ((w1 * s1 - w0 * s0) / delta + dw * (c1 - c0));
      im += df * ((w0 * c0 - w1 * c1) / delta + dw * (s1 - s0));
    }
    f0 = f1;
    w0 = w1;
    p0 = p1;
    c0 = c1;
    s0 = s1;
  }
  return Math.hypot(re, im);
}

/**
 * Normalized match between a signal (chirp mass `mc`, ending at `fUpperSignal`) and a
 * template (`mcTemplate`, ending at `fUpperTemplate`), maximized over arrival-time offset
 * and over phase (absolute value).
 *
 * The phase difference is κ f^{-5/3}, so an offset Δt lines the two waveforms up at the
 * frequency where 2πΔt = (5/3) κ f^{-8/3}. The search runs over that frequency, which
 * covers every useful offset (many seconds for neutron stars) without a fixed limit.
 *
 * The overlap is integrated where both waveforms exist (up to the smaller ISCO); the
 * normalization uses each waveform's own full norm, so a template that ends early is
 * penalized for the signal power it cannot cover.
 */
export function match(
  mc: number,
  mcTemplate: number,
  fUpperSignal: number,
  fUpperTemplate: number,
  asd: (f: number) => number,
  fLow = 20,
): number {
  const fUpper = Math.min(fUpperSignal, fUpperTemplate);
  if (!(fUpper > fLow)) {
    return 0;
  }
  const denom = Math.sqrt(inspiralNorm(fUpperSignal, asd, fLow) * inspiralNorm(fUpperTemplate, asd, fLow));
  if (!(denom > 0)) {
    return 0;
  }

  // Choose the node spacing so straight-line phase segments stay within tolerance at
  // fLow, where κ f^{-5/3} bends most: error ≈ (40/9) |ΔΨ| (Δln f)² / 8.
  const phaseAtLow = stationaryPhase(fLow, mc) - stationaryPhase(fLow, mcTemplate);
  const logStep = Math.sqrt((8 * MATCH_PHASE_TOLERANCE) / ((40 / 9) * Math.max(Math.abs(phaseAtLow), 1e-9)));
  const nodes = Math.min(MATCH_MAX_NODES, Math.max(MATCH_MIN_NODES, 1 + Math.ceil(Math.log(fUpper / fLow) / logStep)));
  const freqs = logFrequencyGrid(fLow, fUpper, nodes);
  const weight = new Float64Array(nodes);
  const phaseDiff = new Float64Array(nodes);
  for (let i = 0; i < nodes; i++) {
    const f = freqs[i] ?? fLow;
    const hn = asd(f);
    weight[i] = f ** (-7 / 3) / (hn * hn);
    phaseDiff[i] = phaseAtLow * (f / fLow) ** (-5 / 3);
  }

  const logRange = Math.log(fUpper / fLow);
  /** Overlap when the two waveforms are lined up at frequency fLow·e^{x·logRange}. */
  const overlapAt = (x: number): number => {
    const slope = ((5 / 3) * phaseAtLow * Math.exp((-8 / 3) * x * logRange)) / fLow;
    return oscillatoryIntegral(freqs, weight, phaseDiff, slope);
  };

  let best = 0;
  let bestX = 0;
  for (let i = 0; i <= MATCH_OFFSET_TRIALS; i++) {
    const x = i / MATCH_OFFSET_TRIALS;
    const value = overlapAt(x);
    if (value > best) {
      best = value;
      bestX = x;
    }
  }
  let lo = Math.max(0, bestX - 1 / MATCH_OFFSET_TRIALS);
  let hi = Math.min(1, bestX + 1 / MATCH_OFFSET_TRIALS);
  let x1 = hi - GOLDEN * (hi - lo);
  let x2 = lo + GOLDEN * (hi - lo);
  let v1 = overlapAt(x1);
  let v2 = overlapAt(x2);
  for (let i = 0; i < MATCH_OFFSET_REFINEMENTS; i++) {
    best = Math.max(best, v1, v2);
    if (v1 > v2) {
      hi = x2;
      x2 = x1;
      v2 = v1;
      x1 = hi - GOLDEN * (hi - lo);
      v1 = overlapAt(x1);
    } else {
      lo = x1;
      x1 = x2;
      v1 = v2;
      x2 = lo + GOLDEN * (hi - lo);
      v2 = overlapAt(x2);
    }
  }
  return Math.min(1, Math.max(best, v1, v2) / denom);
}

export type SnrScanResult = {
  /** Template chirp masses in increasing order; denser around the peak. */
  readonly mcTemplate: Float64Array;
  readonly snr: Float64Array;
  /** Chirp mass and SNR of the best template (0 when the scan is empty). */
  readonly peakMc: number;
  readonly peakSnr: number;
};

/** Templates on each side of the current best in one refinement pass. */
const SCAN_REFINE_HALF_COUNT = 8;

/** Stop refining when neighbouring templates differ by less than this phase (rad) at fLow. */
const SCAN_PHASE_RESOLUTION = 0.5;

/**
 * Scan recovered SNR = ρ_opt × match over template chirp masses.
 *
 * A coarse log grid of `nTemplates` covers the whole range. Each pass then adds templates
 * between the neighbours of the best one, until neighbouring templates are nearly
 * indistinguishable: a light binary turns through thousands of radians in band, so its
 * peak is far narrower than any affordable uniform grid.
 *
 * Each template is equal-mass with the scanned chirp mass; the integration stops at the
 * smaller of the signal's and the template's ISCO frequencies.
 */
export function snrScan(
  mcSolar: number,
  totalMassSolar: number,
  distanceMpc: number,
  asd: (f: number) => number,
  mcTemplateMin: number,
  mcTemplateMax: number,
  nTemplates: number,
  fLow = 20,
): SnrScanResult {
  const rhoOpt = optimalSnr(mcSolar, totalMassSolar, distanceMpc, asd, fLow);
  const fIsco = iscoFrequency(totalMassSolar);
  const evaluate = (mc: number) => ({
    mc,
    // Equal-mass: ℳ = (1/4)^{3/5} M ⇒ M = ℳ · 4^{3/5}.
    snr: rhoOpt * match(mcSolar, mc, fIsco, iscoFrequency(mc * 4 ** 0.6), asd, fLow),
  });

  const scan = Array.from(logFrequencyGrid(mcTemplateMin, mcTemplateMax, nTemplates), evaluate);
  const bestIndex = () => scan.reduce((best, entry, i) => (entry.snr > (scan[best]?.snr ?? 0) ? i : best), 0);

  let peak = bestIndex();
  while (rhoOpt > 0) {
    const centre = scan[peak]?.mc ?? mcTemplateMin;
    const below = scan[peak - 1]?.mc ?? centre;
    const above = scan[peak + 1]?.mc ?? centre;
    const phaseSpan = stationaryPhase(fLow, below) - stationaryPhase(fLow, above);
    if (!(phaseSpan > SCAN_PHASE_RESOLUTION)) {
      break;
    }
    for (let i = 1; i < SCAN_REFINE_HALF_COUNT; i++) {
      const fraction = i / SCAN_REFINE_HALF_COUNT;
      if (below < centre) {
        scan.push(evaluate(below + (centre - below) * fraction));
      }
      if (above > centre) {
        scan.push(evaluate(centre + (above - centre) * fraction));
      }
    }
    scan.sort((a, b) => a.mc - b.mc);
    peak = bestIndex();
  }

  return {
    mcTemplate: Float64Array.from(scan, (entry) => entry.mc),
    snr: Float64Array.from(scan, (entry) => entry.snr),
    peakMc: rhoOpt > 0 ? (scan[peak]?.mc ?? 0) : 0,
    peakSnr: scan[peak]?.snr ?? 0,
  };
}
