import type { PageServerLoad } from "./$types";
import { error } from "@sveltejs/kit";
import { db } from "$lib/server/db";
import { templateProjects } from "$lib/server/db/schema";
import { eq } from "drizzle-orm";
import type { TemplateProject } from "$lib/types";

export const load: PageServerLoad = async ({ params }) => {
  const projectId = params.id;

  try {
    // Try to find the template project by project ID
    const result = await db
      .select()
      .from(templateProjects)
      .where(eq(templateProjects.projectId, projectId));

    if (result.length === 0) {
      throw error(404, `Template project with ID "${projectId}" not found`);
    }

    const templateProject = result[0] as TemplateProject;

    return {
      templateProject,
      projectId,
    };
  } catch (err) {
    console.error("Error loading template project:", err);
    if (err instanceof Error && "status" in err) {
      throw err; // Re-throw SvelteKit errors
    }
    throw error(500, "Failed to load template project");
  }
};
