import type { Manifold, Vec2, Vec3, ManifoldToplevel } from 'manifold-3d'

// Counterbores run along +Z. The lightening slots run through both faces
// in the local grip frame (X, Z, -Y). Use the actual skin at each station.
export function bevelTool(
  solid: Manifold,
  a: Vec2,
  b: Vec2,
  r: number,
  seat?: number,
  outward = 0,
  custom?: { contour: Vec2[]; triangulate: ManifoldToplevel['triangulate'] },
) {
  const window = seat === undefined
  const width = Math.min(0.4, r * 0.2)
  const world = (x: number, y: number, d: number): Vec3 =>
    window ? [x, -d, y] : [x, y, d]
  const vertices: number[] = [],
    triangles: number[] = []
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const theta = Math.atan2(b[1] - a[1], b[0] - a[0])
  const stride = window ? 6 : 4
  function station(x: number, y: number, t: number) {
    const dx = Math.cos(t),
      dy = Math.sin(t)
    // On the downhill side of an integrated post a uniform bevel leaves
    // a knife edge. Set back the vertical wall before it meets the slope.
    const relief = outward * Math.cos(t)
    const extra = Math.max(0, relief) ** 2
    const flare = width + 2.2 * extra
    function point(radius: number, z: number) {
      return world(x + radius * dx, y + radius * dy, z)
    }
    function edge(sign: number) {
      const reach = window ? 40 : 170
      const hits = solid.rayCast(point(r, sign * reach), point(r, 0))
      const outside = solid.rayCast(
        point(r + flare, sign * reach),
        point(r + flare, 0),
      )
      if (!hits.length || !outside.length) throw Error('mesh:body')
      const h = reach * (1 - hits[0].distance)
      const k = reach * (1 - outside[0].distance)
      const start = Math.min(h, k) - width
      if (start <= (seat ?? 0) + 0.05) throw Error('bolt')
      return [
        point(r, sign * start),
        point(r + flare + 1.4 * extra, sign * (k + 0.08)),
        point(r + flare + 1.4 * extra, sign * reach),
      ]
    }
    const bottom = window ? edge(-1).reverse() : [point(r, seat!)]
    for (const p of [...bottom, ...edge(1)]) vertices.push(...p)
  }
  if (custom) {
    const { contour } = custom
    // Outward bisector of the two edges meeting at each CCW contour point.
    contour.forEach(([x, y], i) => {
      const [u, v] = contour[(i + contour.length - 1) % contour.length]
      const [p, q] = contour[(i + 1) % contour.length]
      const s = Math.hypot(x - u, y - v),
        t = Math.hypot(p - x, q - y)
      const theta = Math.atan2(
        (u - x) / s + (x - p) / t,
        (y - v) / s + (q - y) / t,
      )
      station(x - r * Math.cos(theta), y - r * Math.sin(theta), theta)
    })
  } else
    for (const sign of [1, -1]) {
      const [start, end] = sign === 1 ? [b, a] : [a, b]
      const angle = theta + (sign === 1 ? -Math.PI / 2 : Math.PI / 2)
      for (let j = 0; j < 24; j++) station(...start, angle + (Math.PI * j) / 24)
      const steps = Math.ceil(length / 1.5)
      for (let j = 0; j < steps; j++)
        station(
          start[0] + ((end[0] - start[0]) * j) / steps,
          start[1] + ((end[1] - start[1]) * j) / steps,
          angle + Math.PI,
        )
    }
  const count = vertices.length / 3,
    mid = count
  if (custom) {
    // Curved openings can be concave. A fan from the centroid can cut across
    // a return, so triangulate the actual expanded rim on each end.
    const cap: Vec2[] = []
    for (let i = 0; i < count; i += stride)
      cap.push([vertices[3 * i], vertices[3 * i + 2]])
    for (const [a, b, c] of custom.triangulate([cap], 1e-8, false)) {
      triangles.push(
        a * stride,
        c * stride,
        b * stride,
        (a + 1) * stride - 1,
        (b + 1) * stride - 1,
        (c + 1) * stride - 1,
      )
    }
  } else
    for (const d of [seat ?? -40, window ? 40 : 170])
      vertices.push(...world((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d))
  for (let i = 0; i < count; i += stride) {
    const next = (i + stride) % count
    if (!custom)
      triangles.push(mid, next, i, mid + 1, i + stride - 1, next + stride - 1)
    for (let j = 0; j < stride - 1; j++) {
      const v = i + j,
        u = next + j
      triangles.push(v, u, u + 1, v, u + 1, v + 1)
    }
  }
  return {
    numProp: 3,
    vertProperties: new Float32Array(vertices),
    triVerts: new Uint32Array(triangles),
  }
}
