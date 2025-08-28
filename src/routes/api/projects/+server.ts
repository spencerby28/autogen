import { json } from "@sveltejs/kit";
import { db } from "$lib/server/db";
import { projects } from "$lib/server/db/schema";
import { desc, eq, like, or, and, asc } from "drizzle-orm";
import type { RequestEvent } from "@sveltejs/kit";

export async function GET({ url }: RequestEvent) {
  try {
    const projectId = url.searchParams.get("projectId");
    const search = url.searchParams.get("search");
    const status = url.searchParams.get("status");
    const assignee = url.searchParams.get("assignee");
    const sortBy = url.searchParams.get("sortBy") || "priority";
    const sortOrder = url.searchParams.get("sortOrder") || "asc";

    let query = db.select().from(projects);

    // Filter by specific project ID
    if (projectId) {
      query = query.where(eq(projects.projectId, projectId));
    } else {
      // Apply other filters for list view
      const conditions = [];

      // Filter by status
      if (status) {
        conditions.push(eq(projects.status, status));
      }

      // Filter by assignee
      if (assignee) {
        conditions.push(eq(projects.assignee, assignee));
      }

      // Search across name, projectId, and tcId
      if (search) {
        conditions.push(
          or(
            like(projects.name, `%${search}%`),
            like(projects.projectId, `%${search}%`),
            like(projects.tcId, `%${search}%`)
          )
        );
      }

      if (conditions.length > 0) {
        query = query.where(
          conditions.length === 1 ? conditions[0] : and(...conditions)
        );
      }
    }

    // Apply sorting
    const sortField =
      sortBy === "name"
        ? projects.name
        : sortBy === "status"
        ? projects.status
        : sortBy === "assignee"
        ? projects.assignee
        : sortBy === "createdAt"
        ? projects.createdAt
        : projects.priority;

    query = query.orderBy(
      sortOrder === "desc" ? desc(sortField) : asc(sortField)
    );

    const results = await query;
    return json(results);
  } catch (error) {
    console.error("Error fetching projects:", error);
    return json({ error: "Failed to fetch projects" }, { status: 500 });
  }
}

export async function POST({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const {
      projectId,
      name,
      status = "Not started",
      assignee,
      priority,
      tcId,
      notes,
      metadata,
    } = body;

    // Validate required fields
    if (!projectId || !name || !assignee) {
      return json(
        {
          error: "Missing required fields: projectId, name, and assignee",
        },
        { status: 400 }
      );
    }

    // Check if projectId already exists
    const existing = await db
      .select()
      .from(projects)
      .where(eq(projects.projectId, projectId));

    if (existing.length > 0) {
      return json(
        {
          error:
            "Project ID already exists. Please choose a unique identifier.",
        },
        { status: 409 }
      );
    }

    // Create the project
    const result = await db
      .insert(projects)
      .values({
        projectId,
        name,
        status,
        assignee,
        priority: priority || 1,
        tcId,
        notes,
        metadata: metadata ? JSON.stringify(metadata) : null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return json({
      success: true,
      message: "Project created successfully",
      data: result[0],
    });
  } catch (error) {
    console.error("Error creating project:", error);
    return json({ error: "Failed to create project" }, { status: 500 });
  }
}

export async function PATCH({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const { id, projectId, ...updates } = body;

    if (!id && !projectId) {
      return json(
        { error: "Missing required id or projectId field" },
        { status: 400 }
      );
    }

    // Don't allow changing createdAt
    delete updates.createdAt;

    // Prepare update data
    const updateData = {
      ...updates,
      updatedAt: new Date(),
    };

    // Convert metadata to JSON string if present
    if (updates.metadata) {
      updateData.metadata = JSON.stringify(updates.metadata);
    }

    // Update by ID or projectId
    const whereCondition = id
      ? eq(projects.id, id)
      : eq(projects.projectId, projectId);

    const result = await db
      .update(projects)
      .set(updateData)
      .where(whereCondition)
      .returning();

    if (result.length === 0) {
      return json({ error: "Project not found" }, { status: 404 });
    }

    return json({
      success: true,
      message: "Project updated successfully",
      data: result[0],
    });
  } catch (error) {
    console.error("Error updating project:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return json(
      { error: `Failed to update project: ${errorMessage}` },
      { status: 500 }
    );
  }
}

export async function DELETE({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const { id, projectId } = body;

    if (!id && !projectId) {
      return json(
        { error: "Missing required id or projectId field" },
        { status: 400 }
      );
    }

    const whereCondition = id
      ? eq(projects.id, id)
      : eq(projects.projectId, projectId);

    const result = await db.delete(projects).where(whereCondition).returning();

    if (result.length === 0) {
      return json({ error: "Project not found" }, { status: 404 });
    }

    return json({
      success: true,
      message: "Project deleted successfully",
      data: result[0],
    });
  } catch (error) {
    console.error("Error deleting project:", error);
    return json({ error: "Failed to delete project" }, { status: 500 });
  }
}
