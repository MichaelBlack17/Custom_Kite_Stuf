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
  const handles = ['classic', 'sport', 'ergo', 'z']
  for (const name of [
    'classic',
    'simple',
    'pocket',
    'angular-slot',
    'z',
    'russo',
    ...handles.flatMap((h) => [h + '-round', h + '-slot']),
    ...handles.flatMap((h, i) =>
      ['stealth', 'wave', 'cnc', 'hybrid'].map(
        (s) => h + '-' + (i ? 'slot' : 'round') + '-' + s,
      ),
    ),
  ]) {
    const file = await readFile('test-output/' + name + '.3mf')
    const report = await page.evaluate(
      (base64) =>
        window.reader.check(
          Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer,
        ),
      file.toString('base64'),
    )
    console.log(name, report)
    if (name === 'russo') {
      assert.equal(report.meshes, 2)
      assert.deepEqual(report.size, [208, 164, 105])
      continue
    }
    if (name === 'simple') {
      assert.equal(report.meshes, 4)
      assert.deepEqual(report.size, [200, 25, 40])
      continue
    }
    assert.equal(report.meshes, name === 'pocket' ? 6 : 5)
    assert.deepEqual(report.palette, ['182638', 'ff6716', 'fff5da'])
    const [handle, mount, style] = name.split('-')
    const expected =
      name === 'pocket'
        ? [209, 29, 110]
        : [
            mount === 'slot' ? 218 : 208,
            handle === 'angular'
              ? 162
              : handle === 'z'
                ? style === 'stealth'
                  ? 165.78 // bevel trims the two outermost Z shoulders
                  : style === 'cnc'
                    ? 160
                    : style === 'hybrid'
                      ? 171.92
                      : style === 'wave'
                        ? 160.41
                        : 164
                : handle === 'ergo'
                  ? 36
                  : 22,
            (name === 'z' ? 105 : 103) +
              (style === 'wave' ? 6 : style === 'hybrid' ? 3.5 : 0),
          ]
    expected.forEach((v, i) => assert.ok(Math.abs(report.size[i] - v) < 0.1))
  }
} finally {
  await browser.close()
}
