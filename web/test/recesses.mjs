import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import init from 'manifold-3d'
import ot from 'opentype.js'
import {
  initial,
  simpleDefaults,
  simpleLength,
  validate,
} from '../src/config.ts'
import { generate } from '../src/model.ts'
import { inspect, stl } from '../../prototype/stl.mjs'
const fonts = ['latin', 'cyrillic'].map((name) =>
  ot.parse(
    Uint8Array.from(
      readFileSync(
        'node_modules/@fontsource/roboto/files/roboto-' +
          name +
          '-700-normal.woff',
      ),
    ).buffer,
  ),
)
const w = await init()
w.setup()
const root = 'test-output/audit'
const save = process.argv.includes('--save')
if (save) mkdirSync(root, { recursive: true })
const all = process.argv.includes('--all')
for (const handle of ['classic', 'sport', 'ergo', 'z', 'simple'])
  for (const zProfile of handle === 'z' ? ['smooth', 'angular'] : ['smooth'])
    for (const style of ['base', 'stealth', 'cnc', 'sport', 'hybrid'])
      for (const externalFeet of handle === 'simple' ? [true] : [false, true])
        for (const mount of ['round', 'slot'])
          for (const sensor of all ? [false, true] : [false])
            for (const d of all ? [0, 1, 2] : [0]) {
              const simple = handle === 'simple'
              const dims = [
                {},
                {
                  spacing: 160,
                  length: 92,
                  diameter: simple ? 10 : 26,
                  gap: simple ? 20 : 50,
                  bore: 9,
                },
                {
                  spacing: 220,
                  length: 120,
                  diameter: simple ? 18 : 34,
                  gap: simple ? 75 : 110,
                  bore: 4,
                },
              ][d]
              const c = {
                ...initial,
                ...(simple ? simpleDefaults : {}),
                ...dims,
                style,
                handle,
                zProfile,
                angle: handle === 'z' ? 90 : 0,
                externalFeet,
                mount,
                sensor,
              }
              if (simple) c.length = simpleLength(c)
              const id = [
                handle + (zProfile === 'angular' ? 'A' : ''),
                style,
                externalFeet ? 'ext' : 'in',
                mount,
                +sensor,
                d,
              ].join('-')
              assert.equal(validate(c), '', id)

              try {
                const parts = generate(w, c, fonts)
                const p = parts.find((b) => b.name === 'body')
                const bytes = stl(p)
                const { points, bounds } = inspect(bytes)
                assert.equal(bounds[2][0], 0)
                if (save)
                  for (const part of parts)
                    writeFileSync(
                      root + '/' + id + '_' + part.name + '.stl',
                      part === p ? bytes : stl(part),
                    )
                for (const side of [-1, 1]) checkRim(points, c, side)
                console.log(id, 'ok')
              } catch (e) {
                console.error(id, 'ERR', e.message)
                process.exitCode = 1
              }
            }

function checkRim(points, c, side) {
  const simple = c.handle === 'simple'
  const seat = simple ? 5 : c.externalFeet ? 6 : c.angle ? 9 : 11
  const radius = simple ? Math.max(6.5, c.bore / 2 + 2.5) : 7.5
  const halfTravel = c.mount === 'slot' ? 5 : 0
  const local = points.map(([x, y, z]) => [x * side - c.spacing / 2, y, z])
  const floor = local.filter(
    ([x, y, z]) =>
      z === 0 &&
      Math.abs(
        Math.hypot(Math.max(0, Math.abs(x) - halfTravel), y) - c.bore / 2,
      ) < 0.0001,
  )
  assert.ok(floor.length >= 40, 'bore shifted')
  let start = Infinity
  if (!c.externalFeet && !c.angle) {
    for (const [x, y, z] of local)
      if (
        z > seat + 0.001 &&
        Math.abs(x - halfTravel - radius) < 0.0001 &&
        Math.abs(y) < 0.0001
      )
        start = Math.min(start, z)
    assert.ok(Number.isFinite(start), 'missing chamfer')
  }
  const rim = []
  for (const [dx, y, z] of local) {
    if (z <= seat + 0.001 || (z <= start + 0.001 && Number.isFinite(start)))
      continue
    const shift = Math.min(radius, Math.max(0, z - start))
    const x = Math.max(0, dx - halfTravel - shift, -dx - halfTravel)
    if (x > radius + 0.001 || Math.abs(y) > radius + 0.001) continue
    // Distance to a face of the 48-sided cutter, including intersections between samples.
    const step = Math.PI / 24
    const error =
      Math.hypot(x, y) *
        Math.cos((Math.atan2(Math.abs(y), x) % step) - step / 2) -
      radius * Math.cos(step / 2)
    if (Math.abs(error) < 0.0001) rim.push([Math.atan2(y, dx), z])
  }
  rim.sort((a, b) => a[0] - b[0])
  // The sweep splits vertical edges. Keep just the outer boundary point on each ray.
  const zz = []
  let previous = -Infinity
  for (const [angle, z] of rim) {
    if (angle - previous < 1e-6) zz[zz.length - 1] = Math.max(zz.at(-1), z)
    else zz.push(z)
    previous = angle
  }
  assert.ok(zz.length >= 40, 'incomplete rim ' + zz.length)
  // One rise and one fall around a closed contour give twice its range.
  // Excess variation records the accumulated height of extra peaks in mm.
  const excess =
    zz.reduce((a, z, i) => a + Math.abs(z - zz.at(i - 1)), 0) / 2 -
    (Math.max(...zz) - Math.min(...zz))
  assert.ok(excess < 0.02, 'secondary peak ' + excess.toFixed(4))
}
