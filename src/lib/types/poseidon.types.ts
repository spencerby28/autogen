export interface AssemblyPart {
  itemId: string;
  revision: string;
  /** 16-element transformation matrix */
  xform: number[];
}

export interface AssemblyPayload {
  assemblyName: string;
  assemblyDescription: string;
  parts: AssemblyPart[];
}

export interface IntersectionResult {
  configurationHash: string;
  assemblyName: string;
  productGroup: string;
  originalPayload: AssemblyPayload;
}

export interface ComboPartRecipe {
  id: number;
  comboId: string;
  name: string;
  parent: string;
  children: string[];
  /** Additional fields from the API are captured but marked optional */
  [key: string]: any;
}
