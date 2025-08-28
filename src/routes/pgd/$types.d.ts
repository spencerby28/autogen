import type { PageServerLoad } from "./$types";

export interface Project {
  id: number;
  projectId: string;
  name: string;
  status: string;
  assignee: string;
  priority: number;
  tcId?: string;
  notes?: string;
  metadata?: any;
  createdAt: string;
  updatedAt: string;
}

export interface PageData {
  projects: Project[];
  projectPlan: string | null;
}
