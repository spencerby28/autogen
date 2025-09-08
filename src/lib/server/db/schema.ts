import {
  pgTable,
  serial,
  timestamp,
  jsonb,
  varchar,
  boolean,
  text,
  integer,
} from "drizzle-orm/pg-core";

export const csys = pgTable("csys", {
  id: serial("id").primaryKey(),
  itemId: varchar("itemid", { length: 6 }),
  revision: varchar("revision", { length: 3 }),
  finalized: boolean("finalized").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  data: jsonb("data"),
});

export const assemblies = pgTable("assemblies", {
  id: serial("id").primaryKey(),
  productGroup: varchar("product_group", { length: 200 }),
  projectId: varchar("project_id", { length: 50 }),
  teamcenterID: varchar("teamcenter_id", { length: 6 }),
  revision: varchar("revision", { length: 3 }),
  notes: varchar("notes", { length: 1000 }),
  configurationHash: varchar("configuration_hash", { length: 64 }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  data: jsonb("data"),
});

// New table for combo parts with hash-based reuse
export const comboParts = pgTable("combo_parts", {
  id: serial("id").primaryKey(),
  comboId: varchar("combo_id", { length: 50 }).notNull().unique(), // Your unique string ID
  name: varchar("name", { length: 200 }).notNull(),
  description: varchar("description", { length: 1000 }),

  // Parent assembly information
  parent: varchar("parent", { length: 200 }).notNull(), // Parent filename
  includeParent: boolean("include_parent").notNull().default(true),

  // Child components
  children: jsonb("children").notNull(), // Array of child filenames
  includedAsm: jsonb("included_asm"), // Array of other combo assembly IDs for nesting

  // Hash-based configuration mapping
  // Structure: { "hash1": "itemId1", "hash2": "itemId2", ... }
  configurations: jsonb("configurations").notNull().default("{}"),

  // Coordinate transformation metadata
  transformationRules: jsonb("transformation_rules"), // Rules for world coord -> parent coord transformation

  // Build metadata
  lastUsedAt: timestamp("last_used_at"),
  usageCount: integer("usage_count").notNull().default(0), // Track how often this combo is reused

  // Standard fields
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  active: boolean("active").notNull().default(true),

  // Optional metadata
  notes: text("notes"),
  tags: jsonb("tags"), // Array of tags for categorization
});

// New table for projects
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  projectId: varchar("project_id", { length: 50 }).notNull().unique(), // e.g., "446-a", "448"
  name: varchar("name", { length: 200 }).notNull(),
  project_plan_id: varchar("project_plan_id", { length: 200 }),
  status: varchar("status", { length: 50 }).notNull().default("Not started"),
  assignee: varchar("assignee", { length: 200 }).notNull(),
  priority: serial("priority").notNull(),
  tcId: varchar("tc_id", { length: 50 }), // Optional Teamcenter ID
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  notes: text("notes"),
  metadata: jsonb("metadata"), // For any additional flexible data
});

// New table for assembly templates
export const assemblyTemplates = pgTable("assembly_templates", {
  id: serial("id").primaryKey(),
  templateId: varchar("template_id", { length: 50 }).notNull().unique(), // e.g., "standard-unit-v1"
  name: varchar("name", { length: 200 }).notNull(),
  description: varchar("description", { length: 1000 }),

  // Template structure - defines what assemblies to create
  assemblyDefinitions: jsonb("assembly_definitions").notNull(), // Array of assembly definitions

  // Grid template integration
  gridTemplateId: varchar("grid_template_id", { length: 100 }), // Reference to grid template

  // Hierarchy rules
  hierarchyRules: jsonb("hierarchy_rules"), // Rules for nesting assemblies

  // Standard fields
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  active: boolean("active").notNull().default(true),

  // Metadata
  notes: text("notes"),
  tags: jsonb("tags"), // Array of tags for categorization
});

// New table for template-based project instances
export const templateProjects = pgTable("template_projects", {
  id: serial("id").primaryKey(),
  projectId: varchar("project_id", { length: 50 }).notNull(), // Reference to main projects table
  templateId: varchar("template_id", { length: 50 }).notNull(), // Reference to assembly template

  // Instance-specific data
  instanceName: varchar("instance_name", { length: 200 }).notNull(), // e.g., "CS446"
  gridTemplateId: varchar("grid_template_id", { length: 100 }).notNull(),
  projectPlanId: varchar("project_plan_id", { length: 200 }), // Reference to project plan for run-based filtering

  // Generated assembly tracking
  generatedAssemblies: jsonb("generated_assemblies").notNull().default("[]"), // Array of created assembly IDs and TC IDs

  // Status tracking
  creationStatus: varchar("creation_status", { length: 50 })
    .notNull()
    .default("pending"), // pending, in_progress, completed, failed
  creationProgress: jsonb("creation_progress"), // Detailed progress tracking

  // Standard fields
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),

  // Metadata
  notes: text("notes"),
});

// Simplified parts catalog table - focus on core functionality
export const partsCatalog = pgTable("parts_catalog", {
  id: serial("id").primaryKey(),

  // Core fields - what really matters
  tcId: varchar("tc_id", { length: 10 }).notNull(), // TC ID for CSYS fetching
  name: varchar("name", { length: 200 }).notNull(), // Part name
  systemType: varchar("system_type", { length: 50 }).notNull(), // fire, electrical, hvac, etc.
  description: varchar("description", { length: 500 }),

  // User & source tracking
  createdBy: varchar("created_by", { length: 100 }), // User who added this part
  source: varchar("source", { length: 20 }).notNull().default("user"), // "hardcoded" or "user"

  // Optional metadata (keep it simple)
  manufacturer: varchar("manufacturer", { length: 100 }),
  modelNumber: varchar("model_number", { length: 100 }),

  // CSYS relationship (foreign key to existing csys table)
  csysItemId: varchar("csys_item_id", { length: 6 }), // Links to csys.itemId when available

  // Standard fields
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  active: boolean("active").notNull().default(true),

  // Notes for additional info
  notes: text("notes"),
});
