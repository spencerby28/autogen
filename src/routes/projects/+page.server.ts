import type { PageServerLoad } from "./$types";
import { CoverApi } from "$lib/services/cover-api";

export const load: PageServerLoad = async ({ url, parent }) => {
  try {
    // Get projects from layout data
    const { projects } = await parent();

    // Fetch project plans
    const projectPlansResult = await CoverApi.Postgres.$revs_file_content({
      params: { datatype: "projectPlan" },
    });

    let projectPlans = [];
    if (projectPlansResult.data?.datatypes?.projectPlan) {
      projectPlans = Object.keys(projectPlansResult.data.datatypes.projectPlan);
    }

    // Get query parameters for client-side filtering
    const status = url.searchParams.get("status");
    const assignee = url.searchParams.get("assignee");
    const search = url.searchParams.get("search");
    const sortBy = url.searchParams.get("sortBy") || "priority";
    const sortOrder = url.searchParams.get("sortOrder") || "asc";

    // Get unique statuses and assignees for filters
    const statuses = [...new Set(projects.map((p: any) => p.status))];
    const assignees = [...new Set(projects.map((p: any) => p.assignee))];

    return {
      projects,
      projectPlans,
      filters: {
        statuses,
        assignees,
        currentStatus: status,
        currentAssignee: assignee,
        currentSearch: search,
        currentSortBy: sortBy,
        currentSortOrder: sortOrder,
      },
    };
  } catch (error) {
    console.error("Error loading projects:", error);
    return {
      projects: [],
      filters: {
        statuses: [],
        assignees: [],
        currentStatus: null,
        currentAssignee: null,
        currentSearch: null,
        currentSortBy: "priority",
        currentSortOrder: "asc",
      },
      error: "Failed to load projects",
    };
  }
};
