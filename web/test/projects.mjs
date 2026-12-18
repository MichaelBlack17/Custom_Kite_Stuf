import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { inspect } from '../../prototype/stl.mjs'
const url = process.argv[2] || 'http://localhost:4173/'
const b = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader'],
})
await mkdir('test-output', { recursive: true })
import { initial } from '../src/config.ts'
import { shareURL } from '../src/projects.ts'

try {
  let link
  const state = async (page) =>
    page.evaluate(() => JSON.parse(localStorage.getItem('cks:last-project')))
  for (const [width, height] of [
    [1366, 850],
    [360, 800],
    [800, 360],
  ]) {
    const page = await b.newPage({
      viewport: { width, height },
      hasTouch: width !== 1366,
    })
    page.setDefaultTimeout(7500)
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    const l = (selector) => page.locator(selector)
    const click = async (text) =>
      page.getByText(text, { exact: true }).first().click()
    const ready = async () => page.waitForSelector('.cta:enabled')
    const close = () => l('dialog h2+button').click()
    const save = async (selector, file) => {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        l(selector).click(),
      ])
      await download.saveAs('test-output/' + file)
      return readFile('test-output/' + file)
    }
    await page.goto(link || url)
    await ready()

    const files = () => l('footer button').first().click()
    if (!link) {
      await l('.cta').click()
      const baseline = unzipSync(
        await save('dialog button.action:nth-of-type(1)', 'baseline.zip'),
      )
      await close()
      await files()
      const project = await save('dialog button.action', 'baseline.json')
      assert.deepEqual(JSON.parse(project), initial)
      await l('input[accept=".json"]').setInputFiles({
        name: 'classic.json',
        mimeType: 'application/json',
        buffer: project,
      })
      await ready()
      await l('.cta').click()
      const original = unzipSync(
        await save('dialog button.action:nth-of-type(1)', 'restored.zip'),
      )
      assert.deepEqual(original['body.stl'], baseline['body.stl'])
      await close()
      await l('aside .board').click()
      await l('[data-board=eleveight-process-v10]').click()
      await l('.confirmSpacing').click()
      await l('input[aria-label="Диаметр отверстий"]').fill('6.6')
      await ready()
      await l('.lettering summary').click()
      await l('input[type=text]').fill('Море')
      await ready()
      await files()
      await l('button.share').click()
      link = await l('.project-link').inputValue()
      await close()
      await l('#letterHeight').fill('12')
      await l('.cta:disabled').waitFor()
      await page.reload()
      await ready()
    }
    const expected = await state(page)
    assert.equal(expected.board, 'eleveight-process-v10')
    assert.equal(expected.labels.top.text, 'Море')
    assert.equal(expected.letterHeight, null)
    await files()
    assert.deepEqual(
      JSON.parse(
        await save('dialog button.action', 'shared-' + width + '.json'),
      ),
      expected,
    )
    await close()
    await l('.cta').click()
    const stl = unzipSync(
      await save(
        'dialog button.action:nth-of-type(1)',
        'shared-' + width + '.zip',
      ),
    )
    assert.ok(inspect(stl['body.stl']).volume > 0)
    assert.ok(
      unzipSync(
        await save(
          'dialog button.action:last-of-type',
          'shared-' + width + '.3mf',
        ),
      )['3D/3dmodel.model'],
    )
    await close()
    await page.goto(link.slice(0, -2))
    await l('.project-warning').waitFor()
    assert.deepEqual(await state(page), expected)
    await page.goto(
      shareURL(url, {
        ...initial,
        letterHeight: 11,
        labels: { top: { text: 'WWWWWWWWWWWW', mode: 'engrave' } },
      }),
    )
    await l('.project-warning').waitFor()
    await ready()
    assert.deepEqual(await state(page), expected)
    assert.deepEqual(errors, [])
    console.log(width, height, 'passed')
    await page.close()
  }
  const blocked = await b.newPage()
  await blocked.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw Error('disabled')
      },
    }),
  )
  await blocked.goto(link)
  await blocked.waitForSelector('.project-warning')
  await blocked.waitForSelector('.cta:enabled')
  console.log('storage blocked passed')
} finally {
  await b.close()
}
