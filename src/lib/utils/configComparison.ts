import type { WrapperEntry } from "$lib/utils/recipe";
import { generateRecipeAssemblyName } from "$lib/utils/recipeNameResolution";

export function generateConfigurationKey(wrapper: WrapperEntry): string {
  // Extract key properties that make configurations unique
  const keyProps: any = {};

  // Get properties from the wrapper itself
  if (wrapper.properties) {
    // Common configuration properties
    const configProps = ["frameLength", "bath", "swingDirection"];
    for (const prop of configProps) {
      if (wrapper.properties[prop] !== undefined) {
        keyProps[prop] = wrapper.properties[prop];
      }
    }
  }

  // Get properties from children (like column properties)
  if (wrapper.properties?.partRecipe?.children) {
    for (const child of wrapper.properties.partRecipe.children) {
      const childProps = child.properties || {};
      const pgProps = childProps.productGroup || {};

      // Extract column-specific properties
      ["zurring", "seal", "type"].forEach((prop) => {
        if (childProps[prop] !== undefined) {
          keyProps[`child_${prop}`] = childProps[prop];
        }
        if (pgProps[prop] !== undefined) {
          keyProps[`pg_${prop}`] = pgProps[prop];
        }
      });
    }
  }

  // Sort keys for consistent ordering
  const sortedKeys = Object.keys(keyProps).sort();
  const keyString = sortedKeys
    .map((key) => `${key}:${keyProps[key]}`)
    .join("|");

  return keyString || "default";
}

export function extractUniqueProperties(wrapper: WrapperEntry): any {
  const props: any = {
    recipeName: wrapper.recipeName,
    childCount: wrapper.children.length,
    properties: wrapper.properties || {},
  };

  // Extract recipe-specific properties
  if (wrapper.properties?.partRecipe?.children) {
    props.children = wrapper.properties.partRecipe.children.map(
      (child: any) => ({
        name: child.properties?.name,
        filename: child.properties?.productGroup?.filename,
        itemId: child.properties?.productGroup?.itemId,
        properties: Object.keys(child.properties || {}).reduce(
          (acc: any, key) => {
            if (!["name", "productGroup"].includes(key)) {
              acc[key] = child.properties[key];
            }
            return acc;
          },
          {}
        ),
      })
    );
  }

  return props;
}

export function getConfigurationSummary(
  configKey: string,
  configs: any[]
): string {
  if (configKey === "default") return "Standard Configuration";

  const parts = configKey.split("|");
  const summary = parts
    .map((part) => {
      const [key, value] = part.split(":");
      return `${key}: ${value}`;
    })
    .join(", ");

  return summary;
}

export function getProperAssemblyName(configInstances: any[]): string {
  if (!configInstances[0]?.instances?.[0]) return "Unknown Configuration";

  const firstInstance = configInstances[0].instances[0];
  return generateRecipeAssemblyName(firstInstance);
}
