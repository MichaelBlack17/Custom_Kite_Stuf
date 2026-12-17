import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import init from 'manifold-3d'
import ot from 'opentype.js'
import { initial } from '../src/config.ts'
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
for (const angle of [0, 90])
  for (const fingers of [false, true])
    for (const slots of [false, true]) {
      test([angle, fingers, slots].join(' '), () => {
        const parts = generate(w, { ...initial, angle, fingers, slots }, fonts)
        const ms = parts.map((p) => inspect(stl(p)))
        assert.equal(ms.length, 5)
        assert.equal(ms[0].bounds[2][0], 73)
        const body = ms.at(-1)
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
test('solid and raised / engraved text', () => {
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
  inspect(stl(parts[0]))
})
test('bolt clearance, mixed alphabets and side insert', () => {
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
      angle,
      spacing: 220,
      gap: 110,
      diameter: 34,
      length: 120,
      labels: {
        ...initial.labels,
        left: { text: 'М7', mode: 'inlay' },
        right: { text: 'A', mode: 'engrave' },
      },
    }
    const parts = generate(w, config, fonts)
    assert.equal(parts.filter((p) => p.name.startsWith('left-')).length, 2)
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
