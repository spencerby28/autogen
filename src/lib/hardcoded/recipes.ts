import type { ComboRecipe } from "$lib/types/recipe.types";

export const comboRecipes: ComboRecipe[] = [
  // {
  //   recipeName: "Fenestration Exterior Sliding Assembly",
  //   comboPartPrefix: "SLIDING FEN ASM",
  //   comboPartSuffix: "{frameLength}, {column.zurring}, {column.seal}",
  //   description:
  //     "Full Assembly of Sliding Fenestration with Header, Column, and Casing",
  //   nameSubstitutions: {
  //     //list
  //     //allow from list to be chosen (in input params)
  //     frameLength: {
  //       "2370": "4G",
  //       "3630": "6G",
  //     },
  //     //enum: both, left, right, none
  //     zurring: {
  //       both: "ZB",
  //       left: "ZL",
  //       right: "ZR",
  //       none: "", // No suffix for none
  //       false: "", // Backwards compatibility
  //       true: "Z", // Backwards compatibility (assumes both)
  //     },
  //     seal: "S",
  //   },
  //   parentProductGroup: "Fenestration Exterior Sliding Casing Assembly",
  //   productGroups: {
  //     columnInlineAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Inline Assembly",
  //       productGroupPrefix: "ILC",
  //     },
  //     columnOutsideAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Outside Assembly",
  //       productGroupPrefix: "OCC",
  //     },
  //     columnInsideAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Inside Assembly",
  //       productGroupPrefix: "ICC",
  //     },
  //     fenestrationHeaderAssembly: {
  //       productGroupName: "Fenestration Header Assembly",
  //     },
  //   }
  // },
  // {
  //   recipeName: "Fenestration Exterior Fixed Assembly",
  //   comboPartPrefix: "FIXED FEN ASM",
  //   comboPartSuffix: "{frameLength}, {column.zurring}, {column.seal}, {bath}",
  //   description:
  //     "Full Assembly of Fixed Fenestration with Header, Column, and Casing",
  //   nameSubstitutions: {
  //     frameLength: {
  //       "1110": "2G",
  //     },
  //     zurring: {
  //       both: "ZB",
  //       left: "ZL",
  //       right: "ZR",
  //       none: "",
  //       false: "",
  //       true: "Z",
  //     },
  //     seal: "S",
  //     bath: {
  //       true: "BATH",
  //       false: "",
  //     },
  //   },
  //   parentProductGroup: "Fenestration Exterior Fixed Casing Assembly",
  //   productGroups: {
  //     columnInlineAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Inline Assembly",
  //       productGroupPrefix: "ILC",
  //     },
  //     columnOutsideAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Outside Assembly",
  //       productGroupPrefix: "OCC",
  //     },
  //     columnInsideAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Inside Assembly",
  //       productGroupPrefix: "ICC",
  //     },
  //     fenestrationHeaderAssembly: {
  //       productGroupName: "Fenestration Header Assembly",
  //     },
  //     insulatedGlassUnit: {
  //       partFamily: "ig",
  //       productGroupName: "Insulated Glass Unit",
  //     },
  //   },
  // },
  // {
  //   recipeName: "Fenestration Exterior Swing Assembly",
  //   comboPartPrefix: "SWING FEN ASM",
  //   comboPartSuffix: "{frameLength}, {column.zurring}, {column.seal}, {bath}",
  //   description:
  //     "Full Assembly of Swing Fenestration with Header, Column, and Casing",
  //   nameSubstitutions: {
  //     frameLength: {
  //       "1110": "2G",
  //     },
  //     zurring: {
  //       both: "ZB",
  //       left: "ZL",
  //       right: "ZR",
  //       none: "",
  //       false: "",
  //       true: "Z",
  //     },
  //     seal: "S",
  //   },
  //   parentProductGroup: "Fenestration Exterior Swing Casing Assembly",
  //   productGroups: {
  //     columnInlineAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Inline Assembly",
  //       productGroupPrefix: "ILC",
  //     },
  //     columnOutsideAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Outside Assembly",
  //       productGroupPrefix: "OCC",
  //     },
  //     columnInsideAssembly: {
  //       partFamily: "column",
  //       productGroupName: "Column Inside Assembly",
  //       productGroupPrefix: "ICC",
  //     },
  //     fenestrationHeaderAssembly: {
  //       productGroupName: "Fenestration Header Assembly",
  //     },
  //   },
  // },
  // {
  //   recipeName: "technicalTrack",
  //   comboPartPrefix: "TECHNICAL TRACK ASM",
  //   comboPartSuffix:
  //     "{length}, L({light1}, {light2}, {light3}, {light4}), {type}",
  //   description: "Technical Track with Light Fixture",
  //   nameSubstitutions: {
  //     length: {
  //       useGridSize: true,
  //     },
  //     type: {
  //       adjustable: "ADJ",
  //       fixed: "",
  //     },
  //   },
  //   parentProductGroup: "Technical Track Assembly",
  //   productGroups: {
  //     technicalTrack: {
  //       productGroupName: "Technical Track Assembly",
  //     },
  //     lightFixture: {
  //       productGroupName: "Light Fixture Assembly",
  //     },
  //   },
  // },
  {
    recipeName: "interiorFenestration",
    comboPartPrefix: "INTERIOR FEN ASM",
    comboPartSuffix: "{swingDirection}, {bath}",
    description: "Interior Fenestration with Swing Casing and Door Slab",
    nameSubstitutions: {
      swingDirection: {
        left: "L",
        right: "R",
      },
      bath: {
        true: "BATH",
        false: "",
      },
    },
    parentProductGroup: "Fenestration Interior Swing Assembly",
    productGroups: {
      interiorSwingCasing: {
        productGroupName: "Fenestration Interior Swing Casing",
        productGroupPrefix: "ISC",
      },
      interiorSwingDoorSlab: {
        productGroupName: "Fenestration Interior Swing Door Slab",
        productGroupPrefix: "ISS",
      },
    },
  },
];
