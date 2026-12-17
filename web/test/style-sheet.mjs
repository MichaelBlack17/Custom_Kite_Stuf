// Run from web. Generate comparison and optional product thumbnails from actual meshes.
import init from 'manifold-3d'
import {
  initial,
  simpleDefaults,
  simpleLength,
  handles,
} from '../src/config.ts'
import { generate } from '../src/model.ts'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
const w = await init()
w.setup()
const publish = process.argv.includes('--update')
await mkdir('test-output', { recursive: true })
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'test/style-view.mjs', name: 'viewer', formats: ['iife'] },
  },
})
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 1512, height: 976 },
    deviceScaleFactor: publish ? 1.5 : 1,
  })
  const labels = ['Base', 'Stealth', 'CNC', 'Wave', 'Hybrid']
  await page.setContent(
    `<style>body{margin:0;padding:16px;background:#0d1b29;display:grid;grid-template-columns:100px repeat(5,1fr);grid-template-rows:50px repeat(5,175px);gap:3px;color:#eff8ff;text-align:center;font:600 19px Segoe UI}b{align-self:center}b:first-child{color:#5ce2d2}img{background:#192d3d;width:100%;height:100%;object-fit:contain}</style><b>CKS</b>` +
      labels.map((s) => '<b>' + s + '</b>').join(''),
  )
  await page.addScriptTag({ content: bundle[0].output[0].code })
  for (const [handle, title] of Object.entries(handles)) {
    await page.evaluate((t) => {
      const el = document.createElement('b')
      el.textContent = t
      document.body.append(el)
    }, title)
    for (const label of labels) {
      const style = label.toLowerCase()
      const c = {
        ...initial,
        ...(handle === 'simple' ? simpleDefaults : {}),
        style,
        handle,
        angle: handle === 'z' ? 90 : 0,
        slots: true,
        hybrid: false,
        labels: { ...initial.labels, top: { text: '', mode: 'engrave' } },
      }
      if (handle === 'simple') c.length = simpleLength(c)
      const [p] = generate(w, c, [])
      const data = await page.evaluate(
        async (m) => {
          const img = new Image()
          img.src = viewer.draw(m)
          await img.decode()
          document.body.append(img)
          // Keep the full-size comparison, serve 3x thumbnails for 56×35 CSS px.
          const thumb = document.createElement('canvas')
          thumb.width = 168
          thumb.height = 105
          thumb.getContext('2d').drawImage(img, 0, 0, 168, 105)
          return thumb.toDataURL().split(',')[1]
        },
        {
          transverse: c.angle === 90,
          vertices: Array.from(p.vertices),
          triangles: Array.from(p.triangles),
        },
      )
      if (publish && style !== 'base')
        await writeFile(
          'public/styles/' + handle + '-' + style + '.png',
          Buffer.from(data, 'base64'),
        )
    }
  }
  await page.screenshot({
    path: publish
      ? '../docs/concepts/handle-styles.png'
      : 'test-output/styles-preview.png',
  })
} finally {
  await browser.close()
}
