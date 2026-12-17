import type { Vec2 } from 'manifold-3d'

// Counterclockwise hexagon, with flats across the long axis. Shear the
// vertices and row centres together so adjacent edges stay parallel.
export function hexagon(half: number, height: number, slant = 0.32): Vec2[] {
  return [
    [0, -height],
    [half, -height / 2],
    [half, height / 2],
    [0, height],
    [-half, height / 2],
    [-half, -height / 2],
  ].map(([x, y]) => [x + slant * y, y])
}

export function cells(
  length: number,
  pitch: number,
  single = false,
  row = 3.38,
) {
  const n = Math.max(1, Math.floor(length / pitch) + 1)
  const centers: Vec2[] = []
  for (let i = 0; i < n; i++) {
    const x = length / 2 + (i - (n - 1) / 2) * pitch
    if (single) centers.push([x, 0])
    else
      for (const sign of [-1, 1]) {
        const y = sign * row
        centers.push([x - (sign * pitch) / 4 + 0.32 * y, y])
      }
  }
  return centers
}
