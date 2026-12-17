import { cells, hexagon } from './honeycomb.ts'
import type { Vec2 } from 'manifold-3d'
import type { Section } from './arch.ts'
import type { Config } from './config.ts'

// Local grip frame, mm. End the crown tangent to the unmodified shoulders.
// Keep the cartridge roof flat, including the screw seats in the lid.
export function span(c: Config) {
  return (
    c.length / 2 -
    { classic: 6, sport: 10, ergo: 10, z: 9, simple: 0 }[c.handle]
  )
}
export function crown(c: Config, x: number) {
  if (c.sensor) return 0
  const height = c.style === 'wave' ? 6 : c.style === 'hybrid' ? 3.5 : 0
  const t = Math.min(1, Math.abs(x) / span(c))
  return height * (c.handle === 'simple' ? 0.55 : 1) * (1 - t * t) ** 2
}

// Round a CCW polygon with tangent quadratic arcs. Sample the flats too,
// so the small bevel can follow a varying lateral surface on Ergo.
function rounded(points: Vec2[], trim: number) {
  const result: Vec2[] = []
  const blend = (a: Vec2, b: Vec2, t: number): Vec2 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ]
  const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const inset = (a: Vec2, b: Vec2) =>
    blend(a, b, Math.min(0.48, trim / distance(a, b)))
  points.forEach((v, i) => {
    const prev = points[(i + points.length - 1) % points.length],
      next = points[(i + 1) % points.length]
    const a = inset(v, prev),
      b = inset(v, next),
      end = inset(next, v)
    for (let j = 0; j < 8; j++) {
      const t = j / 8
      result.push(blend(blend(a, v, t), blend(v, b, t), t))
    }
    const steps = Math.ceil(distance(b, end) / 1.4)
    for (let j = 0; j < steps; j++) result.push(blend(b, end, j / steps))
  })
  return result
}

// The available band is bounded below by the TPU seat and above by the
// lettering. Reserve room for the lateral return of the wraparound pad.
export function windows(c: Config, top: number): Vec2[][] {
  if (!c.slots || c.sensor) return []
  const simple = c.handle === 'simple'
  const n = {
    base:
      c.handle === 'classic' || simple || (c.angle && c.zProfile === 'angular')
        ? 4
        : 3,
    stealth: c.handle === 'classic' ? 2 : 4,
    cnc: simple ? 8 : 6,
    wave: simple || c.angle ? 6 : 4,
    hybrid: 6,
  }[c.style]
  const reach = span(c) - (c.handle === 'ergo' ? 4 : 2)
  const web = c.style === 'cnc' ? 2.75 : simple ? 2.8 : 3.6
  const pitch = (2 * reach + web) / n
  const half = (pitch - web) / 2
  const floor = top - (simple ? c.diameter - 3.2 : c.diameter - 12.2)
  const ceiling = top - (c.handle === 'ergo' ? 6.8 : simple ? 2.15 : 4.5)
  const z = (floor + ceiling) / 2
  const radius = Math.min(simple ? 1.95 : 4.8, (ceiling - floor) * 0.36)
  return Array.from({ length: n }, (_, i) => {
    const mid = pitch * (i - (n - 1) / 2)
    const sign = Math.sign(mid)
    const h = radius,
      w = half
    let shape: Vec2[]
    if (c.angle && c.style === 'wave') {
      // An oblique oval keeps the rim continuous even on a short cross-grip.
      const tilt = Math.abs(mid) < pitch ? 1 : -1
      shape = Array.from({ length: 48 }, (_, j) => {
        const a = (j * Math.PI) / 24
        return [
          w * Math.cos(a),
          h * (0.94 * Math.sin(a) + tilt * 0.34 * Math.cos(a)),
        ] as Vec2
      })
    } else if (c.angle && c.zProfile === 'angular' && c.style === 'base') {
      const d = Math.min(w * 0.45, h * 0.8)
      shape = rounded(
        [
          [-w, -h + d],
          [-w + d, -h],
          [w - d, -h],
          [w, 0],
          [w - d, h],
          [-w + d, h],
          [-w, h - d],
        ],
        0.65,
      )
    } else if (c.handle === 'ergo' && c.style === 'base') {
      // Lenticular vents follow the changing width of the palm rest.
      shape = Array.from({ length: 48 }, (_, j) => {
        const a = (j * Math.PI) / 24
        return [
          w * Math.cos(a),
          h * Math.sin(a) * (1 - (sign ? 0.2 : 0) * Math.cos(a)),
        ] as Vec2
      })
    } else if (
      (c.handle === 'sport' || c.angle) &&
      c.style === 'base' &&
      sign
    ) {
      // The centre capsule stays symmetric, the outer openings flow into the posts.
      shape = rounded(
        [
          [-w, -h],
          [w, -h * 0.68],
          [w, h * 0.68],
          [-w, h],
        ],
        h * 1.1,
      )
    } else if (c.style === 'stealth') {
      const d = Math.min(w * 0.52, 2 * h)
      shape = rounded(
        [
          [-w, -h],
          [w - d, -h],
          [w, h * 0.64],
          [-w + d * 0.63, h],
        ],
        h * 0.52,
      )
    } else if (c.style === 'cnc') {
      shape = rounded(
        hexagon(w * 0.96, h, simple ? 0.65 : c.angle ? 0.38 : 0.25),
        0.32,
      )
    } else if (c.style === 'hybrid') {
      // In a mirrored pair the slant alternates to form a truss.
      // Limit rib inclination on long, low grips. Horizontal pitch alone
      // overestimates the web thickness measured normal to the diagonal.
      const d = Math.min(w * 0.57, h * (simple ? 1.36 : c.angle ? 0.83 : 1.05))
      const left =
        Math.abs(mid) < pitch ? 0 : Math.abs(mid) < 2 * pitch ? d : -d
      const right =
        Math.abs(mid) > 2 * pitch ? 0 : Math.abs(mid) < pitch ? d : -d
      shape = rounded(
        [
          [-w - left, -h],
          [w - right, -h],
          [w + right, h],
          [-w + left, h],
        ],
        h * 0.52,
      )
    } else {
      shape = rounded(
        [
          [-w, -h],
          [w, -h],
          [w, h],
          [-w, h],
        ],
        h * 1.12,
      )
    }
    if (sign < 0) shape.reverse()
    return shape.map(([u, v]): Vec2 => {
      const x = mid + (sign || 1) * u
      const ripple = c.style === 'wave' && !c.angle
      const wave = ripple
        ? Math.cos((Math.PI * u) / w) * (Math.abs(mid) < pitch ? 1 : -1)
        : 0
      const lift = crown(c, x) * 0.58
      return [
        x,
        z + lift + v * (ripple ? 0.9 - (0.16 * u) / w : 1) + h * 0.32 * wave,
      ]
    })
  })
}

function separation([x, y]: Vec2, [a, b]: Vec2, [u, v]: Vec2) {
  const dx = u - a,
    dy = v - b
  const t = Math.max(
    0,
    Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(x - a - t * dx, y - b - t * dy)
}

// Fit a pair of curved openings between the end of the grip and the
// protected regions. Dimensions here are modelling margins, not load ratings.
export function shoulders(
  c: Config,
  legs: Section[],
  travel: number,
  slot?: readonly [readonly [number, number], readonly [number, number]],
): Vec2[][] {
  if (!c.slots || c.angle || c.sensor || c.handle === 'simple') return []
  const cnc = c.style === 'cnc',
    angular = cnc || c.style === 'stealth'
  const stop = legs.findIndex((s) => s[0] === s[2])
  const edge = legs.slice(0, stop + 1)
  const radius = cnc ? 3.1 : c.style === 'wave' ? 3.45 : 3.9
  const axis = edge.map(([a, b, x, y]): Vec2 => [(a + x) / 2, (b + y) / 2])
  const clear = (p: Vec2) => {
    const [x, y] = p
    if (
      x < span(c) + radius + 3.5 ||
      x > c.spacing / 2 - travel - 7.5 - radius - 3
    )
      return false
    if (
      y < c.gap * 0.67 ||
      (slot &&
        separation(p, [...slot[0]], [...slot[1]]) <
          radius + (cnc ? 5.65 : 3.8) + 4)
    )
      return false
    if (cnc && !slot && separation(p, axis[9], axis[25]) < radius + 7)
      return false
    for (let i = 1; i < edge.length; i++) {
      const [a, b, u, v] = edge[i - 1],
        [d, e, r, s] = edge[i]
      if (
        Math.min(separation(p, [a, b], [d, e]), separation(p, [u, v], [r, s])) <
        radius + 4
      )
        return false
    }
    return true
  }
  const samples: Vec2[] = []
  scan: for (let i = 1; i < axis.length; i++) {
    const [x, y] = axis[i - 1],
      [u, v] = axis[i]
    const n = Math.ceil(Math.hypot(u - x, v - y) / 1.3)
    for (let j = 0; j < n; j++) {
      const p: Vec2 = [x + ((u - x) * j) / n, y + ((v - y) * j) / n]
      if (clear(p)) samples.push(p)
      else if (samples.length) break scan
    }
  }
  const a = samples[0],
    b = samples.at(-1)
  if (!a || !b || Math.hypot(b[0] - a[0], b[1] - a[1]) < 7) return []
  const m = samples[Math.floor(samples.length / 2)]
  // Limit bend to keep the two rims ordered on short elbows.
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const bend = Math.min(angular ? 0.12 : 0.18, separation(m, a, b) / length)
  const nx = (b[1] - a[1]) / length,
    ny = (a[0] - b[0]) / length
  if (angular) {
    // Map the facets along the chord. Keep the taper pointing into the grip.
    const half = length / 2
    const outlines: Vec2[][] = []
    if (cnc) {
      // Split only if both hexagons can leave a central web and two end lands.
      const count = length >= 15 ? 2 : 1
      const pitch = (length + 3) / count
      for (let i = 0; i < count; i++) {
        const center = (i - (count - 1) / 2) * pitch
        outlines.push(
          rounded(hexagon((pitch - 3) / 2, radius, 0.25), 0.45).map(
            ([x, y]): Vec2 => [center + x, y],
          ),
        )
      }
    } else {
      const d = Math.min(half * 0.55, radius)
      outlines.push(
        rounded(
          [
            [-half, -radius],
            [half - d, -radius * 0.55],
            [half, radius * 0.55],
            [-half + d, radius],
          ],
          0.85,
        ),
      )
    }
    return outlines.flatMap((path) => {
      const right = path.map(([x, y]): Vec2 => [
        (a[0] + b[0]) / 2 - ny * x - nx * y,
        (a[1] + b[1]) / 2 + nx * x - ny * y,
      ])
      return [
        right,
        right
          .slice()
          .reverse()
          .map(([x, y]): Vec2 => [-x, y]),
      ]
    })
  }
  const curve: Vec2[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24,
      f = 4 * bend * length * t * (1 - t)
    const p: Vec2 = [
      a[0] + (b[0] - a[0]) * t + nx * f,
      a[1] + (b[1] - a[1]) * t + ny * f,
    ]
    if (!clear(p)) return []
    curve.push(p)
  }
  if (c.style === 'hybrid' && length >= 24) {
    // Carry the diagonal truss around the bend using the local curve normal.
    const paths: Vec2[][] = []
    for (const dir of [-1, 1]) {
      const end = (dir * length) / 2
      const d = dir * 2.35
      const path = rounded(
        [
          [end, -radius],
          [d - 2, -radius],
          [d + 2, radius],
          [end, radius],
        ],
        2,
      )
      if (dir > 0) path.reverse()
      const right = path.map(([x, y]): Vec2 => {
        const t = x / length + 0.5
        const rise = 4 * bend * length * t * (1 - t)
        const slope = 4 * bend * (1 - 2 * t)
        const offset = y / Math.hypot(1, slope)
        return [
          a[0] - ny * length * t + nx * rise - (nx + ny * slope) * offset,
          a[1] + nx * length * t + ny * rise - (ny - nx * slope) * offset,
        ]
      })
      paths.push(
        right,
        right
          .slice()
          .reverse()
          .map(([x, y]): Vec2 => [-x, y]),
      )
    }
    return paths
  }
  const path: Vec2[] = []
  for (const side of [1, -1]) {
    const section = side === 1 ? curve : curve.slice().reverse()
    for (let j = 0; j < section.length; j++) {
      const [x, y] = section[j]
      const [u, v] = section[Math.max(0, j - 1)],
        [p, q] = section[Math.min(24, j + 1)]
      const angle = Math.atan2(q - v, p - u)
      const t = side === 1 ? j / 24 : 1 - j / 24
      const r =
        radius *
        (c.style === 'stealth'
          ? 1 - 0.45 * t
          : c.style === 'wave'
            ? 0.72 + 0.28 * Math.sin(Math.PI * t)
            : 1)
      const count = j === 24 ? 16 : 1
      for (let k = 0; k < count; k++) {
        const theta = angle - Math.PI / 2 + (k * Math.PI) / count
        path.push([x + r * Math.cos(theta), y + r * Math.sin(theta)])
      }
    }
  }
  return [
    path,
    path
      .slice()
      .reverse()
      .map(([x, y]): Vec2 => [-x, y]),
  ]
}

// Work in the completed post's local frame. Stay within the old capsule
// (3.8 mm radius), including on sloping outboard mounts.
export function sportVents(a: Vec2, b: Vec2, style: Config['style']): Vec2[][] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length
  const half = length / 2
  const contours: Vec2[][] = []
  if (style === 'stealth') {
    // Two swept vents separated by a parallel diagonal rib.
    for (const dir of [-1, 1]) {
      const cell = rounded(
        [
          [-1.4, -3.35],
          [half - 3.7, -3.35],
          [half - 0.8, 3.35],
          [1.5, 3.35],
        ],
        0.85,
      )
      contours.push(
        cell.map(([u, v]): Vec2 => [half + dir * (u - half), dir * v]),
      )
    }
  } else {
    const path = rounded(
      [
        [-3, -3.75],
        [length + 3, -3.75],
        [length + 3, 3.75],
        [-3, 3.75],
      ],
      4.1,
    )
    contours.push(
      path.map(([u, v]): Vec2 => {
        const t = (u + 3) / (length + 6)
        const phase = 2 * Math.PI * t
        if (style === 'wave')
          return [
            u,
            v * (0.78 + 0.12 * Math.cos(2 * phase)) + 0.95 * Math.sin(phase),
          ]
        return [u, v * (1 - 0.32 * t)]
      }),
    )
  }
  return contours.flatMap((contour) => {
    const right = contour.map(([u, v]): Vec2 => [
      a[0] + u * dx - v * dz,
      a[1] + u * dz + v * dx,
    ])
    return [
      right,
      right
        .slice()
        .reverse()
        .map(([x, y]): Vec2 => [-x, y]),
    ]
  })
}

// Split the Sport leg along the existing slot axis. The two lobes share
// an oblique web and fit inside the original 7.6 mm wide clearance envelope.
export function lobes(a: Vec2, b: Vec2): Vec2[][] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length
  const half = length / 2
  const result: Vec2[][] = []
  for (const dir of [-1, 1]) {
    const path = rounded(
      [
        [-3, -3.65],
        [half - 4.3, -3.65],
        [half - 1.6, 3.65],
        [-3, 3.65],
      ],
      3.5,
    )
    const right = path.map(([u, v]): Vec2 => {
      const x = half + dir * (u - half),
        y = dir * v
      return [a[0] + x * dx - y * dz, a[1] + x * dz + y * dx]
    })
    result.push(
      right,
      right
        .slice()
        .reverse()
        .map(([x, y]): Vec2 => [-x, y]),
    )
  }
  return result
}

// Two staggered rows aligned with the Sport post.
export function sportCells(a: Vec2, b: Vec2) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length
  const pitch = 8.35
  const shape = rounded(hexagon(3.15, 3.55), 0.25)
  return cells(length - 3, pitch, false, 3.55).flatMap(([x, y]) => {
    const right = shape.map(([u, v]): Vec2 => [
      a[0] + dx * (x + 1.5 + u) - dz * (y + v),
      a[1] + dz * (x + 1.5 + u) + dx * (y + v),
    ])
    return [
      right,
      right
        .slice()
        .reverse()
        .map(([x, y]): Vec2 => [-x, y]),
    ]
  })
}
