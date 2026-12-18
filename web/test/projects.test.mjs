import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/config.ts'
import { readLink, shareURL } from '../src/projects.ts'

test('Project links strip unknown fields, photo, query and theme and preserve UTF-8', () => {
  const c = {
    ...initial,
    labels: { top: { text: 'Море 2026', mode: 'raised' } },
  }
  const url = new URL(
    shareURL('https://example.org/cks/?debug=1#engineering', {
      ...c,
      photo: 'secret',
    }),
  )
  assert.equal(url.pathname, '/cks/')
  assert.equal(url.search, '')
  assert.deepEqual(readLink(url.hash), c)
  assert.equal(shareURL('https://example.org/cks/', c), url.href)
  assert.throws(() => readLink(url.hash.slice(0, -1)))
  assert.throws(() => readLink('#project=bad.payload'))
  assert.throws(() => readLink('#project=bad.' + 'a'.repeat(5000)))
})
