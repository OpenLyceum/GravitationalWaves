import { describe, expect, it } from "vitest";
import { SpectrogramNode } from "../src/chirp/view/SpectrogramNode.js";
import type { SpectrogramResult } from "../src/chirp/view/spectrogramCompute.js";

function paint(width: number, spec: SpectrogramResult): number[] {
  const state = { canvas: { width, height: 1 }, tMin: 0, tMax: 1 };
  const { paintPower } = SpectrogramNode.prototype as unknown as {
    paintPower: (this: typeof state, context: CanvasRenderingContext2D, spec: SpectrogramResult) => void;
  };
  const data = new Uint8ClampedArray(width * 4);
  const context = {
    createImageData: () => ({ data }),
    putImageData: () => undefined,
  } as unknown as CanvasRenderingContext2D;
  paintPower.call(state, context, spec);
  return Array.from({ length: width }, (_, index) => data[index * 4]! + data[index * 4 + 1]! + data[index * 4 + 2]!);
}

const base = { nFreq: 1, t0: 0.25, dt: 0.25, fMin: 20, fMax: 500, freqs: Float64Array.of(20) };

describe("Spectrogram raster", () => {
  it("distinguishes powers below one on the relative dB scale", () => {
    const output = paint(2, { ...base, dt: 0.5, nTime: 2, power: Float64Array.of(0.01, 0.1) });
    expect(output[1]).toBeGreaterThan(output[0]!);
  });

  it("places a power peak at its FFT window center", () => {
    const output = paint(100, { ...base, nTime: 3, power: Float64Array.of(100, 1, 1) });
    expect(output[25]).toBeGreaterThan(output[0]!);
    expect(output[25]).toBeGreaterThan(output[75]!);
  });
});
