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
try {
  for (const width of [1366, 360]) {
    const page = await b.newPage({
      viewport: { width, height: width === 360 ? 800 : 850 },
      hasTouch: width === 360,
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
    await page.goto(url)
    await ready()
    assert.ok(await l('body.surf').count())
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    if (width > 860)
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollHeight <= innerHeight,
        ),
      )
    await page.waitForTimeout(300)
    await page.screenshot({ path: 'test-output/' + width + '.png' })
    const snapshot = async (name) => {
      await page.waitForTimeout(150)
      await l('.stage').screenshot({
        path: 'test-output/' + name + '-' + width + '.png',
      })
    }
    await l('.views .dims').click()
    await snapshot('guides')
    assert.deepEqual(await l('.guides text').allTextContents(), ['180', '73'])
    await l('.views .spread').click()
    await snapshot('spread')
    assert.match(await l('.measurements').innerText(), /Разнесение/)
    await l('.views .spread').click()
    assert.equal(await l('.views .dims').getAttribute('aria-pressed'), 'true')
    assert.equal(await l('.views button').count(), 3)
    const wire = l('.views .wire')
    const solid = await l('.viewport canvas').screenshot()
    await wire.click()
    assert.ok(!(await l('.viewport canvas').screenshot()).equals(solid))
    await snapshot('wire')
    await l('.views .spread').click()
    await l('.cta').click()
    const previewFile = unzipSync(
      await save('dialog button.action:last-of-type', 'from-spread.3mf'),
    )
    await close()
    await l('.views .spread').click()
    await l('.views .dims').click()
    await wire.click()
    await l('.cta').click()
    const originalFile = unzipSync(
      await save('dialog button.action:last-of-type', 'assembly.3mf'),
    )
    assert.deepEqual(previewFile, originalFile)
    await close()
    await l('.walls summary').click()
    await l('.wall-result small').first().waitFor()
    assert.match(await l('.walls').innerText(), /XYZ/)
    await l('.walls input').fill('100')
    await l('.walls strong').first().waitFor()
    await l('.walls input').fill('0.000001')
    assert.equal(await l('.walls strong').count(), 0)
    const previous = await l('.wall-result').first().innerText()
    await l('.choice button').nth(3).click()
    await ready()
    await l('.wall-result small').first().waitFor()
    assert.notEqual(await l('.wall-result').first().innerText(), previous)
    await l('.walls summary').click()
    await l('.views .dims').click()
    await snapshot('guides-z')
    assert.deepEqual(await l('.guides text').allTextContents(), ['180', '73'])
    await l('.views .dims').click()
    await l('.choice button').first().click()
    await ready()
    const spacing = l('input[aria-label="Межосевое расстояние"]')
    const bore = l('input[aria-label="Диаметр отверстий"]')
    for (const theme of ['Engineering', 'Freeride']) {
      await click(theme)
      await l('aside .board').click()
      await l('.examples summary').click()
      const demo = l('[data-board=cks01]')
      assert.equal(await demo.locator('img').getAttribute('src'), 'wave.svg')
      assert.equal(
        await l('[data-board=cks02] img').getAttribute('src'),
        'cks.svg',
      )
      // Simulate failed model and brand images without external requests.
      await demo
        .locator('img')
        .evaluate((img) => img.dispatchEvent(new Event('error')))
      await l('[data-board=cks01] img[src="cks.svg"]').waitFor()
      await demo
        .locator('img')
        .evaluate((img) => img.dispatchEvent(new Event('error')))
      await demo.locator('img').waitFor({ state: 'detached' })
      assert.match(await demo.innerText(), /Demo 01/)
      await demo.click()
      await ready()
      await l('aside .board img[src="wave.svg"]').waitFor()
      await l('aside .board').click()
      await l('[data-board="duotone-jaime-2026"]').click()
      await l('.cta:disabled').waitFor()
      assert.equal(await l('aside .board img.brandLogo').count(), 1)
      for (const field of [spacing, bore]) {
        assert.equal(await field.inputValue(), '')
        assert.equal(await field.getAttribute('aria-invalid'), 'true')
        const id = await field.getAttribute('aria-describedby')
        assert.ok(await l('#' + id).isVisible())
      }
      for (const value of ['0', '-1']) {
        await spacing.fill(value)
        await bore.fill(value)
        assert.ok(await l('.cta').isDisabled())
        assert.equal(await l('.mountHint').count(), 2)
      }
      await spacing.fill('185')
      assert.equal(await l('.mountHint').count(), 1)
      await bore.fill('6.5')
      await ready()
      assert.equal(await l('.mountHint').count(), 0)
      assert.match(await l('aside .board').innerText(), /185/)
    }
    await l('aside .board').click()
    assert.equal(await l('.makers button').count(), 12)
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.makers img')].every(
        (img) => img.naturalWidth > 0,
      ),
    )
    await l('dialog').screenshot({
      path: 'test-output/catalog-' + width + '.png',
    })
    await l('.makers button').filter({ hasText: 'Duotone' }).click()
    await l('.catalog input').fill('Jaime')
    assert.equal(await l('.results .board').count(), 2)
    await l('[data-board="duotone-jaime-2026"]').click()
    await l('.cta:disabled').waitFor()
    assert.equal(await spacing.inputValue(), '')
    await l('.confirmSpacing').click()
    assert.equal(await spacing.inputValue(), '180')
    await l('input[aria-label="Диаметр отверстий"]').fill('6.6')
    await ready()
    await l('aside .board').click()
    await l('[data-board="roode-graphite"]').click()
    assert.equal(await spacing.inputValue(), '180')
    assert.equal(
      await l('input[aria-label="Диаметр отверстий"]').inputValue(),
      '',
    )
    await l('aside .board').click()
    await l('.examples summary').click()
    assert.equal(await l('.examples .board img').count(), 2)
    await l('[data-board=test]').click()
    await l('.cta:disabled').waitFor()
    await bore.fill('6.6')
    await ready()
    await l('aside .board').click()
    await l('.examples summary').click()
    await l('[data-board=cks01]').click()
    await ready()
    const canvas = l('.viewport canvas')
    const bounds = await canvas.boundingBox()
    const before = await canvas.screenshot()
    if (width === 360) {
      const cdp = await page.context().newCDPSession(page)
      for (const [type, dx] of [
        ['touchStart', 0],
        ['touchMove', 20],
        ['touchMove', 55],
        ['touchEnd', 0],
      ]) {
        await cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints:
            type === 'touchEnd'
              ? []
              : [{ x: bounds.x + 130 + dx, y: bounds.y + 90 }],
        })
      }
    } else {
      await page.mouse.move(330, 410)
      await page.mouse.down()
      await page.mouse.move(510, 410, { steps: 5 })
      await page.mouse.up()
    }
    assert.ok(!(await canvas.screenshot()).equals(before), 'rotation failed')
    await l('.tools button').nth(1).click()
    await l('.cta').click()
    const zip = unzipSync(
      await save('dialog button.action:nth-of-type(1)', 'classic.zip'),
    )
    assert.ok(zip['body.stl'] && zip['pad.stl'])
    Object.values(zip).forEach(inspect)
    await save('dialog button.action:last-of-type', 'classic.3mf')
    await close()
    await click('Simple · 0°')
    await ready()
    const gap = l('input[aria-label="Просвет под ручкой"]')
    assert.equal(await gap.inputValue(), '26')
    // Pause just one build and inject a deterministic invalid mesh response.
    await page.evaluate(() => {
      const send = Worker.prototype.postMessage
      Worker.prototype.postMessage = function (data, ...args) {
        if (data.config?.gap !== 31) return send.call(this, data, ...args)
        Worker.prototype.postMessage = send
        window.releaseFailure = () =>
          this.onmessage({
            data: {
              id: data.id,
              key: data.key,
              error: 'selfIntersection:body',
            },
          })
      }
    })
    await gap.fill('31')
    await page.waitForFunction(() => !!window.releaseFailure)
    assert.ok(await l('.cta').isDisabled())
    await page.evaluate(() => window.releaseFailure())
    await l('.notice').filter({ hasText: 'Самопересечение' }).waitFor()
    assert.ok(await l('.cta').isDisabled())
    await gap.fill('26')
    await ready()
    await page.waitForTimeout(200)
    await page.screenshot({ path: 'test-output/simple-' + width + '.png' })
    await l('.cta').click()
    await save('dialog button.action:last-of-type', 'simple.3mf')
    await close()
    await l('.views .dims').click()
    await gap.fill('32')
    await ready()
    await page.waitForFunction(
      () => document.querySelectorAll('.guides text')[1].textContent === '32',
    )
    await l('.views .dims').click()
    await click('Classic · 0°')
    await ready()
    assert.equal(await gap.inputValue(), '73')
    await click('Simple · 0°')
    await ready()
    assert.equal(await gap.inputValue(), '32')
    await click('Classic · 0°')
    await ready()
    await click('Вынесенные площадки')
    await click('Отсек для датчика WOO')
    await ready()
    await click('Скрыть крышку')
    await page.screenshot({ path: 'test-output/pocket-' + width + '.png' })
    await l('.cta').click()
    const pocket = unzipSync(
      await save('dialog button.action:nth-of-type(1)', 'pocket.zip'),
    )
    assert.ok(pocket['sensor-cover.stl'])
    Object.values(pocket).forEach(inspect)
    await save('dialog button.action:last-of-type', 'pocket.3mf')
    await close()
    await click('Показать крышку')
    await click('Отсек для датчика WOO')
    await click('Вынесенные площадки')
    await ready()
    for (const [i, name] of ['classic', 'sport', 'ergo', 'z'].entries()) {
      await l('.choice button').nth(i).click()
      for (const [j, style] of ['stealth', 'wave', 'cnc', 'hybrid'].entries()) {
        await l('.style-options button').nth(j).click()
        await ready()
        assert.equal(
          await l('.style-options button').nth(j).getAttribute('aria-pressed'),
          'true',
        )
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        if (style === 'stealth' && i === 0) {
          await wire.click()
          await snapshot('classic-wire')
          await wire.click()
        }
        if (style === 'cnc' && (i === 0 || i === 3)) {
          await page.waitForTimeout(150)
          await page.screenshot({
            path: 'test-output/' + name + '-cnc-' + width + '.png',
          })
        }
        if (width === 1366) {
          await l('.cta').click()
          await save(
            'dialog button.action:last-of-type',
            name + '-' + (i ? 'slot' : 'round') + '-' + style + '.3mf',
          )
          await close()
        }
      }
      await l('.base-style').click()
      await ready()
      for (const mount of ['round', 'slot']) {
        await click(mount === 'slot' ? 'Продольные пазы' : 'Отверстия')
        await ready()
        assert.equal(
          await l('.choice button').nth(i).getAttribute('aria-pressed'),
          'true',
        )
        if (mount === 'slot') {
          assert.match(await l('.mount-select small').innerText(), /170–190/)
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
        }
        if (width === 1366) {
          await l('.cta').click()
          await save(
            'dialog button.action:last-of-type',
            name + '-' + mount + '.3mf',
          )
          await close()
        }
      }
    }
    for (const [label, slug] of [
      ['Плавный', 'smooth'],
      ['Гранёный', 'angular'],
    ]) {
      await click(label)
      await ready()
      await page.waitForTimeout(150)
      await page.screenshot({
        path: 'test-output/' + slug + '-' + width + '.png',
      })
    }
    await l('.cta').click()
    await save('dialog button.action:last-of-type', 'angular-slot.3mf')
    await close()
    await click('Engineering')
    assert.equal(await l('.z-profile .on').innerText(), 'Гранёный')
    assert.equal(await l('.mount-select .on').innerText(), 'Продольные пазы')
    await click('Отверстия')
    await l('aside .board').click()
    await l('.examples summary').click()
    await l('[data-board=cks02]').click()
    await ready()
    assert.equal(await l('aside .board img').getAttribute('src'), 'cks.svg')
    await l('aside .board').click()
    await l('.examples summary').click()
    await l('[data-board=cks01]').click()
    await ready()
    await click('Advanced')
    await l('.choice button').nth(3).click()
    await l('input[aria-label="Просвет под ручкой"]').fill('85')
    await ready()
    await click('EN')
    await click('Basic')
    await page.waitForTimeout(200)
    await page.screenshot({ path: 'test-output/engineering' + width + '.png' })
    await l('footer button').first().click()
    const config = JSON.parse(await save('dialog button.action', 'handle.json'))
    assert.equal(config.gap, 85)
    assert.equal(config.angle, 90)
    assert.equal(config.handle, 'z')
    assert.equal(config.zProfile, 'angular')
    assert.equal(config.mount, 'round')
    const input = l('dialog input[accept=".json"]')
    await input.setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    })
    await l('[role=alert]').waitFor()
    config.gap = 75
    config.zProfile = 'smooth'
    await input.setInputFiles({
      name: 'valid.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(config)),
    })
    await ready()
    assert.equal(await l('.z-profile .on').innerText(), 'Smooth')
    assert.equal(
      await l('input[aria-label="Grip clearance"]').inputValue(),
      '75',
    )
    await l('.cta').click()
    const z3 = unzipSync(
      await save('dialog button.action:last-of-type', 'z.3mf'),
    )
    assert.ok(z3['3D/3dmodel.model'])
    await close()
    await l('.lettering summary').click()
    assert.equal(await l('.lettering button').count(), 3)
    await l('input[type=text]').fill('Кайт')
    await l('.font-grid input[aria-label="Russo One"]').check()
    await click('Engrave')
    await l('#letterHeight').fill('12')
    await l('.lettering [role=alert]').waitFor()
    assert.ok(await l('.cta').isDisabled())
    await l('#letterHeight').fill('8.5')
    await l('#engraveDepth').fill('2.1')
    await ready()
    await click('Raised')
    await l('#reliefHeight').fill('1.7')
    await click('Inlay')
    await l('#inlayDepth').fill('2.4')
    await click('Engrave')
    assert.equal(await l('#engraveDepth').inputValue(), '2.1')
    await ready()
    await l('footer button').first().click()
    const marked = JSON.parse(await save('dialog button.action', 'marked.json'))
    assert.equal(marked.letterHeight, 8.5)
    assert.equal(marked.inlayDepth, 2.4)
    assert.equal(marked.reliefHeight, 1.7)
    assert.equal(marked.engraveDepth, 2.1)
    assert.equal(marked.font, 'russo')
    await close()
    assert.equal(
      await l('.font-grid input:checked').getAttribute('aria-label'),
      'Russo One',
    )
    await page.evaluate(() => document.fonts.ready.then(() => true))
    await l('.lettering').screenshot({
      path: 'test-output/fonts-' + width + '.png',
    })
    await ready()
    await l('.cta').click()
    await save('dialog button.action:last-of-type', 'russo.3mf')
    await close()
    await l('button.accent').last().click()
    const pixels = await page.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 80
      c.height = 40
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#ff0000'
      ctx.fillRect(0, 0, 40, 40)
      ctx.fillStyle = '#00ff00'
      ctx.fillRect(40, 0, 24, 40)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(64, 0, 16, 40)
      return c.toDataURL().split(',')[1]
    })
    const requests = []
    page.on('request', (req) => requests.push(req.url()))
    await l('dialog input[accept="image/*"]').setInputFiles({
      name: 'test.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pixels, 'base64'),
    })
    const assigned = l('.paint-parts strong')
    await assigned.first().waitFor()
    assert.ok(
      await l('.paint-parts button').evaluateAll((buttons) =>
        buttons.every(
          (b) =>
            b.scrollWidth <= b.clientWidth &&
            b.querySelector('span').offsetWidth > 30,
        ),
      ),
    )
    const expected = ['#ff0000', '#00ff00', '#ffffff']
    assert.deepEqual(await assigned.allTextContents(), expected)
    await page.screenshot({ path: 'test-output/paint-' + width + '.png' })
    await l('.paint-parts button').nth(1).click()
    await l('dialog button[title="#ffffff"]').click()
    assert.deepEqual(await assigned.allTextContents(), [
      '#ff0000',
      '#ffffff',
      '#ffffff',
    ])
    await click('Auto colors')
    assert.deepEqual(await assigned.allTextContents(), expected)
    await l('.paint-parts button').first().click()
    await l('dialog button[title="#00ff00"]').click()
    await l('dialog canvas').click({ position: { x: 10, y: 15 } })
    assert.equal(await l('input[type=color]').inputValue(), '#ff0000')
    await close()
    await click('Pad')
    await l('input[type=color]').fill('#aabbcc')
    await click('Body')
    assert.equal(await l('input[type=color]').inputValue(), '#ff0000')
    assert.equal(requests.length, 0)
    assert.deepEqual(errors, [])
    console.log(width, 'passed')
    await page.close()
  }
} finally {
  await b.close()
}
