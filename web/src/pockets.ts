import { cells, hexagon } from './honeycomb.ts'
import type { Manifold, Vec3 } from 'manifold-3d'
import type { Section } from './arch.ts'
import { slotTravel, type Config } from './config.ts'

const add = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + t * b[0],
  a[1] + t * b[1],
  a[2] + t * b[2],
]
const unit = (a: Vec3): Vec3 => add([0, 0, 0], a, 1 / Math.hypot(...a))
const cross = ([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 => [
  y * c - z * b,
  z * a - x * c,
  x * b - y * a,
]

// Local grip frame, mm. Sections locate the blank only. Cut each finished
// face in a single orthonormal frame so a changing rail cannot shear the rim.
export function pockets(
  blank: Manifold,
  c: Config,
  legs: Section[],
  window:
    readonly [readonly [number, number], readonly [number, number]] | undefined,
) {
  const wave = c.style === 'wave',
    simple = c.handle === 'simple'
  if (c.style !== 'cnc' && !(c.angle && wave)) return []
  if (c.style === 'cnc' && window) return [] // through cells replace the blind pattern
  const axis = (t: number) =>
    legs.reduce((a, b) =>
      Math.abs((b[7] ?? -2) - t) < Math.abs((a[7] ?? -2) - t) ? b : a,
    )
  const tools = []
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      const center = (s: Section): Vec3 => [
        (s[0] + s[2]) / 2,
        (s[5] ?? 0) + face * s[4],
        (s[1] + s[3]) / 2,
      ]
      const a = center(axis(simple ? 0.09 : wave ? 0.32 : 0.25)),
        b = center(axis(simple ? 0.44 : wave ? 0.68 : 0.75))
      const m = axis(0.5)
      const radius = 3.2
      const u = unit(add(b, a, -1))
      const n = unit(cross(u, [m[0] - m[2], 0, m[1] - m[3]]))
      const v = cross(n, u)
      const length = Math.hypot(...add(b, a, -1))
      const point = (x: number, y: number, d: number): Vec3 => {
        const [X, Y, Z] = add(add(add(a, u, x), v, y), n, d * face)
        return [side * X, c.angle ? side * Y : Y, Z]
      }
      if (!wave) {
        // On a low Z elbow the second row reaches the return of the strut.
        const single = simple || (c.angle === 90 && c.gap < 70)
        const width = simple ? 5.15 : c.angle ? 7.41 : 8.27
        const pitch = width + (simple ? 1 : 1.18)
        const shape = hexagon(width / 2, simple ? 2.97 : 3.7).reverse()
        for (const [x, y] of cells(length, pitch, single)) {
          // Cut each cell in the finished strut frame. The shallow end of
          // the depth ramp preserves material alongside the screw channel.
          const limit =
            c.spacing / 2 - (c.mount === 'slot' ? slotTravel / 2 : 0)
          const outer = Math.max(
            ...shape.map(
              ([dx, dy]) => a[0] + u[0] * (x + dx) + v[0] * (y + dy),
            ),
          )
          const t = Math.max(0, Math.min(1, (limit - outer - 2) / 5))
          const depth = simple
            ? 1.5
            : c.angle || c.externalFeet || c.sensor || c.handle === 'ergo'
              ? 2.9
              : 1.55 + 1.35 * t * t * (3 - 2 * t)
          const vertices: number[] = [],
            triangles: number[] = []
          const rings = [
            [0.63, -depth],
            [0.73, -depth + 0.28],
            [0.78, -0.56],
            [1, 0.09],
            [1, 4],
          ]
          let fits = true
          for (const [dx, dy] of shape) {
            for (const [scale, d] of rings) {
              const X = x + dx * scale,
                Y = (y + dy * scale) * (c.angle ? 0.88 : 1)
              const hit = blank.rayCast(point(X, Y, 10), point(X, Y, -10))[0]
              if (!hit || Math.abs(10 - 20 * hit.distance) > 2) {
                fits = false
                break
              }
              vertices.push(...point(X, Y, 10 - 20 * hit.distance + d))
            }
            if (!fits) break
          }
          if (!fits) continue
          const stride = rings.length
          function triangle(a: number, b: number, c0: number) {
            if (face * (c.angle ? 1 : side) > 0) triangles.push(a, b, c0)
            else triangles.push(a, c0, b)
          }
          for (let j = 0; j < 6; j++) {
            const start = j * stride,
              end = ((j + 1) % 6) * stride
            for (let k = 0; k < stride - 1; k++) {
              triangle(start + k, start + k + 1, end + k)
              triangle(end + k, start + k + 1, end + k + 1)
            }
            if (j > 0 && j < 5) {
              triangle(0, start, end)
              triangle(stride - 1, end + stride - 1, start + stride - 1)
            }
          }
          tools.push({
            numProp: 3,
            vertProperties: new Float32Array(vertices),
            triVerts: new Uint32Array(triangles),
          })
        }
        continue
      }
      // Trace the rolled Wave skin from the outside, without bending the
      // projected outline. A separate shoulder creates the small edge bevel.
      const vertices: number[] = [],
        triangles: number[] = []
      const depth = 1.55
      const path: number[][] = []
      const arc = 12,
        steps = Math.ceil(length / 2)
      for (let i = 0; i <= arc; i++) {
        const t = Math.PI * (1 - i / (2 * arc))
        path.push([0, Math.cos(t), Math.sin(t)])
      }
      for (let i = 1; i < steps; i++) path.push([(i * length) / steps, 0, 1])
      for (let i = 0; i <= arc; i++) {
        const t = (Math.PI * (1 - i / arc)) / 2
        path.push([length, Math.cos(t), Math.sin(t)])
      }
      const layers = [
        [0.58, -depth],
        [0.82, -1.15],
        [1, -0.38],
        [1.14, 0.12],
        [1.14, 5],
      ]
      const count = 2 * path.length - 2
      for (let i = 0; i < count; i++) {
        const [x, dx, dy] = path[Math.min(i, count - i)]
        const sign = i < path.length ? 1 : -1
        for (const [scale, d] of layers) {
          const X = x + radius * scale * dx,
            Y = sign * radius * scale * dy
          const hits = blank.rayCast(point(X, Y, 10), point(X, Y, -10))
          if (!hits.length) throw Error('mesh:body')
          vertices.push(...point(X, Y, 10 - 20 * hits[0].distance + d))
        }
      }
      const stride = layers.length
      function tri(i: number, j: number, k: number) {
        if (i === j || j === k || i === k) return
        if (face * (c.angle ? 1 : side) > 0) triangles.push(i, j, k)
        else triangles.push(i, k, j)
      }
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        for (let k = 0; k < stride - 1; k++) {
          const p = i * stride + k,
            q = j * stride + k
          tri(p, p + 1, q)
          tri(q, p + 1, q + 1)
        }
        if (i < path.length - 1) {
          const p = i * stride,
            q = j * stride,
            r = (count - j) * stride,
            s = ((count - i) % count) * stride,
            h = stride - 1
          tri(p, q, r)
          tri(p, r, s)
          tri(p + h, r + h, q + h)
          tri(p + h, s + h, r + h)
        }
      }
      tools.push({
        numProp: 3,
        vertProperties: new Float32Array(vertices),
        triVerts: new Uint32Array(triangles),
      })
    }
  return tools
}
