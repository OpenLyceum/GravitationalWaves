/**
 * screenViews.test.ts
 *
 * Constructs each ScreenView in the Vitest DOM environment. Catches the
 * "used `this` before `super()`" mistake that fails here before any browser run.
 */

import { Vector2 } from "scenerystack/dot";
import type { ModelViewTransform2 } from "scenerystack/phetcommon";
import { Color, DragListener, Image, KeyboardDragListener, PressListener } from "scenerystack/scenery";
import { describe, expect, it, vi } from "vitest";
import { ChirpModel } from "../src/chirp/model/ChirpModel.js";
import { ChirpScreenView } from "../src/chirp/view/ChirpScreenView.js";
import { SpectrogramNode } from "../src/chirp/view/SpectrogramNode.js";
import GravitationalWavesColors from "../src/GravitationalWavesColors.js";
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

  it("moves the source one degree per key press, and ignores map presses while it is hidden", () => {
    const model = new NetworkModel(false);
    const skyMap = new SkyMapNode(model);
    const listeners = skyMap.children.flatMap((child) => child.inputListeners);
    const keyboard = listeners.find((listener) => listener instanceof KeyboardDragListener)!;
    const mapPress = listeners.find(
      (listener) => listener instanceof PressListener && !(listener instanceof DragListener),
    );
    const delta = (keyboard as KeyboardDragListener).transform as ModelViewTransform2;
    expect(delta.viewToModelDelta(new Vector2(1, -1))).toEqual(new Vector2(1, 1));
    expect((keyboard as KeyboardDragListener).dragDelta).toBe(1);

    const start = model.sourcePositionProperty.value;
    const press = (mapPress as unknown as { _pressListener: (event: unknown) => void })._pressListener;
    const event = { pointer: { point: new Vector2(400, 100) } };
    press(event);
    expect(model.sourcePositionProperty.value).toEqual(start);
    model.showTruthProperty.value = true;
    press(event);
    expect(model.sourcePositionProperty.value).not.toEqual(start);
    skyMap.dispose();
    model.dispose();
  });

  it("refreshes the canvas images when the sky map or the spectrogram changes", () => {
    const context = {
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(4 * width * height) }),
      putImageData: () => undefined,
      beginPath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      stroke: () => undefined,
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    const networkModel = new NetworkModel();
    const chirpModel = new ChirpModel();
    const skyMap = new SkyMapNode(networkModel);
    const spectrogram = new SpectrogramNode(chirpModel, 420, 220);
    const refresh = vi.spyOn(Image.prototype, "invalidateImage");
    try {
      networkModel.detectorEnabledProperties.V1.value = true;
      expect(refresh).toHaveBeenCalled();
      refresh.mockClear();
      chirpModel.newNoise();
      expect(refresh).toHaveBeenCalled();
      refresh.mockClear();
      // The colour key is repainted along with the plot.
      const low = GravitationalWavesColors.spectrogramLowColorProperty;
      const original = low.value;
      low.value = new Color(1, 2, 3);
      expect(refresh.mock.contexts).toContain((spectrogram as unknown as { colorBarImage: Image }).colorBarImage);
      low.value = original;
    } finally {
      skyMap.dispose();
      spectrogram.dispose();
      networkModel.dispose();
      chirpModel.dispose();
      vi.restoreAllMocks();
    }
  });
});
