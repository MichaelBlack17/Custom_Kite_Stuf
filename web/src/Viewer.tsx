import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Part } from './model'
import { place, drawDimensions, type Mode } from './scene'
import type { Config } from './config'

function setup(el: HTMLDivElement) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const canvas = renderer.domElement
  el.append(canvas)
  const scene = new T.Scene(),
    group = new T.Group()
  const edges = new T.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    toneMapped: false,
    depthWrite: false,
  })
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
  let mode: Mode = 'assembly',
    spanHint = 0,
    spacing = 0,
    gap = 0
  const svg = el.querySelector('svg')!
  const render = () => {
    renderer.render(scene, camera)
    if (spacing) drawDimensions(svg, camera, group.position, spacing, gap)
  }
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
    if (!w || !h) return
    const span =
      mode === 'assembly'
        ? Math.max(266, (height * w) / h)
        : Math.max(spanHint, (zHeight * w) / h)
    const offset =
      mode === 'assembly' && angle === 90
        ? compactZ
          ? (span * 17) / w
          : 14
        : 0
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
    measure(distance: number, clearance: number) {
      spacing = distance
      gap = clearance
      render()
    },
    replace(parts: Part[], next: Mode) {
      const changed = mode !== next
      mode = next
      clear()
      for (const p of parts) {
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.BufferAttribute(p.vertices, 3))
        g.setIndex(new T.BufferAttribute(p.triangles, 1))
        const mesh = new T.Mesh(
          toCreasedNormals(g, Math.PI / 10),
          new T.MeshStandardMaterial({ roughness: 0.5 }),
        )
        // Share triangle positions with the shaded surface. The overlay follows
        // exploded parts and uses the depth buffer to hide back edges.
        const overlay = new T.Mesh(mesh.geometry, edges)
        overlay.visible = false
        overlay.renderOrder = 1
        mesh.add(overlay)
        g.dispose()
        mesh.name = p.material
        place(mesh, p, mode, angle)
        group.add(mesh)
      }
      group.position.set(0, 0, 0)
      const bounds = new T.Box3().setFromObject(group)
      group.position.copy(bounds.getCenter(new T.Vector3()).negate())
      const size = bounds.getSize(new T.Vector3())
      zHeight = size.z + size.x * 0.14
      if (mode === 'spread')
        zHeight = (size.z + size.y * 0.3 + size.x * 0.16) * 1.13
      spanHint = Math.max(40, 1.22 * (size.x + size.y * 0.35))
      zHeight = Math.max(40, zHeight)
      resize()
      if (changed) reset()
      return size
        .toArray()
        .map((n) => Number(n.toFixed(2)))
        .join(' × ')
    },
    wireframe(on: boolean) {
      for (const mesh of group.children as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >[]) {
        mesh.children[0].visible = on
        mesh.material.polygonOffset = on
        mesh.material.polygonOffsetFactor = 1
        mesh.material.polygonOffsetUnits = 1
      }
      render()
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
      edges.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
export function Viewer({
  wire,
  angle,
  parts,
  colors,
  en,
  mode,
  dims,
  spacing,
  gap,
  bore,
  ready,
}: {
  wire: boolean
  mode: Mode
  dims: boolean
  spacing: number
  gap: number
  bore: number
  ready: boolean
  angle: Config['angle']
  parts: Part[]
  colors: Config['colors']
  en: boolean
}) {
  const el = useRef<HTMLDivElement>(null),
    view = useRef<ReturnType<typeof setup> | null>(null)
  const [size, bounds] = useState('')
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
    bounds(view.current?.replace(parts, mode) ?? '')
  }, [parts, mode, angle])
  useEffect(() => {
    view.current?.wireframe(wire)
  }, [wire, parts, mode, angle])
  useEffect(() => {
    view.current?.measure(dims ? spacing : 0, gap)
  }, [dims, spacing, gap])
  useEffect(() => {
    view.current?.paint(colors)
  }, [colors, parts, mode, angle])
  return (
    <>
      <div className="viewport" ref={el}>
        <svg
          className="guides"
          aria-hidden="true"
          style={{ display: dims ? 'block' : 'none' }}
        >
          {[0, 1].map((i) => (
            <g key={i}>
              <path />
              <g>
                <rect x="-23" y="-10" width="46" height="20" rx="5" />
                <text y="4" textAnchor="middle" />
              </g>
            </g>
          ))}
        </svg>
      </div>
      {ready && (dims || mode !== 'assembly') && (
        <div className="measurements">
          {dims && (
            <span>
              ↔ {spacing} · ↕ {gap} · Ø{bore}
              {' │ '}
            </span>
          )}
          {mode === 'spread' ? (
            <span>
              {en ? 'Exploded view' : 'Разнесение'} · {parts.length}{' '}
              {en ? 'parts' : 'дет.'}
            </span>
          ) : (
            <span>
              {size} {en ? 'mm' : 'мм'}
            </span>
          )}
        </div>
      )}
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
