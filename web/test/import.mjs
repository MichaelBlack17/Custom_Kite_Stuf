// Validate saved 3MF files using an independent reader and a real browser DOM.
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { build } from 'vite'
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
  for (const name of ['classic', 'z']) {
    const file = await readFile('test-output/' + name + '.3mf')
    const report = await page.evaluate(
      (base64) =>
        window.reader.check(
          Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer,
        ),
      file.toString('base64'),
    )
    console.log(name, report)
    assert.equal(report.meshes, 5)
    assert.deepEqual(report.palette, ['182638', 'ff6716', 'fff5da'])
    assert.ok(Math.abs(report.size[0] - 208) < 0.1)
    assert.ok(Math.abs(report.size[1] - (name === 'classic' ? 34 : 140)) < 0.1)
  }
} finally {
  await browser.close()
}
