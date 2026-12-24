import { describe, expect, it } from "vitest";
import { envelopePoints } from "../src/chirp/view/envelopePoints.js";
import { chirpMass, generateWaveform } from "../src/common/model/Chirp.js";

describe("envelopePoints", () => {
  it("draws a dense chirp as a filled band instead of a false slow oscillation", () => {
    // GW170817-like: 62 Hz to 1.6 kHz, far faster than one sample per drawn column.
    const { t, h } = generateWaveform({ m1: 1.47, m2: 1.28, distanceMpc: 40, sampleRate: 4096, duration: 8 });
    expect(chirpMass(1.47, 1.28)).toBeCloseTo(1.19, 1);
    const columns = 390;
    const tMin = t[0]!;
    const tMax = t[t.length - 1]!;
    const points = envelopePoints(t, h, tMin, tMax, columns);
    expect(points.t.length).toBeLessThanOrEqual(4 * (columns + 1));

    const span = (times: ArrayLike<number>, values: ArrayLike<number>) => {
      const low = new Array<number>(columns + 1).fill(0);
      const high = new Array<number>(columns + 1).fill(0);
      for (let i = 0; i < times.length; i++) {
        const column = Math.floor(((times[i]! - tMin) / (tMax - tMin)) * columns);
        low[column] = Math.min(low[column]!, values[i]!);
        high[column] = Math.max(high[column]!, values[i]!);
      }
      return { low, high };
    };
    expect(span(points.t, points.y)).toEqual(span(t, h));

    // Every column before the merger holds at least one full swing, both ways.
    const drawn = span(points.t, points.y);
    for (let column = 5; column < 380; column++) {
      expect(drawn.high[column]!).toBeGreaterThan(-0.7 * drawn.low[column]!);
    }
    expect(points.t.every((time, i) => i === 0 || time > points.t[i - 1]!)).toBe(true);
  });

  it("keeps a one-sample peak", () => {
    const t = Float64Array.from({ length: 10000 }, (_, i) => i);
    const y = new Float64Array(10000);
    y[5003] = 7;
    expect(Math.max(...envelopePoints(t, y, 0, 9999, 100).y)).toBe(7);
  });

  it("passes a sparse series through and skips non-finite samples", () => {
    expect(envelopePoints([0, 1, 2], [1, Number.NaN, 3], 0, 2, 100)).toEqual({ t: [0, 2], y: [1, 3] });
  });
});
