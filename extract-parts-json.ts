// Extract parts data to JSON format
import { partCatalogs } from "./src/lib/hardcoded/parts-catalog";
import { writeFileSync } from "fs";

interface PartRecord {
  id: number;
  tc_id: string;
  name: string;
  system_type: string;
}

function generatePartsJSON(): PartRecord[] {
  const parts: PartRecord[] = [];
  let sequentialId = 1;

  // Process all parts from all catalogs
  for (const catalog of partCatalogs) {
    for (const part of catalog.parts) {
      const partRecord: PartRecord = {
        id: sequentialId,
        tc_id: part.properties.modelNumber || "",
        name: part.name,
        system_type: part.systemType,
      };

      parts.push(partRecord);
      sequentialId++;
    }
  }

  return parts;
}

// Generate and save JSON
const partsData = generatePartsJSON();
const jsonOutput = JSON.stringify(partsData, null, 2);

// Save to file
writeFileSync("parts-catalog.json", jsonOutput, "utf8");
console.log(`Exported ${partsData.length} parts to parts-catalog.json`);

// Also output to console
console.log(jsonOutput);









