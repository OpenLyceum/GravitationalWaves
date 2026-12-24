import { describe, expect, it } from "vitest";
import { ChirpModel } from "../src/chirp/model/ChirpModel.js";
import { loadEvent } from "../src/common/data/eventLibrary.js";
import { fitWaveform, rotateWaveform } from "../src/common/model/fitWaveform.js";

describe("fitWaveform", () => {
  it("recovers a known time shift and an inverted phase", () => {
    const sampleRate = 2048;
    const at = (offset: number, phase: number) =>
      Float64Array.from({ length: 1024 }, (_, i) => {
        const t = i / sampleRate - offset;
        return Math.exp(-(((t - 0.25) / 0.03) ** 2)) * Math.cos(2 * Math.PI * (100 * t + 150 * t * t) - phase);
      });
    const series = (values: Float64Array) => ({ sampleRate, startTime: 0, values });
    const inPhase = at(0, 0);
    const quadrature = at(0, Math.PI / 2);
    const shift = 20 / sampleRate;
    const data = at(shift, Math.PI);
    const fit = fitWaveform(series(data), series(inPhase), series(quadrature), 0.03);
    expect(fit.timeShift).toBeCloseTo(shift, 6);
    expect(Math.abs(fit.phase)).toBeCloseTo(Math.PI, 2);
    expect(fit.correlation).toBeGreaterThan(0.999);
    expect(rotateWaveform(inPhase, quadrature, Math.PI)[512]).toBeCloseTo(-inPhase[512]!, 9);
  });

  it.each(["GW150914", "GW170814", "GW200129_065458"])("lines the drawn model up with the %s data", async (id) => {
    const model = new ChirpModel();
    model.sourceProperty.value = id;
    await loadEvent(id);
    await Promise.resolve();
    const overlay = model.eventOverlayProperty.value!;
    for (const { data, fit, modelT, modelY } of [overlay.H1, overlay.L1]) {
      // Correlate exactly what is drawn: positive and close to the fitted value.
      let dm = 0;
      let dd = 0;
      let mm = 0;
      modelT.forEach((time, i) => {
        const d = data.values[Math.round((time - data.startTime) * data.sampleRate)];
        if (d !== undefined) {
          dm += d * modelY[i]!;
          dd += d * d;
          mm += modelY[i]! ** 2;
        }
      });
      expect(dm / Math.sqrt(dd * mm)).toBeGreaterThan(0.25);
      expect(dm / Math.sqrt(dd * mm)).toBeCloseTo(fit.correlation, 1);
      expect(Math.abs(fit.timeShift)).toBeLessThan(0.03);
    }
    model.dispose();
  });
});
