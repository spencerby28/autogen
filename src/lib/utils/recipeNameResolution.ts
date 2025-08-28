// ------------------------------------------------------------
// Naming Schema Implementation
// ------------------------------------------------------------

import type { WrapperEntry, ChildPart } from "$lib/utils/recipe";
import { comboRecipes } from "$lib/hardcoded/recipes";
import { mmToGrid } from "$lib/utils/grid-convert";

/**
 * Generate assembly name based on combo recipe naming schema
 * Example: For a sliding fenestration with:
 *   - frameLength: 3630 from casing FES-2 (maps to "6G")
 *   - column.seal: finds OCC-1 with seal: true (maps to "OCC-S")
 *   - column.zurring: finds ILC-5 with zurring: true (maps to "ILC-Z")
 * Result: "SLIDING FEN ASM, 6G, ILC-Z, OCC-S"
 * Note: For part families like "column", it checks ALL matching children
 */
export function generateRecipeAssemblyName(wrapper: WrapperEntry): string {
  console.log(`[NAMING] Starting name generation for wrapper:`, {
    recipeName: wrapper.recipeName,
    properties: wrapper.properties,
    children: wrapper.children.map((c) => ({
      name: c.name,
      itemId: c.itemId,
    })),
  });

  // Find matching combo recipe
  const recipe = comboRecipes.find((r) => r.recipeName === wrapper.recipeName);
  if (!recipe) {
    console.log(
      `[NAMING] No recipe found for ${wrapper.recipeName}, using fallback`
    );
    return wrapper.recipeName; // Fallback to original name
  }

  console.log(`[NAMING] Found recipe:`, {
    recipeName: recipe.recipeName,
    comboPartPrefix: recipe.comboPartPrefix,
    comboPartSuffix: recipe.comboPartSuffix,
    nameSubstitutions: recipe.nameSubstitutions,
  });

  let assemblyName = recipe.comboPartPrefix || wrapper.recipeName;

  // Process the suffix template
  if (recipe.comboPartSuffix) {
    let suffix = recipe.comboPartSuffix;

    // First, collect all tokens that reference part families
    const tokenRegex = /{([^}]+)}/g;
    const partFamilyTokens: Record<string, string[]> = {};
    let match;

    while ((match = tokenRegex.exec(recipe.comboPartSuffix)) !== null) {
      const token = match[1];
      const parts = token.split(".");

      if (parts.length > 1) {
        const familyName = parts[0];
        const propertyName = parts[1];

        if (!partFamilyTokens[familyName]) {
          partFamilyTokens[familyName] = [];
        }
        partFamilyTokens[familyName].push(propertyName);
        console.log(
          `[NAMING] Found part family token: ${familyName}.${propertyName}`
        );
      }
    }

    // Process each part family once with all its properties
    const processedFamilies = new Set<string>();

    // Replace tokens with actual values
    suffix = suffix.replace(tokenRegex, (match, token) => {
      console.log(`[NAMING] Processing token: ${token}`);

      // Handle nested properties like "column.zurring"
      const parts = token.split(".");
      let value: any = undefined;
      let alreadyProcessed = false;

      // First check if it's referencing a child part property
      if (parts.length > 1) {
        // Find the child by name (first part of the token)
        const childName = parts[0];
        const propertyName = parts[1];

        console.log(`[NAMING] Looking for ${childName}.${propertyName}`);

        // Check if this is the first property of a part family we're processing
        if (partFamilyTokens[childName] && !processedFamilies.has(childName)) {
          processedFamilies.add(childName);

          // Check if this references a part family in the recipe
          const partFamilyEntry = Object.entries(
            recipe.productGroups || {}
          ).find(
            ([key, group]: [string, any]) => group.partFamily === childName
          );

          if (partFamilyEntry) {
            console.log(`[NAMING] Found part family "${childName}" in recipe`);

            // Find ALL children matching this part family
            const matchingChildren =
              wrapper.properties?.partRecipe?.children?.filter((c: any) => {
                const childFilename = c.properties?.productGroup?.filename;
                return Object.entries(recipe.productGroups || {}).some(
                  ([key, group]: [string, any]) =>
                    group.partFamily === childName &&
                    group.productGroupName === childFilename
                );
              }) || [];

            console.log(
              `[NAMING] Found ${matchingChildren.length} children matching part family "${childName}"`
            );

            // Collect values from each instance with ALL properties
            const instanceValues: string[] = [];

            for (const recipeChild of matchingChildren) {
              console.log(`[NAMING] Checking child:`, {
                name: recipeChild.properties?.name,
                productGroupName: recipeChild.properties?.productGroup?.name,
                filename: recipeChild.properties?.productGroup?.filename,
                properties: recipeChild.properties,
              });

              // Find the product group entry for this child to get its prefix
              let childPrefix = "";
              const childFilename =
                recipeChild.properties?.productGroup?.filename;

              // Find which product group entry matches this child
              const productGroupEntry = Object.entries(
                recipe.productGroups || {}
              ).find(
                ([key, group]: [string, any]) =>
                  group.productGroupName === childFilename
              );

              if (productGroupEntry) {
                const [key, group] = productGroupEntry as [string, any];
                childPrefix = group.productGroupPrefix || "";
                console.log(
                  `[NAMING] Using prefix "${childPrefix}" from recipe definition for ${childFilename}`
                );
              } else {
                // Fallback: extract from child name if not in recipe
                const childNameProp = recipeChild.properties?.name;
                if (childNameProp && typeof childNameProp === "string") {
                  const dashIndex = childNameProp.indexOf("-");
                  if (dashIndex > 0) {
                    childPrefix = childNameProp.substring(0, dashIndex);
                    console.log(
                      `[NAMING] Fallback: extracted prefix "${childPrefix}" from child name "${childNameProp}"`
                    );
                  }
                }
              }

              // Collect ALL properties for this instance
              const instancePropertyValues: string[] = [];

              for (const propName of partFamilyTokens[childName]) {
                // Check for the property
                const propValue =
                  recipeChild.properties?.[propName] ||
                  recipeChild.properties?.productGroup?.[propName];

                if (propValue !== undefined) {
                  console.log(
                    `[NAMING] Found ${propName} = ${propValue} in child ${recipeChild.properties?.name}`
                  );

                  // Apply substitutions if available
                  if (recipe.nameSubstitutions) {
                    const substitutions = recipe.nameSubstitutions[propName];

                    if (substitutions) {
                      let finalValue = "";

                      if (
                        typeof substitutions === "object" &&
                        !Array.isArray(substitutions)
                      ) {
                        // Mapping substitution
                        const mappedValue = (
                          substitutions as Record<string, any>
                        )[String(propValue)];
                        if (mappedValue !== undefined) {
                          finalValue = String(mappedValue);
                          console.log(
                            `[NAMING] Substituting ${propValue} -> ${finalValue}`
                          );
                        }
                      } else if (typeof substitutions === "string") {
                        // Boolean substitution
                        const isTruthy =
                          propValue === true || propValue === "true";
                        if (isTruthy) {
                          finalValue = substitutions;
                          console.log(
                            `[NAMING] Boolean substitution for ${propValue}: ${finalValue}`
                          );
                        }
                      }

                      if (finalValue) {
                        instancePropertyValues.push(finalValue);
                      }
                    }
                  }
                }
              }

              // Build the instance value with all collected properties
              if (childPrefix) {
                let instanceValue = childPrefix;
                if (instancePropertyValues.length > 0) {
                  // Sort property values for consistency (e.g., S before Z)
                  instancePropertyValues.sort();
                  instanceValue = `${childPrefix}-${instancePropertyValues.join(
                    ""
                  )}`;
                }
                instanceValues.push(instanceValue);
                console.log(
                  `[NAMING] Added instance value: "${instanceValue}"`
                );
              }
            }

            // Join all instance values without deduplication
            value = instanceValues.join(", ");
            console.log(
              `[NAMING] Collected values for ${childName} part family: "${value}"`
            );

            // Mark that we've already handled substitutions and prefixes
            alreadyProcessed = true;
          }
        } else if (processedFamilies.has(childName)) {
          // This part family was already processed, return empty string
          console.log(
            `[NAMING] Part family "${childName}" already processed, returning empty`
          );
          return "";
        } else {
          console.log(
            `[NAMING] "${childName}" is not a part family, using single child lookup`
          );

          // Look in partRecipe children first
          const recipeChild = wrapper.properties?.partRecipe?.children?.find(
            (c: any) =>
              c.properties?.productGroup?.name
                ?.toLowerCase()
                .includes(childName.toLowerCase()) ||
              c.properties?.name
                ?.toLowerCase()
                .includes(childName.toLowerCase())
          );

          if (recipeChild) {
            console.log(`[NAMING] Found recipe child:`, {
              name: recipeChild.properties?.name,
              productGroupName: recipeChild.properties?.productGroup?.name,
              properties: recipeChild.properties,
              productGroup: recipeChild.properties?.productGroup,
            });

            // Get prefix from recipe definition if available
            let childPrefix = "";
            const childFilename =
              recipeChild.properties?.productGroup?.filename;

            // Find which product group entry matches this child
            const productGroupEntry = Object.entries(
              recipe.productGroups || {}
            ).find(
              ([key, group]: [string, any]) =>
                group.productGroupName === childFilename
            );

            if (productGroupEntry) {
              const [key, group] = productGroupEntry as [string, any];
              childPrefix = group.productGroupPrefix || "";
              console.log(
                `[NAMING] Using prefix "${childPrefix}" from recipe definition`
              );
            } else {
              // Fallback: extract from child name (e.g., "OCC" from "OCC-1")
              const childNameProp = recipeChild.properties?.name;
              if (childNameProp && typeof childNameProp === "string") {
                const dashIndex = childNameProp.indexOf("-");
                if (dashIndex > 0) {
                  childPrefix = childNameProp.substring(0, dashIndex);
                  console.log(
                    `[NAMING] Fallback: extracted prefix "${childPrefix}" from child name "${childNameProp}"`
                  );
                }
              }
            }

            // Check multiple property locations
            value =
              recipeChild.properties?.[propertyName] ||
              recipeChild.properties?.productGroup?.[propertyName] ||
              recipeChild[propertyName as keyof typeof recipeChild];

            console.log(
              `[NAMING] Found ${childName}.${propertyName} in recipe child: ${value}`
            );

            // Store the prefix with the value for later substitution
            if (value !== undefined && childPrefix) {
              // Create a special marker to indicate this needs prefix handling
              value = { _prefixed: true, prefix: childPrefix, value: value };
              console.log(`[NAMING] Marked value for prefix handling:`, value);
            }
          }

          // If not found in recipe children, check wrapper.children
          if (value === undefined) {
            console.log(
              `[NAMING] Not found in recipe children, checking wrapper.children`
            );
            const child = wrapper.children.find((c) =>
              c.name.toLowerCase().includes(childName.toLowerCase())
            );
            if (child) {
              console.log(`[NAMING] Found wrapper child:`, {
                name: child.name,
                itemId: child.itemId,
                properties: (child as any).properties || {},
              });

              // Check if we can find the corresponding recipe child to get the prefix
              let childPrefix = "";
              const correspondingRecipeChild =
                wrapper.properties?.partRecipe?.children?.find(
                  (rc: any) =>
                    rc.properties?.productGroup?.itemId === child.itemId
                );

              if (correspondingRecipeChild) {
                const childFilename =
                  correspondingRecipeChild.properties?.productGroup?.filename;

                // Try to get prefix from recipe definition first
                const productGroupEntry = Object.entries(
                  recipe.productGroups || {}
                ).find(
                  ([key, group]: [string, any]) =>
                    group.productGroupName === childFilename
                );

                if (productGroupEntry) {
                  const [key, group] = productGroupEntry as [string, any];
                  childPrefix = group.productGroupPrefix || "";
                  console.log(
                    `[NAMING] Using prefix "${childPrefix}" from recipe definition for wrapper child`
                  );
                } else if (correspondingRecipeChild.properties?.name) {
                  // Fallback to extracting from name
                  const childNameProp =
                    correspondingRecipeChild.properties.name;
                  const dashIndex = childNameProp.indexOf("-");
                  if (dashIndex > 0) {
                    childPrefix = childNameProp.substring(0, dashIndex);
                    console.log(
                      `[NAMING] Fallback: found prefix "${childPrefix}" from corresponding recipe child "${childNameProp}"`
                    );
                  }
                }
              }

              // Look for the property - it might be on the child directly
              value = (child as any)[propertyName];
              console.log(
                `[NAMING] Found ${childName}.${propertyName} in wrapper child: ${value}`
              );

              // Apply prefix if found
              if (value !== undefined && childPrefix) {
                value = {
                  _prefixed: true,
                  prefix: childPrefix,
                  value: value,
                };
                console.log(
                  `[NAMING] Marked wrapper child value for prefix handling:`,
                  value
                );
              }
            }
          }
        }
      } else {
        // Single property name - check multiple locations
        console.log(`[NAMING] Looking for single property: ${token}`);

        // For single properties, check the parent product group defined in the recipe
        let parentChild = null;
        if (recipe.parentProductGroup) {
          console.log(
            `[NAMING] Looking for parent product group: ${recipe.parentProductGroup}`
          );

          parentChild = wrapper.properties?.partRecipe?.children?.find(
            (c: any) =>
              c.properties?.productGroup?.filename === recipe.parentProductGroup
          );

          if (parentChild) {
            console.log(`[NAMING] Found parent child from recipe definition:`, {
              name: parentChild.properties?.name,
              productGroupName: parentChild.properties?.productGroup?.name,
              filename: parentChild.properties?.productGroup?.filename,
            });

            // Check parent properties first
            value =
              parentChild.properties?.[token] ||
              parentChild.properties?.productGroup?.[token];

            if (value !== undefined) {
              console.log(`[NAMING] Found ${token} in parent child: ${value}`);
            }
          } else {
            console.log(
              `[NAMING] Warning: Parent product group "${recipe.parentProductGroup}" not found in children`
            );
          }
        }

        // If not found in parent, fall back to wrapper properties
        if (value === undefined) {
          value =
            wrapper.properties?.[token] ||
            wrapper.properties?.partRecipe?.[token] ||
            (wrapper as any)[token];

          console.log(
            `[NAMING] Looking for ${token} in wrapper properties: found value ${value}`
          );
        }
      }

      // Apply name substitutions if available
      if (
        value !== undefined &&
        recipe.nameSubstitutions &&
        !alreadyProcessed
      ) {
        const substitutionKey = parts[parts.length - 1];
        const substitutions = recipe.nameSubstitutions[substitutionKey];

        // Check if this is a prefixed value
        let prefix = "";
        let actualValue = value;
        if (value && typeof value === "object" && value._prefixed) {
          prefix = value.prefix;
          actualValue = value.value;
          console.log(
            `[NAMING] Processing prefixed value: prefix="${prefix}", value="${actualValue}"`
          );
        }

        if (substitutions) {
          if (
            typeof substitutions === "object" &&
            !Array.isArray(substitutions)
          ) {
            // It's a mapping object
            const mappedValue = (substitutions as Record<string, any>)[
              String(actualValue)
            ];
            if (mappedValue !== undefined) {
              console.log(
                `[NAMING] Substituting ${actualValue} -> ${mappedValue}`
              );
              value = prefix ? `${prefix}-${mappedValue}` : mappedValue;
              console.log(`[NAMING] Final substituted value: ${value}`);
            } else if ((substitutions as any).useGridSize === true) {
              // Dynamic grid-size conversion when explicit mapping not found
              const mmVal =
                typeof actualValue === "string"
                  ? parseFloat(actualValue)
                  : Number(actualValue);
              if (!Number.isNaN(mmVal)) {
                const gridVal = mmToGrid(mmVal);
                value = prefix ? `${prefix}-${gridVal}` : gridVal;
                console.log(
                  `[NAMING] Converted ${actualValue}mm to grid string ${gridVal}`
                );
              } else {
                // Fallback when value is not numeric
                value = prefix ? `${prefix}-${actualValue}` : actualValue;
              }
            } else {
              // No substitution found, use original value with prefix if applicable
              value = prefix ? `${prefix}-${actualValue}` : actualValue;
            }
          } else if (typeof substitutions === "string") {
            // Handle boolean strings properly
            const isTruthy = actualValue === true || actualValue === "true";
            const substitutedValue = isTruthy ? substitutions : "";
            value =
              prefix && substitutedValue
                ? `${prefix}-${substitutedValue}`
                : substitutedValue;
            console.log(
              `[NAMING] Boolean substitution for ${actualValue}: ${substitutedValue}, final: ${value}`
            );
          }
        } else if (prefix) {
          // No substitutions defined, but we have a prefix
          value = `${prefix}-${actualValue}`;
          console.log(`[NAMING] No substitution, using prefix: ${value}`);
        }
      } else if (
        value &&
        typeof value === "object" &&
        value._prefixed &&
        !alreadyProcessed
      ) {
        // Handle prefixed values even when no substitutions are defined
        value = `${value.prefix}-${value.value}`;
        console.log(
          `[NAMING] No substitutions defined, using prefixed value: ${value}`
        );
      }

      return value !== undefined && value !== null ? String(value) : "";
    });

    // Clean up multiple commas and trailing commas
    suffix = suffix
      .replace(/,\s*,/g, ",")
      .replace(/,\s*$/, "")
      .replace(/^\s*,/, "")
      .trim();
    if (suffix) {
      assemblyName += ", " + suffix;
    }
  }

  console.log(`[NAMING] Generated assembly name: ${assemblyName}`);
  return assemblyName;
}
