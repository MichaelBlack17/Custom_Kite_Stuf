import * as T from 'three'
import type { Part } from './model.ts'

export type Mode = 'assembly' | 'spread' | 'bed'
export type Face = 'base' | 'side' | 'reverse'

export function place(
  mesh: T.Object3D,
  part: Part,
  mode: Mode,
  face: Face,
  angle: number,
) {
  if (mode === 'spread') {
    if (part.name === 'pad') mesh.position.z = -31
    else if (part.name === 'sensor-cover') {
      if (angle) mesh.position.x = 42
      else mesh.position.y = -42
    } else if (part.name.startsWith('top-')) mesh.position.z = 30
    else if (part.name !== 'body') mesh.position.y = -36
  }
  if (mode === 'bed') {
    mesh.rotation.x =
      face === 'base' ? 0 : face === 'side' ? Math.PI / 2 : -Math.PI / 2
    mesh.position.z = -new T.Box3().setFromObject(mesh).min.z
  }
}

// Project the mounting centres and nominal gap into the current camera view.
export function drawDimensions(
  svg: SVGSVGElement,
  camera: T.Camera,
  origin: T.Vector3,
  spacing: number,
  gap: number,
) {
  const width = svg.clientWidth,
    height = svg.clientHeight
  const screen = (x: number, z: number) => {
    const p = new T.Vector3(x, 0, z).add(origin).project(camera)
    return [((1 + p.x) * width) / 2, ((1 - p.y) * height) / 2]
  }
  function line(i: number, a: number[], b: number[], value: number) {
    const g = svg.children[i],
      path = g.children[0],
      label = g.children[1]
    const [x, y] = a,
      [u, v] = b
    const dx = u - x,
      dy = v - y,
      len = Math.hypot(dx, dy)
    const ox = i
      ? -25
      : Math.abs(dy) > Math.abs(dx)
        ? 48
        : (-dy / len) * 16 * Math.sign(dx || 1)
    const oy = i ? 0 : (Math.abs(dx) / len) * 16
    if (len < 5) {
      g.setAttribute('visibility', 'hidden')
      return
    }
    g.setAttribute('visibility', 'visible')
    path.setAttribute(
      'd',
      `M${x} ${y}l${ox} ${oy}L${u + ox} ${v + oy}L${u} ${v} M${x + ox - 3} ${y + oy + 3}l6 -6 M${u + ox - 3} ${v + oy + 3}l6 -6`,
    )
    label.setAttribute(
      'transform',
      `translate(${(x + u) / 2 + ox} ${(y + v) / 2 + oy})`,
    )
    label.children[1].textContent = String(value)
  }
  line(0, screen(-spacing / 2, 0), screen(spacing / 2, 0), spacing)
  line(1, screen(0, 0), screen(0, gap), gap)
}
