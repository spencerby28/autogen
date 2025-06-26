export interface ComboRecipe {
  /** Unique identifier */
  recipeName: string;

  /** Optional human-readable explanation */
  description?: string;

  /** Single template for the composite name (takes precedence if supplied) */
  comboPartName?: string;

  /** Fixed prefix for the composite name – can still contain placeholders */
  comboPartPrefix?: string;
  /** Fixed suffix for the composite name – can still contain placeholders */
  comboPartSuffix?: string;

  /** Mapping rules for displaying param values inside templates */
  nameSubstitutions?: NameSubstitutions;

  /** High-level grouping metadata */
  parentProductGroup?: string;

  /** All component parts referenced by this recipe, keyed by an alias */
  productGroups: ProductGroupDictionary;

  /** Optional catalogue of example parameter sets */
  includedRecipes?: string[];
}
export interface NameSubstitutions {
  [placeholder: string]: string | Record<string, string> | { useGridSize?: boolean };
}

export interface ProductGroupReference {
  /** The exact name of the ProductGroup inside the API dataset */
  productGroupName: string;
  /** Optional family/role information (free-form) */
  partFamily?: string;
  /** Optional prefix for the product group */
  productGroupPrefix?: string;
}

export type ProductGroupDictionary = Record<string, ProductGroupReference>;
