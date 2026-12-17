// Run from web with node test/classic.mjs. Compare reloaded STL and 3MF in mm.
import assert from 'node:assert/strict'
import init from 'manifold-3d'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { initial } from '../src/config.ts'
import { generate } from '../src/model.ts'
import { sampleWalls } from '../src/walls.ts'
import { exportFiles } from '../src/files.ts'
import { inspect, stl } from '../../prototype/stl.mjs'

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
  for (const style of ['base', 'stealth', 'cnc', 'wave', 'hybrid'])
    for (const mount of ['round', 'slot'])
      for (const dims of [
        {},
        { spacing: 160, length: 92, diameter: 26, gap: 50, bore: 9 },
        { spacing: 220, length: 120, diameter: 34, gap: 110, bore: 4 },
      ]) {
        const c = {
          ...initial,
          ...dims,
          style,
          mount,
          hybrid: false,
          labels: { top: { text: '', mode: 'engrave' } },
        }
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
        assert.deepEqual(size, [
          c.spacing + (mount === 'slot' ? 38 : 28),
          22,
          c.gap +
            c.diameter +
            (style === 'wave' ? 6 : style === 'hybrid' ? 3.5 : 0),
        ])
        assert.ok(
          mesh.points.some(
            ([x, , z]) => Math.abs(x) < 0.001 && Math.abs(z - c.gap) < 0.001,
          ),
        )
        assert.ok(minimum && minimum.mm >= 1, style + ' ' + mount)
        if (style === 'wave' && mount === 'slot') assert.ok(minimum.mm >= 1.99)
        console.log(
          style,
          mount,
          c.spacing,
          mesh.genus - 2,
          minimum?.mm.toFixed(3),
          minimum?.point.map((x) => x.toFixed(2)).join(','),
        )
      }
} finally {
  await browser.close()
}
