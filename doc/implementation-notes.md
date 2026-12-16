# Implementation notes — Gravitational Waves

Developer-facing architecture notes for `gravitational-waves`. Physics and data provenance are in [`model.md`](model.md).

## Architecture

Screens: `src/waves/`, `src/interferometer/`, `src/chirp/`, `src/network/`

- Each screen model (`WavesModel`, `InterferometerModel`, `ChirpModel`, `NetworkModel`) composes `src/common/TimeModel.ts`, owns its state and `step` / `reset` / `dispose`, and never imports Scenery; views observe Properties and never integrate physics.
- Colors live in `src/GravitationalWavesColors.ts`; named constants and ranges live in `src/GravitationalWavesConstants.ts`; localized strings live in `src/i18n/` via `StringManager`.
- Preferences shell: `src/preferences/` (`GravitationalWavesPreferencesModel.ts`, `GravitationalWavesPreferencesNode.ts`, `gravitationalWavesQueryParameters.ts` — empty until sim-specific preferences are added).
- Pure physics (no SceneryStack imports) lives in `src/common/model/` — SI units, formulas from `doc/model.md` (`PhysicalConstants.ts`, `testMassDisplacement.ts`, `AntennaPattern.ts`, `Interferometer.ts`, `NoiseModel.ts`, `Chirp.ts`, `MatchedFilter.ts`, `whiten.ts`, `DetectorNetwork.ts`, `SkyLocalization.ts`, `RingBuffer.ts`).
- Real-event strain and coastlines: `src/common/data/` (`dataTypes.ts`, `eventLibrary.ts`) plus `src/common/data/generated/` produced by `npm run build-data` (`scripts/build-data.ts`, `scripts/data/events.json`, `scripts/data/coastlines.ts`). Each event's strain is a lazy Vite chunk under `src/common/data/generated/events/`.
- Audio playback (`src/chirp/view/ChirpAudioPlayer.ts`) uses tambo (`supportsSound: true` in `src/main.ts`) and doubles the buffer playback rate for a one-octave pitch shift.

## Numerical and data notes

- Waveform time origin: **t = 0 is the ISCO cut** (labelled merger). Newtonian τ at that instant is `timeToCoalescence(f_ISCO, ℳ)`, so the inspiral at t ≤ 0 uses τ = τ_ISCO − t.
- `DC_OFFSET_PHASE = 0.05` rad — small fixed fringe offset for a linear DC readout.
- Matched-filter `match` maximizes |∫| over Δt ∈ [−0.2, 0.2] s at 0.5 ms on a ~300-point log grid (keeps a full call under ~20 ms). Each waveform is normalized over its own ISCO band while the overlap runs to the smaller ISCO.
- SPA optimal SNR for an optimally oriented GW150914-like binary against the toy ASD is ≈95; the Chirp screen applies `ORIENTATION_FACTOR = 0.4` (⟨F⟩ = 2/5).
- GWOSC window: 1.5 s ending 0.1 s after catalog GPS was enough for all five events (H1 peaks inside the window).
- Network sky positions are Earth-fixed `(lon, lat)` beneath the source; `src/network/model/networkPresets.ts` converts RA with `subSourceLongitude(ra, gps)` and uses `GW150914_MEASURED_DELAY = 7.3 ms` (re-measured from bundled strain in `tests/networkModel.test.ts`).

## Accessibility, disposal, and testing

- Each screen provides a live `*ScreenSummaryContent`, a `*KeyboardHelpContent`, and explicit wrapper `pdomOrder` with Reset All last.
- `tests/memory-leak.test.ts` checks disposal and garbage collection of `TimeModel`, all four screen models (including verifying they dispose their composed `timer`), and the screen view panels, plots, audio player, and summary nodes.
- Unit tests under `tests/` cover physics (`antenna`, `chirp`, `matchedFilter`, `noise`, `network`, `spectrogram`, `eventData`, `TimeModel`), screen models (`wavesModel`, `interferometerModel`, `chirpModel`, `networkModel`), and screen views (`screenViews`).
- Node >= 26 is required (`node` runs TypeScript scripts directly). Fleet checks also cover `npm run test:fuzz`, `npm run test:soak`, `npm run check:architecture` / `npm run test:architecture`, and `npm run check:unused`.
