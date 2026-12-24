/**
 * gravitationalWavesQueryParameters.ts
 *
 * Sim-specific startup query parameters. This is the single place where every
 * sim-specific query parameter is declared and documented. Public-facing
 * parameters (intended for end users / sharing links) must set `public: true`.
 *
 * ── How to add a query parameter ──────────────────────────────────────────────
 * 1. Add an entry below with a `type`, `defaultValue`, and (if user-facing)
 *    `public: true`. Add `isValidValue` to bound numeric ranges.
 * 2. If it should also be user-editable at runtime, surface it as a preference
 *    in GravitationalWavesPreferencesModel (initialize that Property from this query parameter).
 *
 * Usage: append e.g. `?chirpEvent=GW150914&showTrueSource=false` to the sim URL.
 */

import { logGlobal } from "scenerystack/phet-core";
import { QueryStringMachine } from "scenerystack/query-string-machine";
import { catalogEvents } from "../common/data/eventLibrary.js";
import GravitationalWavesNamespace from "../GravitationalWavesNamespace.js";

const gravitationalWavesQueryParameters = QueryStringMachine.getAll({
  /**
   * Source the Chirp screen opens on (and returns to on Reset All): `custom`
   * for the adjustable model binary, or a bundled GWOSC event id (GW150914,
   * GW170814, GW170817, GW190521, GW200129_065458). A teacher can share a link
   * that lands directly on real strain data (strain plot and spectrogram), e.g. the first detection or the
   * neutron-star merger, instead of asking students to find it in the menu.
   */
  chirpEvent: {
    type: "string",
    defaultValue: "custom",
    public: true,
    validValues: ["custom", ...catalogEvents().map((event) => event.id)],
  },

  /**
   * Whether the Network screen's sky map starts with the true source position
   * revealed. On by default. Set it to false for a localization exercise:
   * students place the source from arrival delays and the credible region alone,
   * then tick "Show true position" to check their answer. While it is hidden, the
   * readouts that depend on it are hidden too, and clicks on the map do not move it.
   */
  showTrueSource: {
    type: "boolean",
    defaultValue: true,
    public: true,
  },

  /**
   * Whether chirp audio is played one octave higher than the true frequency
   * (twice the sample rate). On by default because a stellar-mass inspiral sits
   * at 30–250 Hz, below what laptop speakers reproduce. Turn it off with good
   * speakers or headphones to hear the signal at its real pitch.
   */
  transposeChirpAudio: {
    type: "boolean",
    defaultValue: true,
    public: true,
  },
});

GravitationalWavesNamespace.register("gravitationalWavesQueryParameters", gravitationalWavesQueryParameters);

// Log query parameters (for the console / PhET-iO).
logGlobal("phet.chipper.queryParameters");

export default gravitationalWavesQueryParameters;
