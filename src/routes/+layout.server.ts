import { redirect } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ fetch, url }) => {
  // Redirect root path to /proj
  if (url.pathname === "/") {
    throw redirect(302, "/projects");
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
