/**
 * GravitationalWavesPreferencesModel.ts
 *
 * Model for the simulation-specific preferences shown in Preferences →
 * Simulation. Each preference Property takes its initial value from the
 * corresponding query parameter in gravitationalWavesQueryParameters.
 *
 * The sim's one live preference is whether chirp audio is transposed up one
 * octave. The startup-only parameters (chirpEvent, showTrueSource) are read by
 * the screens that own those settings.
 */

import { BooleanProperty } from "scenerystack/axon";
import type { Tandem } from "scenerystack/tandem";
import GravitationalWavesNamespace from "../GravitationalWavesNamespace.js";
import gravitationalWavesQueryParameters from "./gravitationalWavesQueryParameters.js";

export class GravitationalWavesPreferencesModel {
  /** Whether chirp audio plays one octave above its true pitch. */
  public readonly transposeChirpAudioProperty: BooleanProperty;

  public constructor(tandem?: Tandem) {
    this.transposeChirpAudioProperty = new BooleanProperty(
      gravitationalWavesQueryParameters.transposeChirpAudio,
      tandem ? { tandem: tandem.createTandem("transposeChirpAudioProperty") } : undefined,
    );
  }

  public reset(): void {
    this.transposeChirpAudioProperty.reset();
  }
}

GravitationalWavesNamespace.register("GravitationalWavesPreferencesModel", GravitationalWavesPreferencesModel);
