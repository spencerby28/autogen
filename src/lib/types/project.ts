export interface Project {
  id?: string; // database id
  projectId: string; // human-readable id e.g. 446-a
  name: string;
  status: string;
  assignee: string;
  priority: number;
  tcId?: string;
  notes?: string;
  createdAt?: string;
  metadata?: {
    missingCsys?: string[];
    [key: string]: unknown;
  };
}
