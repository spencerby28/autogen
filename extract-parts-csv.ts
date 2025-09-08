import { partCatalogs } from './src/lib/hardcoded/parts-catalog';

function generatePartsCSV(): string {
  const csvRows: string[] = [];
  let sequentialId = 1;

  // Process all parts from all catalogs
  for (const catalog of partCatalogs) {
    for (const part of catalog.parts) {
      const modelNumber = part.properties.modelNumber || '';
      const name = part.name.replace(/"/g, '""'); // Escape quotes in CSV
      const systemType = part.systemType;
      
      // Add row to CSV (matching your format: id, modelNumber, name, systemType)
      csvRows.push(`${sequentialId}\t${modelNumber}\t${name}\t${systemType}`);
      sequentialId++;
    }
  }

  return csvRows.join('\n');
}

// Generate and log the CSV
const csv = generatePartsCSV();
console.log(csv);