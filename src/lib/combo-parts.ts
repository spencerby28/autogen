// Utility helpers for combo assemblies / parts
// Provides canonical hash naming, centroid, placement matrix, etc.

import crypto from "crypto";
import type { SimplifiedOutput } from "./combo-assembly";

// ---------------------------------------------
// Basic math helpers
// ---------------------------------------------

export const EPS = 1e-10;

export const IDENTITY_4x4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export const multiply4x4 = (A: number[], B: number[]): number[] => {
  const C = new Array<number>(16).fill(0);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += A[i * 4 + k] * B[k * 4 + j];
      C[i * 4 + j] = s;
    }
  }
  return C;
};

// ---------------------------------------------
// Geometry helpers (2-D centroid, placement matrix)
// ---------------------------------------------

export function centroid2D(out: SimplifiedOutput): [number, number] {
  const type = out.geometry.type.toLowerCase();
  const coords: any = out.geometry.coordinates;
  if (type === "polygon") {
    const ring = Array.isArray(coords[0][0]) ? coords[0] : coords; // outer ring
    let area = 0,
      cx = 0,
      cy = 0;
    for (let i = 0, n = ring.length; i < n; i++) {
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[(i + 1) % n];
      const cross = x0 * y1 - x1 * y0;
      area += cross;
      cx += (x0 + x1) * cross;
      cy += (y0 + y1) * cross;
    }
    area *= 0.5;
    if (Math.abs(area) < EPS) {
      const xs = ring.map((c: number[]) => c[0]);
      const ys = ring.map((c: number[]) => c[1]);
      return [
        xs.reduce((a: number, b: number) => a + b, 0) / xs.length,
        ys.reduce((a: number, b: number) => a + b, 0) / ys.length,
      ];
    }
    cx /= 6 * area;
    cy /= 6 * area;
    return [cx, cy];
  }
  if (type === "point") return coords as [number, number];
  return [0, 0];
}

export function placementMatrix2D(out: SimplifiedOutput): number[] {
  const [cx, cy] = centroid2D(out);
  const theta = (out.properties.rotation - 90) * (Math.PI / 180);
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return [cos, -sin, 0, cx, sin, cos, 0, cy, 0, 0, 1, 0, 0, 0, 0, 1];
}

// ---------------------------------------------
// Canonical hash naming for combos
// ---------------------------------------------

export type PartTransform = {
  itemId: string;
  revision: string;
  xform: number[];
};

const roundVal = (v: number, tol: number): number => Math.round(v / tol) * tol;

export function canonicalise(
  parts: PartTransform[],
  tTol = 0.1,
  rTol = 1
): PartTransform[] {
  return parts.map((p) => ({
    itemId: p.itemId,
    revision: p.revision,
    xform: p.xform.map((v, i) =>
      i === 3 || i === 7 || i === 11 ? roundVal(v, tTol) : roundVal(v, rTol)
    ),
  }));
}

export function stableStringify(obj: any): string {
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(",")}]`;
  if (obj && typeof obj === "object") {
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `"${k}":${stableStringify(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(obj);
}

export function sortParts(parts: PartTransform[]): PartTransform[] {
  return [...parts].sort((a, b) => {
    const id = a.itemId.localeCompare(b.itemId);
    if (id) return id;
    const rv = a.revision.localeCompare(b.revision);
    if (rv) return rv;
    return stableStringify(a.xform).localeCompare(stableStringify(b.xform));
  });
}

/** Generate combo title using a simple hash for SSR compatibility */
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(16).slice(0, 8).toUpperCase();
}

/** Generate combo title in browser or SSR */
export async function comboTitleAsync(parts: PartTransform[]): Promise<string> {
  const canon = sortParts(canonicalise(parts));
  const parent = canon[0].itemId;
  const str = stableStringify(canon);

  // Check if we're in a browser environment with crypto support
  const isBrowser = typeof window !== "undefined";
  const hasCrypto = isBrowser && window.crypto && window.crypto.subtle;

  if (hasCrypto) {
    // Browser path - use Web Crypto API
    const data = new TextEncoder().encode(str);
    const digest = await window.crypto.subtle.digest("SHA-256", data);
    const hashHex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 8)
      .toUpperCase();
    return `CMB_${parent}_${hashHex}`;
  } else {
    // SSR path - use simple hash
    return `CMB_${parent}_${simpleHash(str)}`;
  }
}
