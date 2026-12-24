# Implementation notes — Gravitational Waves

Developer-facing architecture notes for `gravitational-waves`. Physics and data provenance are in [`model.md`](model.md).

## Architecture

Screens: `src/waves/`, `src/interferometer/`, `src/chirp/`, `src/network/`

- Each screen model (`WavesModel`, `InterferometerModel`, `ChirpModel`, `NetworkModel`) composes `src/common/TimeModel.ts`, owns its state and `step` / `reset` / `dispose`, and never imports Scenery; views observe Properties and never integrate physics.
- Colors live in `src/GravitationalWavesColors.ts`; named constants and ranges live in `src/GravitationalWavesConstants.ts`; localized strings live in `src/i18n/` via `StringManager`.
- Preferences: `src/preferences/` (`gravitationalWavesQueryParameters.ts` → `GravitationalWavesPreferencesModel.ts` → `GravitationalWavesPreferencesNode.ts`). See [Query parameters and preferences](#query-parameters-and-preferences).
- Pure physics (no SceneryStack imports) lives in `src/common/model/` — SI units, formulas from `doc/model.md` (`PhysicalConstants.ts`, `testMassDisplacement.ts`, `AntennaPattern.ts`, `Interferometer.ts`, `NoiseModel.ts`, `Chirp.ts`, `MatchedFilter.ts`, `whiten.ts`, `DetectorNetwork.ts`, `SkyLocalization.ts`, `RingBuffer.ts`).
- Real-event strain and coastlines: `src/common/data/` (`dataTypes.ts`, `eventLibrary.ts`) plus `src/common/data/generated/` produced by `npm run build-data` (`scripts/build-data.ts`, `scripts/data/events.json`, `scripts/data/coastlines.ts`). Each event's strain is a lazy Vite chunk under `src/common/data/generated/events/`.
- Audio playback (`src/chirp/view/ChirpAudioPlayer.ts`) uses tambo (`supportsSound: true` in `src/main.ts`) and doubles the buffer playback rate for a one-octave pitch shift unless the `transposeChirpAudio` preference is off.

## Query parameters and preferences

All sim-specific query parameters are declared and documented in `src/preferences/gravitationalWavesQueryParameters.ts`. All are `public`.

| Parameter | Type | Default | Effect | Live preference? |
|---|---|---|---|---|
| `chirpEvent` | string (`custom` or a bundled GWOSC id) | `custom` | Source the Chirp screen opens on and returns to on Reset All. `ChirpScreen` passes it to `new ChirpModel(initialSource)`. | No — startup preset; the play-area source menu changes it live. |
| `showTrueSource` | boolean | `true` | Initial (and Reset All) state of the Network sky map's "Show true position" checkbox. While it is hidden, the pointing error, responses and inside/outside text are hidden and map clicks are ignored. `NetworkScreen` passes it to `new NetworkModel(showTruth)`. | No — startup state; the play-area checkbox changes it live. |
| `transposeChirpAudio` | boolean | `true` | Plays chirp audio one octave above its true pitch (`CHIRP_AUDIO_PITCH_FACTOR`). Off plays at the true rate. | Yes — `transposeChirpAudioProperty` in Preferences → Simulation, read by `ChirpAudioPlayer` at each play. |

Example: `?chirpEvent=GW170817&showTrueSource=false&transposeChirpAudio=false`.

## Key design decisions

- Waveform time origin: **t = 0 is the ISCO cut** (labelled merger). Newtonian τ at that instant is `timeToCoalescence(f_ISCO, ℳ)`, so the inspiral at t ≤ 0 uses τ = τ_ISCO − t.
- `DC_OFFSET_PHASE = 0.05` rad — small fixed fringe offset for a linear DC readout.
- Matched-filter `match` searches the time offset by the frequency at which it lines the waveforms up, and integrates piecewise-linear phase exactly on 160–2400 log-spaced nodes, so it stays accurate for neutron-star binaries (about 1 ms per call). `snrScan` refines around its best template; a full scan takes about 0.1 s. Each waveform is normalized over its own ISCO band while the overlap runs to the smaller ISCO.
- SPA optimal SNR for an optimally oriented GW150914-like binary against the toy ASD is ≈95; the Chirp screen applies `ORIENTATION_FACTOR = 0.4` (⟨F⟩ = 2/5).
- GWOSC window: 1.5 s ending 0.1 s after catalog GPS was enough for all five events (H1 peaks inside the window).
- `TimeSeriesPlot` draws long series through `envelopePoints` (first/min/max/last sample per pixel column). Do not replace it with every-n-th-sample decimation: that aliases neutron-star chirps.
- Real events: `ChirpModel.eventOverlayProperty` holds the decoded strain plus the model fitted per detector (`src/common/model/fitWaveform.ts`). The strain plot, spectrogram and GWOSC credit follow it; the d(t) plot always shows the simulated detector.
- Network presets keep the event's SNRs, sensitivities and delays while only the event's own detectors are switched off or on. Any other edit returns to Custom and sets `replacedPresetProperty`, which the view shows and announces.
- Network sky positions are Earth-fixed `(lon, lat)` beneath the source; `src/network/model/networkPresets.ts` converts RA with `subSourceLongitude(ra, gps)` and uses `GW150914_MEASURED_DELAY = 7.3 ms` (re-measured from bundled strain in `tests/networkModel.test.ts`).

## Accessibility

- Each screen provides a live `*ScreenSummaryContent`, a `*KeyboardHelpContent`, and explicit wrapper `pdomOrder` with Reset All last.

## Testing

- `tests/memory-leak.test.ts` checks disposal and garbage collection of `TimeModel`, all four screen models (including verifying they dispose their composed `timer`), and the screen view panels, plots, audio player, and summary nodes.
- Unit tests under `tests/` (`npm test`) cover physics (`antenna`, `chirp`, `matchedFilter`, `noise`, `network`, `spectrogram`, `eventData`, `TimeModel`), screen models (`wavesModel`, `interferometerModel`, `chirpModel`, `networkModel`), and screen views (`screenViews`).
