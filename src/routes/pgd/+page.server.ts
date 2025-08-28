import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ parent, url }) => {
  // Get projects from layout data
  const { projects } = await parent();

  // Extract projectPlan query parameter
  const projectPlan = url.searchParams.get("projectPlan");

  return {
    projects,
    projectPlan,
  };
};
