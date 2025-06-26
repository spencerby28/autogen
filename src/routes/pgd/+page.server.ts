import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ parent }) => {
  // Get projects from layout data
  const { projects } = await parent();

  return {
    projects,
  };
};
