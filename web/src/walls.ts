import type { ManifoldToplevel, Vec3 } from 'manifold-3d'
import type { Part } from './model.ts'

export type WallReport = {
  name: string
  count: number
  minimum: { mm: number; point: Vec3 } | null
}

// Sample the original assembly coordinates. Never measure through another part
// or through an air gap to a later, more convenient intersection.
export function sampleWalls(w: ManifoldToplevel, part: Part): WallReport {
  const { vertices: v, triangles: t, name } = part
  const report: WallReport = { name, count: 0, minimum: null }
  const solid = new w.Manifold(
    new w.Mesh({ numProp: 3, vertProperties: v, triVerts: t }),
  )
  try {
    if (solid.status() !== 'NoError') throw Error('mesh:' + name)
    let extent = 0
    for (const x of v) extent = Math.max(extent, Math.abs(x))
    const reach = 4 * extent + 1,
      epsilon = 0.00001
    for (let i = 0; i < t.length; i += 3) {
      const a = 3 * t[i],
        b = 3 * t[i + 1],
        c = 3 * t[i + 2]
      const x = v[b] - v[a],
        y = v[b + 1] - v[a + 1],
        z = v[b + 2] - v[a + 2]
      const u = v[c] - v[a],
        s = v[c + 1] - v[a + 1],
        h = v[c + 2] - v[a + 2]
      const nx = y * h - z * s,
        ny = z * u - x * h,
        nz = x * s - y * u
      const area2 = Math.hypot(nx, ny, nz)
      if (area2 < 1e-8) continue
      const dx = nx / area2,
        dy = ny / area2,
        dz = nz / area2
      function measure(p: number, q: number) {
        const point: Vec3 = [
          v[a] + p * x + q * u,
          v[a + 1] + p * y + q * s,
          v[a + 2] + p * z + q * h,
        ]
        const along = (r: number): Vec3 => [
          point[0] - dx * r,
          point[1] - dy * r,
          point[2] - dz * r,
        ]
        const hit = solid.rayCast(along(epsilon), along(reach))[0]
        if (!hit || hit.crossing !== -1) return
        const [i, j, k] = hit.normal
        // Reject glancing exits at adjacent corners and steep tapers.
        if (dx * i + dy * j + dz * k > -0.85) return
        const mm = epsilon + hit.distance * (reach - epsilon)
        if (!Number.isFinite(mm) || mm <= epsilon) return
        report.count++
        if (!report.minimum || mm < report.minimum.mm)
          report.minimum = { mm, point }
      }
      measure(1 / 3, 1 / 3)
      if (area2 > 16) {
        measure(0.15, 0.15)
        measure(0.7, 0.15)
        measure(0.15, 0.7)
      }
    }
    return report
  } finally {
    solid.delete()
  }
}
