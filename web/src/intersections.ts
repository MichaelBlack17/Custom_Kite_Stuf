import type { Part } from './model.ts'

type Face = {
  ids: number[]
  lo: number[]
  hi: number[]
  normal: number[]
  axis: number
}

// All coordinates come from the same float32 mesh, in mm. Work in double
// precision relative to a triangle vertex to avoid large global dot products.
function face(v: Float32Array, a: number, b: number, c: number): Face {
  const lo = [],
    hi = []
  for (let k = 0; k < 3; k++) {
    lo.push(Math.min(v[a + k], v[b + k], v[c + k]))
    hi.push(Math.max(v[a + k], v[b + k], v[c + k]))
  }
  const x = v[b] - v[a],
    y = v[b + 1] - v[a + 1],
    z = v[b + 2] - v[a + 2],
    u = v[c] - v[a],
    w = v[c + 1] - v[a + 1],
    h = v[c + 2] - v[a + 2]
  const normal = [y * h - z * w, z * u - x * h, x * w - y * u]
  const axis = normal.reduce(
    (best, n, k) => (Math.abs(n) > Math.abs(normal[best]) ? k : best),
    0,
  )
  return { ids: [a, b, c], lo, hi, normal, axis }
}

function distance(v: Float32Array, f: Face, i: number) {
  const o = f.ids[0],
    n = f.normal
  const x = (v[i] - v[o]) * n[0],
    y = (v[i + 1] - v[o + 1]) * n[1],
    z = (v[i + 2] - v[o + 2]) * n[2]
  const d = x + y + z
  return Math.abs(d) <=
    Number.EPSILON * 16 * (Math.abs(x) + Math.abs(y) + Math.abs(z))
    ? 0
    : d
}

// Clip a segment to the plane and three half-planes of the triangle.
// Projection along the largest normal component handles coplanar overlaps too.
function crosses(v: Float32Array, a: number, b: number, f: Face) {
  const da = distance(v, f, a),
    db = distance(v, f, b)
  if (da * db > 0) return false
  let low = 0,
    high = 1
  if (da !== db) low = high = da / (da - db)
  const x = (f.axis + 1) % 3,
    y = (f.axis + 2) % 3,
    sign = Math.sign(f.normal[f.axis])
  for (let k = 0; k < 3; k++) {
    const i = f.ids[k],
      j = f.ids[(k + 1) % 3]
    const dx = (v[j + x] - v[i + x]) * sign,
      dy = (v[j + y] - v[i + y]) * sign
    const p = dx * (v[a + y] - v[i + y]) - dy * (v[a + x] - v[i + x])
    const q = dx * (v[b + y] - v[i + y]) - dy * (v[b + x] - v[i + x])
    if (p < 0 && q < 0) return false
    if (p < 0) low = Math.max(low, p / (p - q))
    if (q < 0) high = Math.min(high, p / (p - q))
    if (low > high + 1e-12) return false
  }
  return true
}

function hits(v: Float32Array, a: Face, b: Face) {
  // Skip shared vertices themselves. Any additional intersection must
  // reach an opposite edge, except folded coplanar neighbours.
  let shared = 0,
    opposite = 0
  for (const i of a.ids)
    if (b.ids.includes(i)) shared++
    else opposite = i
  if (shared === 3) return true
  if (shared === 2)
    return (
      distance(v, b, opposite) === 0 && a.normal[b.axis] * b.normal[b.axis] < 0
    )
  return edgesHit(v, a, b) || edgesHit(v, b, a)
}
function edgesHit(v: Float32Array, a: Face, b: Face) {
  for (let k = 0; k < 3; k++) {
    const i = a.ids[k],
      j = a.ids[(k + 1) % 3]
    if (!b.ids.includes(i) && !b.ids.includes(j) && crosses(v, i, j, b))
      return true
  }
  return false
}

export function selfIntersects({ vertices: v, triangles: t }: Part) {
  const faces: Face[] = []
  for (let i = 0; i < t.length; i += 3)
    faces.push(face(v, 3 * t[i], 3 * t[i + 1], 3 * t[i + 2]))
  // Sweep along X (the mounting axis), then reject disjoint Y/Z bounds.
  faces.sort((a, b) => a.lo[0] - b.lo[0])
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i]
    for (let j = i + 1; j < faces.length; j++) {
      const b = faces[j]
      if (b.lo[0] > a.hi[0]) break
      if (
        a.hi[1] < b.lo[1] ||
        a.lo[1] > b.hi[1] ||
        a.hi[2] < b.lo[2] ||
        a.lo[2] > b.hi[2]
      )
        continue
      if (hits(v, a, b)) return true
    }
  }
  return false
}
