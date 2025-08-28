/**
 * This file defines the data structures for CAD use case data and layer visibility configuration.
 */

// --- CAD Data Structure Types ---

/**
 * Represents the geometry of a CAD object, following a GeoJSON-like pattern.
 */
export type Geometry = Point | Polygon;

export interface Point {
  type: "point";
  coordinates: [number, number];
}

export interface Polygon {
  type: "polygon";
  coordinates: [number, number][][];
}

/**
 * Represents a single CAD feature, analogous to a GeoJSON Feature.
 * It contains geometry and a set of properties.
 */
export interface Feature<
  G extends Geometry = Geometry,
  P = Record<string, any>
> {
  geometry: G;
  id: string;
  properties: P;
  style: Record<string, any>;
}

/**
 * Represents a product group, which is a collection of related CAD features (objects).
 * This can be thought of as a single "layer" within a combo assembly.
 */
export interface ProductGroup {
  objects: Feature[];
  madeDecisions: Record<string, any>;
  availableOptions: Record<string, any>;
}

/**
 * Represents a combo assembly, which is a collection of related product groups.
 */
export interface ComboAssembly {
  comboAssembly: string;
  comboAssemblyName: string;
  productGroups: Record<string, ProductGroup>;
}

/**
 * Represents the entire set of combo assemblies for a given CAD generation task.
 * The keys are the unique identifiers for each combo assembly (e.g., 'vSystemExteriorCombo').
 */
export interface CadGeneration {
  [comboAssemblyKey: string]: ComboAssembly;
}

/**
 * The root interface for the entire use case data payload.
 */
export interface UseCase {
  data: {
    cadGeneration: CadGeneration;
  };
  success: boolean;
}

// --- Layer Visibility and Color Configuration ---

/**
 * Defines the structure for a complete use-case preset, including its name,
 * layer visibility rules, and color overrides.
 */
export interface UseCaseConfig {
  name: string;
  layerVisibility: Record<string, string[]>; // comboKey -> pgKey[]
  colorOverrides: Record<string, string>; // entityKey (combo or pg) -> hex color
}

/**
 * A collection of predefined use case configurations.
 * These serve as presets that can be selected in the UI.
 * The `CreateUsecase` component is used to generate new configurations.
 */
export const USE_CASE_CONFIGS: Record<string, UseCaseConfig> = {
  /**
   * An example configuration demonstrating how to control layer visibility and colors.
   * In this example:
   * - `vSystemExteriorCombo`: Is visible, but only the 'Column Outside Assembly' and 'Column Inside Assembly' layers are shown.
   * - `bathCombo`: Is visible, and only the 'Bathroom Assembly' layer is shown.
   * - Colors are specifically assigned to two product groups.
   */
  example: {
    name: "Example Preset",
    layerVisibility: {
      vSystemExteriorCombo: [
        "Column Outside Assembly",
        "Column Inside Assembly",
      ],
      bathCombo: ["Bathroom Assembly"],
    },
    colorOverrides: {
      "Column Outside Assembly": "#59A14F", // Green
      "Bathroom Assembly": "#4E79A7", // Blue
    },
  },

  fireSprinkler: {
    name: "Fire Sprinkler",
    layerVisibility: {
      vSystemExteriorCombo: [
        "Column Outside Assembly",
        "Column Inside Assembly",
        "Column Inline Assembly",
        "Fenestration Exterior Swing Casing Assembly",
        "VPanel Exterior Assembly",
        "Fenestration Exterior Sliding Casing Assembly",
        "Fenestration Exterior Fixed Casing Assembly",
        "Exterior Fenestration Shades (Non-Awning)",
      ],
      hSystemRoofCombo: ["IBeam Assembly", "HPanel Roof Assembly"],
      vSystemInteriorCombo: [],
      bathCombo: ["Bathroom Assembly"],
      ceilingCombo: [
        "Ceiling Tile Assembly",
        "Technical Track Assembly",
        "Light Fixture Assembly",
        "Perimeter Track Assembly",
      ],
      kitchenCombo: [],
      fireSprinklerCombo: [],
      mechClosetCombo: [],
    },
    colorOverrides: {
      vSystemExteriorCombo: "#4E79A7",
      kitchenCombo: "#F28E2B",
      hSystemRoofCombo: "#E15759",
      ceilingCombo: "#B07AA1",
      vSystemInteriorCombo: "#F28E2B",
      "Exterior Fenestration Shades (Non-Awning)": "#e5e845",
      "Column Outside Assembly": "#d19733",
      "Column Inside Assembly": "#9bc73d",
      "Column Inline Assembly": "#a64e82",
      "Fenestration Exterior Fixed Casing Assembly": "#539e33",
      "Fenestration Exterior Sliding Casing Assembly": "#533a97",
      "Fenestration Exterior Swing Casing Assembly": "#4E79A7",
      "VPanel Exterior Assembly": "#4E79A7",
      bathCombo: "#37ae4b",
      "Bathroom Assembly": "#37ae4b",
      "IBeam Assembly": "#9329a8",
      "HPanel Roof Assembly": "#a2d2e2",
      fireSprinklerCombo: "#fa0000",
      mechClosetCombo: "#d251ba",
      "Ceiling Tile Assembly": "#888192",
      "Technical Track Assembly": "#1a1a1a",
      "Light Fixture Assembly": "#ffffff",
      "Perimeter Track Assembly": "#808080",
    },
  },

  plumbing: {
    name: "Plumbing",
    layerVisibility: {
      vSystemExteriorCombo: [],
      hSystemRoofCombo: [],
      vSystemInteriorCombo: [],
      bathCombo: ["Bathroom Assembly"],
      ceilingCombo: [],
      kitchenCombo: [],
      fireSprinklerCombo: [],
      mechClosetCombo: [],
    },
    colorOverrides: {
      bathCombo: "#4E79A7", // Blue
      "Bathroom Assembly": "#4E79A7", // Blue
    },
  },
};

// --- View Modifiers ---

// Add new ViewModifier type representing post-processing steps to alter geometry for visualisation.
export type ViewModifier = "hpanelJoistHoles";

// Mapping of use-case keys to view modifiers (optional).
export const useCaseViewModifiers: Record<string, ViewModifier | undefined> = {
  fireSprinkler: "hpanelJoistHoles",
};
