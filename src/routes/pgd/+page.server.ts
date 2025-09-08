import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ parent, url }) => {
  // Get projects from layout data
  const { projects } = await parent();

  // Extract query parameters
  const planId = url.searchParams.get("planId");
  const project = url.searchParams.get("project");
  const runId = url.searchParams.get("runid");

  return {
    projects,
    planId,
    project,
    runId,
  };
};
