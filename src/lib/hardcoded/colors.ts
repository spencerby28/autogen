export type Color = string; // Hex color codes like "#4E79A7"

export interface ColorMappings {
  productGroups: Record<string, Color>;
  comboAssemblies: Record<string, Color>;
}

// Default color palette for automatic assignment (matches current RunVisualization colors)
export const DEFAULT_COLOR_PALETTE: Color[] = [
  "#4E79A7", // Blue
  "#F28E2B", // Orange
  "#E15759", // Red
  "#76B7B2", // Teal
  "#59A14F", // Green
  "#EDC948", // Yellow
  "#B07AA1", // Purple
  "#FF9DA7", // Pink
  "#9C755F", // Brown
  "#BAB0AC", // Gray
];

/**
 * Generate a color map for a list of keys.
 * If a key is not in the overrides, a color is assigned from the default palette.
 * @param keys - Array of keys to generate colors for.
 * @param colorOverrides - A record of key -> color hex strings that should be prioritized.
 * @returns Object mapping keys to colors.
 */
export function generateColorMap(
  keys: string[],
  colorOverrides: Record<string, string> = {}
): Record<string, Color> {
  const colorMap: Record<string, Color> = { ...colorOverrides };
  let paletteIndex = 0;

  keys.forEach((key) => {
    if (!colorMap[key]) {
      colorMap[key] =
        DEFAULT_COLOR_PALETTE[paletteIndex % DEFAULT_COLOR_PALETTE.length];
      paletteIndex++;
    }
  });

  return colorMap;
}
