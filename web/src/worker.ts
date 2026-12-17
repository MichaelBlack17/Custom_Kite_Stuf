import init from 'manifold-3d'
import wasm from 'manifold-3d/manifold.wasm?url'
import robotoLatin from '@fontsource/roboto/files/roboto-latin-700-normal.woff?url'
import robotoCyrillic from '@fontsource/roboto/files/roboto-cyrillic-700-normal.woff?url'
import russoLatin from '@fontsource/russo-one/files/russo-one-latin-400-normal.woff?url'
import russoCyrillic from '@fontsource/russo-one/files/russo-one-cyrillic-400-normal.woff?url'
import oswaldLatin from '@fontsource/oswald/files/oswald-latin-700-normal.woff?url'
import oswaldCyrillic from '@fontsource/oswald/files/oswald-cyrillic-700-normal.woff?url'
import slabLatin from '@fontsource/roboto-slab/files/roboto-slab-latin-700-normal.woff?url'
import slabCyrillic from '@fontsource/roboto-slab/files/roboto-slab-cyrillic-700-normal.woff?url'
import type { Typeface } from './config.ts'
import { parse } from 'opentype.js'
import { generate, type Fonts } from './model.ts'
const files: Record<Typeface, [string, string]> = {
  roboto: [robotoLatin, robotoCyrillic],
  russo: [russoLatin, russoCyrillic],
  oswald: [oswaldLatin, oswaldCyrillic],
  slab: [slabLatin, slabCyrillic],
}
const cache = new Map<Typeface, Promise<Fonts>>()
async function load(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw Error('text')
  return parse(await response.arrayBuffer())
}
function loadFonts(font: Typeface) {
  const cached = cache.get(font)
  if (cached) return cached
  const [latin, cyrillic] = files[font]
  const pending = Promise.all([load(latin), load(cyrillic)])
  cache.set(font, pending)
  pending.catch(() => cache.delete(font))
  return pending
}
const ready = init({ locateFile: () => wasm }).then((w) => {
  w.setup()
  return w
})
self.onmessage = async ({ data: { id, key, config } }) => {
  try {
    const [w, fonts] = await Promise.all([ready, loadFonts(config.font)])
    const parts = generate(w, config, fonts)
    self.postMessage({ id, key, parts })
  } catch (e) {
    self.postMessage({
      id,
      key,
      error: e instanceof Error ? e.message : 'mesh',
    })
  }
}
