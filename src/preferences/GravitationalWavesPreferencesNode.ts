/**
 * GravitationalWavesPreferencesNode.ts
 *
 * Custom preferences UI shown in Preferences → Simulation. Controls are bound
 * to GravitationalWavesPreferencesModel Properties (whose initial values come from
 * gravitationalWavesQueryParameters).
 */

import { Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { Checkbox } from "scenerystack/sun";
import type { Tandem } from "scenerystack/tandem";
import GravitationalWavesColors from "../GravitationalWavesColors.js";
import GravitationalWavesNamespace from "../GravitationalWavesNamespace.js";
import { StringManager } from "../i18n/StringManager.js";
import type { GravitationalWavesPreferencesModel } from "./GravitationalWavesPreferencesModel.js";

export class GravitationalWavesPreferencesNode extends VBox {
  public constructor(preferencesModel: GravitationalWavesPreferencesModel, tandem?: Tandem) {
    const prefStrings = StringManager.getInstance().getPreferences();

    // The Preferences dialog is always white, so use the dark "light control surface"
    // colors (readable on white in both default and projector profiles), not textColorProperty
    // (which is near-white in default mode and would be invisible on the white dialog).
    const header = new Text(prefStrings.titleStringProperty, {
      font: new PhetFont({ size: 18, weight: "bold" }),
      fill: GravitationalWavesColors.controlSurfaceTextColorProperty,
    });

    const transposeChirpAudioCheckbox = new Checkbox(
      preferencesModel.transposeChirpAudioProperty,
      new Text(prefStrings.transposeChirpAudioStringProperty, {
        font: new PhetFont(14),
        fill: GravitationalWavesColors.controlSurfaceTextColorProperty,
      }),
      {
        checkboxColor: GravitationalWavesColors.controlSurfaceTextColorProperty,
        checkboxColorBackground: GravitationalWavesColors.controlSurfaceColorProperty,
        spacing: 8,
        ...(tandem && { tandem: tandem.createTandem("transposeChirpAudioCheckbox") }),
      },
    );

    super({
      align: "left",
      spacing: 12,
      children: [header, transposeChirpAudioCheckbox],
    });
  }
}

GravitationalWavesNamespace.register("GravitationalWavesPreferencesNode", GravitationalWavesPreferencesNode);
