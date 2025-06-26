const GRIDS = [630, 105, 15] as const;
const [G, S, T] = GRIDS;

export function mmToGrid(dim: number): string {
  const p1 = Math.floor(dim / G);
  const p2 = Math.floor((dim - p1 * G) / S);
  const p3 = Math.floor((dim - p1 * G - p2 * S) / T);
  return `${p1}g${p2}${p3}`;
}

export function gridToMm(gls: string): number {
  const [gStr, other] = gls.split('g');
  const g = parseInt(gStr);
  const s = parseInt(other[0]);
  const t = parseInt(other[1]);
  return g * G + S * s + T * t;
}
