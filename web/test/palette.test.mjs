import test from 'node:test'
import assert from 'node:assert/strict'
import { photoPalette } from '../src/palette.ts'

function pick(...bands) {
  return photoPalette(
    Uint8ClampedArray.from(
      bands.flatMap(([n, r, g, b, a = 255]) =>
        Array(n).fill([r, g, b, a]).flat(),
      ),
    ),
  )
}
test('Photo merges nearby shades, ignores transparent background and chooses an actual sample', () => {
  const result = pick(
    [100, 0, 0, 0, 0],
    [32, 15, 32, 55],
    [28, 17, 33, 56],
    [40, 255, 255, 255],
    [15, 35, 135, 205],
  )
  assert.deepEqual(result.colors, {
    body: '#0f2037',
    pad: '#2387cd',
    ink: '#ffffff',
  })
  assert.equal(result.palette.length, 3)
  assert.ok(result.contrast > 10)
})
test('Photo chooses strongest contrast independently of area and favours related pad hue', () => {
  const { colors } = pick(
    [100, 24, 64, 160],
    [40, 250, 100, 10],
    [40, 75, 140, 225],
    [4, 255, 255, 255],
  )
  assert.deepEqual(colors, { body: '#1840a0', pad: '#4b8ce1', ink: '#ffffff' })
  const light = pick([100, 245, 245, 245], [50, 255, 100, 0], [5, 0, 0, 0])
  assert.equal(light.colors.ink, '#000000')
})
test('One or two shades never introduce synthetic paint and empty photos fail', () => {
  assert.throws(() => pick([10, 0, 0, 0, 0]), /photo/)
  const mono = pick([100, 12, 34, 56])
  assert.deepEqual(Object.values(mono.colors), Array(3).fill('#0c2238'))
  assert.equal(mono.contrast, 1)
  assert.deepEqual(pick([40, 255, 0, 0], [12, 0, 255, 0]).colors, {
    body: '#ff0000',
    pad: '#00ff00',
    ink: '#00ff00',
  })
})
