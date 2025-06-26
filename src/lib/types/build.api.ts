/**
 * Shared request/response contracts for the build-service HTTP endpoints.
 * These are *internal* types used by the SvelteKit server routes so that both
 * caller and implementer stay in sync.  They are **not** re-exported to the
 * client bundle.
 */

import { z } from "zod";

/* ---------------------------------------------------------------------
 *  /api/build/base
 * -------------------------------------------------------------------*/

export const BuildBaseRequestSchema = z.object({
  runId: z.string().min(1, "runId is required"),
  filenames: z.array(z.string().min(1)).nonempty(),
  projectId: z.string().min(1).optional(),
  assemblyName: z.string().min(1).optional(),
  notes: z.string().optional(),
});
export type BuildBaseRequest = z.infer<typeof BuildBaseRequestSchema>;

export const BuildBaseResponseSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  // Raw Atlantis response if success === true
  data: z.unknown().optional(),
});
export type BuildBaseResponse = z.infer<typeof BuildBaseResponseSchema>;

/* ---------------------------------------------------------------------
 *  /api/build/combo
 * -------------------------------------------------------------------*/

export const ItemRevisionSchema = z.object({
  itemId: z.string().regex(/^\d+$/, "itemId must be numeric"),
  revision: z.string().regex(/^\d{2}$/, "revision must be two digits"),
});

export const BuildComboRequestSchema = z.object({
  runId: z.string().min(1),
  parent: ItemRevisionSchema,
  children: z.array(ItemRevisionSchema).nonempty(),
  projectId: z.string().optional(),
  assemblyName: z.string().optional(),
  notes: z.string().optional(),
});
export type BuildComboRequest = z.infer<typeof BuildComboRequestSchema>;

export const BuildComboResponseSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  data: z.unknown().optional(),
});
export type BuildComboResponse = z.infer<typeof BuildComboResponseSchema>;

/* ---------------------------------------------------------------------
 *  /api/build/full (orchestration)
 * -------------------------------------------------------------------*/

export const BuildFullRequestSchema = z.object({
  runId: z.string().min(1),
  projectId: z.string().optional(),
  assemblySetId: z.string().optional(),
  notes: z.string().optional(),
});
export type BuildFullRequest = z.infer<typeof BuildFullRequestSchema>;

export const BuildFullResponseSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  data: z.unknown().optional(),
});
export type BuildFullResponse = z.infer<typeof BuildFullResponseSchema>;
