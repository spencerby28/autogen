import { redirect } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ fetch, url }) => {
  // Redirect root path to /proj
  // Redirect /projects to /template-projects unless override=true is present in the query
  if (url.pathname === "/projects" && url.searchParams.get("override") !== "true") {
    throw redirect(302, "/template-projects");
  }

  try {
    // Fetch all projects without filters for global access
    const response = await fetch("/api/projects");
    const projects = await response.json();

    if (!response.ok) {
      throw new Error(projects.error || "Failed to fetch projects");
    }

    // Parse metadata JSON strings into objects for easier client use
    projects.forEach((p: any) => {
      if (p.metadata && typeof p.metadata === "string") {
        try {
          p.metadata = JSON.parse(p.metadata);
        } catch {
          // leave as string if parse fails
        }
      }
    });

    return {
      projects,
    };
  } catch (error) {
    console.error("Error loading projects in layout:", error);
    return {
      projects: [],
    };
  }
};
