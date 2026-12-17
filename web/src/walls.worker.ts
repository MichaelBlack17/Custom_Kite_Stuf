import init from 'manifold-3d'
import wasm from 'manifold-3d/manifold.wasm?url'
import type { Part } from './model.ts'
import { sampleWalls } from './walls.ts'

self.onmessage = async ({ data }: MessageEvent<Part[]>) => {
  try {
    const w = await init({ locateFile: () => wasm })
    w.setup()
    self.postMessage(data.map((part) => sampleWalls(w, part)))
  } catch {
    self.postMessage(null)
  }
}
