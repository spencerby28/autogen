import type { PageServerLoad } from "./$types";
import { CoverApi } from "$lib/services/cover-api";

export const load: PageServerLoad = async ({ url }) => {
  try {
    // Fetch template projects
    const templateProjectsResponse = await fetch(
      `${url.origin}/api/template-projects`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      }
    );

    if (!templateProjectsResponse.ok) {
      throw new Error("Failed to fetch template projects");
    }

    const templateProjects = await templateProjectsResponse.json();

    // Fetch project plans
    const projectPlansResult = await CoverApi.Postgres.$revs_file_content({
      params: { datatype: "projectPlan" },
    });

    let projectPlans = [];
    if (projectPlansResult.data?.datatypes?.projectPlan) {
      projectPlans = Object.keys(projectPlansResult.data.datatypes.projectPlan);
    }

    // Get unique template IDs for filtering
    const templateIds = [
      ...new Set(templateProjects.map((tp: any) => tp.templateId)),
    ];
    const instanceNames = [
      ...new Set(templateProjects.map((tp: any) => tp.instanceName)),
    ];
    const gridTemplateIds = [
      ...new Set(templateProjects.map((tp: any) => tp.gridTemplateId)),
    ];
    const creationStatuses = [
      ...new Set(templateProjects.map((tp: any) => tp.creationStatus)),
    ];

    return {
      templateProjects,
      projectPlans,
      filters: {
        templateIds,
        instanceNames,
        gridTemplateIds,
        creationStatuses,
      },
    };
  } catch (error) {
    console.error("Error loading template projects:", error);
    return {
      templateProjects: [],
      projectPlans: [],
      filters: {
        templateIds: [],
        instanceNames: [],
        gridTemplateIds: [],
        creationStatuses: [],
      },
      error: "Failed to load template projects",
    };
  }
};
