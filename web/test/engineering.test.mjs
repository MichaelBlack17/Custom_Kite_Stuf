import test from 'node:test'
import assert from 'node:assert/strict'
import init from 'manifold-3d'
import { checkMesh, checkPair } from '../src/diagnostics.ts'
import { exportFiles } from '../src/files.ts'
import { initial } from '../src/config.ts'

const w = await init()
w.setup()
function sample() {
  const m = w.Manifold.cube([10, 20, 30])
  try {
    const { vertProperties, triVerts } = m.getMesh()
    return {
      name: 'body',
      vertices: new Float32Array(vertProperties),
      triangles: new Uint32Array(triVerts),
      material: 'body',
    }
  } finally {
    m.delete()
  }
}
test('mesh failures identify the component and prevent both exports', () => {
  const part = sample()
  checkMesh(part)
  const open = { ...part, name: 'pad', triangles: part.triangles.slice(3) }
  for (const format of ['stl', '3mf']) {
    assert.throws(
      () => exportFiles([part, open], initial.colors, format),
      /edge:pad/,
    )
  }
  const bad = sample()
  bad.triangles[0] = bad.triangles[1]
  assert.throws(() => checkMesh(bad), /degenerate:body/)
  const flipped = sample()
  flipped.triangles.reverse()
  assert.throws(() => checkMesh(flipped), /volume:body/)
  part.vertices[0] = NaN
  assert.throws(() => checkMesh(part), /mesh:body/)
})
test('touching parts pass, volumetric conflict identifies both components', () => {
  const a = w.Manifold.cube([2, 2, 2]),
    b = a.translate([2, 0, 0]),
    c = a.translate([1, 0, 0])
  try {
    checkPair('pad', a, 'body', b)
    assert.throws(() => checkPair('pad', a, 'body', c), /overlap:pad:body/)
  } finally {
    a.delete()
    b.delete()
    c.delete()
  }
})
