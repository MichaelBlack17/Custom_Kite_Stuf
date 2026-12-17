import init from 'manifold-3d'
import wasm from 'manifold-3d/manifold.wasm?url'
import latin from '@fontsource/roboto/files/roboto-latin-700-normal.woff?url'
import cyrillic from '@fontsource/roboto/files/roboto-cyrillic-700-normal.woff?url'
import { parse } from 'opentype.js'
import { generate, type Fonts } from './model.ts'
const ready = Promise.all([
  init({ locateFile: () => wasm }).then((w) => {
    w.setup()
    return w
  }),
  Promise.all(
    [latin, cyrillic].map(async (url) =>
      parse(await (await fetch(url)).arrayBuffer()),
    ),
  ),
])
self.onmessage = async ({ data: { id, key, config } }) => {
  try {
    const [w, fonts] = await ready
    const parts = generate(w, config, fonts as Fonts)
    self.postMessage({ id, key, parts })
  } catch (e) {
    self.postMessage({
      id,
      key,
      error: e instanceof Error ? e.message : 'mesh',
    })
  }
}
