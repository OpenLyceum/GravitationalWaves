/**
 * ChirpModel tests — SNR orientation, matched recovery, event presets, reset.
 */
import { describe, expect, it, vi } from "vitest";
import { ChirpModel } from "../src/chirp/model/ChirpModel.js";
import { ChirpScreenSummaryContent } from "../src/chirp/view/ChirpScreenSummaryContent.js";
import * as eventLibrary from "../src/common/data/eventLibrary.js";
import { loadEvent } from "../src/common/data/eventLibrary.js";
import { chirpMass } from "../src/common/model/Chirp.js";
import { optimalSnr } from "../src/common/model/MatchedFilter.js";
import { totalAsd } from "../src/common/model/NoiseModel.js";
import {
  CHIRP_DISTANCE_DEFAULT,
  CHIRP_F_LOW,
  CHIRP_M1_DEFAULT,
  CHIRP_M2_DEFAULT,
  ORIENTATION_FACTOR,
} from "../src/GravitationalWavesConstants.js";
import { currentDetails } from "./helpers/screenSummary.js";

vi.mock("../src/common/data/eventLibrary.js", { spy: true });

const chirpToyAsd = (f: number): number =>
  totalAsd(f, { L: 4000, N: 300, powerRatio: 1 }, { seismic: true, thermal: true, shot: true });

describe("ChirpModel", () => {
  it("default optimal SNR is within 10 % of 0.4 × optimalSnr", () => {
    const model = new ChirpModel();
    const mc = chirpMass(CHIRP_M1_DEFAULT, CHIRP_M2_DEFAULT);
    const direct =
      ORIENTATION_FACTOR * optimalSnr(mc, CHIRP_M1_DEFAULT + CHIRP_M2_DEFAULT, CHIRP_DISTANCE_DEFAULT, chirpToyAsd);
    expect(model.optimalSnrProperty.value).toBeGreaterThan(0);
    expect(Math.abs(model.optimalSnrProperty.value - direct) / direct).toBeLessThanOrEqual(0.1);
    model.dispose();
  });

  it("template = signal ⇒ recovered SNR ≈ optimal (±1 %)", () => {
    const model = new ChirpModel();
    model.templateM1Property.value = model.m1Property.value;
    model.templateM2Property.value = model.m2Property.value;
    const opt = model.optimalSnrProperty.value;
    const recovered = model.recoveredSnrProperty.value;
    expect(opt).toBeGreaterThan(0);
    expect(Math.abs(recovered - opt) / opt).toBeLessThanOrEqual(0.01);
    model.dispose();
  });

  it("selecting GW150914 sets detector-frame masses ≈ 38.1 and 33.0", async () => {
    const model = new ChirpModel();
    model.sourceProperty.value = "GW150914";
    // Masses are applied synchronously; strain load is async.
    expect(model.m1Property.value).toBeCloseTo(38.06, 1);
    expect(model.m2Property.value).toBeCloseTo(33.0, 1);
    expect(model.distanceProperty.value).toBeCloseTo(470, 0);
    await new Promise((r) => setTimeout(r, 50));
    model.dispose();
  });

  it("editing a mass slider returns source to custom", () => {
    const model = new ChirpModel();
    model.sourceProperty.value = "GW150914";
    expect(model.sourceProperty.value).toBe("GW150914");
    model.m1Property.value = 40;
    expect(model.sourceProperty.value).toBe("custom");
    expect(model.loadedEventProperty.value).toBeNull();
    model.dispose();
  });

  it("uses both full detector-frame masses for GW190521", () => {
    const model = new ChirpModel();
    model.sourceProperty.value = "GW190521";
    expect(model.m1Property.value).toBeCloseTo(153.504, 6);
    expect(model.m2Property.value).toBeCloseTo(89.232, 6);
    expect(model.fIscoProperty.value).toBeLessThan(CHIRP_F_LOW);
    expect(model.timeInBandProperty.value).toBe(0);
    model.dispose();
  });

  it("starts a short in-band inspiral at the low-frequency cutoff", () => {
    const model = new ChirpModel();
    model.m2Property.value = 100;
    expect(model.m1Property.value).toBe(100);
    expect(model.timeInBandProperty.value).toBeCloseTo(0.028643, 5);
    expect(model.waveformProperty.value.f[0]).toBeCloseTo(CHIRP_F_LOW, 6);
    model.dispose();
  });

  it("samples the lightest allowed signal and template above their inspiral frequencies", () => {
    const model = new ChirpModel();
    model.templateM1Property.value = 1;
    const rateWithLightTemplate = model.waveformProperty.value.sampleRate;
    expect(rateWithLightTemplate / 2).toBeGreaterThan(2198);
    model.m1Property.value = 1;
    const waveform = model.waveformProperty.value;
    expect(waveform.sampleRate).toBe(rateWithLightTemplate);
    expect(waveform.sampleRate / 2).toBeGreaterThan(model.fIscoProperty.value);
    expect(1 / (waveform.t[1]! - waveform.t[0]!)).toBeCloseTo(waveform.sampleRate, 5);
    model.dispose();
  });

  it("clears a scan when the signal inputs change", () => {
    const model = new ChirpModel();
    model.scanTemplates();
    const peak = Math.max(...model.snrScanProperty.value.snr);
    expect(peak).toBeGreaterThan(0);
    model.distanceProperty.value *= 2;
    expect(model.snrScanProperty.value.snr).toHaveLength(0);
    model.scanTemplates();
    expect(Math.max(...model.snrScanProperty.value.snr)).toBeCloseTo(peak / 2, 6);
    model.m1Property.value += 1;
    expect(model.snrScanProperty.value.snr).toHaveLength(0);
    model.dispose();
  });

  it("clears previous strain immediately and ignores a superseded load", async () => {
    const model = new ChirpModel();
    model.sourceProperty.value = "GW150914";
    await loadEvent("GW150914");
    expect(model.loadedEventProperty.value?.id).toBe("GW150914");
    model.sourceProperty.value = "GW170814";
    expect(model.loadedEventProperty.value).toBeNull();
    expect(model.eventLoadingProperty.value).toBe(true);
    model.sourceProperty.value = "GW190521";
    await loadEvent("GW170814");
    expect(model.loadedEventProperty.value?.id).not.toBe("GW170814");
    await loadEvent("GW190521");
    expect(model.loadedEventProperty.value?.id).toBe("GW190521");
    expect(model.eventLoadingProperty.value).toBe(false);
    model.dispose();
  });

  it("reset restores defaults", () => {
    const model = new ChirpModel();
    model.m1Property.value = 50;
    model.m2Property.value = 40;
    model.distanceProperty.value = 1000;
    model.templateM1Property.value = 10;
    model.showHiddenSignalProperty.value = true;
    model.timer.timeProperty.value = 3;
    model.reset();
    expect(model.sourceProperty.value).toBe("custom");
    expect(model.m1Property.value).toBe(CHIRP_M1_DEFAULT);
    expect(model.m2Property.value).toBe(CHIRP_M2_DEFAULT);
    expect(model.distanceProperty.value).toBe(CHIRP_DISTANCE_DEFAULT);
    expect(model.templateM1Property.value).toBe(20);
    expect(model.showHiddenSignalProperty.value).toBe(false);
    expect(model.timer.timeProperty.value).toBe(0);
    model.dispose();
  });

  it("recompute after a slider change finishes under 200 ms", () => {
    const model = new ChirpModel();
    // Warm-up so the timed call is a steady-state slider recompute.
    model.m1Property.value = 35;
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      model.m1Property.value = 36 + i;
      times.push(performance.now() - t0);
    }
    const elapsed = Math.max(...times);
    // Generous CI bound; local desktops are typically ~30–60 ms (match dominates).
    expect(elapsed, `recompute took ${elapsed.toFixed(1)} ms`).toBeLessThan(200);
    model.dispose();
  });

  it("clamps m2 ≤ m1", () => {
    const model = new ChirpModel();
    model.m1Property.value = 25;
    expect(model.m2Property.value).toBeLessThanOrEqual(25);
    model.m2Property.value = 80;
    expect(model.m2Property.value).toBeLessThanOrEqual(model.m1Property.value);
    model.dispose();
  });

  it("clamps template m2 ≤ template m1", () => {
    const model = new ChirpModel();
    model.templateM1Property.value = 15;
    expect(model.templateM2Property.value).toBeLessThanOrEqual(15);
    model.templateM2Property.value = 90;
    expect(model.templateM2Property.value).toBeLessThanOrEqual(model.templateM1Property.value);
    model.dispose();
  });

  it("starts on, and resets to, the initial source given by ?chirpEvent", async () => {
    const model = new ChirpModel("GW170817");
    expect(model.sourceProperty.value).toBe("GW170817");
    expect(model.distanceProperty.value).toBeCloseTo(40, 0);
    model.sourceProperty.value = "custom";
    model.reset();
    expect(model.sourceProperty.value).toBe("GW170817");
    expect(model.distanceProperty.value).toBeCloseTo(40, 0);
    await new Promise((r) => setTimeout(r, 50));
    model.dispose();
  });

  it("gives no SNR, badge value or scan when the inspiral ends below the band (GW190521)", () => {
    const model = new ChirpModel();
    model.scanTemplates();
    expect(model.snrAppliesProperty.value).toBe(true);
    expect(model.snrScanProperty.value.peakSnr).toBeGreaterThan(0);
    model.sourceProperty.value = "GW190521";
    expect(model.snrAppliesProperty.value).toBe(false);
    model.scanTemplates();
    expect(model.snrScanProperty.value.snr).toHaveLength(0);
    const text = new ChirpScreenSummaryContent(model);
    expect(currentDetails(text)).toContain("no SNR");
    text.dispose();
    model.dispose();
  });

  it("reports a failed load, and clears the report on the next selection", async () => {
    const model = new ChirpModel();
    vi.spyOn(eventLibrary, "loadEvent").mockRejectedValueOnce(new Error("offline"));
    model.sourceProperty.value = "GW150914";
    await Promise.resolve();
    await Promise.resolve();
    expect(model.eventLoadFailedProperty.value).toBe(true);
    expect(model.eventLoadingProperty.value).toBe(false);
    expect(model.eventOverlayProperty.value).toBeNull();
    model.sourceProperty.value = "custom";
    expect(model.eventLoadFailedProperty.value).toBe(false);
    vi.restoreAllMocks();
    model.dispose();
  });
});
