import { writable, derived } from "svelte/store";
import { page } from "$app/stores";
import type { Project } from "$lib/types/project";

export const projects = writable<Project[]>([]);

export const filteredProjects = derived(
  [projects, page],
  ([$projects, $page]) => {
    if (!$projects) return [];

    const status = $page.url.searchParams.get("status");
    const assignee = $page.url.searchParams.get("assignee");
    const search = $page.url.searchParams.get("search");
    const sortBy = $page.url.searchParams.get("sortBy") || "priority";
    const sortOrder = $page.url.searchParams.get("sortOrder") || "asc";

    let list = [...$projects];

    // Filters
    if (status) list = list.filter((p) => p.status === status);
    if (assignee) list = list.filter((p) => p.assignee === assignee);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.projectId.toLowerCase().includes(q) ||
          (p.tcId && p.tcId.toLowerCase().includes(q))
      );
    }

    // Sorting
    list.sort((a, b) => {
      const dir = sortOrder === "desc" ? -1 : 1;
      switch (sortBy) {
        case "name":
          return a.name.localeCompare(b.name) * dir;
        case "status":
          return a.status.localeCompare(b.status) * dir;
        case "assignee":
          return a.assignee.localeCompare(b.assignee) * dir;
        case "createdAt":
          return (
            (new Date(a.createdAt || 0).getTime() -
              new Date(b.createdAt || 0).getTime()) *
            dir
          );
        default:
          return (a.priority - b.priority) * dir;
      }
    });

    return list;
  }
);
