import { json } from "@sveltejs/kit";
import { db } from "$lib/server/db";
import { csys } from "$lib/server/db/schema";
import { desc, eq } from "drizzle-orm";
import type { RequestEvent } from "@sveltejs/kit";
import type { PGDEntry } from "$lib/types";
import { multiplyMatrices } from "$lib/assembly";

/**
 * POST /api/assembly/insert-part
 *
 * Body: {
 *   assemblyItemId: string;   // TC ID of target assembly
 *   assemblyRevision?: string; // Defaults to "00"
 *   parts: Array<{            // Array of parts to insert
 *     itemId: string;         // TC ID of part to insert
 *     revision: string;       // Revision of part (two-digit string)
 *     xform: number[]         // 16-element row-major placement matrix (world space)
 *   }>
 * }
 */

export async function POST({ request }: RequestEvent) {
  try {
    const body = await request.json();
    const { assemblyItemId, assemblyRevision = "00", parts } = body ?? {};

    // Basic payload validation
    if (!assemblyItemId || !Array.isArray(parts) || parts.length === 0) {
      return json(
        { error: "Missing assemblyItemId or parts array" },
        { status: 400 }
      );
    }

    // Validate each part
    for (const part of parts) {
      if (
        !part.itemId ||
        !Array.isArray(part.xform) ||
        part.xform.length !== 16
      ) {
        return json(
          {
            error: "Invalid part data - missing itemId or xform",
          },
          { status: 400 }
        );
      }
    }

    // -------------------------------------------------------------
    // 1. Fetch PGD (CSYS) entries for all unique parts
    // -------------------------------------------------------------
    const uniqueItemIds = [...new Set(parts.map((p) => p.itemId))];
    const pgdEntries: Record<string, PGDEntry> = {};

    for (const itemId of uniqueItemIds) {
      const [pgdRow] = await db
        .select()
        .from(csys)
        .where(eq(csys.itemId, itemId))
        .orderBy(desc(csys.revision))
        .limit(1);

      if (!pgdRow || !pgdRow.data) {
        continue;
      }

      pgdEntries[itemId] = pgdRow.data as PGDEntry;
    }

    // -------------------------------------------------------------
    // 2. Build inverse PG matrix from CSYS entry
    //    (mirror logic in $lib/assembly.ts)
    // -------------------------------------------------------------

    const matrixFromPG = (entry: PGDEntry): number[] => {
      const { origin: T, xAxis: X, yAxis: Y, zAxis: Z } = entry;
      return [
        X.X,
        Y.X,
        Z.X,
        T.X,
        X.Y,
        Y.Y,
        Z.Y,
        T.Y,
        X.Z,
        Y.Z,
        Z.Z,
        T.Z,
        0,
        0,
        0,
        1,
      ];
    };

    const clampFloat = (x: number): number => {
      const EPS = 1e-10;
      if (Math.abs(x) < EPS) return 0;
      if (Math.abs(Math.abs(x) - 1) < EPS) return x > 0 ? 1 : -1;
      return x;
    };

    const normalizeMatrix = (m: number[]): number[] => {
      return m.map(clampFloat);
    };

    const invertMatrix4 = (m: number[]): number[] | null => {
      const inv = new Array<number>(16);
      const EPS = 1e-10;
      inv[0] =
        m[5] * m[10] * m[15] -
        m[5] * m[11] * m[14] -
        m[9] * m[6] * m[15] +
        m[9] * m[7] * m[14] +
        m[13] * m[6] * m[11] -
        m[13] * m[7] * m[10];
      inv[4] =
        -m[4] * m[10] * m[15] +
        m[4] * m[11] * m[14] +
        m[8] * m[6] * m[15] -
        m[8] * m[7] * m[14] -
        m[12] * m[6] * m[11] +
        m[12] * m[7] * m[10];
      inv[8] =
        m[4] * m[9] * m[15] -
        m[4] * m[11] * m[13] -
        m[8] * m[5] * m[15] +
        m[8] * m[7] * m[13] +
        m[12] * m[5] * m[11] -
        m[12] * m[7] * m[9];
      inv[12] =
        -m[4] * m[9] * m[14] +
        m[4] * m[10] * m[13] +
        m[8] * m[5] * m[14] -
        m[8] * m[6] * m[13] -
        m[12] * m[5] * m[10] +
        m[12] * m[6] * m[9];
      inv[1] =
        -m[1] * m[10] * m[15] +
        m[1] * m[11] * m[14] +
        m[9] * m[2] * m[15] -
        m[9] * m[3] * m[14] -
        m[13] * m[2] * m[11] +
        m[13] * m[3] * m[10];
      inv[5] =
        m[0] * m[10] * m[15] -
        m[0] * m[11] * m[14] -
        m[8] * m[2] * m[15] +
        m[8] * m[3] * m[14] +
        m[12] * m[2] * m[11] -
        m[12] * m[3] * m[10];
      inv[9] =
        -m[0] * m[9] * m[15] +
        m[0] * m[11] * m[13] +
        m[8] * m[1] * m[15] -
        m[8] * m[3] * m[13] -
        m[12] * m[1] * m[11] +
        m[12] * m[3] * m[9];
      inv[13] =
        m[0] * m[9] * m[14] -
        m[0] * m[10] * m[13] -
        m[8] * m[1] * m[14] +
        m[8] * m[2] * m[13] +
        m[12] * m[1] * m[10] -
        m[12] * m[2] * m[9];
      inv[2] =
        m[1] * m[6] * m[15] -
        m[1] * m[7] * m[14] -
        m[5] * m[2] * m[15] +
        m[5] * m[3] * m[14] +
        m[13] * m[2] * m[7] -
        m[13] * m[3] * m[6];
      inv[6] =
        -m[0] * m[6] * m[15] +
        m[0] * m[7] * m[14] +
        m[4] * m[2] * m[15] -
        m[4] * m[3] * m[14] -
        m[12] * m[2] * m[7] +
        m[12] * m[3] * m[6];
      inv[10] =
        m[0] * m[5] * m[15] -
        m[0] * m[7] * m[13] -
        m[4] * m[1] * m[15] +
        m[4] * m[3] * m[13] +
        m[12] * m[1] * m[7] -
        m[12] * m[3] * m[5];
      inv[14] =
        -m[0] * m[5] * m[14] +
        m[0] * m[6] * m[13] +
        m[4] * m[1] * m[14] -
        m[4] * m[2] * m[13] -
        m[12] * m[1] * m[6] +
        m[12] * m[2] * m[5];
      inv[3] =
        -m[1] * m[6] * m[11] +
        m[1] * m[7] * m[10] +
        m[5] * m[2] * m[11] -
        m[5] * m[3] * m[10] -
        m[9] * m[2] * m[7] +
        m[9] * m[3] * m[6];
      inv[7] =
        m[0] * m[6] * m[11] -
        m[0] * m[7] * m[10] -
        m[4] * m[2] * m[11] +
        m[4] * m[3] * m[10] +
        m[8] * m[2] * m[7] -
        m[8] * m[3] * m[6];
      inv[11] =
        -m[0] * m[5] * m[11] +
        m[0] * m[7] * m[9] +
        m[4] * m[1] * m[11] -
        m[4] * m[3] * m[9] -
        m[8] * m[1] * m[7] +
        m[8] * m[3] * m[5];
      inv[15] =
        m[0] * m[5] * m[10] -
        m[0] * m[6] * m[9] -
        m[4] * m[1] * m[10] +
        m[4] * m[2] * m[9] +
        m[8] * m[1] * m[6] -
        m[8] * m[2] * m[5];
      let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
      if (Math.abs(det) < EPS) return null;
      det = 1.0 / det;
      for (let i = 0; i < 16; i++) inv[i] *= det;
      return normalizeMatrix(inv as number[]);
    };

    // -------------------------------------------------------------
    // 2. Process each part and build final transforms
    // -------------------------------------------------------------
    const processedParts: Array<{
      itemId: string;
      revision: string;
      xform: number[];
    }> = [];

    const results: Array<{
      itemId: string;
      revision: string;
      success: boolean;
      error?: string;
    }> = [];

    for (const part of parts) {
      try {
        const pgd = pgdEntries[part.itemId];
        if (!pgd) {
          processedParts.push({
            itemId: part.itemId,
            revision: part.revision,
            xform: part.xform,
          });

          results.push({
            itemId: part.itemId,
            revision: part.revision,
            success: true,
          });
          continue;
        }
        const pgMatrix = matrixFromPG(pgd);
        const invPg = invertMatrix4(pgMatrix);

        if (!invPg) {
          results.push({
            itemId: part.itemId,
            revision: part.revision,
            success: false,
            error: "Failed to invert PGD matrix",
          });
          continue;
        }

        // Final transform = xform × inv(PG) with precision normalization
        const finalTransform = normalizeMatrix(
          multiplyMatrices(part.xform, invPg)
        );

        processedParts.push({
          itemId: part.itemId,
          revision: part.revision,
          xform: finalTransform,
        });

        results.push({
          itemId: part.itemId,
          revision: part.revision,
          success: true,
        });
      } catch (err) {
        results.push({
          itemId: part.itemId,
          revision: part.revision,
          success: false,
          error: err instanceof Error ? err.message : "Unknown error",
        });
      }
    }

    if (processedParts.length === 0) {
      return json(
        {
          error: "No parts could be processed",
          results,
        },
        { status: 400 }
      );
    }

    // -------------------------------------------------------------
    // 3. Send batch patch request to Atlantis
    // -------------------------------------------------------------
    const atlantisBase =
      process.env.ATLANTIS_API ?? "http://100.84.182.72:60807";
    const resp = await fetch(`${atlantisBase}/assembly`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assemblyItemId,
        assemblyRevision,
        parts: processedParts,
      }),
    });

    const atlantisResponse = await resp.json().catch(() => ({}));

    if (!resp.ok) {
      return json(
        {
          success: false,
          error: atlantisResponse?.error || "Atlantis API error",
          atlantisResponse,
          processing: {
            results,
            processedCount: processedParts.length,
            totalCount: parts.length,
            failedCount: parts.length - processedParts.length,
          },
        },
        { status: resp.status }
      );
    }

    return json({
      success: true,
      atlantisResponse,
      processing: {
        results,
        processedCount: processedParts.length,
        totalCount: parts.length,
        failedCount: parts.length - processedParts.length,
      },
    });
  } catch (err: any) {
    console.error("/api/assembly/insert-part error", err);
    return json({ error: err?.message || "Unknown error" }, { status: 500 });
  }
}
