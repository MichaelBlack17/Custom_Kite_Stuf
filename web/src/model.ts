import {
  sportCells,
  sportVents,
  crown,
  span,
  windows,
  shoulders,
  lobes,
} from './windows.ts'
import { pockets } from './pockets.ts'
import { bevelTool } from './bevel.ts'
import type { ManifoldToplevel, Manifold, Vec2 } from 'manifold-3d'
import type { Font } from 'opentype.js'
import { checkMesh, checkPair } from './diagnostics.ts'
import { arch } from './arch.ts'
import {
  profileKey,
  validate,
  slotTravel,
  simpleLength,
  type Config,
} from './config.ts'
export type Part = {
  name: string
  material: keyof Config['colors']
  vertices: Float32Array
  triangles: Uint32Array
}
export type Fonts = [Font, Font]

// Sample the selected Latin and Cyrillic subsets in the same local XY plane.
function outlines(text: string, fonts: Fonts, height: number | null): Vec2[][] {
  const loops: Vec2[][] = []
  let x = 0
  for (const char of text) {
    // opentype.js 1.3.4 reports hasChar=true even for glyph 0 (.notdef).
    const font = fonts.find((f) => f.charToGlyph(char).index > 0)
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
  const fit = 70 / (x1 - x0)
  const scale =
    height === null ? Math.min(fit, 11 / (y1 - y0)) : height / (y1 - y0)
  if (!Number.isFinite(scale)) throw Error('text')
  if (scale > fit + 1e-9) throw Error('letterWidth')
  if (height === null && scale < 0.064) throw Error('text')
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
      throw Error('mesh:' + name)
    for (const [i, other] of inserts.entries()) {
      checkPair(parts[i].name, other, name, s)
    }
    if (material !== 'body') inserts.push(s)
    parts.push({
      name,
      material,
      vertices: new Float32Array(m.vertProperties),
      triangles: new Uint32Array(m.triVerts),
    })
  }
  try {
    const simple = c.handle === 'simple'
    const r = c.sensor ? 17 : c.diameter / 2,
      L = (simple ? simpleLength(c) : c.length) / 2,
      z = c.gap + r + (c.fingers ? (simple ? 4 : 3) : 0),
      top = z + r - (c.sensor || simple ? 0 : 3)
    const travel = c.mount === 'slot' ? slotTravel / 2 : 0
    const ergo = c.handle === 'ergo'
    const halfWidth = c.angle
      ? 15
      : c.sensor
        ? 14.5
        : simple
          ? 12.5
          : ergo
            ? 15
            : 11
    const profile = arch(c, travel, top)
    let grip = keep(new M(new w.Mesh(profile.mesh)))
    const relief = pockets(grip, c, profile.legs, profile.window).map(
      (cutter) => keep(new M(new w.Mesh(cutter))),
    )
    if (relief.length) grip = sub(grip, add(...relief))
    const opening = (
      solid: Manifold,
      a: Vec2,
      b: Vec2,
      r: number,
      seat?: number,
    ) =>
      keep(
        new M(
          new w.Mesh(
            bevelTool(
              solid,
              a,
              b,
              r,
              seat,
              seat && !c.angle && !c.externalFeet ? Math.sign(a[0]) : 0,
            ),
          ),
        ),
      )
    let slotTool: Manifold | undefined
    if (c.slots) {
      const paths = [
        ...windows(c, top),
        ...shoulders(c, profile.legs, travel, profile.window),
      ]
      const cutters: Manifold[] = []
      if (profile.window) {
        const [[x, h], [end, k]] = profile.window
        if (c.style === 'cnc') paths.push(...sportCells([x, h], [end, k]))
        else if (!c.sensor && c.style === 'hybrid')
          paths.push(...lobes([x, h], [end, k]))
        else if (!c.sensor) paths.push(...sportVents([x, h], [end, k], c.style))
        else
          for (const s of [-1, 1]) {
            cutters.push(opening(grip, [s * x, h], [s * end, k], 3.8))
          }
      }
      for (const contour of paths) {
        const tool = bevelTool(
          grip,
          contour[0],
          contour[0],
          simple ? 1 : 2,
          undefined,
          0,
          { contour, triangulate: w.triangulate },
        )
        cutters.push(keep(new M(new w.Mesh(tool))))
      }
      if (cutters.length) {
        slotTool = add(...cutters)
        grip = sub(grip, slotTool)
      }
    }

    if (c.hybrid) {
      function mask(d: number) {
        const extent =
          L -
          (simple ? 2 : c.angle ? 11 : ergo || c.handle === 'sport' ? 10 : 7) +
          d
        if (!ergo || c.sensor)
          return box(
            -extent,
            -30,
            c.gap - 5,
            2 * extent,
            60,
            z - r - c.gap + 5 + (c.sensor ? 6 : simple ? 3 : 9) + d,
          )
        // With perforations keep the entire rim in the frame. The TPU still
        // wraps both sides, but its edge stops below the lowest window.
        const returnHeight = c.slots ? z - r + 9 : top - 5
        const wrap = box(-extent, -25, 0, 2 * extent, 50, returnHeight + d)
        return sub(wrap, box(-80, -10 + d, z - r + 7 + d, 160, 20 - 2 * d, 60))
      }
      const pad = keep(grip.intersect(mask(0)))
      take('pad', 'pad', spin(pad))
      const seat = mask(0.2)

      grip = sub(grip, seat)
    }
    if (c.sensor) {
      // Local -Y is the opening. The complete cartridge rotates with the grip.
      const center = top - 15
      const drill = (
        x: number,
        h: number,
        y: number,
        radius: number,
        depth: number,
      ) => keep(keep(cyl(x, h, -y - depth, radius, depth)).rotate([90, 0, 0]))
      function rounded(
        width: number,
        height: number,
        y: number,
        depth: number,
        radius: number,
      ) {
        const corners: Manifold[] = []
        for (const s of [-1, 1])
          for (const t of [-1, 1])
            corners.push(
              drill(
                s * (width / 2 - radius),
                center + t * (height / 2 - radius),
                y,
                radius,
                depth,
              ),
            )
        return keep(M.hull(corners))
      }
      // 50 x 18 mm opening, 21 mm behind the lid seat, 5 mm back wall.
      grip = sub(grip, rounded(50, 18, -16, 25.5, 2))
      grip = sub(grip, rounded(70.4, 21.4, -16, 4.5, 3.2))
      grip = sub(
        grip,
        hull(
          rounded(71.4, 22.4, -15, 0.4, 3.7),
          rounded(70.4, 21.4, -14.1, 0.2, 3.2),
        ),
      )
      let cover = hull(
        rounded(69.2, 20.2, -14.5, 0.4, 2.6),
        rounded(70, 21, -14.1, 2.4, 3),
      )
      for (const x of [-30, 30]) {
        cover = sub(
          cover,
          hull(
            drill(x, center, -15, 2.1, 0.5),
            drill(x, center, -14.1, 1.7, 4),
          ),
        )
        grip = sub(grip, drill(x, center, -13, 1.25, 9.5))
      }
      take('sensor-cover', 'ink', spin(cover))
    }
    // Trim only exposed upper rims. The bottom stays flush with the board.
    function footRound(x: number, y: number, r: number, h: number) {
      return hull(cyl(x, y, 0, r, h - 0.4), cyl(x, y, h - 0.4, r - 0.4, 0.4))
    }
    let body = spin(grip)
    for (const s of [-1, 1]) {
      const hole = (s * c.spacing) / 2
      if (simple) {
        const corners: Manifold[] = []
        for (const x of [-15 - travel, 5 + travel])
          for (const y of [-1, 1])
            corners.push(footRound(hole + s * x, y * (halfWidth - 5), 5, 10))
        body = add(body, keep(M.hull(corners)))
      } else if (c.externalFeet) {
        const foot = hull(
          footRound(
            hole - s * (travel + (c.angle ? 26 : 18)),
            0,
            halfWidth,
            11,
          ),
          footRound(hole + s * travel, 0, halfWidth, 11),
        )
        body = add(body, foot)
      }
      function channel(radius: number, height: number, depth: number) {
        const left = cyl(hole - travel, 0, height, radius, depth)
        return travel
          ? hull(left, cyl(hole + travel, 0, height, radius, depth))
          : left
      }
      const seat = simple ? 5 : c.externalFeet ? 6 : c.angle ? 9 : 11
      const clearance = simple ? Math.max(6.5, c.bore / 2 + 2.5) : 7.5
      body = sub(body, channel(c.bore / 2, -1, seat + 2))
      body = sub(
        body,
        opening(body, [hole - travel, 0], [hole + travel, 0], clearance, seat),
      )
      if (
        keep(
          body.intersect(channel(clearance - 0.5, seat + 0.01, 165)),
        ).volume() > 0.001
      )
        throw Error('bolt')
    }
    const { mode, text } = c.labels.top
    if (text.trim()) {
      // Remove sub-micron contour segments before extrusion and float32 conversion.
      const outline = keep(
        w.CrossSection.nonZero(outlines(text.trim(), fonts, c.letterHeight)),
      )
      const face = keep(outline.simplify(0.001))
      function stamp(delta: number, start: number, depth: number) {
        const profile = delta ? keep(face.offset(delta, 'Round', 2, 16)) : face
        if (crown(c, 0) > 0) {
          // Clip the lettering against a strip sampled on the same roof as
          // the loft. This keeps both inlay depth and relief constant in Z.
          const n = simple ? 96 : 72
          const rail: Vec2[] = Array.from({ length: 2 * n + 1 }, (_, i) => {
            const x = (span(c) * (i - n)) / n
            return [x, top + start + crown(c, x)]
          })
          const strip = keep(
            w.CrossSection.evenOdd([
              [
                ...rail,
                ...rail
                  .slice()
                  .reverse()
                  .map(([x, y]): Vec2 => [x, y + depth]),
              ],
            ]),
          )
          const band = keep(
            keep(keep(strip.extrude(40)).rotate([90, 0, 0])).translate([
              0, 20, 0,
            ]),
          )
          const letters = keep(
            keep(profile.extrude(depth + crown(c, 0) + 2)).translate([
              0,
              0,
              top + start - 1,
            ]),
          )
          return spin(keep(letters.intersect(band)))
        }
        const solid = keep(profile.extrude(depth))
        return spin(keep(solid.translate([0, 0, top + start])))
      }
      const depth = c[profileKey[mode]]
      if (mode === 'raised') body = add(body, stamp(0, -0.5, depth + 0.5))
      else {
        const clearance = mode === 'inlay' ? 0.15 : 0
        // Intersect the actual cutting tools in assembly coordinates. Checking
        // against the outer skin would incorrectly reject a bevel at the rim.
        const cut = stamp(clearance, -depth, depth + 1)
        if (slotTool && keep(cut.intersect(spin(slotTool))).volume() > 0.00001)
          throw Error('letterCut')
        body = sub(body, cut)
        if (mode === 'inlay')
          keep(stamp(0, -depth + 0.15, depth - 0.15).simplify(0.0002))
            .decompose()
            .map(keep)
            .forEach((piece, i) => take('top-' + i, 'ink', piece))
      }
    }
    // Collapse near-collinear slivers along the cut contours before float32 export.
    body = keep(body.simplify(0.0002))
    take('body', 'body', body)
    if (simple || c.handle === 'sport' || c.handle === 'classic') {
      // Restore the two printing planes within the simplify tolerance. Leave raised
      // lettering and any geometry outside the 0.0002 mm tolerance intact.
      const v = parts[parts.length - 1].vertices
      for (let i = 1; i < v.length; i += 3)
        if (Math.abs(Math.abs(v[i]) - halfWidth) < 0.0002)
          v[i] = Math.sign(v[i]) * halfWidth
    }
    parts.forEach(checkMesh)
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
