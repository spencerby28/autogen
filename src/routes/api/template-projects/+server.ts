import { json } from "@sveltejs/kit";
import { db } from "$lib/server/db";
import { templateProjects, assemblies, projects } from "$lib/server/db/schema";
import { eq } from "drizzle-orm";
import type { RequestEvent } from "@sveltejs/kit";
import type {
  CreateTemplateProjectRequest,
  GeneratedAssembly,
  AssemblyDefinition,
} from "$lib/types";

// Standard template definition with all required assemblies
const STANDARD_TEMPLATE: AssemblyDefinition[] = [
  // Combo assemblies
  { name: "AC ELECTRICAL COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "BATH COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "CEILING COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "CLOSET COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "DECK COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "FACADE COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "FDN ADAPTER COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "FENESTRATION INTERIOR COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "FINISH FLOOR COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "FIRE SPRINKLER COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "FOUNDATION COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "HSYSTEM GROUND COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "HSYSTEM ROOF COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "HVAC CONDENSATE COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "HVAC DUCT COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "HVAC REFRIGERANT COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "KITCHEN COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "MECH CLOSET COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "MECH DECK COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "ROOFING COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "SITE UTILITIES COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "SUPPLY PLUMBING COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "UNPLACED ITEMS COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "VSYSTEM EXTERIOR COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "VSYSTEM INTERIOR COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "WALL TILE COMBO ASM", type: "combo", parent: "UNIT" },
  { name: "WASTE PLUMBING COMBO ASM", type: "combo", parent: "UNIT" },

  // Unit assembly (contains all combo assemblies)
  {
    name: "UNIT",
    type: "unit",
    parent: "OVERALL",
    children: [
      "AC ELECTRICAL COMBO ASM",
      "BATH COMBO ASM",
      "CEILING COMBO ASM",
      "CLOSET COMBO ASM",
      "DECK COMBO ASM",
      "FACADE COMBO ASM",
      "FDN ADAPTER COMBO ASM",
      "FENESTRATION INTERIOR COMBO ASM",
      "FINISH FLOOR COMBO ASM",
      "FIRE SPRINKLER COMBO ASM",
      "FOUNDATION COMBO ASM",
      "HSYSTEM GROUND COMBO ASM",
      "HSYSTEM ROOF COMBO ASM",
      "HVAC CONDENSATE COMBO ASM",
      "HVAC DUCT COMBO ASM",
      "HVAC REFRIGERANT COMBO ASM",
      "KITCHEN COMBO ASM",
      "MECH CLOSET COMBO ASM",
      "MECH DECK COMBO ASM",
      "ROOFING COMBO ASM",
      "SITE UTILITIES COMBO ASM",
      "SUPPLY PLUMBING COMBO ASM",
      "UNPLACED ITEMS COMBO ASM",
      "VSYSTEM EXTERIOR COMBO ASM",
      "VSYSTEM INTERIOR COMBO ASM",
      "WALL TILE COMBO ASM",
      "WASTE PLUMBING COMBO ASM",
    ],
  },

  // Overall assembly (contains unit)
  { name: "OVERALL", type: "overall", children: ["UNIT"] },
];

export async function POST({ request, fetch }: RequestEvent) {
  try {
    const body: CreateTemplateProjectRequest = await request.json();
    const {
      instanceName,
      gridTemplateId,
      templateId = "standard",
      projectId,
      projectPlanId,
      notes,
    } = body;

    // Validate required fields
    if (!instanceName || !gridTemplateId) {
      return json(
        { error: "Missing required fields: instanceName and gridTemplateId" },
        { status: 400 }
      );
    }

    // Create or validate project if needed
    let targetProjectId = projectId;
    if (!targetProjectId) {
      // Auto-generate project ID from instance name
      targetProjectId = instanceName.toLowerCase();
    }

    // Check if project exists, create if not
    let existingProject = await db
      .select()
      .from(projects)
      .where(eq(projects.projectId, targetProjectId));

    if (existingProject.length === 0) {
      // Create new project
      const newProject = await db
        .insert(projects)
        .values({
          projectId: targetProjectId,
          name: `${instanceName} Project`,
          status: "In progress",
          assignee: "System", // Default assignee
          notes: `Auto-created for template instance ${instanceName}`,
        })
        .returning();
    }

    // Create template project record
    const templateProject = await db
      .insert(templateProjects)
      .values({
        projectId: targetProjectId,
        templateId,
        instanceName,
        gridTemplateId,
        projectPlanId,
        generatedAssemblies: [],
        creationStatus: "in_progress",
        creationProgress: {
          currentStep: "Initializing",
          totalSteps: STANDARD_TEMPLATE.length,
          completedSteps: 0,
          startTime: new Date().toISOString(),
        },
        notes,
      })
      .returning();

    // Forward the caller's auth header (if any) so that downstream
    // proxy calls to /api/atlantis can authenticate against the
    // local or remote Atlantis service.
    const authHeader = request.headers.get("authorization") || undefined;

    const creationResult = await createTemplateAssemblies(
      templateProject[0].id,
      instanceName,
      gridTemplateId,
      targetProjectId,
      fetch,
      authHeader
    );

    return json({
      success: true,
      message: "Template project creation started",
      data: {
        templateProjectId: templateProject[0].id,
        projectId: targetProjectId,
        generatedAssemblies: creationResult.assemblies,
        errors: creationResult.errors,
        warnings: creationResult.warnings,
      },
    });
  } catch (error) {
    console.error("Error creating template project:", error);
    return json(
      { error: "Failed to create template project" },
      { status: 500 }
    );
  }
}

async function createTemplateAssemblies(
  templateProjectId: number,
  instanceName: string,
  gridTemplateId: string,
  projectId: string,
  fetch: any,
  authHeader?: string
) {
  const generatedAssemblies: GeneratedAssembly[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const assemblyMap = new Map<string, GeneratedAssembly>(); // name -> assembly mapping

  try {
    // Phase 1: Create all empty combo assemblies
    for (const definition of STANDARD_TEMPLATE.filter(
      (d) => d.type === "combo"
    )) {
      try {
        // Combo assemblies don't have underscore prefix - only UNIT and OVERALL do
        const assemblyName = `${definition.name}, ${instanceName}`;

        const payload = {
          assemblyName,
          assemblyDescription: `Template-generated ${definition.name} for ${instanceName}`,
          parts: [
            {
              itemId: gridTemplateId,
              revision: "??", // Default revision for grid template
              xform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], // Identity matrix (zero transformation)
            },
          ],
          documentType: "C", // Required field for assembly creation
        };

        console.log(`[TEMPLATE] Creating assembly: ${assemblyName}`);
        console.log(`[TEMPLATE] Payload:`, JSON.stringify(payload, null, 2));

        // Create empty assembly via Atlantis API
        const response = await fetch("/api/atlantis/assembly?_env=local", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authHeader ? { authorization: authHeader } : {}),
          },
          body: JSON.stringify(payload),
        });

        console.log(
          `[TEMPLATE] Response status: ${response.status} ${response.statusText}`
        );

        if (response.ok) {
          const result = await response.json();
          console.log(
            `[TEMPLATE] Response data:`,
            JSON.stringify(result, null, 2)
          );

          if (result.success) {
            // Record in our database
            const dbAssembly = await db
              .insert(assemblies)
              .values({
                productGroup: "template-combo",
                teamcenterID: result.data.itemId,
                revision: result.data.revisionId || "00",
                projectId,
                data: {
                  uid: result.data.uid,
                  assemblyName: result.data.assemblyName,
                  templateGenerated: true,
                  templateType: definition.type,
                  gridTemplateId,
                  originalPayload: payload,
                },
              })
              .returning();

            const generatedAssembly: GeneratedAssembly = {
              id: dbAssembly[0].id,
              name: assemblyName,
              teamcenterID: result.data.itemId,
              revision: result.data.revisionId || "00",
              type: definition.type,
              createdAt: new Date().toISOString(),
            };

            generatedAssemblies.push(generatedAssembly);
            assemblyMap.set(definition.name, generatedAssembly);
          } else {
            errors.push(
              `Failed to create ${definition.name}: ${
                result.error || result.message || "Unknown error"
              }`
            );
          }
        } else {
          // Get the response text for better error details
          let errorText = response.statusText;
          try {
            const errorBody = await response.text();
            errorText = errorBody || response.statusText;
          } catch (e) {
            // If we can't read the response, use statusText
          }
          errors.push(
            `API error creating ${definition.name}: ${response.status} ${errorText}`
          );
        }
      } catch (err) {
        errors.push(
          `Exception creating ${definition.name}: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    // Phase 2: Create UNIT assembly with all combo assemblies as children
    const unitDefinition = STANDARD_TEMPLATE.find((d) => d.name === "UNIT");
    if (unitDefinition) {
      try {
        const unitName = `_${instanceName} UNIT`;

        // Build parts array from created combo assemblies
        const unitParts = [];
        for (const childName of unitDefinition.children || []) {
          const childAssembly = assemblyMap.get(childName);
          if (childAssembly) {
            unitParts.push({
              itemId: childAssembly.teamcenterID,
              revision: childAssembly.revision,
              xform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], // Identity matrix
            });
          }
        }

        const response = await fetch("/api/atlantis/assembly?_env=local", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authHeader ? { authorization: authHeader } : {}),
          },
          body: JSON.stringify({
            assemblyName: unitName,
            assemblyDescription: `Template-generated UNIT assembly for ${instanceName}`,
            parts: unitParts,
            documentType: "C", // Required field for assembly creation
          }),
        });

        if (response.ok) {
          const result = await response.json();
          if (result.success) {
            const dbAssembly = await db
              .insert(assemblies)
              .values({
                productGroup: "template-unit",
                teamcenterID: result.data.itemId,
                revision: result.data.revisionId || "00",
                projectId,
                data: {
                  uid: result.data.uid,
                  assemblyName: result.data.assemblyName,
                  templateGenerated: true,
                  templateType: "unit",
                  gridTemplateId,
                  children: unitParts,
                },
              })
              .returning();

            const unitAssembly: GeneratedAssembly = {
              id: dbAssembly[0].id,
              name: unitName,
              teamcenterID: result.data.itemId,
              revision: result.data.revisionId || "00",
              type: "unit",
              children: generatedAssemblies
                .filter((a) => a.type === "combo")
                .map((a) => a.id),
              createdAt: new Date().toISOString(),
            };

            generatedAssemblies.push(unitAssembly);
            assemblyMap.set("UNIT", unitAssembly);
          }
        }
      } catch (err) {
        errors.push(
          `Exception creating UNIT: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    // Phase 3: Create OVERALL assembly with UNIT as child
    const overallDefinition = STANDARD_TEMPLATE.find(
      (d) => d.name === "OVERALL"
    );
    if (overallDefinition) {
      try {
        const overallName = `_${instanceName} OVERALL`;
        const unitAssembly = assemblyMap.get("UNIT");

        const overallParts = unitAssembly
          ? [
              {
                itemId: unitAssembly.teamcenterID,
                revision: unitAssembly.revision,
                xform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], // Identity matrix
              },
            ]
          : [];

        const response = await fetch("/api/atlantis/assembly?_env=local", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authHeader ? { authorization: authHeader } : {}),
          },
          body: JSON.stringify({
            assemblyName: overallName,
            assemblyDescription: `Template-generated OVERALL assembly for ${instanceName}`,
            parts: overallParts,
            documentType: "C", // Required field for assembly creation
          }),
        });

        if (response.ok) {
          const result = await response.json();
          if (result.success) {
            const dbAssembly = await db
              .insert(assemblies)
              .values({
                productGroup: "template-overall",
                teamcenterID: result.data.itemId,
                revision: result.data.revisionId || "00",
                projectId,
                data: {
                  uid: result.data.uid,
                  assemblyName: result.data.assemblyName,
                  templateGenerated: true,
                  templateType: "overall",
                  gridTemplateId,
                  children: overallParts,
                },
              })
              .returning();

            const overallAssembly: GeneratedAssembly = {
              id: dbAssembly[0].id,
              name: overallName,
              teamcenterID: result.data.itemId,
              revision: result.data.revisionId || "00",
              type: "overall",
              children: unitAssembly ? [unitAssembly.id] : [],
              createdAt: new Date().toISOString(),
            };

            generatedAssemblies.push(overallAssembly);
          }
        }
      } catch (err) {
        errors.push(
          `Exception creating OVERALL: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    // Update template project with results
    await db
      .update(templateProjects)
      .set({
        generatedAssemblies: generatedAssemblies,
        creationStatus: errors.length > 0 ? "completed" : "completed", // Mark as completed even with some errors
        creationProgress: {
          currentStep: "Completed",
          totalSteps: STANDARD_TEMPLATE.length,
          completedSteps: generatedAssemblies.length,
          errors,
          warnings,
          startTime: new Date().toISOString(),
        },
      })
      .where(eq(templateProjects.id, templateProjectId));
  } catch (err) {
    errors.push(
      `Fatal error in assembly creation: ${
        err instanceof Error ? err.message : String(err)
      }`
    );

    // Update template project with failure status
    await db
      .update(templateProjects)
      .set({
        creationStatus: "failed",
        creationProgress: {
          currentStep: "Failed",
          totalSteps: STANDARD_TEMPLATE.length,
          completedSteps: generatedAssemblies.length,
          errors,
          warnings,
          startTime: new Date().toISOString(),
        },
      })
      .where(eq(templateProjects.id, templateProjectId));
  }

  return { assemblies: generatedAssemblies, errors, warnings };
}

export async function PATCH({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const { id, projectPlanId, notes } = body;

    if (!id) {
      return json({ error: "Missing required field: id" }, { status: 400 });
    }

    // Prepare update data
    const updateData: any = {
      updatedAt: new Date(),
    };

    if (projectPlanId !== undefined) {
      updateData.projectPlanId = projectPlanId;
    }

    if (notes !== undefined) {
      updateData.notes = notes;
    }

    // Update template project
    const result = await db
      .update(templateProjects)
      .set(updateData)
      .where(eq(templateProjects.id, id))
      .returning();

    if (result.length === 0) {
      return json({ error: "Template project not found" }, { status: 404 });
    }

    return json({
      success: true,
      message: "Template project updated successfully",
      data: result[0],
    });
  } catch (error) {
    console.error("Error updating template project:", error);
    return json(
      { error: "Failed to update template project" },
      { status: 500 }
    );
  }
}

export async function GET({ url }: RequestEvent) {
  try {
    const templateProjectId = url.searchParams.get("id");

    if (templateProjectId) {
      // Get specific template project
      const result = await db
        .select()
        .from(templateProjects)
        .where(eq(templateProjects.id, parseInt(templateProjectId)));

      console.log("TEMPLATE PROJECT", result[0]);

      return json(result[0] || null);
    } else {
      // Get all template projects
      const results = await db.select().from(templateProjects);
      return json(results);
    }
  } catch (error) {
    console.error("Error fetching template projects:", error);
    return json(
      { error: "Failed to fetch template projects" },
      { status: 500 }
    );
  }
}
