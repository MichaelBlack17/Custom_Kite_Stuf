// Run from web with node test/longitudinal.mjs [classic|sport|ergo|simple|z]. Compare reloaded STL and 3MF in mm.
import assert from 'node:assert/strict'
import init from 'manifold-3d'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { initial, simpleDefaults, simpleLength } from '../src/config.ts'
import { generate } from '../src/model.ts'
import { sampleWalls } from '../src/walls.ts'
import { exportFiles } from '../src/files.ts'
import { inspect, stl } from '../../prototype/stl.mjs'

const handle = process.argv[2] ?? 'classic'
assert.ok(['classic', 'sport', 'ergo', 'simple', 'z'].includes(handle))
const w = await init()
w.setup()
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'test/reader.mjs', name: 'reader', formats: ['iife'] },
  },
})
const browser = await chromium.launch({ channel: 'msedge' })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: bundle[0].output[0].code })
  for (const variant of [
    'base',
    'stealth',
    'cnc',
    'wave',
    'hybrid',
    ...(handle === 'z' ? ['angular'] : []),
  ])
    for (const mount of ['round', 'slot'])
      for (const dims of [
        {},
        { spacing: 160, length: 92, diameter: 26, gap: 50, bore: 9 },
        { spacing: 220, length: 120, diameter: 34, gap: 110, bore: 4 },
      ]) {
        const simple = handle === 'simple'
        const style = variant === 'angular' ? 'base' : variant
        const c = {
          ...initial,
          handle,
          ...dims,
          angle: handle === 'z' ? 90 : 0,
          zProfile: variant === 'angular' ? 'angular' : 'smooth',
          ...(simple
            ? {
                ...simpleDefaults,
                slots: true,
                ...(dims.spacing === 160
                  ? { gap: 20, diameter: 10 }
                  : dims.spacing === 220
                    ? { gap: 75, diameter: 18 }
                    : {}),
              }
            : {}),
          style,
          mount,
          hybrid: false,
          labels: { top: { text: '', mode: 'engrave' } },
        }
        if (simple) c.length = simpleLength(c)
        const [part] = generate(w, c, [])
        const mesh = inspect(stl(part))
        const { minimum } = sampleWalls(w, part)
        const file = exportFiles([part], c.colors, '3mf')
        const report = await page.evaluate(
          (base64) =>
            reader.check(
              Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer,
            ),
          Buffer.from(file).toString('base64'),
        )
        const size = mesh.bounds.map(([a, b]) => b - a)
        assert.deepEqual(report.size, size)
        const rise =
          (style === 'wave' ? 6 : style === 'hybrid' ? 3.5 : 0) *
          (simple ? 0.55 : 1)
        assert.equal(
          size[0],
          c.spacing + (simple ? 20 : 28) + (mount === 'slot' ? 10 : 0),
        )
        if (!c.angle)
          assert.ok(
            Math.abs(size[1] - (simple ? 25 : handle === 'ergo' ? 36 : 22)) <
              0.001,
          )
        assert.ok(
          Math.abs(size[2] - c.gap - c.diameter - (simple ? 4 : 0) - rise) <
            0.001,
        )
        console.log(
          handle,
          variant,
          mount,
          c.spacing,
          mesh.genus - 2,
          minimum?.mm.toFixed(3),
          size[1].toFixed(3),
          minimum?.point.map((x) => x.toFixed(2)).join(','),
        )
        assert.ok(
          mesh.points.some(
            ([x, y, z]) =>
              Math.abs(c.angle ? y : x) < 0.001 && Math.abs(z - c.gap) < 0.001,
          ),
        )
        assert.ok(minimum && minimum.mm >= 1, style + ' ' + mount)
        if (
          ['classic', 'sport'].includes(handle) &&
          style === 'wave' &&
          mount === 'slot'
        )
          assert.ok(minimum.mm >= 1.99)
      }
} finally {
  await browser.close()
}
