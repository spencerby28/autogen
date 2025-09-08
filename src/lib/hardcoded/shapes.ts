import type { Color } from "./colors";

export interface CustomShape {
  id: string;
  properties: Record<string, any>;
  geometry: {
    type: "polygon";
    coordinates: [number, number][][];
    connectableEdges?: [number, number][];
  };
}

export const FIRE_SPRINKLER_T_BRACKET: CustomShape = {
  id: "747a7c99-f638-4c71-a1d0-5e6a6fc2639a",
  properties: {
    name: "Fire Sprinkler T Bracket",
    color: "#4E79A7",
    TC_ID: "028244",
    comboAssembly: "fireSpinklerCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [425, 525],
        [575, 525],
        [525, 475],
        [525, 425],
        [475, 425],
        [475, 475],
        [425, 525],
        [425, 525],
      ],
    ],
    connectableEdges: [
      [1, 2],
      [5, 6],
      [3, 4],
    ],
  },
};

export const FIRE_SPRINKLER_RIGHT_ANGLE: CustomShape = {
  id: "29d7c373-c80b-473f-a28c-5520a91128e2",
  properties: {
    name: "Fire Sprinkler Right Angle",
    color: "#4ea68c",
    TC_ID: "028241",
    comboAssembly: "fireSpinklerCombo",
    absoluteCenterPosition: {
      x: 475,
      y: 475,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 550],
        [500, 550],
        [500, 500],
        [550, 500],
        [550, 450],
        [450, 450],
        [450, 550],
        [450, 550],
      ],
    ],
    connectableEdges: [
      [3, 4],
      [0, 1],
    ],
  },
};

export const FIRE_SPRINKLER: CustomShape = {
  id: "fb5a3765-eebb-4df4-aa63-06f76969d45a",
  properties: {
    name: "Fire Sprinkler Head",
    color: "#ec4b22",
    TC_ID: "033151",
    comboAssembly: "fireSprinklerCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 475,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 425],
        [475, 450],
        [500, 475],
        [525, 450],
        [550, 425],
        [550, 525],
        [500, 475],
        [450, 525],
        [450, 425],
        [450, 425],
      ],
    ],
  },
};

export const FIRE_SPRINKLER_ADAPTER: CustomShape = {
  id: "29d7c373-c80b-473f-a28c-5520a91128e2",
  properties: {
    name: "Fire Sprinkler Adapter",
    color: "#4ea68c",
    TC_ID: "028246",
    comboAssembly: "fireSpinklerCombo",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 550],
        [500, 550],
        [500, 500],
        [550, 500],
        [550, 450],
        [450, 450],
        [450, 550],
        [450, 550],
      ],
    ],
  },
};

export const FIRE_SPRINKLER_RISER: CustomShape = {
  id: "ad430c88-7f60-4f62-9085-2bebc283986c",
  properties: {
    name: "Fire Sprinkler Riser",
    color: "#FFD700",
    TC_ID: "033028",
    comboAssembly: "fireSpinklerCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [500, 450],
        [550, 550],
        [450, 550],
        [500, 450],
      ],
    ],
    connectableEdges: [[1, 2]],
  },
};

// Waste Supply System Shapes
export const WASTE_ABS_FEMALE_THREADED_ADAPTER_3: CustomShape = {
  id: "waste-abs-female-threaded-adapter-3",
  properties: {
    name: '3" ABS Female Threaded Adapter',
    color: "#8B4513",
    TC_ID: "009949",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 475],
        [525, 475],
        [525, 525],
        [475, 525],
        [475, 475],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const WASTE_ABS_MIPT_PLUG_3: CustomShape = {
  id: "waste-abs-mipt-plug-3",
  properties: {
    name: '3" ABS MIPT Plug',
    color: "#654321",
    TC_ID: "009961",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 480],
        [520, 480],
        [520, 520],
        [480, 520],
        [480, 480],
      ],
    ],
  },
};

export const WASTE_ABS_SANITARY_TEE_3: CustomShape = {
  id: "waste-abs-sanitary-tee-3",
  properties: {
    name: '3" x 3" x 3" ABS Sanitary Tee',
    color: "#A0522D",
    TC_ID: "009979",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 475],
        [550, 475],
        [525, 450],
        [525, 425],
        [475, 425],
        [475, 450],
        [450, 475],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [4, 5],
    ],
  },
};

export const WASTE_ABS_P_TRAP_2: CustomShape = {
  id: "waste-abs-p-trap-2",
  properties: {
    name: '2" ABS P-Trap with cleanout',
    color: "#8B7355",
    TC_ID: "009958",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 450],
        [500, 450],
        [550, 475],
        [550, 525],
        [500, 550],
        [450, 525],
        [450, 450],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [4, 5],
    ],
  },
};

export const WASTE_ABS_45_ELBOW_2: CustomShape = {
  id: "waste-abs-45-elbow-2",
  properties: {
    name: '2" ABS 45 ELBOW',
    color: "#D2691E",
    TC_ID: "009909",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 450],
        [525, 475],
        [550, 525],
        [525, 550],
        [475, 525],
        [450, 475],
        [475, 450],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [3, 4],
    ],
  },
};

export const WASTE_ABS_WYE_3X3X2: CustomShape = {
  id: "waste-abs-wye-3x3x2",
  properties: {
    name: '3" x 3" x 2" ABS WYE',
    color: "#CD853F",
    TC_ID: "010003",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [425, 500],
        [475, 475],
        [525, 475],
        [575, 500],
        [550, 525],
        [500, 550],
        [450, 525],
        [425, 500],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [5, 6],
    ],
  },
};

export const WASTE_ABS_SANITARY_TEE_2: CustomShape = {
  id: "waste-abs-sanitary-tee-2",
  properties: {
    name: '2" x 2" x 2" ABS SANITARY TEE',
    color: "#DEB887",
    TC_ID: "009976",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [460, 480],
        [540, 480],
        [520, 460],
        [520, 440],
        [480, 440],
        [480, 460],
        [460, 480],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [4, 5],
    ],
  },
};

export const WASTE_ABS_FEMALE_THREADED_ADAPTER_2: CustomShape = {
  id: "waste-abs-female-threaded-adapter-2",
  properties: {
    name: '2" ABS Female Threaded Adapter',
    color: "#F4A460",
    TC_ID: "009948",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 480],
        [520, 480],
        [520, 520],
        [480, 520],
        [480, 480],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const WASTE_ABS_MIPT_PLUG_2: CustomShape = {
  id: "waste-abs-mipt-plug-2",
  properties: {
    name: '2" ABS MIPT Plug',
    color: "#DAA520",
    TC_ID: "009960",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [485, 485],
        [515, 485],
        [515, 515],
        [485, 515],
        [485, 485],
      ],
    ],
  },
};

export const WASTE_ABS_45_ELBOW_3: CustomShape = {
  id: "waste-abs-45-elbow-3",
  properties: {
    name: '3" ABS 45 ELBOW',
    color: "#B8860B",
    TC_ID: "009910",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 445],
        [530, 470],
        [555, 530],
        [530, 555],
        [470, 530],
        [445, 470],
        [470, 445],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [3, 4],
    ],
  },
};

export const WASTE_ABS_COMBI_3: CustomShape = {
  id: "waste-abs-combi-3",
  properties: {
    name: '3" x 3" x 3" ABS Combi',
    color: "#9ACD32",
    TC_ID: "009930",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [425, 475],
        [475, 425],
        [525, 425],
        [575, 475],
        [575, 525],
        [525, 575],
        [475, 575],
        [425, 525],
        [425, 475],
      ],
    ],
    connectableEdges: [
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 0],
    ],
  },
};

export const WASTE_ABS_LONG_90_ELBOW_3: CustomShape = {
  id: "waste-abs-long-90-elbow-3",
  properties: {
    name: '3" ABS LONG 90 ELBOW',
    color: "#6B8E23",
    TC_ID: "009952",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 450],
        [500, 450],
        [550, 500],
        [550, 550],
        [500, 550],
        [450, 500],
        [450, 450],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [3, 4],
    ],
  },
};

export const WASTE_CLAMPING_HANGER_3: CustomShape = {
  id: "waste-clamping-hanger-3",
  properties: {
    name: '3" Clamping Hanger ASM Tall',
    color: "#708090",
    TC_ID: "033478",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 450],
        [525, 450],
        [525, 550],
        [475, 550],
        [475, 450],
      ],
    ],
  },
};

export const WASTE_CLAMPING_HANGER_2: CustomShape = {
  id: "waste-clamping-hanger-2",
  properties: {
    name: '2" Clamping Hanger ASSEM',
    color: "#778899",
    TC_ID: "012722",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 460],
        [520, 460],
        [520, 540],
        [480, 540],
        [480, 460],
      ],
    ],
  },
};

export const WASTE_ABS_HXH_90_ELBOW: CustomShape = {
  id: "waste-abs-hxh-90-elbow",
  properties: {
    name: '2" ABS HXH 90 Elbow',
    color: "#2F4F4F",
    TC_ID: "038985",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [460, 460],
        [500, 460],
        [540, 500],
        [540, 540],
        [500, 540],
        [460, 500],
        [460, 460],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [3, 4],
    ],
  },
};

export const WASTE_ABS_COUPLING_2_009933: CustomShape = {
  id: "waste-abs-coupling-2-009933",
  properties: {
    name: '2" ABS Coupling',
    color: "#8B4513",
    TC_ID: "009933",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 485],
        [525, 485],
        [525, 515],
        [475, 515],
        [475, 485],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const WASTE_ABS_COUPLING_3_009934: CustomShape = {
  id: "waste-abs-coupling-3-009934",
  properties: {
    name: '3" ABS Coupling',
    color: "#A0522D",
    TC_ID: "009934",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 480],
        [530, 480],
        [530, 520],
        [470, 520],
        [470, 480],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const WASTE_ABS_DWV_ADJ_CLOSET_FLANGE_4X3_031211: CustomShape = {
  id: "waste-abs-dwv-adj-closet-flange-4x3-031211",
  properties: {
    name: "ABS DWV ADJ CLOSET FLANGE, 4 X 3",
    color: "#8B4513",
    TC_ID: "031211",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [425, 425],
        [575, 425],
        [575, 575],
        [425, 575],
        [425, 425],
      ],
    ],
    connectableEdges: [[2, 3]],
  },
};

export const WASTE_1_4_PVC_TOILET_FLANGE_SPACER_023502: CustomShape = {
  id: "waste-1-4-pvc-toilet-flange-spacer-023502",
  properties: {
    name: "1/4in PVC TOILET FLANGE SPACER",
    color: "#DEB887",
    TC_ID: "023502",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [460, 460],
        [540, 460],
        [540, 540],
        [460, 540],
        [460, 460],
      ],
    ],
  },
};

export const WASTE_6_FLANGED_SEALING_GROMMET_ASM_017116: CustomShape = {
  id: "waste-6-flanged-sealing-grommet-asm-017116",
  properties: {
    name: '6" Flanged Sealing Grommet ASM',
    color: "#696969",
    TC_ID: "017116",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [400, 400],
        [600, 400],
        [600, 600],
        [400, 600],
        [400, 400],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const WASTE_2_PVC_FLEX_90_ELBOW_025106: CustomShape = {
  id: "waste-2-pvc-flex-90-elbow-025106",
  properties: {
    name: '2" PVC FLEX 90 ELBOW',
    color: "#4682B4",
    TC_ID: "025106",
    comboAssembly: "wasteSupplyCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 470],
        [500, 470],
        [530, 500],
        [530, 530],
        [500, 530],
        [470, 500],
        [470, 470],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [3, 4],
    ],
  },
};

// Supply Plumbing System Shapes
export const SUPPLY_STAND_OFF_STRAP: CustomShape = {
  id: "supply-stand-off-strap",
  properties: {
    name: 'Stand Off Two Hole Strap, 3/4" CPVC Pipe',
    color: "#C0C0C0",
    TC_ID: "029229",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [487, 475],
        [513, 475],
        [513, 525],
        [487, 525],
        [487, 475],
      ],
    ],
  },
};

export const SUPPLY_BALL_VALVE: CustomShape = {
  id: "supply-ball-valve",
  properties: {
    name: 'Ball Valve, 3/4" CPVC, Slip Slip',
    color: "#4682B4",
    TC_ID: "029228",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [460, 480],
        [540, 480],
        [540, 520],
        [460, 520],
        [460, 480],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const SUPPLY_CPVC_ADAPTER: CustomShape = {
  id: "supply-cpvc-adapter",
  properties: {
    name: '3/4" S x MIPT CPVC Adapter',
    color: "#87CEEB",
    TC_ID: "025489",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [485, 485],
        [515, 485],
        [515, 515],
        [485, 515],
        [485, 485],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const SUPPLY_CPVC_90_ELBOW: CustomShape = {
  id: "supply-cpvc-90-elbow",
  properties: {
    name: '3/4" CPVC 90 Elbow',
    color: "#5F9EA0",
    TC_ID: "025099",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 480],
        [500, 480],
        [520, 500],
        [520, 520],
        [500, 520],
        [480, 500],
        [480, 480],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [3, 4],
    ],
  },
};

export const SUPPLY_CPVC_TEE: CustomShape = {
  id: "supply-cpvc-tee",
  properties: {
    name: '3/4" CPVC Tee',
    color: "#4169E1",
    TC_ID: "025098",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 485],
        [530, 485],
        [515, 470],
        [515, 450],
        [485, 450],
        [485, 470],
        [470, 485],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [4, 5],
    ],
  },
};

export const SUPPLY_VACUUM_BREAKER: CustomShape = {
  id: "supply-vacuum-breaker",
  properties: {
    name: "Vacuum Breaker Hose Connection, Watts LF8",
    color: "#CD853F",
    TC_ID: "037283",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 485],
        [525, 485],
        [525, 515],
        [475, 515],
        [475, 485],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const SUPPLY_HOSE_BIBB: CustomShape = {
  id: "supply-hose-bibb",
  properties: {
    name: 'Hose Bibb, 3/4" MIPT',
    color: "#228B22",
    TC_ID: "033131",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 480],
        [530, 480],
        [530, 520],
        [470, 520],
        [470, 480],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const SUPPLY_PROPEX_ELBOW: CustomShape = {
  id: "supply-propex-elbow",
  properties: {
    name: '1/2" ProPEX Elbow ASM',
    color: "#FF6347",
    TC_ID: "010491",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [485, 485],
        [500, 485],
        [515, 500],
        [515, 515],
        [500, 515],
        [485, 500],
        [485, 485],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [3, 4],
    ],
  },
};

export const SUPPLY_FIPT_ADAPTER: CustomShape = {
  id: "supply-fipt-adapter",
  properties: {
    name: '3/4" FIPT x S CPVC Adapter',
    color: "#20B2AA",
    TC_ID: "025105",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [482, 482],
        [518, 482],
        [518, 518],
        [482, 518],
        [482, 482],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const SUPPLY_PROPEX_BRASS_ADAPTER: CustomShape = {
  id: "supply-propex-brass-adapter",
  properties: {
    name: '3/4" ProPEX x 3/4" CPVC Brass Adapter ASM',
    color: "#DAA520",
    TC_ID: "028403",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 480],
        [520, 480],
        [520, 520],
        [480, 520],
        [480, 480],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const SUPPLY_PROPEX_REDUCING_TEE_34_34_12: CustomShape = {
  id: "supply-propex-reducing-tee-34-34-12",
  properties: {
    name: '3/4" x 3/4" x 1/2" ProPEX Reducing Tee ASM',
    color: "#9370DB",
    TC_ID: "010546",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 485],
        [525, 485],
        [512, 475],
        [512, 450],
        [488, 450],
        [488, 475],
        [475, 485],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [4, 5],
    ],
  },
};

export const SUPPLY_PROPEX_REDUCING_TEE_34_12_12: CustomShape = {
  id: "supply-propex-reducing-tee-34-12-12",
  properties: {
    name: '3/4" x 1/2" x 1/2" PRO Pex Reducing Tee ASM',
    color: "#8A2BE2",
    TC_ID: "010558",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [478, 488],
        [522, 488],
        [510, 478],
        [510, 455],
        [490, 455],
        [490, 478],
        [478, 488],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [4, 5],
    ],
  },
};

export const SUPPLY_HOSE_BIBB_VACUUM_BREAKER_ASM: CustomShape = {
  id: "supply-hose-bibb-vacuum-breaker-asm",
  properties: {
    name: 'Hose Bibb with Vacuum Breaker, 3/4" MIPT, ASM',
    color: "#32CD32",
    TC_ID: "039010",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [455, 475],
        [545, 475],
        [545, 525],
        [455, 525],
        [455, 475],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

// Water Heater Supply System Shapes
export const SUPPLY_WATER_HEATER_SUPPLY_CONX_ASM_039046: CustomShape = {
  id: "supply-water-heater-supply-conx-asm-039046",
  properties: {
    name: "WATER HEATER SUPPLY CONX ASM",
    color: "#FF4500",
    TC_ID: "039046",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [425, 450],
        [575, 450],
        [575, 550],
        [425, 550],
        [425, 450],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const SUPPLY_TW_5_THERMAL_EXPANSION_TANK_RIGHT_ASM_039044: CustomShape =
  {
    id: "supply-tw-5-thermal-expansion-tank-right-asm-039044",
    properties: {
      name: "TW-5 THERMAL EXPANSION TANK, RIGHT ASM",
      color: "#DC143C",
      TC_ID: "039044",
      comboAssembly: "supplyPlumbingCombo",
      absoluteCenterPosition: {
        x: 500,
        y: 500,
      },
      type: "customGeometry",
    },
    geometry: {
      type: "polygon",
      coordinates: [
        [
          [450, 400],
          [550, 400],
          [575, 450],
          [575, 550],
          [525, 600],
          [475, 600],
          [425, 550],
          [425, 450],
          [450, 400],
        ],
      ],
      connectableEdges: [[6, 7]],
    },
  };

export const SUPPLY_3_4_BRASS_PRESSURE_RELIEF_VALVE_013258: CustomShape = {
  id: "supply-3-4-brass-pressure-relief-valve-013258",
  properties: {
    name: '3/4" BRASS PRESSURE RELIEF VALVE',
    color: "#B8860B",
    TC_ID: "013258",
    comboAssembly: "supplyPlumbingCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 460],
        [530, 460],
        [540, 480],
        [540, 520],
        [530, 540],
        [470, 540],
        [460, 520],
        [460, 480],
        [470, 460],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [4, 5],
    ],
  },
};

// HVAC Refrigerant System Shapes
export const REFRIGERANT_FEMALE_HALF_COUPLING_020200: CustomShape = {
  id: "refrigerant-female-half-coupling-020200",
  properties: {
    name: '5505-04B-06 FEMALE HALF COUPLING, 1/4"',
    color: "#FFD700",
    TC_ID: "020200",
    comboAssembly: "hvacRefrigerantCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [487, 487],
        [513, 487],
        [513, 513],
        [487, 513],
        [487, 487],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const REFRIGERANT_FEMALE_HALF_COUPLING_020229: CustomShape = {
  id: "refrigerant-female-half-coupling-020229",
  properties: {
    name: '5505-08B-08 FEMALE HALF COUPLING, 1/2"',
    color: "#FFA500",
    TC_ID: "020229",
    comboAssembly: "hvacRefrigerantCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [485, 485],
        [515, 485],
        [515, 515],
        [485, 515],
        [485, 485],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

// HVAC Duct System Shapes
export const HVAC_DUCT_WYE_028808: CustomShape = {
  id: "hvac-duct-wye-028808",
  properties: {
    name: 'DUCT, WYE, 6"X4"X4"',
    color: "#8B4513",
    TC_ID: "028808",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [425, 500],
        [475, 475],
        [525, 475],
        [575, 500],
        [550, 525],
        [500, 550],
        [450, 525],
        [425, 500],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [5, 6],
    ],
  },
};

export const HVAC_DUCT_SPLICE_COLLAR_038731: CustomShape = {
  id: "hvac-duct-splice-collar-038731",
  properties: {
    name: 'DUCT SPLICE COLLAR, 6"',
    color: "#A0522D",
    TC_ID: "038731",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 485],
        [520, 485],
        [520, 515],
        [480, 515],
        [480, 485],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const HVAC_ERV_MOUNTING_031422: CustomShape = {
  id: "hvac-erv-mounting-031422",
  properties: {
    name: "PANASONIC ERV MOUNTING ASM, BC2.1, TALL",
    color: "#CD853F",
    TC_ID: "031422",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 450],
        [550, 450],
        [550, 550],
        [450, 550],
        [450, 450],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const HVAC_ERV_FILTRATION_SLOT_018439: CustomShape = {
  id: "hvac-erv-filtration-slot-018439",
  properties: {
    name: "ERV FILTRATION SLOT SHEET METAL, ASM",
    color: "#DEB887",
    TC_ID: "018439",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 485],
        [520, 485],
        [520, 515],
        [480, 515],
        [480, 485],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const HVAC_ROOF_EXHAUST_FLANGE_027552: CustomShape = {
  id: "hvac-roof-exhaust-flange-027552",
  properties: {
    name: '6" ROOF EXHAUST FLANGE ASM',
    color: "#696969",
    TC_ID: "027552",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [460, 480],
        [540, 480],
        [540, 520],
        [460, 520],
        [460, 480],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const HVAC_DIFFUSER_ERV_WIDE_SLOT_029124: CustomShape = {
  id: "hvac-diffuser-erv-wide-slot-029124",
  properties: {
    name: "DIFFUSER ASSEM, ERV, WIDE SLOT, 4IN DUCT, AIR INLINE",
    color: "#F4A460",
    TC_ID: "029124",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 480],
        [530, 480],
        [530, 520],
        [470, 520],
        [470, 480],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const HVAC_START_COLLAR_029554: CustomShape = {
  id: "hvac-start-collar-029554",
  properties: {
    name: "HAVACO QC START COLLAR ASM, 6 IN",
    color: "#DAA520",
    TC_ID: "029554",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [460, 485],
        [540, 485],
        [540, 515],
        [460, 515],
        [460, 485],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const HVAC_MINISPLIT_PERP_039013: CustomShape = {
  id: "hvac-minisplit-perp-039013",
  properties: {
    name: "12K MINISPLIT PERP ASM",
    color: "#FF6347",
    TC_ID: "039013",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 475],
        [525, 475],
        [525, 525],
        [475, 525],
        [475, 475],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

// HVAC Condensate System Shapes
export const HVAC_CONDENSATE_PVC_COUPLING_026364: CustomShape = {
  id: "hvac-condensate-pvc-coupling-026364",
  properties: {
    name: '3/4" PVC COUPLING',
    color: "#87CEEB",
    TC_ID: "026364",
    comboAssembly: "hvacCondensateCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [480, 480],
        [520, 480],
        [520, 520],
        [480, 520],
        [480, 480],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const HVAC_CONDENSATE_PVC_90_ELBOW_025087: CustomShape = {
  id: "hvac-condensate-pvc-90-elbow-025087",
  properties: {
    name: '3/4" PVC 90 Elbow',
    color: "#4682B4",
    TC_ID: "025087",
    comboAssembly: "hvacCondensateCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 470],
        [500, 470],
        [530, 500],
        [530, 530],
        [500, 530],
        [470, 500],
        [470, 470],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const HVAC_CONDENSATE_PVC_TEE_025089: CustomShape = {
  id: "hvac-condensate-pvc-tee-025089",
  properties: {
    name: '3/4" PVC Tee',
    color: "#6495ED",
    TC_ID: "025089",
    comboAssembly: "hvacCondensateCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [470, 485],
        [530, 485],
        [515, 470],
        [515, 450],
        [485, 450],
        [485, 470],
        [470, 485],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
      [4, 5],
    ],
  },
};

export const HVAC_CONDENSATE_PVC_FLEX_ADAPTER_025305: CustomShape = {
  id: "hvac-condensate-pvc-flex-adapter-025305",
  properties: {
    name: '3/4" PVC Flex Straight Adapter',
    color: "#87CEFA",
    TC_ID: "025305",
    comboAssembly: "hvacCondensateCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [475, 485],
        [525, 485],
        [525, 515],
        [475, 515],
        [475, 485],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

// Bath Fan Exhaust System Shapes
export const HVAC_BATH_FAN_EXHAUST_DUCT_030549: CustomShape = {
  id: "hvac-bath-fan-exhaust-duct-030549",
  properties: {
    name: "BATH FAN EXHAUST DUCT",
    color: "#B0C4DE",
    TC_ID: "030549",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [450, 475],
        [550, 475],
        [550, 525],
        [450, 525],
        [450, 475],
      ],
    ],
    connectableEdges: [
      [0, 3],
      [1, 2],
    ],
  },
};

export const HVAC_BATH_FAN_ASM_270_DEG_ROTATE_039017: CustomShape = {
  id: "hvac-bath-fan-asm-270-deg-rotate-039017",
  properties: {
    name: "BATH FAN ASM 270 DEG ROTATE",
    color: "#9370DB",
    TC_ID: "039017",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [425, 425],
        [575, 425],
        [575, 575],
        [425, 575],
        [425, 425],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const HVAC_4_BATH_EXHAUST_FLANGE_ASM_028101: CustomShape = {
  id: "hvac-4-bath-exhaust-flange-asm-028101",
  properties: {
    name: '4" BATH EXHAUST FLANGE ASM',
    color: "#8FBC8F",
    TC_ID: "028101",
    comboAssembly: "hvacDuctCombo",
    absoluteCenterPosition: {
      x: 500,
      y: 500,
    },
    type: "customGeometry",
  },
  geometry: {
    type: "polygon",
    coordinates: [
      [
        [460, 460],
        [540, 460],
        [540, 540],
        [460, 540],
        [460, 460],
      ],
    ],
    connectableEdges: [
      [0, 1],
      [2, 3],
    ],
  },
};

export const CUSTOM_SHAPES = {
  FIRE_SPRINKLER_T_BRACKET,
  FIRE_SPRINKLER_RIGHT_ANGLE,
  FIRE_SPRINKLER,
  FIRE_SPRINKLER_ADAPTER,
  FIRE_SPRINKLER_RISER,
  WASTE_ABS_FEMALE_THREADED_ADAPTER_3,
  WASTE_ABS_MIPT_PLUG_3,
  WASTE_ABS_SANITARY_TEE_3,
  WASTE_ABS_P_TRAP_2,
  WASTE_ABS_45_ELBOW_2,
  WASTE_ABS_WYE_3X3X2,
  WASTE_ABS_SANITARY_TEE_2,
  WASTE_ABS_FEMALE_THREADED_ADAPTER_2,
  WASTE_ABS_MIPT_PLUG_2,
  WASTE_ABS_45_ELBOW_3,
  WASTE_ABS_COMBI_3,
  WASTE_ABS_LONG_90_ELBOW_3,
  WASTE_CLAMPING_HANGER_3,
  WASTE_CLAMPING_HANGER_2,
  WASTE_ABS_HXH_90_ELBOW,
  WASTE_ABS_COUPLING_2_009933,
  WASTE_ABS_COUPLING_3_009934,
  WASTE_ABS_DWV_ADJ_CLOSET_FLANGE_4X3_031211,
  WASTE_1_4_PVC_TOILET_FLANGE_SPACER_023502,
  WASTE_6_FLANGED_SEALING_GROMMET_ASM_017116,
  WASTE_2_PVC_FLEX_90_ELBOW_025106,
  SUPPLY_STAND_OFF_STRAP,
  SUPPLY_BALL_VALVE,
  SUPPLY_CPVC_ADAPTER,
  SUPPLY_CPVC_90_ELBOW,
  SUPPLY_CPVC_TEE,
  SUPPLY_VACUUM_BREAKER,
  SUPPLY_HOSE_BIBB,
  SUPPLY_PROPEX_ELBOW,
  SUPPLY_FIPT_ADAPTER,
  SUPPLY_PROPEX_BRASS_ADAPTER,
  SUPPLY_PROPEX_REDUCING_TEE_34_34_12,
  SUPPLY_PROPEX_REDUCING_TEE_34_12_12,
  SUPPLY_HOSE_BIBB_VACUUM_BREAKER_ASM,
  SUPPLY_WATER_HEATER_SUPPLY_CONX_ASM_039046,
  SUPPLY_TW_5_THERMAL_EXPANSION_TANK_RIGHT_ASM_039044,
  SUPPLY_3_4_BRASS_PRESSURE_RELIEF_VALVE_013258,
  REFRIGERANT_FEMALE_HALF_COUPLING_020200,
  REFRIGERANT_FEMALE_HALF_COUPLING_020229,
  HVAC_DUCT_WYE_028808,
  HVAC_DUCT_SPLICE_COLLAR_038731,
  HVAC_ERV_MOUNTING_031422,
  HVAC_ERV_FILTRATION_SLOT_018439,
  HVAC_ROOF_EXHAUST_FLANGE_027552,
  HVAC_DIFFUSER_ERV_WIDE_SLOT_029124,
  HVAC_START_COLLAR_029554,
  HVAC_MINISPLIT_PERP_039013,
  HVAC_CONDENSATE_PVC_COUPLING_026364,
  HVAC_CONDENSATE_PVC_90_ELBOW_025087,
  HVAC_CONDENSATE_PVC_TEE_025089,
  HVAC_CONDENSATE_PVC_FLEX_ADAPTER_025305,
  HVAC_BATH_FAN_EXHAUST_DUCT_030549,
  HVAC_BATH_FAN_ASM_270_DEG_ROTATE_039017,
  HVAC_4_BATH_EXHAUST_FLANGE_ASM_028101,
} as const;

export default CUSTOM_SHAPES;
