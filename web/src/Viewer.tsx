import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Part } from './model'
import type { Config } from './config'

function setup(el: HTMLDivElement) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const canvas = renderer.domElement
  el.append(canvas)
  const scene = new T.Scene(),
    group = new T.Group()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2000)
  camera.up.set(0, 0, 1)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minZoom = 0.55
  controls.maxZoom = 3
  const sun = new T.DirectionalLight(0xfff4e2, 2.4)
  sun.position.set(-100, -120, 250)
  const rim = new T.DirectionalLight(0xe4f6ff, 2)
  rim.position.set(80, 140, 100)
  scene.add(group, sun, rim, new T.HemisphereLight(0xffffff, 0x899aa8, 1.8))
  const render = () => renderer.render(scene, camera)
  let angle: Config['angle'] = 0
  let zHeight = 0
  function reset() {
    if (angle === 90) camera.position.set(340, 26, 93)
    else camera.position.set(-146, -340, 115)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.update()
    render()
  }
  function resize() {
    const w = el.clientWidth,
      h = el.clientHeight
    const compactZ = angle === 90 && w < 600
    // At the Z viewing angle the front foot projects below the model centre.
    // Reserve room for the caption, dimensions and zoom controls at full height.
    const height =
      angle === 90 ? Math.max(210, zHeight / (compactZ ? 0.53 : 0.56)) : 180
    const span = Math.max(266, (height * w) / h)
    const offset = angle === 90 ? (compactZ ? (span * 17) / w : 14) : 0
    camera.left = -span / 2
    camera.right = span / 2
    camera.top = (span * h) / w / 2 - offset
    camera.bottom = -(span * h) / w / 2 - offset
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    render()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(el)
  controls.addEventListener('change', render)
  canvas.addEventListener('webglcontextrestored', render)
  reset()
  function clear() {
    for (const mesh of group.children as T.Mesh<
      T.BufferGeometry,
      T.MeshStandardMaterial
    >[]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    group.clear()
  }
  return {
    reset,
    orient(next: Config['angle']) {
      if (next === angle) return
      angle = next
      resize()
      reset()
    },
    zoom(f: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * f, 0.55, 3)
      camera.updateProjectionMatrix()
      render()
    },
    replace(parts: Part[]) {
      clear()
      for (const p of parts) {
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.BufferAttribute(p.vertices, 3))
        g.setIndex(new T.BufferAttribute(p.triangles, 1))
        const mesh = new T.Mesh(
          toCreasedNormals(g, Math.PI / 5),
          new T.MeshStandardMaterial({ roughness: 0.5 }),
        )
        g.dispose()
        mesh.name = p.material
        group.add(mesh)
      }
      group.position.set(0, 0, 0)
      const bounds = new T.Box3().setFromObject(group)
      group.position.copy(bounds.getCenter(new T.Vector3()).negate())
      const size = bounds.getSize(new T.Vector3())
      zHeight = size.z + size.x * 0.14
      resize()
    },
    paint(colors: Config['colors']) {
      for (const obj of group.children as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >[])
        obj.material.color.set(colors[obj.name as Part['material']])
      render()
    },
    dispose() {
      observer.disconnect()
      controls.dispose()
      canvas.removeEventListener('webglcontextrestored', render)
      clear()
      renderer.dispose()
      canvas.remove()
    },
  }
}
export function Viewer({
  angle,
  parts,
  colors,
  en,
}: {
  angle: Config['angle']
  parts: Part[]
  colors: Config['colors']
  en: boolean
}) {
  const el = useRef<HTMLDivElement>(null),
    view = useRef<ReturnType<typeof setup> | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    try {
      view.current = setup(el.current!)
    } catch {
      setError(true)
    }
    return () => view.current?.dispose()
  }, [])
  useEffect(() => {
    view.current?.orient(angle)
  }, [angle])
  useEffect(() => {
    view.current?.replace(parts)
  }, [parts])
  useEffect(() => {
    view.current?.paint(colors)
  }, [colors, parts])
  return (
    <>
      <div className="viewport" ref={el} />
      {error && (
        <p className="notice">WebGL 2 {en ? 'unavailable' : 'недоступен'}</p>
      )}
      <div className="tools">
        <button aria-label="−" onClick={() => view.current?.zoom(0.8)}>
          −
        </button>
        <button onClick={() => view.current?.reset()}>
          {en ? 'Reset' : 'Сброс'}
        </button>
        <button aria-label="+" onClick={() => view.current?.zoom(1.25)}>
          +
        </button>
      </div>
    </>
  )
}
