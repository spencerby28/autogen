import { writable, derived } from "svelte/store";
import type {
  ProductGroupsApiResponse,
  RunApiResponse,
  CsysEntry,
  AssemblyEntry,
} from "$lib/types/api.types";

// Shared stores for project data across the application
export const baseProductGroupsData = writable<ProductGroupsApiResponse | null>(
  null
);
export const productGroupsData = writable<ProductGroupsApiResponse | null>(
  null
);
export const runData = writable<RunApiResponse | null>(null);
export const csysData = writable<CsysEntry[] | null>(null);
export const assembliesData = writable<AssemblyEntry[]>([]);
export const projectPlans = writable<any[]>([]);
export const selectedProjectPlanId = writable<string | null>(null);
export const selectedRunIdStore = writable<string | null>(null);
export const currentProjectId = writable<string | null>(null);
export const loading = writable<boolean>(false);
export const error = writable<string | null>(null);

// Usage counts derived from run data
export const usageCounts = derived(runData, ($runData) => {
  const counts: Record<
    string,
    {
      total: number;
      direct: number;
      partRecipe: number;
      items: Set<string>;
      directItems: Set<string>;
      partRecipeItems: Set<string>;
    }
  > = {};

  if ($runData?.data?.data?.outputs) {
    $runData.data.data.outputs.forEach((output: any) => {
      // Check direct productGroup
      const pgData = output.properties?.productGroup;
      if (pgData) {
        const key = pgData.filename;
        if (!counts[key]) {
          counts[key] = {
            total: 0,
            direct: 0,
            partRecipe: 0,
            items: new Set(),
            directItems: new Set(),
            partRecipeItems: new Set(),
          };
        }
        counts[key].total += 1;
        counts[key].direct += 1;
        counts[key].items.add(output.properties.name);
        counts[key].directItems.add(output.properties.name);
      }

      // Check productGroups within partRecipe children
      const recipeChildren = output.properties?.partRecipe?.children;
      if (Array.isArray(recipeChildren)) {
        recipeChildren.forEach((child: any) => {
          const childPgData = child.properties?.productGroup;
          if (childPgData && childPgData.filename) {
            const key = childPgData.filename;
            if (!counts[key]) {
              counts[key] = {
                total: 0,
                direct: 0,
                partRecipe: 0,
                items: new Set(),
                directItems: new Set(),
                partRecipeItems: new Set(),
              };
            }
            counts[key].total += 1;
            counts[key].partRecipe += 1;
            counts[key].items.add(
              child.properties?.name || output.properties?.name
            );
            counts[key].partRecipeItems.add(
              child.properties?.name || output.properties?.name
            );
          }
        });
      }
    });
  }

  return counts;
});
