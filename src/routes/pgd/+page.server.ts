import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ parent, url }) => {
  // Get projects from layout data
  const { projects } = await parent();

  // Extract planId query parameter (matches what template projects send)
  const planId = url.searchParams.get("planId");
  const project = url.searchParams.get("project");

  return {
    projects,
    planId,
    project,
  };
};
