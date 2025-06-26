import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url, parent }) => {
  try {
    // Get projects from layout data
    const { projects } = await parent();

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
