import {
  pgTable,
  serial,
  timestamp,
  jsonb,
  varchar,
  boolean,
  text,
} from "drizzle-orm/pg-core";

export const csys = pgTable("Csys", {
  id: serial("id").primaryKey(),
  itemId: varchar("itemid", { length: 6 }),
  revision: varchar("revision", { length: 3 }),
  finalized: boolean("finalized").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  data: jsonb("data"),
});

export const assemblies = pgTable("Assemblies", {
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
  usageCount: serial("usage_count"), // Track how often this combo is reused

  // Standard fields
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  active: boolean("active").notNull().default(true),

  // Optional metadata
  notes: text("notes"),
  tags: jsonb("tags"), // Array of tags for categorization
});

// New table for projects
export const projects = pgTable("Projects", {
  id: serial("id").primaryKey(),
  projectId: varchar("project_id", { length: 50 }).notNull().unique(), // e.g., "446-a", "448"
  name: varchar("name", { length: 200 }).notNull(),
  status: varchar("status", { length: 50 }).notNull().default("Not started"),
  assignee: varchar("assignee", { length: 200 }).notNull(),
  priority: serial("priority").notNull(),
  tcId: varchar("tc_id", { length: 50 }), // Optional Teamcenter ID
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  notes: text("notes"),
  metadata: jsonb("metadata"), // For any additional flexible data
});
