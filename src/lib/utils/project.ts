import type { Project } from "$lib/types/project";

export function getStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "in progress":
      return "bg-blue-100 text-blue-800";
    case "completed":
      return "bg-green-100 text-green-800";
    case "on hold":
      return "bg-yellow-100 text-yellow-800";
    case "not started":
    default:
      return "bg-gray-100 text-gray-800";
  }
}

export function getAssigneeNickname(assignee: string): string {
  switch (assignee) {
    case "Anthony Karroum":
      return "Tony";
    case "Hamahito Hokyo":
      return "Hammy";
    case "Greg Nielsen":
      return "Greg";
    default:
      return assignee;
  }
}

export function getNextPriority(projects: Project[]): number {
  return Math.max(0, ...projects.map((p) => p.priority || 0)) + 1;
}
