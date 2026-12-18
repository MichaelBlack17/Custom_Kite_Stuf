import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import {
  boards,
  brands,
  catalog,
  findBoards,
  initial,
  parseConfig,
  selectBoard,
  validate,
  resolveBrand,
  Latest,
} from '../src/config.ts'
test('catalog, incomplete record, manual overrides', () => {
  for (const b of boards)
    for (const logo of [b.logo, b.modelLogo])
      if (logo) assert.ok(existsSync('public/' + logo))
  assert.equal(resolveBrand('CKS'), undefined)
  assert.equal(resolveBrand('LAB').id, 'test')
  assert.equal(validate({ ...initial, ...selectBoard('test') }), 'bore')
  assert.equal(validate({ ...initial, ...selectBoard('cks02') }), '')
  for (const spacing of [0, -1, NaN])
    assert.equal(validate({ ...initial, spacing }), 'spacing')
})
test('newest revision wins even when late', async () => {
  const q = new Latest(),
    old = q.next(),
    latest = q.next()
  await new Promise((resolve) => setTimeout(resolve, 25))
  assert.ok(!q.accepts(old) && q.accepts(latest))
})
test('JSON', () => {
  const c = { ...initial, spacingManual: true, spacing: 185 }
  assert.deepEqual(parseConfig(JSON.stringify(c)), c)
  assert.throws(() => parseConfig('{'))
  assert.throws(() => parseConfig('{"version":2}'))
  assert.throws(
    () => parseConfig(JSON.stringify({ ...initial, angle: 45 })),
    /angle/,
  )
})
test('version 1 imports preserve orientation and use round holes', () => {
  for (const angle of [0, 90]) {
    const old = { ...initial, version: 1, angle }
    delete old.handle
    delete old.mount
    assert.deepEqual(parseConfig(JSON.stringify(old)), {
      ...initial,
      angle,
      handle: angle ? 'z' : 'classic',
    })
  }
})
test('new handle and mount fields survive JSON and reject unknown combinations', () => {
  for (const handle of ['classic', 'sport', 'ergo', 'z']) {
    const c = {
      ...initial,
      handle,
      angle: handle === 'z' ? 90 : 0,
      mount: 'slot',
    }
    assert.deepEqual(parseConfig(JSON.stringify(c)), c)
  }
  for (const delta of [
    { mount: 'other' },
    { handle: 'other' },
    { handle: 'ergo', angle: 90 },
    { handle: 'z' },
  ])
    assert.throws(() => parseConfig(JSON.stringify({ ...initial, ...delta })))
})
test('version 2 preserves model and mount, version 3 validates pocket and feet', () => {
  const legacy = { ...initial, version: 2, handle: 'sport', mount: 'slot' }
  delete legacy.sensor
  delete legacy.externalFeet
  const restored = parseConfig(JSON.stringify(legacy))
  assert.deepEqual(restored, { ...initial, handle: 'sport', mount: 'slot' })
  const edited = { ...restored, sensor: true, externalFeet: true }
  assert.deepEqual(parseConfig(JSON.stringify(edited)), edited)
  for (const key of ['sensor', 'externalFeet'])
    assert.throws(() => parseConfig(JSON.stringify({ ...edited, [key]: 1 })))
})
test('Z profile survives JSON and older projects open with smooth bends', () => {
  const saved = {
    ...initial,
    handle: 'z',
    angle: 90,
    zProfile: 'angular',
    mount: 'slot',
    sensor: true,
  }
  assert.deepEqual(parseConfig(JSON.stringify(saved)), saved)
  const old = { ...saved, version: 3 }
  delete old.zProfile
  assert.deepEqual(parseConfig(JSON.stringify(old)), {
    ...saved,
    zProfile: 'smooth',
  })
  assert.throws(
    () => parseConfig(JSON.stringify({ ...saved, zProfile: 'other' })),
    /version/,
  )
})
test('shape styles migrate, round-trip and reject invalid values', () => {
  const legacy = {
    ...initial,
    version: 4,
    handle: 'z',
    angle: 90,
    zProfile: 'angular',
  }
  delete legacy.style
  assert.deepEqual(parseConfig(JSON.stringify(legacy)), {
    ...legacy,
    version: 9,
    style: 'base',
  })
  const old = { ...initial, version: 5, handle: 'sport', style: 'sport' }
  assert.deepEqual(parseConfig(JSON.stringify(old)), {
    ...initial,
    handle: 'sport',
    style: 'wave',
  })
  for (const style of ['stealth', 'wave', 'cnc', 'hybrid']) {
    const c = { ...initial, style, handle: 'sport', hybrid: false }
    assert.deepEqual(parseConfig(JSON.stringify(c)), c)
    for (const id of ['classic', 'sport', 'ergo', 'z'])
      assert.ok(existsSync('public/styles/' + id + '-' + style + '.png'))
  }
  for (const style of ['unknown', null, 7, undefined])
    assert.throws(
      () => parseConfig(JSON.stringify({ ...initial, style })),
      /version/,
    )
})

test('real twintips keep model sources, artwork and independent measurements', () => {
  assert.equal(brands.length, 12)
  assert.equal(catalog.length, 60)
  assert.equal(findBoards('crazy fly raptor', '').length, 4)
  assert.equal(findBoards('process c+', 'Eleveight')[0].spacing, 200)
  assert.equal(findBoards('radical9', 'Flysurfer').length, 1)
  assert.equal(findBoards('super-e', 'Reedin')[0].name, 'Super E 2026')
  assert.equal(new Set(boards.map((b) => b.id)).size, boards.length)
  assert.deepEqual(
    findBoards('f one trax', '').map((b) => b.spacing),
    [205],
  )
  assert.equal(findBoards('Atmos', 'North').length, 2)
  for (const row of catalog) {
    assert.ok(
      row.logo &&
        row.reference.models.startsWith('https://') &&
        row.reference.source.startsWith('https://'),
    )
    const c = { ...initial, ...selectBoard(row.id) }
    assert.equal(c.bore, 0)
    assert.equal(c.spacing, row.brand === 'ROODE' ? 180 : 0)
    assert.ok(validate(c))
    const measured = {
      ...c,
      spacing: row.spacing + 1,
      spacingManual: true,
      bore: 6.5,
    }
    assert.deepEqual(parseConfig(JSON.stringify(measured)), measured)
  }
})

test('v6 imports only the top label and drops retired side marks', () => {
  const old = {
    ...initial,
    version: 6,
    labels: {
      ...initial.labels,
      left: { text: 'A', mode: 'raised' },
      right: { text: 'B', mode: 'inlay' },
    },
  }
  assert.deepEqual(parseConfig(JSON.stringify(old)), initial)
})

test('Lettering font migration and validation', () => {
  const load = (font, version = 8) =>
    parseConfig(JSON.stringify({ ...initial, version, font }))
  assert.equal(load(undefined, 7).font, 'roboto')
  assert.equal(load('russo').font, 'russo')
  assert.throws(() => load('constructor'))
  assert.throws(() => load(undefined))
})

test('v8 keeps its font with automatic height, v9 rejects invalid dimensions', () => {
  const load = (delta) => parseConfig(JSON.stringify({ ...initial, ...delta }))
  assert.deepEqual(
    load({
      version: 8,
      font: 'slab',
      letterHeight: undefined,
      engraveDepth: undefined,
      inlayDepth: undefined,
      reliefHeight: undefined,
    }),
    { ...initial, font: 'slab' },
  )
  for (const key of [
    'letterHeight',
    'engraveDepth',
    'inlayDepth',
    'reliefHeight',
  ]) {
    for (const value of [0, -1, 50, '5', undefined])
      assert.throws(() => load({ [key]: value }), new RegExp(key))
  }
})
