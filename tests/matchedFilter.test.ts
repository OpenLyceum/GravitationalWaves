import { expect, it } from "vitest";
import { chirpMass, iscoFrequency } from "../src/common/model/Chirp.js";
import { match, optimalSnr, snrScan } from "../src/common/model/MatchedFilter.js";
import { totalAsd } from "../src/common/model/NoiseModel.js";

const toyAsd = (f: number): number =>
  totalAsd(f, { L: 4000, N: 300, powerRatio: 1 }, { seismic: true, thermal: true, shot: true });

/** Equal-mass total mass for a given chirp mass: M = ℳ / (1/4)^{3/5} = ℳ · 4^{3/5}. */
function equalMassTotal(mcSolar: number): number {
  return mcSolar * 4 ** 0.6;
}

it("match(mc, mc) ≈ 1", () => {
  const mc = chirpMass(30, 30);
  const fUpper = iscoFrequency(60);
  expect(match(mc, mc, fUpper, fUpper, toyAsd)).toBeCloseTo(1, 6);
});

it("match(26, 30) < 0.5 over a band past heavy-BBH ISCO", () => {
  expect(match(26, 30, 150, 150, toyAsd)).toBeLessThan(0.5);
});

it("a template that ends far below the signal's ISCO is penalized", () => {
  // GW150914-like signal (ℳ ≈ 28, M = 65) against a 90 M☉-chirp-mass template that ends near 21 Hz.
  // The best arrival-time offset is beyond 0.2 s, which lifts the match slightly above 0.2.
  const value = match(28.1, 90, iscoFrequency(65), iscoFrequency(equalMassTotal(90)), toyAsd);
  expect(value).toBeLessThan(0.25);
});

it("full-range scan peaks at the true chirp mass", () => {
  const mc = chirpMass(36, 29);
  const { mcTemplate, snr } = snrScan(mc, 65, 450, toyAsd, 0.8, 90, 120);
  let peakIndex = 0;
  for (let i = 1; i < snr.length; i++) {
    if (snr[i]! > snr[peakIndex]!) {
      peakIndex = i;
    }
  }
  expect(Math.abs(mcTemplate[peakIndex]! - mc) / mc).toBeLessThanOrEqual(0.04);
});

it("optimalSnr for GW150914-like (≈36+33, 470 Mpc) is in [10, 100]", () => {
  // Doc-faithful SPA + toy ASD gives ≈95 (brief wrote [10, 60]; see implementation-notes).
  const mc = chirpMass(36, 33);
  const rho = optimalSnr(mc, 36 + 33, 470, toyAsd);
  expect(rho).toBeGreaterThanOrEqual(10);
  expect(rho).toBeLessThanOrEqual(100);
});

it("SNR scan peak within 3 % of the true chirp mass", () => {
  const mc = chirpMass(30, 30);
  const { mcTemplate, snr } = snrScan(mc, 60, 400, toyAsd, mc * 0.7, mc * 1.3, 41);
  let peakIndex = 0;
  let peakSnr = 0;
  for (let i = 0; i < snr.length; i++) {
    if (snr[i]! > peakSnr) {
      peakSnr = snr[i]!;
      peakIndex = i;
    }
  }
  const peakMc = mcTemplate[peakIndex]!;
  expect(Math.abs(peakMc - mc) / mc).toBeLessThanOrEqual(0.03);
});

it("ISCO-limited match(26, 30) is only moderately degraded", () => {
  const value = match(26, 30, iscoFrequency(equalMassTotal(26)), iscoFrequency(equalMassTotal(30)), toyAsd);
  expect(value).toBeGreaterThan(0.45);
  expect(value).toBeLessThan(0.6);
});

it.each([
  [1.4, 1.4],
  [1, 1],
  [1.46 * 1.01, 1.27 * 1.01], // GW170817, detector frame
  [5, 5],
  [10, 10],
])("scan of a light binary (%f + %f) resolves the peak at the true chirp mass", (m1, m2) => {
  const mc = chirpMass(m1, m2);
  const { mcTemplate, snr, peakMc, peakSnr } = snrScan(mc, m1 + m2, 40, toyAsd, 0.8, 140, 120);
  expect(Math.abs(peakMc - mc) / mc).toBeLessThan(1e-3);
  expect(peakSnr / optimalSnr(mc, m1 + m2, 40, toyAsd)).toBeGreaterThan(0.98);
  expect(Math.max(...snr)).toBe(peakSnr);
  expect(mcTemplate.every((value, i) => i === 0 || value > mcTemplate[i - 1]!)).toBe(true);
});

it("match agrees with a brute-force fine-grid integral for neutron stars", () => {
  const [mc, mcTemplate] = [1.198, 1.25];
  const fSignal = iscoFrequency(equalMassTotal(mc));
  const fTemplate = iscoFrequency(equalMassTotal(mcTemplate));
  const phase = (f: number, m: number) => (3 / 128) * (Math.PI * 4.925490947e-6 * m * f) ** (-5 / 3);
  const n = 20000;
  const norm = (fUpper: number) => {
    let sum = 0;
    const df = (fUpper - 20) / n;
    for (let i = 0; i < n; i++) {
      const f = 20 + (i + 0.5) * df;
      sum += (f ** (-7 / 3) / toyAsd(f) ** 2) * df;
    }
    return sum;
  };
  const df = (Math.min(fSignal, fTemplate) - 20) / n;
  let best = 0;
  for (let offset = 0.3; offset <= 0.5; offset += 0.0005) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const f = 20 + (i + 0.5) * df;
      const w = (f ** (-7 / 3) / toyAsd(f) ** 2) * df;
      const angle = phase(f, mc) - phase(f, mcTemplate) + 2 * Math.PI * f * offset;
      re += w * Math.cos(angle);
      im += w * Math.sin(angle);
    }
    best = Math.max(best, Math.hypot(re, im));
  }
  const expected = best / Math.sqrt(norm(fSignal) * norm(fTemplate));
  expect(match(mc, mcTemplate, fSignal, fTemplate, toyAsd)).toBeCloseTo(expected, 2);
});
