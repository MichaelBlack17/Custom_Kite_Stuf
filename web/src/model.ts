import type { ManifoldToplevel, Manifold, Vec2, Vec3 } from 'manifold-3d'
import type { Font } from 'opentype.js'
import { validate, zones, type Config } from './config.ts'
export type Part = {
  name: string
  material: keyof Config['colors']
  vertices: Float32Array
  triangles: Uint32Array
}
export type Fonts = [Font, Font]

// Sample the two Roboto subsets in the same local XY plane.
function outlines(
  text: string,
  fonts: Fonts,
  width: number,
  height: number,
): Vec2[][] {
  const loops: Vec2[][] = []
  let x = 0
  for (const char of text) {
    const font = fonts.find((f) => f.hasChar(char))
    if (!font) throw Error('text')
    const glyph = font.charToGlyph(char)
    let line: Vec2[] = []
    for (const cmd of glyph.getPath(x, 0, 100).commands) {
      if (cmd.type === 'M') {
        line = []
        loops.push(line)
      }
      if (cmd.type === 'L' || cmd.type === 'M') line.push([cmd.x, -cmd.y])
      if (cmd.type === 'Q') {
        const [u, v] = line.at(-1)!
        for (let i = 1; i <= 5; i++) {
          const t = i / 5,
            s = 1 - t
          line.push([
            u * s * s + 2 * s * t * cmd.x1 + t * t * cmd.x,
            v * s * s - 2 * s * t * cmd.y1 - t * t * cmd.y,
          ])
        }
      }
      if (cmd.type === 'C') throw Error('text')
    }
    x += ((glyph.advanceWidth ?? 0) * 100) / font.unitsPerEm + 5
  }
  const pts = loops.flat()
  const span = (i: number) => {
    const a = pts.map((p) => p[i])
    return [Math.min(...a), Math.max(...a)]
  }
  const [x0, x1] = span(0),
    [y0, y1] = span(1)
  const scale = Math.min(width / (x1 - x0), height / (y1 - y0))
  if (!isFinite(scale) || scale < 0.064) throw Error('text')
  return loops.map((loop) =>
    loop.map(([a, b]) => [
      (a - (x0 + x1) / 2) * scale,
      (b - (y0 + y1) / 2) * scale,
    ]),
  )
}
export function generate(w: ManifoldToplevel, c: Config, fonts: Fonts): Part[] {
  const issue = validate(c)
  if (issue) throw Error(issue)
  const M = w.Manifold,
    owned: { delete(): void }[] = []
  function keep<T extends { delete(): void }>(s: T) {
    owned.push(s)
    return s
  }
  const box = (
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    h: number,
  ) => keep(keep(M.cube([a, b, h])).translate([x, y, z]))
  const ball = (p: Vec3, r: number) => keep(keep(M.sphere(r, 32)).translate(p))
  const cyl = (x: number, y: number, z: number, r: number, h: number) =>
    keep(keep(M.cylinder(h, r, r, 48)).translate([x, y, z]))
  const add = (...solids: Manifold[]) => keep(M.union(solids))
  const sub = (a: Manifold, b: Manifold) => keep(a.subtract(b))
  const hull = (a: Manifold, b: Manifold) => keep(M.hull([a, b]))
  const spin = (m: Manifold) => keep(m.rotate([0, 0, c.angle]))
  const parts: Part[] = []
  const inserts: Manifold[] = []
  function take(name: string, material: Part['material'], s: Manifold) {
    const m = s.getMesh()
    if (s.status() !== 'NoError' || !m.triVerts.length || s.volume() <= 0)
      throw Error('mesh')
    if (material !== 'body') inserts.push(s)
    parts.push({
      name,
      material,
      vertices: new Float32Array(m.vertProperties),
      triangles: new Uint32Array(m.triVerts),
    })
  }
  try {
    const r = c.diameter / 2,
      L = c.length / 2,
      z = c.gap + r + (c.fingers ? 3 : 0),
      top = z + r - 3
    const axis = (s: number): Vec3 => (c.angle ? [0, s * L, z] : [s * L, 0, z])
    let grip = hull(ball([-L, 0, z], r), ball([L, 0, z], r))
    grip = sub(grip, box(-100, -50, top, 200, 100, 35))
    if (c.fingers)
      for (const x of [-21, 0, 21]) grip = add(grip, ball([x, 0, z - r + 3], 6))
    if (c.slots) {
      const through = (x: number) =>
        keep(keep(cyl(x, z, -25, 2.7, 50)).rotate([90, 0, 0]))
      grip = sub(grip, hull(through(-22), through(22)))
    }
    if (c.hybrid) {
      const mask = (d: number) =>
        box(-31 - d, -30, 0, 62 + 2 * d, 60, z - r + 9 + d)
      const pad = keep(grip.intersect(mask(0)))
      take('pad', 'pad', spin(pad))
      grip = sub(grip, mask(0.2))
    }
    let body = spin(grip)
    for (const s of [-1, 1]) {
      const hole = (s * c.spacing) / 2,
        root = hole - s * 23
      const base = hull(cyl(root, 0, 0, 17, 11), cyl(hole, 0, 0, 14, 11))
      const support = hull(cyl(root, 0, 1, 13, 9), ball(axis(s), 12))
      body = sub(add(body, base, support), cyl(hole, 0, -1, c.bore / 2, 14))
      const access = keep(body.intersect(cyl(hole, 0, 11.01, 7, 160)))
      if (access.volume() > 0.001) throw Error('bolt')
    }
    for (const zone of zones) {
      const { mode, text } = c.labels[zone]
      if (!text.trim()) continue
      const upper = zone === 'top',
        side = zone === 'left' ? -1 : 1
      const face = keep(
        w.CrossSection.evenOdd(
          outlines(text.trim(), fonts, upper ? 70 : 18, upper ? 11 : 6),
        ),
      )
      function stamp(delta: number, start: number, depth: number) {
        const profile = delta ? keep(face.offset(delta, 'Round', 2, 16)) : face
        const solid = keep(profile.extrude(depth))
        if (upper) return spin(keep(solid.translate([0, 0, top + start])))
        // Side marks sit on the rounded mounting boss, facing the rider.
        return keep(
          keep(solid.rotate([90, 0, 0])).translate([
            side * (c.spacing / 2 - 23),
            -17 - start,
            5.5,
          ]),
        )
      }
      if (mode === 'raised')
        body = add(body, stamp(0, upper ? -0.5 : -4, upper ? 1.5 : 5))
      else {
        const depth = upper ? 1.5 : 4
        body = sub(body, stamp(mode === 'inlay' ? 0.15 : 0, -depth, depth + 1))
        if (mode === 'inlay')
          stamp(0, -depth + 0.15, depth - 0.15)
            .decompose()
            .map(keep)
            .forEach((piece, i) => take(zone + '-' + i, 'ink', piece))
      }
    }
    for (const insert of inserts) {
      if (keep(insert.intersect(body)).volume() > 1e-5) throw Error('overlap')
    }
    take('body', 'body', body)
    return parts
  } finally {
    while (owned.length) {
      const v = owned.pop()!
      if (!(
        'isDeleted' in v &&
        typeof v.isDeleted === 'function' &&
        v.isDeleted()
      ))
        v.delete()
    }
  }
}
