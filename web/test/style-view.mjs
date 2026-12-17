import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
renderer.setSize(560, 350)
const material = new T.MeshStandardMaterial({
  color: 0xff8029,
  roughness: 0.48,
})
const camera = new T.OrthographicCamera(-126, 126, 78.75, -78.75, 1, 1000)
camera.up.set(0, 0, 1)
camera.position.set(-54, -410, 49)
camera.lookAt(0, 0, 0)
const scene = new T.Scene()
const sun = new T.DirectionalLight(0xfff4e2, 2.55)
sun.position.set(195, -110, 200)
const rim = new T.DirectionalLight(0xd0eaff, 2)
rim.position.set(-105, 150, 90)
scene.add(sun, rim, new T.HemisphereLight(0xffffff, 0x899aa8, 1.3))
export function draw({ vertices, triangles, transverse }) {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(vertices), 3),
  )
  g.setIndex(new T.BufferAttribute(new Uint32Array(triangles), 1))
  const mesh = new T.Mesh(toCreasedNormals(g, Math.PI / 10), material)
  if (transverse) mesh.rotation.z = -Math.PI / 2
  g.dispose()
  mesh.position.copy(
    new T.Box3().setFromObject(mesh).getCenter(new T.Vector3()).negate(),
  )
  scene.add(mesh)
  renderer.render(scene, camera)
  const url = renderer.domElement.toDataURL()
  scene.remove(mesh)
  mesh.geometry.dispose()
  return url
}
