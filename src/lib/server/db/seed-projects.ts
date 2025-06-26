import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { projects as projectsTable } from "./schema";
import { projects as projectsData } from "../../projects/projects";

// Use process.env directly for Node.js context
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set');
}

// Create a direct database connection for seeding
const client = postgres(process.env.DATABASE_URL);
const db = drizzle(client);

async function seedProjects() {
  console.log("Starting project seed...");

  try {
    // Clear existing projects (optional - comment out if you want to keep existing data)
    await db.delete(projectsTable);
    console.log("Cleared existing projects");

    // Insert projects from the static data
    for (const project of projectsData) {
      await db.insert(projectsTable).values({
        projectId: project.id,
        name: project.name,
        status: project.status,
        assignee: project.assignee,
        priority: project.priority,
        tcId: project.tcId || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`Inserted project: ${project.name}`);
    }

    console.log(`Successfully seeded ${projectsData.length} projects`);
  } catch (error) {
    console.error("Error seeding projects:", error);
    process.exit(1);
  } finally {
    // Close the database connection
    await client.end();
  }

  process.exit(0);
}

// Run the seed
seedProjects();
