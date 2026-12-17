import { selfIntersects } from './intersections.ts'
import type { Manifold } from 'manifold-3d'
import type { Part } from './model.ts'

export function partLabel(name: string, en: boolean) {
  const [zone, index] = name.split('-')
  const labels: Record<string, string> = en
    ? {
        body: 'Body',
        pad: 'Pad',
        sensor: 'WOO cover',
        top: 'Top',
        left: 'Left',
        right: 'Right',
      }
    : {
        body: 'Корпус',
        pad: 'Накладка',
        sensor: 'Крышка WOO',
        top: 'Верх',
        left: 'Слева',
        right: 'Справа',
      }
  return (
    (labels[zone] ?? name) +
    (index && zone !== 'sensor' ? ' · ' + (Number(index) + 1) : '')
  )
}

// Validate the same float32 coordinates that reach the slicer.
export function checkMesh(part: Part) {
  const { name, vertices: v, triangles: t } = part
  function fail(code: string): never {
    throw Error(code + ':' + name)
  }
  if (!t.length || t.length % 3 || v.length % 3 || !v.every(Number.isFinite))
    fail('mesh')
  const n = v.length / 3,
    edges = new Map<number, number>()
  const next = new Uint32Array(t.length)
  const parent = Uint32Array.from({ length: n }, (_, i) => i)
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  let volume = 0
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * t[i],
      b = 3 * t[i + 1],
      c = 3 * t[i + 2]
    if (Math.max(a, b, c) >= v.length) fail('mesh')
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2]
    const u = v[c] - v[a],
      w = v[c + 1] - v[a + 1],
      h = v[c + 2] - v[a + 2]
    const nx = y * h - z * w,
      ny = z * u - x * h,
      nz = x * w - y * u
    if (!nx && !ny && !nz) fail('degenerate')
    volume += v[a] * nx + v[a + 1] * ny + v[a + 2] * nz
    for (let j = 0; j < 3; j++) {
      const p = t[i + j],
        q = t[i + ((j + 1) % 3)]
      const key = Math.min(p, q) * n + Math.max(p, q)
      parent[root(p)] = root(q)
      // Store corner + 1 until the opposite half-edge closes this edge.
      const prev = edges.get(key)
      if (prev === undefined) edges.set(key, i + j + 1)
      else {
        const k = prev - 1
        if (!prev || t[k] !== q) fail('edge')
        next[i + j] = k - (k % 3) + ((k + 1) % 3)
        next[k] = i + ((j + 1) % 3)
        edges.set(key, 0)
      }
    }
  }
  for (const dir of edges.values()) if (dir) fail('edge')
  // Opposite half-edges induce one cycle of incident corners per manifold vertex.
  const visited = new Uint8Array(t.length),
    seen = new Uint8Array(n)
  for (let i = 0; i < t.length; i++) {
    if (visited[i]) continue
    if (seen[t[i]]) fail('vertex')
    seen[t[i]] = 1
    for (let k = i; !visited[k]; k = next[k]) visited[k] = 1
  }
  if (!(volume > 0)) fail('volume')
  if (selfIntersects(part)) fail('selfIntersection')
  const first = root(t[0])
  for (const i of t) if (root(i) !== first) fail('integrity')
}

// A shared surface is allowed. Only a positive interference above 1e-5 mm³ fails.
export function checkPair(
  first: string,
  a: Manifold,
  second: string,
  b: Manifold,
) {
  const intersection = a.intersect(b)
  try {
    if (intersection.status() !== 'NoError')
      throw Error('mesh:' + first + ':' + second)
    if (intersection.volume() > 1e-5)
      throw Error('overlap:' + first + ':' + second)
  } finally {
    intersection.delete()
  }
}
