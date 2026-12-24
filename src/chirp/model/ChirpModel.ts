/**
 * ChirpModel.ts
 *
 * Screen model for the Chirp screen: inspiral waveform, whitened detector output,
 * matched filtering, and optional real-event overlays from GWOSC.
 */
import { BooleanProperty, DerivedProperty, NumberProperty, Property, type TReadOnlyProperty } from "scenerystack/axon";
import type { TModel } from "scenerystack/joist";
import {
  type CatalogEvent,
  type DetectorStrain,
  EVENT_BAND_HIGH_HZ,
  EVENT_BAND_LOW_HZ,
  type LoadedEvent,
} from "../../common/data/dataTypes.js";
import { catalogEvents, decodeStrain, detectorFrameMasses, loadEvent } from "../../common/data/eventLibrary.js";
import {
  chirpMass,
  generateWaveform,
  inspiralDuration,
  iscoFrequency,
  ringdownFrequency,
  type Waveform,
} from "../../common/model/Chirp.js";
import { fitWaveform, rotateWaveform, type SampledSeries, type WaveformFit } from "../../common/model/fitWaveform.js";
import { match, optimalSnr, type SnrScanResult, snrScan } from "../../common/model/MatchedFilter.js";
import { totalAsd } from "../../common/model/NoiseModel.js";
import { whiteNoise, whitenedSignal } from "../../common/model/whiten.js";
import { TimeModel } from "../../common/TimeModel.js";
import {
  CHIRP_DETECTION_SNR,
  CHIRP_DISTANCE_DEFAULT,
  CHIRP_DISTANCE_RANGE,
  CHIRP_EVENT_FIT_MAX_SHIFT_S,
  CHIRP_F_LOW,
  CHIRP_M1_DEFAULT,
  CHIRP_M2_DEFAULT,
  CHIRP_MASS_RANGE,
  CHIRP_MAX_DURATION_S,
  CHIRP_NOISE_SEED_DEFAULT,
  CHIRP_SAMPLE_RATE,
  CHIRP_SNR_SCAN_MAX_MC,
  CHIRP_SNR_SCAN_MIN_MC,
  CHIRP_SNR_SCAN_TEMPLATES,
  CHIRP_TEMPLATE_M1_DEFAULT,
  CHIRP_TEMPLATE_M2_DEFAULT,
  ORIENTATION_FACTOR,
  STEP_DT,
  TIME_SPEED_MULTIPLIERS,
} from "../../GravitationalWavesConstants.js";

/** Source selector: custom parameters or a catalog event id. */
export type ChirpSourceId = "custom" | string;

const EMPTY_WAVEFORM: Waveform = {
  sampleRate: CHIRP_SAMPLE_RATE,
  t: new Float64Array(0),
  h: new Float64Array(0),
  hQuadrature: new Float64Array(0),
  f: new Float64Array(0),
  mergerIndex: 0,
};

const EMPTY_SCAN: SnrScanResult = {
  mcTemplate: new Float64Array(0),
  snr: new Float64Array(0),
  peakMc: 0,
  peakSnr: 0,
};

/** One detector's real data and the whitened model fitted to it in time and phase. */
export type EventTrace = {
  readonly data: SampledSeries;
  readonly fit: WaveformFit;
  /** Fitted model, on the data's time axis and limited to the data's frequency band. */
  readonly modelT: Float64Array;
  readonly modelY: Float64Array;
};

/** Real data of the selected event, ready to draw. */
export type EventOverlay = { readonly H1: EventTrace; readonly L1: EventTrace };

/** Toy detector ASD used for SNR / whitening on this screen (all terms on). */
const chirpToyAsd = (f: number): number =>
  totalAsd(f, { L: 4000, N: 300, powerRatio: 1 }, { seismic: true, thermal: true, shot: true });

export class ChirpModel implements TModel {
  public readonly timer = new TimeModel({
    initiallyPlaying: false,
    timeSpeedMultipliers: TIME_SPEED_MULTIPLIERS,
  });

  public readonly catalog: readonly CatalogEvent[] = catalogEvents();

  public readonly sourceProperty: Property<ChirpSourceId>;
  public readonly m1Property: NumberProperty;
  public readonly m2Property: NumberProperty;
  public readonly distanceProperty: NumberProperty;
  public readonly templateM1Property: NumberProperty;
  public readonly templateM2Property: NumberProperty;
  public readonly noiseSeedProperty: NumberProperty;

  public readonly showL1Property: BooleanProperty;
  public readonly showHiddenSignalProperty: BooleanProperty;
  public readonly showTemplateProperty: BooleanProperty;
  public readonly showFrequencyTrackProperty: BooleanProperty;

  /** Catalog event strain when an event source is selected and finished loading. */
  public readonly loadedEventProperty: Property<LoadedEvent | null>;
  /** Real data with the fitted model; null whenever loadedEventProperty is null. */
  public readonly eventOverlayProperty: Property<EventOverlay | null>;
  public readonly eventLoadingProperty: BooleanProperty;
  /** True when the selected event's strain could not be loaded. */
  public readonly eventLoadFailedProperty: BooleanProperty;

  public readonly chirpMassProperty: NumberProperty;
  public readonly timeInBandProperty: NumberProperty;
  public readonly fIscoProperty: NumberProperty;
  public readonly fRingProperty: NumberProperty;
  /**
   * Whether the inspiral reaches the detector band. The SNR counts the inspiral only, so
   * when this is false (very heavy binaries) the SNR Properties are 0 and carry no meaning.
   */
  public readonly snrAppliesProperty: BooleanProperty;
  public readonly optimalSnrProperty: NumberProperty;
  public readonly matchProperty: NumberProperty;
  public readonly recoveredSnrProperty: NumberProperty;
  /** Catalog network SNR of the selected event; null for a custom source. */
  public readonly catalogNetworkSnrProperty: Property<number | null>;

  public readonly waveformProperty: Property<Waveform>;
  public readonly whitenedSignalProperty: Property<Float64Array>;
  public readonly noiseProperty: Property<Float64Array>;
  public readonly dataProperty: Property<Float64Array>;
  public readonly templateWhitenedProperty: Property<Float64Array>;
  public readonly snrScanProperty: Property<SnrScanResult>;

  /**
   * Playhead time on the waveform axis (seconds before merger, negative during
   * inspiral). Driven by TimeModel; wraps over the displayed window.
   */
  public readonly playheadProperty: NumberProperty;

  public readonly isDetectedProperty: TReadOnlyProperty<boolean>;

  /** Source selected at startup and restored by reset(). */
  private readonly initialSource: ChirpSourceId;
  private applyingSource = false;
  private syncingMasses = false;
  private loadGeneration = 0;
  private readonly unlinkMassGuards: () => void;
  private readonly unlinkSource: () => void;
  private readonly unlinkRecompute: () => void;
  private readonly unlinkPlayhead: () => void;
  private readonly disposeDerived: () => void;

  public constructor(initialSource: ChirpSourceId = "custom") {
    this.initialSource = initialSource;
    this.sourceProperty = new Property<ChirpSourceId>("custom");
    this.m1Property = new NumberProperty(CHIRP_M1_DEFAULT, { range: CHIRP_MASS_RANGE });
    this.m2Property = new NumberProperty(CHIRP_M2_DEFAULT, { range: CHIRP_MASS_RANGE });
    this.distanceProperty = new NumberProperty(CHIRP_DISTANCE_DEFAULT, { range: CHIRP_DISTANCE_RANGE });
    this.templateM1Property = new NumberProperty(CHIRP_TEMPLATE_M1_DEFAULT, { range: CHIRP_MASS_RANGE });
    this.templateM2Property = new NumberProperty(CHIRP_TEMPLATE_M2_DEFAULT, { range: CHIRP_MASS_RANGE });
    this.noiseSeedProperty = new NumberProperty(CHIRP_NOISE_SEED_DEFAULT);

    this.showL1Property = new BooleanProperty(false);
    this.showHiddenSignalProperty = new BooleanProperty(false);
    this.showTemplateProperty = new BooleanProperty(false);
    this.showFrequencyTrackProperty = new BooleanProperty(true);

    this.loadedEventProperty = new Property<LoadedEvent | null>(null);
    this.eventOverlayProperty = new Property<EventOverlay | null>(null);
    this.eventLoadingProperty = new BooleanProperty(false);
    this.eventLoadFailedProperty = new BooleanProperty(false);

    this.chirpMassProperty = new NumberProperty(chirpMass(CHIRP_M1_DEFAULT, CHIRP_M2_DEFAULT));
    this.timeInBandProperty = new NumberProperty(0);
    this.fIscoProperty = new NumberProperty(0);
    this.fRingProperty = new NumberProperty(0);
    this.snrAppliesProperty = new BooleanProperty(true);
    this.optimalSnrProperty = new NumberProperty(0);
    this.matchProperty = new NumberProperty(0);
    this.recoveredSnrProperty = new NumberProperty(0);
    this.catalogNetworkSnrProperty = new Property<number | null>(null);

    this.waveformProperty = new Property<Waveform>(EMPTY_WAVEFORM);
    const emptySamples: Float64Array = new Float64Array(0);
    this.whitenedSignalProperty = new Property<Float64Array>(emptySamples);
    this.noiseProperty = new Property<Float64Array>(emptySamples);
    this.dataProperty = new Property<Float64Array>(emptySamples);
    this.templateWhitenedProperty = new Property<Float64Array>(emptySamples);
    this.snrScanProperty = new Property<SnrScanResult>(EMPTY_SCAN);

    this.playheadProperty = new NumberProperty(0);

    this.isDetectedProperty = new DerivedProperty([this.recoveredSnrProperty], (snr) => snr >= CHIRP_DETECTION_SNR);

    // Enforce m2 ≤ m1 (signal and template). Lowering m1 below m2 pulls m2 down; raising m2 above
    // m1 pushes m1 up. Each listener only writes the *other* Property, so there is no reentrant set.
    const onM1 = (m1: number) => {
      if (this.applyingSource || this.syncingMasses) {
        return;
      }
      this.syncingMasses = true;
      if (this.m2Property.value > m1) {
        this.m2Property.value = m1;
      }
      this.syncingMasses = false;
      this.finishSignalEdit();
    };
    const onM2 = (m2: number) => {
      if (this.applyingSource || this.syncingMasses) {
        return;
      }
      this.syncingMasses = true;
      if (m2 > this.m1Property.value) {
        this.m1Property.value = m2;
      }
      this.syncingMasses = false;
      this.finishSignalEdit();
    };
    const onTemplateM1 = (m1: number) => {
      if (this.applyingSource || this.syncingMasses) {
        return;
      }
      this.syncingMasses = true;
      if (this.templateM2Property.value > m1) {
        this.templateM2Property.value = m1;
      }
      this.syncingMasses = false;
      this.recompute();
    };
    const onTemplateM2 = (m2: number) => {
      if (this.applyingSource || this.syncingMasses) {
        return;
      }
      this.syncingMasses = true;
      if (m2 > this.templateM1Property.value) {
        this.templateM1Property.value = m2;
      }
      this.syncingMasses = false;
      this.recompute();
    };
    const onDistance = () => this.finishSignalEdit();
    this.m1Property.lazyLink(onM1);
    this.m2Property.lazyLink(onM2);
    this.templateM1Property.lazyLink(onTemplateM1);
    this.templateM2Property.lazyLink(onTemplateM2);
    this.distanceProperty.lazyLink(onDistance);
    this.unlinkMassGuards = () => {
      this.m1Property.unlink(onM1);
      this.m2Property.unlink(onM2);
      this.templateM1Property.unlink(onTemplateM1);
      this.templateM2Property.unlink(onTemplateM2);
      this.distanceProperty.unlink(onDistance);
    };

    const onSource = (id: ChirpSourceId) => this.applySource(id);
    this.sourceProperty.lazyLink(onSource);
    this.unlinkSource = () => this.sourceProperty.unlink(onSource);

    const onNoise = () => {
      if (!this.applyingSource) {
        this.recompute();
      }
    };
    this.noiseSeedProperty.lazyLink(onNoise);
    this.unlinkRecompute = () => this.noiseSeedProperty.unlink(onNoise);
    this.recompute();

    const updatePlayhead = () => this.updatePlayhead();
    this.timer.timeProperty.link(updatePlayhead);
    this.waveformProperty.link(updatePlayhead);
    this.unlinkPlayhead = () => {
      this.timer.timeProperty.unlink(updatePlayhead);
      this.waveformProperty.unlink(updatePlayhead);
    };

    this.disposeDerived = () => {
      this.isDetectedProperty.dispose();
    };

    this.sourceProperty.value = initialSource;
  }

  /** Scale an optimal-orientation strain array by the sky-average factor. */
  public applyOrientation(h: Float64Array): Float64Array {
    const out = new Float64Array(h.length);
    for (let i = 0; i < h.length; i++) {
      out[i] = (h[i] ?? 0) * ORIENTATION_FACTOR;
    }
    return out;
  }

  public newNoise(): void {
    this.noiseSeedProperty.value = (this.noiseSeedProperty.value + 1) >>> 0;
  }

  /** On-demand SNR-vs-ℳ′ scan, refined around its peak. No result when the inspiral is out of band. */
  public scanTemplates(): void {
    if (!this.snrAppliesProperty.value) {
      this.snrScanProperty.value = EMPTY_SCAN;
      return;
    }
    const m1 = this.m1Property.value;
    const m2 = this.m2Property.value;
    const distance = this.distanceProperty.value;
    const mc = chirpMass(m1, m2);
    const raw = snrScan(
      mc,
      m1 + m2,
      distance,
      chirpToyAsd,
      CHIRP_SNR_SCAN_MIN_MC,
      CHIRP_SNR_SCAN_MAX_MC,
      CHIRP_SNR_SCAN_TEMPLATES,
      CHIRP_F_LOW,
    );
    const snr = new Float64Array(raw.snr.length);
    for (let i = 0; i < snr.length; i++) {
      snr[i] = (raw.snr[i] ?? 0) * ORIENTATION_FACTOR;
    }
    this.snrScanProperty.value = { ...raw, snr, peakSnr: raw.peakSnr * ORIENTATION_FACTOR };
  }

  public stepOnce(dt: number = STEP_DT): void {
    this.timer.advance(dt * this.timer.speedMultiplier);
  }

  public reset(): void {
    this.applyingSource = true;
    this.loadGeneration += 1;
    this.timer.reset();
    this.sourceProperty.reset();
    this.m1Property.reset();
    this.m2Property.reset();
    this.distanceProperty.reset();
    this.templateM1Property.reset();
    this.templateM2Property.reset();
    this.noiseSeedProperty.reset();
    this.showL1Property.reset();
    this.showHiddenSignalProperty.reset();
    this.showTemplateProperty.reset();
    this.showFrequencyTrackProperty.reset();
    this.setLoadedEvent(null);
    this.eventLoadingProperty.value = false;
    this.eventLoadFailedProperty.value = false;
    this.catalogNetworkSnrProperty.value = null;
    this.snrScanProperty.value = EMPTY_SCAN;
    this.applyingSource = false;
    this.recompute();
    this.sourceProperty.value = this.initialSource;
  }

  public step(dt: number): void {
    if (!this.timer.isPlayingProperty.value) {
      return;
    }
    this.timer.step(dt);
  }

  public dispose(): void {
    this.loadGeneration += 1;
    this.unlinkMassGuards();
    this.unlinkSource();
    this.unlinkRecompute();
    this.unlinkPlayhead();
    this.disposeDerived();
    this.sourceProperty.dispose();
    this.m1Property.dispose();
    this.m2Property.dispose();
    this.distanceProperty.dispose();
    this.templateM1Property.dispose();
    this.templateM2Property.dispose();
    this.noiseSeedProperty.dispose();
    this.showL1Property.dispose();
    this.showHiddenSignalProperty.dispose();
    this.showTemplateProperty.dispose();
    this.showFrequencyTrackProperty.dispose();
    this.loadedEventProperty.dispose();
    this.eventOverlayProperty.dispose();
    this.eventLoadingProperty.dispose();
    this.eventLoadFailedProperty.dispose();
    this.chirpMassProperty.dispose();
    this.timeInBandProperty.dispose();
    this.fIscoProperty.dispose();
    this.fRingProperty.dispose();
    this.snrAppliesProperty.dispose();
    this.optimalSnrProperty.dispose();
    this.matchProperty.dispose();
    this.recoveredSnrProperty.dispose();
    this.catalogNetworkSnrProperty.dispose();
    this.waveformProperty.dispose();
    this.whitenedSignalProperty.dispose();
    this.noiseProperty.dispose();
    this.dataProperty.dispose();
    this.templateWhitenedProperty.dispose();
    this.snrScanProperty.dispose();
    this.playheadProperty.dispose();
    this.timer.dispose();
  }

  /** Recompute derived quantities (call after slider edits; not every frame). */
  public recompute(): void {
    const m1 = this.m1Property.value;
    const m2 = this.m2Property.value;
    const distance = this.distanceProperty.value;
    const mc = chirpMass(m1, m2);
    const total = m1 + m2;
    const fIsco = iscoFrequency(total);
    const fRing = total >= 5 ? ringdownFrequency(0.95 * total) : fIsco;
    const tauBand = inspiralDuration(CHIRP_F_LOW, mc, fIsco);
    const duration = Math.min(tauBand, CHIRP_MAX_DURATION_S);

    const tM1 = this.templateM1Property.value;
    const tM2 = this.templateM2Property.value;
    const tMc = chirpMass(tM1, tM2);
    const tTotal = tM1 + tM2;
    const tFIsco = iscoFrequency(tTotal);
    const tFRing = tTotal >= 5 ? ringdownFrequency(0.95 * tTotal) : tFIsco;
    const tDuration = Math.min(inspiralDuration(CHIRP_F_LOW, tMc, tFIsco), CHIRP_MAX_DURATION_S);
    // Signal and template share a time grid. Keep both instantaneous frequencies
    // below Nyquist, including the ringdown of the lightest black-hole binaries.
    const highestFrequency = Math.max(fIsco, fRing, tFIsco, tFRing);
    let sampleRate = CHIRP_SAMPLE_RATE;
    while (sampleRate / 2 <= highestFrequency) {
      sampleRate *= 2;
    }

    const raw = generateWaveform({
      m1,
      m2,
      distanceMpc: distance,
      sampleRate,
      duration,
    });
    const hOriented = this.applyOrientation(raw.h);
    const waveform: Waveform = { ...raw, h: hOriented, hQuadrature: this.applyOrientation(raw.hQuadrature) };

    const whitened = whitenedSignal(waveform.h, waveform.f, chirpToyAsd, sampleRate, fRing);
    const noise = whiteNoise(whitened.length, this.noiseSeedProperty.value >>> 0);
    const data = new Float64Array(whitened.length);
    for (let i = 0; i < whitened.length; i++) {
      data[i] = (whitened[i] ?? 0) + (noise[i] ?? 0);
    }

    const tRaw = generateWaveform({
      m1: tM1,
      m2: tM2,
      distanceMpc: distance,
      sampleRate,
      duration: tDuration,
    });
    const tOriented = this.applyOrientation(tRaw.h);
    const templateWhitened = whitenedSignal(tOriented, tRaw.f, chirpToyAsd, sampleRate, tFRing);

    const rhoOpt = ORIENTATION_FACTOR * optimalSnr(mc, total, distance, chirpToyAsd, CHIRP_F_LOW);
    const matchValue = match(mc, tMc, fIsco, tFIsco, chirpToyAsd, CHIRP_F_LOW);
    const recovered = rhoOpt * matchValue;

    this.chirpMassProperty.value = mc;
    this.timeInBandProperty.value = tauBand;
    this.fIscoProperty.value = fIsco;
    this.fRingProperty.value = fRing;
    this.snrAppliesProperty.value = fIsco > CHIRP_F_LOW;
    this.optimalSnrProperty.value = rhoOpt;
    this.matchProperty.value = matchValue;
    this.recoveredSnrProperty.value = recovered;
    this.waveformProperty.value = waveform;
    this.whitenedSignalProperty.value = whitened;
    this.noiseProperty.value = noise;
    this.dataProperty.value = data;
    this.templateWhitenedProperty.value = templateWhitened;
  }

  private finishSignalEdit(): void {
    if (this.applyingSource) {
      return;
    }
    this.snrScanProperty.value = EMPTY_SCAN;
    if (this.sourceProperty.value !== "custom") {
      this.sourceProperty.value = "custom";
    }
    this.recompute();
  }

  private applySource(id: ChirpSourceId): void {
    if (this.applyingSource) {
      return;
    }
    this.eventLoadFailedProperty.value = false;
    if (id === "custom") {
      this.loadGeneration += 1;
      this.eventLoadingProperty.value = false;
      this.setLoadedEvent(null);
      this.catalogNetworkSnrProperty.value = null;
      return;
    }
    const event = this.catalog.find((e) => e.id === id);
    if (!event) {
      return;
    }
    const generation = ++this.loadGeneration;
    this.eventLoadingProperty.value = true;
    this.setLoadedEvent(null);
    this.snrScanProperty.value = EMPTY_SCAN;
    this.applyingSource = true;
    const masses = detectorFrameMasses(event);
    this.m1Property.value = masses.m1;
    this.m2Property.value = masses.m2;
    this.distanceProperty.value = event.distanceMpc;
    this.catalogNetworkSnrProperty.value = event.networkSnr;
    this.applyingSource = false;
    this.recompute();

    loadEvent(id).then(
      (loaded) => {
        if (generation !== this.loadGeneration || this.sourceProperty.value !== id) {
          return;
        }
        this.setLoadedEvent(loaded);
        this.eventLoadingProperty.value = false;
      },
      () => {
        if (generation !== this.loadGeneration) {
          return;
        }
        this.setLoadedEvent(null);
        this.eventLoadingProperty.value = false;
        this.eventLoadFailedProperty.value = true;
      },
    );
  }

  /** Publishes an event's data together with the model fitted to it. */
  private setLoadedEvent(loaded: LoadedEvent | null): void {
    this.loadedEventProperty.value = loaded;
    this.eventOverlayProperty.value = loaded && {
      H1: this.fitToDetector(loaded.H1),
      L1: this.fitToDetector(loaded.L1),
    };
  }

  /** Fits the current waveform, whitened and band-limited like the data, to one detector. */
  private fitToDetector(strain: DetectorStrain): EventTrace {
    const data = decodeStrain(strain);
    const { t, h, hQuadrature, f, sampleRate } = this.waveformProperty.value;
    const inBand = (frequency: number) => frequency >= EVENT_BAND_LOW_HZ && frequency <= EVENT_BAND_HIGH_HZ;
    // The frequency only rises until it settles at the ringdown, so the band is one stretch.
    const start = Math.max(0, f.findIndex(inBand));
    const end = f.findLastIndex(inBand) + 1;
    const fRing = this.fRingProperty.value;
    const whiten = (strainValues: Float64Array): SampledSeries => ({
      sampleRate,
      startTime: t[start] ?? 0,
      values: whitenedSignal(strainValues.subarray(start, end), f.subarray(start, end), chirpToyAsd, sampleRate, fRing),
    });
    const inPhase = whiten(h);
    const quadrature = whiten(hQuadrature);
    const fit = fitWaveform(data, inPhase, quadrature, CHIRP_EVENT_FIT_MAX_SHIFT_S);
    // Show the model only where there are data (neutron stars: the last 1.4 s of 8 s).
    const shifted = t.slice(start, end).map((time) => time + fit.timeShift);
    const dataEnd = data.startTime + (data.values.length - 1) / data.sampleRate;
    const from = Math.max(
      0,
      shifted.findIndex((time) => time >= data.startTime),
    );
    const to = shifted.findLastIndex((time) => time <= dataEnd) + 1;
    return {
      data,
      fit,
      modelT: shifted.subarray(from, to),
      modelY: rotateWaveform(inPhase.values, quadrature.values, fit.phase).subarray(from, to),
    };
  }

  private updatePlayhead(): void {
    const waveform = this.waveformProperty.value;
    if (waveform.t.length < 2) {
      this.playheadProperty.value = 0;
      return;
    }
    const t0 = waveform.t[0] ?? 0;
    const t1 = waveform.t[waveform.t.length - 1] ?? 0;
    const span = t1 - t0;
    if (!(span > 0)) {
      this.playheadProperty.value = t0;
      return;
    }
    const elapsed = this.timer.timeProperty.value;
    const phase = ((elapsed % span) + span) % span;
    this.playheadProperty.value = t0 + phase;
  }
}
