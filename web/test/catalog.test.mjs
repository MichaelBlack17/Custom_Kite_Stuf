import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import {
  boards,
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
