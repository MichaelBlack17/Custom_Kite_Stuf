import { sampleWalls } from '../src/walls.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import init from 'manifold-3d'
import { checkMesh, checkPair } from '../src/diagnostics.ts'
import { exportFiles } from '../src/files.ts'
import { initial } from '../src/config.ts'

const w = await init()
w.setup()
function sample(m = w.Manifold.cube([10, 20, 30])) {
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

function combined(offset) {
  const a = sample(),
    b = sample()
  return {
    ...a,
    vertices: new Float32Array([
      ...a.vertices,
      ...b.vertices.map((x, i) => x + offset[i % 3]),
    ]),
    triangles: new Uint32Array([
      ...a.triangles,
      ...b.triangles.map((i) => i + a.vertices.length / 3),
    ]),
  }
}
test('closed shells with crossing or coplanar faces fail before either download', () => {
  for (const offset of [
    [2, 3, 4],
    [10, 0, 0],
    [0, 0, 0],
  ]) {
    const part = combined(offset)
    assert.throws(() => checkMesh(part), /selfIntersection:body/)
    for (const format of ['stl', '3mf'])
      assert.throws(
        () => exportFiles([part], initial.colors, format),
        /selfIntersection:body/,
      )
  }
})
test('disconnected shells are rejected before the preview is accepted', () => {
  assert.throws(() => checkMesh(combined([11, 0, 0])), /integrity:body/)
})

test('two closed tetrahedra pinched at a single vertex block both exports', () => {
  const part = {
    ...sample(),
    vertices: new Float32Array([
      0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, -1, 0, 0, 0, -1, 0, 0, 0, -1,
    ]),
    triangles: new Uint32Array([
      0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3, 4, 5, 0, 6, 4, 0, 5, 6, 0, 6, 5, 4,
    ]),
  }
  assert.throws(() => checkMesh(part), /vertex:body/)
  for (const format of ['stl', '3mf'])
    assert.throws(
      () => exportFiles([part], initial.colors, format),
      /vertex:body/,
    )
})

test('wall samples follow inclined faces and stop at the nearest exit', () => {
  const box = w.Manifold.cube([20, 12, 1.25])
  const report = sampleWalls(w, sample(box.rotate([21, 34, 13])))
  assert.ok(report.count > 0)
  assert.ok(Math.abs(report.minimum.mm - 1.25) < 1e-5)
  box.delete()
  const outer = w.Manifold.cube([10, 10, 10], true),
    inner = w.Manifold.cube([8, 8, 12], true)
  const tube = sampleWalls(w, sample(outer.subtract(inner)))
  assert.ok(Math.abs(tube.minimum.mm - 1) < 1e-5)
  inner.delete()
  outer.delete()
})
test('no opposing face means no minimum', () => {
  const part = {
    ...sample(),
    vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
    triangles: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
  }
  assert.deepEqual(sampleWalls(w, part), {
    name: 'body',
    count: 0,
    minimum: null,
  })
})
