/**
 * screenViews.test.ts
 *
 * Constructs each ScreenView in the Vitest DOM environment. Catches the
 * "used `this` before `super()`" mistake that fails here before any browser run.
 */

import { describe, expect, it, vi } from "vitest";
import { ChirpModel } from "../src/chirp/model/ChirpModel.js";
import { ChirpScreenView } from "../src/chirp/view/ChirpScreenView.js";
import { InterferometerModel } from "../src/interferometer/model/InterferometerModel.js";
import { InterferometerScreenView } from "../src/interferometer/view/InterferometerScreenView.js";
import { NetworkModel } from "../src/network/model/NetworkModel.js";
import { ArrivalTracesNode } from "../src/network/view/ArrivalTracesNode.js";
import { NetworkScreenView } from "../src/network/view/NetworkScreenView.js";
import { SkyMapNode } from "../src/network/view/SkyMapNode.js";
import { GravitationalWavesPreferencesModel } from "../src/preferences/GravitationalWavesPreferencesModel.js";
import { WavesModel } from "../src/waves/model/WavesModel.js";
import { WavesScreenView } from "../src/waves/view/WavesScreenView.js";

describe("ScreenViews construct", () => {
  it("WavesScreenView", () => {
    const view = new WavesScreenView(new WavesModel());
    expect(view).toBeDefined();
  });

  it("InterferometerScreenView", () => {
    const view = new InterferometerScreenView(new InterferometerModel());
    expect(view).toBeDefined();
  });

  it("ChirpScreenView", () => {
    const view = new ChirpScreenView(new ChirpModel(), new GravitationalWavesPreferencesModel());
    expect(view).toBeDefined();
  });

  it("NetworkScreenView", () => {
    const view = new NetworkScreenView(new NetworkModel());
    expect(view).toBeDefined();
  });

  it("retains the static network graphics during playback", () => {
    const redrawTraces = vi.spyOn(ArrivalTracesNode.prototype as unknown as { redraw: () => void }, "redraw");
    const repaintHeat = vi.spyOn(SkyMapNode.prototype as unknown as { paintHeat: () => void }, "paintHeat");
    const rebuildRings = vi.spyOn(SkyMapNode.prototype as unknown as { rebuildRings: () => void }, "rebuildRings");
    const model = new NetworkModel();
    const traces = new ArrivalTracesNode(model);
    const skyMap = new SkyMapNode(model);
    try {
      model.detectorEnabledProperties.V1.value = true;
      for (const spy of [redrawTraces, repaintHeat, rebuildRings]) {
        expect(spy).toHaveBeenCalled();
        spy.mockClear();
      }
      const initialPlayhead = model.playheadProperty.value;
      model.timer.isPlayingProperty.value = true;
      model.step(0.1);
      model.step(0.1);
      expect(model.playheadProperty.value).not.toBe(initialPlayhead);
      for (const spy of [redrawTraces, repaintHeat, rebuildRings]) {
        expect(spy).not.toHaveBeenCalled();
      }
    } finally {
      traces.dispose();
      skyMap.dispose();
      model.dispose();
      vi.restoreAllMocks();
    }
  });
});
