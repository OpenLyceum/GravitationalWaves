/**
 * ChirpScreenView.ts
 *
 * Left: strain + whitened plots. Middle-top: spectrogram. Bottom: readouts +
 * matched filter. Right: controls only (never scaled below 1). TimeControl under controls.
 */
import { DerivedProperty, Multilink } from "scenerystack/axon";
import { type EmptySelfOptions, optionize } from "scenerystack/phet-core";
import { StringUtils } from "scenerystack/phetcommon";
import { HBox, Node, Rectangle, Text } from "scenerystack/scenery";
import { ResetAllButton, TimeControlNode } from "scenerystack/scenery-phet";
import { ScreenView, type ScreenViewOptions } from "scenerystack/sim";
import { Utterance } from "scenerystack/utterance-queue";
import {
  FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS,
  FLAT_RESET_ALL_BUTTON_OPTIONS,
  TIME_CONTROL_SPEED_RADIO_OPTIONS,
} from "../../common/GravitationalWavesButtonOptions.js";
import type { SampledSeries } from "../../common/model/fitWaveform.js";
import { SMALL_FONT } from "../../common/view/GravitationalWavesFonts.js";
import GravitationalWavesColors from "../../GravitationalWavesColors.js";
import { SCREEN_VIEW_MARGIN, STEP_DT } from "../../GravitationalWavesConstants.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { GravitationalWavesPreferencesModel } from "../../preferences/GravitationalWavesPreferencesModel.js";
import type { ChirpModel, ChirpSourceId } from "../model/ChirpModel.js";
import { ChirpAudioPlayer } from "./ChirpAudioPlayer.js";
import { ChirpControlPanel } from "./ChirpControlPanel.js";
import { ChirpMatchedFilterPanel } from "./ChirpMatchedFilterPanel.js";
import { ChirpReadoutsPanel } from "./ChirpReadoutsPanel.js";
import { ChirpScreenSummaryContent } from "./ChirpScreenSummaryContent.js";
import { SpectrogramNode } from "./SpectrogramNode.js";
import { normalizePeak, strainIn1e21, TimeSeriesPlot } from "./TimeSeriesPlot.js";

export type ChirpScreenViewOptions = ScreenViewOptions;

/** Lets the real data show through the fitted model where it is too dense to resolve. */
const MODEL_OVERLAY_OPACITY = 0.65;

/** Sample times of a uniformly sampled series. */
function seriesTimes(series: SampledSeries): Float64Array {
  return series.values.map((_, i) => series.startTime + i / series.sampleRate);
}

/** Pad / trim template to the signal length for overlay (merger-aligned). */
function alignTemplate(template: Float64Array, length: number): Float64Array {
  if (template.length === length) {
    return template;
  }
  const out = new Float64Array(length);
  const copy = Math.min(length, template.length);
  const srcStart = Math.max(0, template.length - copy);
  const dstStart = Math.max(0, length - copy);
  for (let i = 0; i < copy; i++) {
    out[dstStart + i] = template[srcStart + i] ?? 0;
  }
  return out;
}

export class ChirpScreenView extends ScreenView {
  private readonly waveformPlot: TimeSeriesPlot;
  private readonly whitenedPlot: TimeSeriesPlot;
  private readonly audio: ChirpAudioPlayer;
  private readonly disposeView: () => void;

  public constructor(
    model: ChirpModel,
    preferences: GravitationalWavesPreferencesModel,
    providedOptions?: ChirpScreenViewOptions,
  ) {
    const options = optionize<ChirpScreenViewOptions, EmptySelfOptions, ScreenViewOptions>()(
      {
        screenSummaryContent: new ChirpScreenSummaryContent(model),
      },
      providedOptions,
    );
    super(options);

    const strings = StringManager.getInstance().getChirpStrings();
    const a11y = StringManager.getInstance().getChirpA11yStrings();

    const backgroundRect = new Rectangle(0, 0, this.layoutBounds.width, this.layoutBounds.height, {
      fill: GravitationalWavesColors.backgroundColorProperty,
    });
    this.addChild(backgroundRect);

    this.audio = new ChirpAudioPlayer(model, preferences.transposeChirpAudioProperty, this);

    const resetAllButton = new ResetAllButton({
      ...FLAT_RESET_ALL_BUTTON_OPTIONS,
      listener: () => {
        this.interruptSubtreeInput();
        this.audio.stop();
        model.reset();
        this.reset();
      },
      accessibleName: a11y.controls.resetAllStringProperty,
      right: this.layoutBounds.maxX - SCREEN_VIEW_MARGIN,
      bottom: this.layoutBounds.maxY - SCREEN_VIEW_MARGIN,
    });

    // Build panels first (no maxWidth scaling) so we can measure natural sizes.
    const controlPanel = new ChirpControlPanel(model, this, this.audio);
    const readoutsPanel = new ChirpReadoutsPanel(model);
    const matchedPanel = new ChirpMatchedFilterPanel(model);

    controlPanel.right = this.layoutBounds.maxX - SCREEN_VIEW_MARGIN;
    controlPanel.top = this.layoutBounds.minY + SCREEN_VIEW_MARGIN;
    this.addChild(controlPanel);

    const timeControl = new TimeControlNode(model.timer.isPlayingProperty, {
      accessibleHeading: a11y.controls.timeControlStringProperty,
      timeSpeedProperty: model.timer.timeSpeedProperty,
      timeSpeeds: [...model.timer.timeSpeeds],
      speedRadioButtonGroupPlacement: "right",
      flowBoxSpacing: 16,
      playPauseStepButtonOptions: {
        ...FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS,
        stepForwardButtonOptions: {
          ...FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS.stepForwardButtonOptions,
          listener: () => model.stepOnce(STEP_DT),
        },
      },
      ...TIME_CONTROL_SPEED_RADIO_OPTIONS,
    });
    timeControl.centerX = controlPanel.centerX;
    timeControl.top = controlPanel.bottom + 8;
    if (timeControl.bottom > resetAllButton.top - 8) {
      timeControl.bottom = resetAllButton.top - 8;
    }
    this.addChild(timeControl);
    this.addChild(resetAllButton);

    const bottomRow = new HBox({
      spacing: 10,
      align: "top",
      children: [readoutsPanel, matchedPanel],
    });

    // Fixed plot height for readability; bottom row sits under the plots (left of controls).
    const playAreaRight = controlPanel.left - 12;
    const plotsTop = SCREEN_VIEW_MARGIN;
    const plotHeight = 135;
    const plotWidth = Math.min(560, Math.max(340, playAreaRight - SCREEN_VIEW_MARGIN - 300));
    const spectroWidth = Math.max(200, playAreaRight - SCREEN_VIEW_MARGIN - plotWidth - 10);

    const waveformTitleProperty = new DerivedProperty(
      [model.eventOverlayProperty, strings.waveformTitleStringProperty, strings.eventWaveformTitleStringProperty],
      (overlay, modelTitle, eventTitle) => (overlay ? eventTitle : modelTitle),
    );
    this.waveformPlot = new TimeSeriesPlot({
      width: plotWidth,
      height: plotHeight,
      title: waveformTitleProperty,
      xLabel: strings.waveformXAxisStringProperty,
      // Units live in the title ("[10⁻²¹]") so we only need room for numeric ticks.
      showYTicks: true,
      traceCount: 4,
    });
    const plotLeft = SCREEN_VIEW_MARGIN;
    this.waveformPlot.left = plotLeft;
    this.waveformPlot.top = plotsTop;
    this.addChild(this.waveformPlot);

    // Until the strain arrives (or if it cannot), the plots show the model: say so.
    const loadStatusProperty = new DerivedProperty(
      [
        model.eventLoadingProperty,
        model.eventLoadFailedProperty,
        strings.loadingEventStringProperty,
        strings.eventLoadFailedStringProperty,
      ],
      (loading, failed, loadingText, failedText) => (failed ? failedText : loading ? loadingText : ""),
    );
    const loadStatus = new Text(loadStatusProperty, {
      font: SMALL_FONT,
      fill: GravitationalWavesColors.accentColorProperty,
      maxWidth: plotWidth - 70,
      left: this.waveformPlot.left + 48,
      top: this.waveformPlot.top + 24,
    });
    this.addChild(loadStatus);

    this.whitenedPlot = new TimeSeriesPlot({
      width: plotWidth,
      height: plotHeight,
      title: strings.whitenedTitleStringProperty,
      xLabel: strings.waveformXAxisStringProperty,
      traceCount: 3,
      showYTicks: false,
    });
    this.whitenedPlot.left = plotLeft;
    this.whitenedPlot.top = this.waveformPlot.bottom + 6;
    this.addChild(this.whitenedPlot);

    const spectroHeight = this.whitenedPlot.bottom - plotsTop;
    const spectro = new SpectrogramNode(model, spectroWidth, Math.max(180, spectroHeight));
    spectro.left = this.waveformPlot.right + 10;
    spectro.top = plotsTop;
    this.addChild(spectro);

    bottomRow.left = SCREEN_VIEW_MARGIN;
    bottomRow.top = Math.max(this.whitenedPlot.bottom, spectro.bottom) + 8;
    this.addChild(bottomRow);

    const plotsLink = Multilink.multilink(
      [
        model.waveformProperty,
        model.whitenedSignalProperty,
        model.dataProperty,
        model.noiseProperty,
        model.templateWhitenedProperty,
        model.eventOverlayProperty,
        model.showL1Property,
        model.showHiddenSignalProperty,
        model.showTemplateProperty,
      ],
      () => {
        this.updatePlots(model);
        this.updatePlayheads(model);
      },
    );
    const playheadListener = () => this.updatePlayheads(model);
    model.playheadProperty.lazyLink(playheadListener);

    const sourceUtterance = new Utterance();
    const sourceListener = (source: ChirpSourceId) => {
      const label =
        source === "custom"
          ? strings.customStringProperty.value
          : (model.catalog.find((event) => event.id === source)?.name ?? source);
      sourceUtterance.alert = StringUtils.fillIn(a11y.responses.sourceSelectedStringProperty.value, { source: label });
      this.addAccessibleContextResponse(sourceUtterance);
    };
    model.sourceProperty.lazyLink(sourceListener);
    const loadFailedListener = (failed: boolean) => {
      if (failed) {
        this.addAccessibleContextResponse(strings.eventLoadFailedStringProperty.value);
      }
    };
    model.eventLoadFailedProperty.lazyLink(loadFailedListener);

    this.disposeView = () => {
      model.sourceProperty.unlink(sourceListener);
      model.eventLoadFailedProperty.unlink(loadFailedListener);
      model.playheadProperty.unlink(playheadListener);
      plotsLink.dispose();
      loadStatus.dispose();
      loadStatusProperty.dispose();
      this.audio.dispose();
    };

    this.addChild(
      new Node({
        pdomOrder: [
          controlPanel.sourceCombo,
          controlPanel.mass1Control,
          controlPanel.mass2Control,
          controlPanel.distanceControl,
          controlPanel.showL1Checkbox,
          controlPanel.showHiddenSignalCheckbox,
          controlPanel.showTemplateCheckbox,
          controlPanel.showFrequencyTrackCheckbox,
          controlPanel.newNoiseButton,
          controlPanel.playChirpButton,
          matchedPanel.templateM1Control,
          matchedPanel.templateM2Control,
          matchedPanel.scanButton,
          timeControl,
          resetAllButton,
        ],
      }),
    );
  }

  public reset(): void {
    // View state is driven by the model.
  }

  public override step(_dt: number): void {
    // Plots refresh via Multilink on model Properties (including playhead).
  }

  public override dispose(): void {
    this.disposeView();
    super.dispose();
  }

  private updatePlayheads(model: ChirpModel): void {
    const playhead = model.playheadProperty.value;
    const shift = model.eventOverlayProperty.value?.H1.fit.timeShift ?? 0;
    this.waveformPlot.setPlayhead(playhead + shift);
    this.whitenedPlot.setPlayhead(playhead);
  }

  private updatePlots(model: ChirpModel): void {
    const waveform = model.waveformProperty.value;
    const overlay = model.eventOverlayProperty.value;

    if (overlay) {
      const { H1, L1 } = overlay;
      const showL1 = model.showL1Property.value;
      this.waveformPlot.update([
        {
          t: seriesTimes(H1.data),
          y: normalizePeak(H1.data.values),
          stroke: GravitationalWavesColors.chirpH1ColorProperty,
          lineWidth: 1,
        },
        {
          t: H1.modelT,
          y: normalizePeak(H1.modelY),
          opacity: MODEL_OVERLAY_OPACITY,
          stroke: GravitationalWavesColors.chirpSignalColorProperty,
          lineWidth: 1.5,
        },
        {
          t: seriesTimes(L1.data),
          y: normalizePeak(L1.data.values),
          stroke: GravitationalWavesColors.chirpL1ColorProperty,
          lineWidth: 1,
          visible: showL1,
        },
        {
          t: L1.modelT,
          y: normalizePeak(L1.modelY),
          opacity: MODEL_OVERLAY_OPACITY,
          stroke: GravitationalWavesColors.chirpSignalColorProperty,
          lineWidth: 1.5,
          lineDash: [4, 3],
          visible: showL1,
        },
      ]);
    } else {
      this.waveformPlot.update([
        {
          t: waveform.t,
          y: strainIn1e21(waveform.h),
          stroke: GravitationalWavesColors.chirpSignalColorProperty,
          lineWidth: 1.5,
        },
      ]);
    }

    this.whitenedPlot.update([
      {
        t: waveform.t,
        y: model.dataProperty.value,
        stroke: GravitationalWavesColors.chirpNoiseColorProperty,
        lineWidth: 1,
      },
      {
        t: waveform.t,
        y: model.whitenedSignalProperty.value,
        stroke: GravitationalWavesColors.chirpSignalColorProperty,
        lineWidth: 1.5,
        visible: model.showHiddenSignalProperty.value,
      },
      {
        t: waveform.t,
        y: alignTemplate(model.templateWhitenedProperty.value, waveform.t.length),
        stroke: GravitationalWavesColors.chirpTemplateColorProperty,
        lineWidth: 1.2,
        visible: model.showTemplateProperty.value,
      },
    ]);
  }
}
