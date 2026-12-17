import { sampleWalls } from '../src/walls.ts'
import { cells } from '../src/honeycomb.ts'
import { arch } from '../src/arch.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import init from 'manifold-3d'
import ot from 'opentype.js'
import {
  initial,
  simpleDefaults,
  simpleLength,
  parseConfig,
} from '../src/config.ts'
import { unzipSync, strFromU8 } from 'fflate'
import { exportFiles } from '../src/files.ts'
import { generate } from '../src/model.ts'
import { inspect, stl } from '../../prototype/stl.mjs'
const loadFonts = (family, weight) =>
  ['latin', 'cyrillic'].map((name) =>
    ot.parse(
      Uint8Array.from(
        readFileSync(
          `node_modules/@fontsource/${family}/files/${family}-${name}-${weight}-normal.woff`,
        ),
      ).buffer,
    ),
  )
const fonts = loadFonts('roboto', 700)
const w = await init()
w.setup()
for (const angle of [0, 90])
  for (const fingers of [false, true])
    for (const slots of [false, true]) {
      test([angle, fingers, slots].join(' '), () => {
        const parts = generate(
          w,
          {
            ...initial,
            handle: angle ? 'z' : 'classic',
            angle,
            fingers,
            slots,
          },
          fonts,
        )
        const ms = parts.map((p) => inspect(stl(p)))
        assert.equal(ms.length, 5)
        assert.equal(ms[0].bounds[2][0], 73)
        const body = ms.at(-1)
        if (angle === 0) {
          for (const mesh of ms) {
            assert.ok(mesh.bounds[1][0] >= -11 && mesh.bounds[1][1] <= 11)
          }
          for (const plane of [-11, 11]) {
            const flat = body.points.filter(([, y]) => y === plane)
            for (const sign of [-1, 1]) {
              for (const [low, high] of [
                [0, 11],
                [12, 72],
                [73, 110],
              ]) {
                assert.ok(
                  flat.some(
                    ([x, , z]) => sign * x > 0 && z >= low && z <= high,
                  ),
                )
              }
            }
          }
        }
        for (const x of [-90, 90]) {
          const rim = body.points.filter(
            ([u, v, z]) => z === 0 && Math.hypot(u - x, v) < 5,
          )
          assert.ok(rim.length >= 40)
          for (const [u, v] of rim)
            assert.ok(Math.abs(Math.hypot(u - x, v) - 3.3) < 0.001)
        }
      })
    }
test('Z: projected opening 3 mm below grip, symmetric about Y=0', () => {
  const { vertices: v, triangles: f } = generate(
    w,
    { ...initial, handle: 'z', angle: 90 },
    fonts,
  ).at(-1)
  const height = initial.gap - 3
  const edges = [Infinity, Infinity]
  for (let i = 0; i < f.length; i++) {
    const a = 3 * f[i],
      b = 3 * f[i % 3 === 2 ? i - 2 : i + 1]
    if (v[a + 2] > height || v[b + 2] <= height) continue
    const t = (height - v[a + 2]) / (v[b + 2] - v[a + 2])
    const y = v[a + 1] + t * (v[b + 1] - v[a + 1])
    const side = y < 0 ? 0 : 1
    edges[side] = Math.min(edges[side], Math.abs(y))
  }
  assert.ok(Math.abs(edges[0] - edges[1]) < 0.001)
  assert.ok(edges[0] + edges[1] > 80)
})
test('Z: short grip and minimum height keep both feet on the board', () => {
  for (const spacing of [160, 220]) {
    const config = {
      ...initial,
      handle: 'z',
      angle: 90,
      length: 92,
      diameter: 26,
      fingers: false,
      gap: 50,
      spacing,
      bore: 9,
      spacingManual: true,
      boreManual: true,
    }
    const parts = generate(w, config, fonts)
    const meshes = parts.map((p) => inspect(stl(p)))
    assert.equal(meshes.at(-1).bounds[2][0], 0)
    assert.equal(meshes[0].bounds[2][0], 50)
  }
})
test('retired side text cannot change the body', () => {
  const parts = generate(
    w,
    {
      ...initial,
      hybrid: false,
      labels: {
        top: { text: 'Привет', mode: 'engrave' },
        left: { text: 'А', mode: 'raised' },
        right: { text: 'MB', mode: 'engrave' },
      },
    },
    fonts,
  )
  assert.equal(parts.length, 1)
  assert.deepEqual(inspect(stl(parts[0])).bounds[1], [-11, 11])
})
test('bolt clearance and mixed alphabet top insert', () => {
  assert.throws(
    () =>
      generate(
        w,
        { ...initial, spacing: 160, length: 120, diameter: 34 },
        fonts,
      ),
    /bolt/,
  )
  for (const angle of [0, 90]) {
    const config = {
      ...initial,
      handle: angle ? 'z' : 'classic',
      angle,
      spacing: 220,
      gap: 110,
      diameter: 34,
      length: 120,
      labels: {
        ...initial.labels,
        top: { text: 'М7', mode: 'inlay' },
        right: { text: 'A', mode: 'engrave' },
      },
    }
    const parts = generate(w, config, fonts)
    assert.equal(parts.filter((p) => p.name.startsWith('top-')).length, 2)
    assert.ok(parts.every((p) => !p.name.startsWith('right-')))
    for (const p of parts) inspect(stl(p))
  }
})
test('reject corrupt mesh before export', () => {
  const good = stl(generate(w, initial, fonts)[0])
  assert.throws(() => inspect(good.slice(1)))
  const broken = good.slice()
  broken.copyWithin(96, 108, 120)
  assert.throws(() => inspect(broken), /Degenerate/)
})
for (const handle of ['classic', 'sport', 'ergo', 'z']) {
  for (const mount of ['round', 'slot']) {
    test(handle + ' / ' + mount + ' mounting profile after STL import', () => {
      for (const dims of [
        {},
        { spacing: 160, length: 92, diameter: 26, gap: 50, bore: 9 },
        { spacing: 220, length: 120, diameter: 34, gap: 110, bore: 4 },
      ]) {
        const c = {
          ...initial,
          handle,
          mount,
          angle: handle === 'z' ? 90 : 0,
          ...dims,
        }
        const meshes = generate(w, c, fonts).map((p) => inspect(stl(p)))
        const body = meshes.at(-1)
        assert.equal(meshes[0].bounds[2][0], c.gap)
        assert.equal(body.bounds[2][0], 0)
        if (handle === 'classic' || handle === 'sport')
          assert.deepEqual(body.bounds[1], [-11, 11])
        for (const center of [-c.spacing / 2, c.spacing / 2]) {
          const travel = mount === 'slot' ? 5 : 0
          const radius = c.bore / 2
          const rim = body.points.filter(
            ([x, y, z]) =>
              z === 0 &&
              Math.abs(x - center) <= travel + radius + 0.01 &&
              Math.abs(y) <= radius + 0.01,
          )
          assert.ok(rim.length >= 40)
          for (const [x, y] of rim) {
            const dx = Math.max(0, Math.abs(x - center) - travel)
            assert.ok(Math.abs(Math.hypot(dx, y) - radius) < 0.001)
          }
          for (const sign of [-1, 1])
            assert.ok(
              rim.some(
                ([x]) =>
                  Math.abs(x - center - sign * (travel + radius)) < 0.001,
              ),
            )
        }
      }
    })
  }
}
test('slot travel cannot consume grip clearance', () => {
  const c = { ...initial, spacing: 160, length: 110 }
  assert.throws(() => generate(w, { ...c, mount: 'slot' }, fonts), /bolt/)
  assert.ok(generate(w, c, fonts).length > 0)
})
for (const [handle, length] of Object.entries({
  classic: 96,
  sport: 90,
  ergo: 90,
  z: 88,
})) {
  test(
    handle + ' / wider pad, pocket, outboard feet and separate cover',
    () => {
      for (const sensor of [false, true]) {
        const angle = handle === 'z' ? 90 : 0
        const config = {
          ...initial,
          handle,
          angle,
          sensor,
          externalFeet: true,
          mount: 'slot',
        }
        const meshes = Object.fromEntries(
          generate(w, config, fonts).map((p) => [p.name, inspect(stl(p))]),
        )
        const axis = angle ? 1 : 0
        assert.deepEqual(meshes.pad.bounds[axis], [-length / 2, length / 2])
        assert.equal(meshes.pad.bounds[2][0], config.gap)
        const cover = meshes['sensor-cover']
        assert.equal(Boolean(cover), sensor)
        if (sensor) {
          assert.deepEqual(cover.bounds[axis], [-35, 35])
          assert.ok(
            Math.abs(
              cover.bounds[1 - axis][1] - cover.bounds[1 - axis][0] - 2.8,
            ) < 0.001,
          )
          assert.deepEqual(cover.bounds[2], [84.5, 105.5])
          const back = meshes.body.points.filter(
            (p) =>
              Math.abs(p[1 - axis] - (angle ? -9.5 : 9.5)) < 0.001 &&
              Math.abs(p[axis]) < 26 &&
              p[2] >= 86 &&
              p[2] <= 104,
          )
          for (const x of [-25, 25])
            assert.ok(back.some((p) => Math.abs(p[axis] - x) < 0.001))
        }
        for (const x of [-90, 90]) {
          const seat = meshes.body.points.filter(
            ([u, v, z]) =>
              z === 6 && Math.abs(u - x) <= 12.51 && Math.abs(v) <= 7.51,
          )
          assert.ok(seat.length >= 40)
        }
      }
    },
  )
}
for (const zProfile of ['smooth', 'angular']) {
  test('Z ' + zProfile + ' / sections, registration and optional parts', () => {
    for (const externalFeet of [false, true])
      for (const sensor of [false, true]) {
        const config = {
          ...initial,
          handle: 'z',
          angle: 90,
          zProfile,
          externalFeet,
          sensor,
          mount: externalFeet ? 'slot' : 'round',
        }
        const parts = generate(w, config, fonts)
        const meshes = Object.fromEntries(
          parts.map((p) => [p.name, inspect(stl(p))]),
        )
        const radius = zProfile === 'angular' ? 81 : sensor ? 89 : 82
        assert.deepEqual(meshes.body.bounds[1], [-radius, radius])
        assert.deepEqual(meshes.pad.bounds[1], [-44, 44])
        assert.equal(meshes.pad.bounds[2][0], 73)
        assert.equal(Boolean(meshes['sensor-cover']), sensor)
        const travel = externalFeet ? 5 : 0
        for (const x of [-90, 90]) {
          const rim = meshes.body.points.filter(
            ([u, v, z]) =>
              z === 0 && Math.abs(u - x) < travel + 4 && Math.abs(v) < 4,
          )
          assert.ok(rim.length >= 40)
          for (const [u, v] of rim)
            assert.ok(
              Math.abs(
                Math.hypot(Math.max(0, Math.abs(u - x) - travel), v) - 3.3,
              ) < 0.001,
            )
        }
      }
  })
}
// Sample the outer rail at fixed heights. A volume difference alone
// cannot tell a changed silhouette from an invisible internal recess.
function silhouette({ vertices: v, triangles: t }, axis, top) {
  const samples = Array.from(
    { length: 24 },
    (_, i) => 11 + ((top - 11) * (i + 0.5)) / 24,
  )
  const outline = samples.map(() => -Infinity)
  for (let i = 0; i < t.length; i++) {
    const a = t[i] * 3,
      b = t[i % 3 === 2 ? i - 2 : i + 1] * 3
    const z = v[a + 2],
      dz = v[b + 2] - z
    if (!dz) continue
    for (let j = 0; j < samples.length; j++) {
      const u = (samples[j] - z) / dz
      if (u >= 0 && u <= 1)
        outline[j] = Math.max(
          outline[j],
          v[a + axis] + u * (v[b + axis] - v[a + axis]),
        )
    }
  }
  assert.ok(outline.every(Number.isFinite))
  return outline
}
for (const handle of ['classic', 'sport', 'ergo', 'z', 'simple']) {
  test(
    handle + ' / distinct styles keep mount centres and grip clearance',
    () => {
      const volumes = new Set(),
        profiles = new Map()
      const simple = handle === 'simple'
      for (const style of ['base', 'stealth', 'wave', 'cnc', 'hybrid']) {
        const c = {
          ...initial,
          ...(simple ? simpleDefaults : {}),
          hybrid: true,
          handle,
          style,
          angle: handle === 'z' ? 90 : 0,
        }
        if (simple) c.length = simpleLength(c)
        const built = generate(w, c, fonts)
        const parts = built.map((p) => inspect(stl(p)))
        assert.equal(parts[0].bounds[2][0], c.gap)
        const body = parts.at(-1)
        assert.deepEqual(body.bounds[0], simple ? [-100, 100] : [-104, 104])
        const curve = silhouette(
          built.at(-1),
          c.angle ? 1 : 0,
          c.gap + c.diameter + (simple ? 4 : 0),
        )
        for (const [name, other] of profiles) {
          const delta = Math.max(...curve.map((x, i) => Math.abs(x - other[i])))
          assert.ok(
            delta > 1,
            handle + ' ' + style + ' vs ' + name + ' ' + delta,
          )
        }
        profiles.set(style, curve)
        volumes.add(Math.round(body.volume))
        for (const x of [-90, 90]) {
          const rim = body.points.filter(
            ([u, v, z]) => z === 0 && Math.hypot(u - x, v) < 4,
          )
          assert.ok(rim.length >= 40)
          assert.ok(
            rim.every(([u, v]) => Math.abs(Math.hypot(u - x, v) - 3.3) < 0.001),
          )
        }
        if (handle === 'sport' || handle === 'classic')
          assert.deepEqual(body.bounds[1], [-11, 11])
      }
      assert.equal(volumes.size, 5)
    },
  )
}
test('Simple / dimensions and counterbores of the reference body', () => {
  const config = parseConfig(readFileSync('examples/simple.json', 'utf8'))
  const parts = generate(w, config, fonts)
  assert.equal(parts.length, 1)
  const { bounds, points } = inspect(stl(parts[0]))
  assert.deepEqual(bounds, [
    [-100, 100],
    [-12.5, 12.5],
    [0, 40],
  ])
  for (const x of [-90, 90]) {
    for (const [height, r] of [
      [0, 3],
      [5, 6.5],
    ]) {
      const rim = points.filter(
        ([u, v, z]) =>
          z === height && Math.abs(Math.hypot(u - x, v) - r) < 0.001,
      )
      assert.ok(rim.length >= 40)
    }
  }
  for (let i = -3; i <= 3; i++)
    assert.ok(
      points.some(([x, , z]) => Math.abs(x - (i * 55) / 3) < 0.001 && z === 26),
    )
})
test('Simple / styles, changing board spacing, slots, WOO and TPU', () => {
  for (const style of ['base', 'stealth', 'cnc', 'wave', 'hybrid'])
    for (const sensor of [false, true]) {
      const c = {
        ...initial,
        ...simpleDefaults,
        handle: 'simple',
        style,
        sensor,
        hybrid: true,
        slots: true,
        mount: 'slot',
        spacing: sensor ? 160 : 220,
      }
      c.length = simpleLength(c)
      const parts = generate(w, parseConfig(JSON.stringify(c)), fonts)
      const meshes = Object.fromEntries(
        parts.map((p) => [p.name, inspect(stl(p))]),
      )
      assert.equal(meshes.pad.bounds[2][0], 26)
      assert.equal(Boolean(meshes['sensor-cover']), sensor)
      assert.deepEqual(meshes.body.bounds[0], [
        -c.spacing / 2 - 15,
        c.spacing / 2 + 15,
      ])
    }
})

test('Stealth screw recess has no secondary peaks on either side of each foot', () => {
  for (const mount of ['round', 'slot'])
    for (const handle of ['classic', 'sport']) {
      for (const dims of [
        {},
        { spacing: 220, gap: 110, length: 92 },
        { spacing: 160, gap: 50, length: 92, diameter: 26 },
      ]) {
        const c = { ...initial, ...dims, handle, style: 'stealth', mount }
        const body = inspect(
          stl(generate(w, c, fonts).find((p) => p.name === 'body')),
        )
        const end = c.spacing / 2 + (mount === 'slot' ? 5 : 0)
        for (const side of [-1, 1])
          for (const sign of [-1, 1]) {
            // Follow the outer quadrant of the Ø15 counterbore from its low
            // point to the side. The floor at z=11 is not part of this lip.
            const rim = body.points
              .filter(
                ([x, y, z]) =>
                  z > 11.01 &&
                  x * side >= end - 1e-4 &&
                  y * sign >= -1e-4 &&
                  Math.abs(Math.hypot(x * side - end, y) - 7.5) < 1e-4,
              )
              .sort((a, b) => sign * (a[1] - b[1]))
            assert.ok(rim.length >= 5)
            for (let i = 1; i < rim.length; i++)
              assert.ok(
                rim[i][2] >= rim[i - 1][2] - 0.001,
                handle + ' ' + mount + ' lip reverses at ' + rim[i],
              )
          }
      }
    }
})

test('exposed round counterbores have a bevel above an unchanged screw seat', () => {
  const c = {
    ...initial,
    handle: 'classic',
    externalFeet: true,
    mount: 'round',
    spacing: 180,
  }
  const { points } = inspect(stl(generate(w, c, fonts).at(-1)))
  for (const side of [-1, 1]) {
    const rim = points.filter(([x, y]) => Math.abs(y) < 0.0001 && side * x > 97)
    const has = (radius, height) =>
      rim.some(
        ([x, , z]) =>
          Math.abs(side * x - 90 - radius) < 0.001 &&
          Math.abs(z - height) < 0.001,
      )
    assert.ok(has(7.5, 6), 'seat')
    assert.ok(has(7.5, 10.6), 'start of chamfer')
    assert.ok(
      rim.some(
        ([x, , z]) =>
          side * x > 97.8 && side * x < 97.91 && Math.abs(z - 11) < 0.001,
      ),
      'flared opening',
    )
  }
})

for (const [handle, style] of [
  ['classic', 'cnc'],
  ['z', 'cnc'],
  ['z', 'wave'],
])
  test(
    handle +
      ' / ' +
      style +
      (style === 'cnc'
        ? ' / angled cells retain a web on both finished struts'
        : ' / pockets keep parallel rims on both finished struts'),
    () => {
      const c = {
        ...initial,
        handle,
        style,
        angle: handle === 'z' ? 90 : 0,
        slots: false,
        fingers: false,
        hybrid: false,
        sensor: false,
        mount: 'round',
        externalFeet: false,
      }
      const profile = arch(c, 0, c.gap + c.diameter - 3)
      const body = generate(w, c, fonts).at(-1)
      const blank = new w.Manifold(new w.Mesh(profile.mesh))
      const finished = new w.Manifold(
        new w.Mesh({
          numProp: 3,
          vertProperties: body.vertices,
          triVerts: body.triangles,
        }),
      )
      const plus = (a, b, t) => a.map((x, i) => x + t * b[i])
      const unit = (a) => a.map((x) => x / Math.hypot(...a))
      const cross = ([x, y, z], [a, b, c]) => [
        y * c - z * b,
        z * a - x * c,
        x * b - y * a,
      ]
      try {
        for (const side of [-1, 1])
          for (const face of [-1, 1]) {
            const rail = profile.legs
              .filter((s) => s[7] > 0 && s[7] < 1)
              .sort((a, b) => a[7] - b[7])
            const at = (t) =>
              rail.reduce((a, b) =>
                Math.abs(a[7] - t) < Math.abs(b[7] - t) ? a : b,
              )
            const center = ([x, z, u, v, w, y]) => [
              (x + u) / 2,
              y + face * w,
              (z + v) / 2,
            ]
            const t = style === 'wave' ? 0.32 : 0.25
            const a = center(at(t)),
              b = center(at(1 - t))
            const [x, z, r, h] = at(0.5)
            const u = unit(plus(b, a, -1)),
              n = unit(cross(u, [x - r, 0, z - h])),
              v = cross(n, u)
            const length = Math.hypot(...plus(b, a, -1))
            const pitch = c.angle ? 8.59 : 9.45
            const samples =
              style === 'cnc'
                ? cells(length, pitch)
                : [0.2, 0.5, 0.8].map((t) => [length * t, 0])
            for (const [station, row] of samples) {
              const axis = plus(a, u, station)
              function depth(offset, atAxis = axis) {
                const point = (d) => {
                  const [x, y, z] = plus(plus(atAxis, v, offset), n, face * d)
                  return [x * side, c.angle ? y * side : y, z]
                }
                const spin = ([x, y, z]) => (c.angle ? [-y, x, z] : [x, y, z])
                const from = point(8),
                  to = point(-8)
                return (
                  16 *
                  (finished.rayCast(spin(from), spin(to))[0].distance -
                    blank.rayCast(from, to)[0].distance)
                )
              }
              if (style === 'cnc') {
                const offset = row * (c.angle ? 0.88 : 1)
                assert.ok(depth(offset) > 1.3, 'blind cell')
                if (station + pitch <= length + 0.1) {
                  const gap = plus(axis, u, pitch / 2)
                  assert.ok(
                    Math.abs(depth(offset, gap)) < 0.01,
                    'intact land between cells',
                  )
                }
                continue
              }
              assert.ok(depth(0) > 1.3, 'floor')
              const radius = 3.2
              for (const sign of [-1, 1]) {
                assert.ok(depth(sign * (radius - 0.3)) > 0.3, 'inside rim')
                assert.ok(
                  Math.abs(depth(sign * (radius + 0.7))) < 0.01,
                  'outside rim',
                )
              }
            }
          }
      } finally {
        finished.delete()
        blank.delete()
      }
    },
  )

test('Sport / a short grip on wide external mounts leaves both windows open', () => {
  const c = {
    ...initial,
    handle: 'sport',
    style: 'wave',
    externalFeet: true,
    spacing: 220,
    gap: 110,
    length: 92,
    diameter: 34,
    bore: 4,
    slots: true,
  }
  for (const mount of ['round', 'slot']) {
    const parts = generate(w, { ...c, mount }, fonts)
    const body = inspect(stl(parts.at(-1)))
    // Four Wave openings and two upright windows plus two bolt passages.
    // The slot reduces the shoulder margin on this particular short grip.
    assert.equal(body.genus, mount === 'round' ? 10 : 8)
    assert.equal(inspect(stl(parts[0])).bounds[2][0], c.gap)
  }
})

test('slot patterns leave independent passages through the exported body', () => {
  const styles = ['base', 'stealth', 'cnc', 'wave', 'hybrid']
  const counts = {
    classic: [6, 4, 10, 6, 10],
    sport: [7, 10, 22, 8, 14],
    ergo: [5, 6, 10, 6, 10],
    z: [3, 4, 6, 6, 6],
    simple: [4, 4, 8, 6, 6],
  }
  for (const [handle, expected] of Object.entries(counts))
    for (const [i, style] of styles.entries()) {
      const c = {
        ...initial,
        ...(handle === 'simple' ? simpleDefaults : {}),
        handle,
        style,
        angle: handle === 'z' ? 90 : 0,
        slots: true,
        hybrid: false,
        labels: { ...initial.labels, top: { text: '', mode: 'engrave' } },
      }
      const mesh = inspect(stl(generate(w, c, fonts).at(-1)))
      const name = handle + ' ' + style
      if (handle === 'simple') assert.deepEqual(mesh.bounds[1], [-12.5, 12.5])
      assert.equal(mesh.genus, 2 + expected[i], name)
      const rise =
        (style === 'wave' ? 6 : style === 'hybrid' ? 3.5 : 0) *
        (handle === 'simple' ? 0.55 : 1)
      assert.ok(
        Math.abs(
          mesh.bounds[2][1] - ((handle === 'simple' ? 40 : 103) + rise),
        ) < 0.001,
        name,
      )
    }
})
test('unperforated Sport and its curved lettering retain a continuous grip', () => {
  for (const style of ['wave', 'hybrid'])
    for (const mode of ['engrave', 'raised', 'inlay']) {
      const c = {
        ...initial,
        style,
        handle: 'sport',
        hybrid: false,
        slots: false,
        labels: { ...initial.labels, top: { text: 'BIG AIR', mode } },
      }
      const parts = generate(w, c, fonts)
      assert.equal(inspect(stl(parts.at(-1))).genus, 2)
      assert.equal(parts.length > 1, mode === 'inlay')
    }
})

test('integrated seats have no sub-millimetre wall samples after machining', () => {
  for (const handle of ['classic', 'sport', 'ergo'])
    for (const style of ['base', 'stealth', 'cnc', 'wave', 'hybrid'])
      for (const mount of ['round', 'slot']) {
        const c = {
          ...initial,
          handle,
          style,
          mount,
          hybrid: false,
          labels: { top: { text: '', mode: 'engrave' } },
        }
        const part = generate(w, c, fonts).at(-1)
        const { minimum } = sampleWalls(w, part)
        assert.ok(
          minimum && minimum.mm >= 1,
          [handle, style, mount, JSON.stringify(minimum)].join(' '),
        )
      }
})

test('Z / both base profiles leave symmetric space at 70 mm', () => {
  for (const zProfile of ['smooth', 'angular']) {
    const config = { ...initial, handle: 'z', angle: 90, zProfile }
    const body = generate(w, config, fonts).at(-1)
    const { vertices: v, triangles: t } = body
    // Intersect each edge with the horizontal plane. The cross-grip runs along Y.
    let low = -Infinity,
      high = Infinity
    for (let i = 0; i < t.length; i++) {
      const a = t[i] * 3,
        b = t[i % 3 === 2 ? i - 2 : i + 1] * 3
      const u = (70 - v[a + 2]) / (v[b + 2] - v[a + 2])
      if (!(u >= 0 && u <= 1)) continue
      const y = v[a + 1] + u * (v[b + 1] - v[a + 1])
      if (y > 0) high = Math.min(high, y)
      else low = Math.max(low, y)
    }
    assert.ok(Math.abs(high + low) < 0.001)
    assert.ok(high - low >= (zProfile === 'angular' ? 123 : 118))
    const [frame] = generate(
      w,
      {
        ...config,
        hybrid: false,
        labels: { top: { text: '', mode: 'engrave' } },
      },
      [],
    )
    assert.equal(
      inspect(stl(frame)).genus,
      2 + (zProfile === 'angular' ? 4 : 3),
    )
  }
})

test('low CNC transverse grip keeps material under the honeycomb', () => {
  for (const gap of [50, 65, 70]) {
    const c = {
      ...initial,
      style: 'cnc',
      handle: 'z',
      angle: 90,
      gap,
      externalFeet: true,
      spacing: 220,
      length: 120,
      diameter: 34,
      bore: 4,
    }
    const part = generate(w, c, fonts).at(-1)
    assert.ok(sampleWalls(w, part).minimum.mm >= 1)
  }
})

test('Lettering fonts produce distinct Cyrillic and Latin solids', () => {
  const sizes = new Set()
  for (const [font, face] of [
    ['roboto', fonts],
    ['russo', loadFonts('russo-one', 400)],
    ['oswald', loadFonts('oswald', 700)],
    ['slab', loadFonts('roboto-slab', 700)],
  ]) {
    generate(w, { ...initial, font }, face)
    for (const mode of ['inlay', 'engrave', 'raised']) {
      if (font === 'russo')
        generate(
          w,
          {
            ...initial,
            handle: 'z',
            angle: 90,
            gap: 75,
            font,
            labels: { top: { text: 'Кайт', mode } },
          },
          face,
        )
      const parts = generate(
        w,
        { ...initial, font, labels: { top: { text: 'Кайт A7', mode } } },
        face,
      )
      const body = inspect(stl(parts.at(-1)))
      assert.equal(body.bounds[2][0], 0)
      if (mode === 'engrave') sizes.add(parts.at(-1).triangles.length)
    }
  }
  assert.equal(sizes.size, 4)
})

test('Lettering dimensions survive JSON, STL and 3MF including inlay clearance', () => {
  const top = initial.gap + initial.diameter
  for (const [font, face] of [
    ['roboto', fonts],
    ['russo', loadFonts('russo-one', 400)],
    ['oswald', loadFonts('oswald', 700)],
    ['slab', loadFonts('roboto-slab', 700)],
  ]) {
    for (const mode of ['engrave', 'raised', 'inlay']) {
      const c = {
        ...initial,
        font,
        letterHeight: 8.5,
        engraveDepth: 2.1,
        inlayDepth: 2.4,
        reliefHeight: 1.7,
        hybrid: false,
        slots: false,
        labels: { top: { text: 'КA', mode } },
      }
      const restored = parseConfig(JSON.stringify(c))
      assert.deepEqual(restored, c)
      const parts = generate(w, restored, face)
      const xml = strFromU8(
        unzipSync(exportFiles(parts, c.colors, '3mf'))['3D/3dmodel.model'],
      )
      const objects = [...xml.matchAll(/<mesh><vertices>(.*?)<\/vertices>/gs)]
      assert.equal(objects.length, parts.length)
      const files = unzipSync(exportFiles(parts, c.colors, 'stl'))
      const clouds = parts.map((p, i) => {
        const vertices = Array.from(
          objects[i][1].matchAll(
            /<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g,
          ),
          (m) => m.slice(1).map(Number),
        )
        assert.deepEqual(vertices.flat(), Array.from(p.vertices))
        return inspect(files[p.name + '.stl']).points
      })
      const level =
        mode === 'raised'
          ? top + c.reliefHeight
          : top - (mode === 'inlay' ? c.inlayDepth : c.engraveDepth)
      const rim = clouds
        .at(-1)
        .filter(
          ([x, y, z]) =>
            Math.abs(x) < 35 && Math.abs(y) < 6 && Math.abs(z - level) < 0.001,
        )
      const height = (points) => {
        const ys = points.map((p) => p[1])
        return Math.max(...ys) - Math.min(...ys)
      }
      assert.ok(
        Math.abs(height(rim) - 8.5 - (mode === 'inlay' ? 0.3 : 0)) < 0.01,
        font + ' ' + mode + ' ' + height(rim),
      )
      if (mode === 'inlay') {
        const ink = clouds.slice(0, -1).flat()
        assert.ok(Math.abs(height(ink) - 8.5) < 0.001)
        assert.ok(
          Math.abs(Math.min(...ink.map((p) => p[2])) - level - 0.15) < 0.001,
        )
      }
    }
  }
})
test('Lettering refuses overflow and through cuts, including on curved grips', () => {
  const c = {
    ...initial,
    letterHeight: 11,
    labels: { top: { text: 'WWWWWWWWWWWW', mode: 'engrave' } },
  }
  assert.throws(() => generate(w, c, fonts), /letterWidth/)
  for (const mode of ['inlay', 'engrave']) {
    const deep = {
      ...initial,
      ...simpleDefaults,
      handle: 'simple',
      length: 110,
      slots: true,
      engraveDepth: 5,
      inlayDepth: 5,
      labels: { top: { text: 'KITE', mode } },
    }
    assert.throws(() => generate(w, deep, fonts), /letterCut/)
    generate(w, { ...deep, slots: false }, fonts)
    for (const style of ['wave', 'hybrid']) {
      generate(
        w,
        {
          ...initial,
          style,
          letterHeight: 7,
          engraveDepth: 1.2,
          inlayDepth: 1.2,
          labels: deep.labels,
        },
        fonts,
      )
    }
  }
})
