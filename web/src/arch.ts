import { crown } from './windows.ts'
import { simpleLength, type Config } from './config.ts'

// Sections run from the left foot to the right foot in the XZ plane.
// Each section joins the outside and inside outlines with rounded edges.
export type Section = [
  outerX: number,
  outerZ: number,
  innerX: number,
  innerZ: number,
  halfWidth: number,
  offsetY?: number,
  corner?: number,
  legPosition?: number,
  trailingCorner?: number,
]
// Sample both rails at the same positions. Extra sections on the straight
// part allow a pocket to end before either the mounting block or the elbow.
function straight(
  half: Section[],
  start: Section,
  end: Section,
  reverse = false,
) {
  for (let i = 0; i < 32; i++) {
    const t = i / 32
    half.push(
      [0, 1, 2, 3, 4, 5, 6]
        .map((k) => start[k]! * (1 - t) + end[k]! * t)
        .concat(reverse ? 1 - t : t) as Section,
    )
  }
}
// Model the right half in grip coordinates. After the 90° turn, +Y is
// the board's -X. The two sides are related by a half turn about Z.
function transverse(c: Config, travel: number, top: number) {
  const cnc = c.style === 'cnc',
    stealth = c.style === 'stealth'
  const angular =
    cnc || stealth || (c.style === 'base' && c.zProfile === 'angular')
  const reach = c.spacing / 2 - (c.externalFeet ? 26 + travel : 0)
  const footDepth = c.externalFeet ? 13 : 14 + travel
  const shoulder = c.length / 2 - 9
  const bottom = c.gap + (c.fingers ? 3 : 0)
  const width = c.sensor ? 14.5 : c.diameter / 2
  const corner = c.sensor
    ? 3
    : cnc
      ? 2.5
      : stealth
        ? width - 6
        : angular
          ? 4
          : width - 6
  const half: Section[] = []
  for (let i = 0; i <= 72; i++) {
    const x = (shoulder * i) / 72
    const wave =
      c.fingers && x < 31.5 ? 1.5 * (1 + Math.cos((2 * Math.PI * x) / 21)) : 0
    half.push([x, top + crown(c, x), x, bottom - wave, width, 0, corner])
  }
  const foot: Section = [15, 10, -15, 10, footDepth, reach, angular ? 3 : 5]
  if (cnc || stealth) {
    const outer = shoulder + (cnc ? 34 : 37)
    const inner = shoulder + (cnc ? 11 : 17)
    const bevel = cnc ? 3 : 7
    half.push(
      [outer - (cnc ? 10 : 24), top, shoulder + 7, bottom, width, 0, corner],
      [
        outer,
        top - (cnc ? 7 : 22),
        inner,
        bottom - (cnc ? 4 : 9),
        14,
        reach * 0.09,
        bevel,
      ],
    )
    straight(
      half,
      [
        // Keep the full CNC strut width under the two rows of cells.
        outer - (stealth ? 5 : 0),
        bottom - 13,
        inner,
        bottom - 13,
        14,
        reach * 0.28,
        bevel,
      ],
      foot,
      true,
    )
    half.push(foot)
  } else if (angular) {
    // Paired bevels on both edges of the elbow and a straight main strut.
    half.push(
      [shoulder + 18, top, shoulder + 8, bottom, width, 0, corner],
      [shoulder + 35, top - 14, shoulder + 17, bottom - 7, 14, reach * 0.12, 4],
      [
        shoulder + 35,
        bottom - 11,
        shoulder + 17,
        bottom - 11,
        13,
        reach * 0.29,
        4,
      ],
      foot,
    )
  } else {
    const center = bottom - 9
    const outer = top - center
    const hybrid = c.style === 'hybrid'
    const racing = c.style === 'wave'
    // Keep both elbow endpoints tangent while changing the shoulder outline.
    const bulge = hybrid ? 6 : racing ? -5 : 0
    // Elliptical inside return opens the throat without moving the grip
    // or the outside rail. Continue its tangent into the upper strut.
    const throat = hybrid ? 15 : racing ? 12 : 14
    // The offset vanishes at both ends of the arc.
    for (let i = 1; i <= 36; i++) {
      const t = i / 36,
        a = (t * 2 * Math.PI) / 3
      const s = Math.sin(a),
        k = Math.cos(a)
      half.push([
        shoulder + outer * s + bulge * Math.sin(Math.PI * t) ** 2,
        center + outer * k,
        shoulder + throat * s,
        center + 9 * k,
        width + (13 - width) * t * t,
        reach * 0.27 * t * t,
        corner + (10 - corner) * t * t,
      ])
    }
    const start = half[half.length - 1]
    // Continue along the tangent before easing into the mounting block.
    const tangent = Math.min(16, (start[1] - 10) * 0.4)
    const control = [
      start[0] - tangent * 0.5,
      start[1] - (tangent * Math.sqrt(3)) / 2,
      start[2] - (tangent * throat) / 18,
      start[3] - (tangent * Math.sqrt(3)) / 2,
      13,
      reach * 0.43,
      10,
    ]
    const base = [15, 16, -15, 16, footDepth, reach, 5]
    for (let i = 1; i <= 24; i++) {
      const t = i / 24,
        u = 1 - t
      const section = start.map(
        (p, j) =>
          u ** 3 * p! +
          3 * u * u * t * control[j] +
          3 * u * t * t * base[j] +
          t ** 3 * foot[j]!,
      ) as Section
      if (c.style === 'hybrid') {
        section[0] += 5 * Math.sin(Math.PI * t) ** 2
        section[6] = section[6]! - 3 * Math.sin(Math.PI * t) ** 2
      }
      if (c.style === 'wave') {
        // End the sweep before the strut enters the screw channel.
        const sweep = t < 0.5 ? 2.5 * Math.sin(2 * Math.PI * t) ** 2 : 0
        section[0] -= sweep
        section[2] -= sweep
        section[6] = section[6]! - 2 * Math.sin(Math.PI * t)
      }
      section[7] = 1 - t
      half.push(section)
    }
  }
  // Only the trailing corner crosses the counterbore as the strut
  // moves diagonally. Ease it back to its normal radius above the hole.
  if (!c.externalFeet) {
    for (const section of half) {
      const offset = section[5] ?? 0
      const t = Math.max(0, Math.min(1, (offset / reach - 0.6) / 0.28))
      const old = section[6] ?? corner
      section[8] = old + (13 - old) * t * t * (3 - 2 * t)
    }
    // Keep the bottom of the block vertical below the transition.
    const base = angular ? 3 : 5
    for (const t of [0.8, 0.5, 0.2, 0]) {
      const z = 6.5 + 3.5 * t
      half.push([
        15,
        z,
        -15,
        z,
        footDepth,
        reach,
        base,
        0,
        base + (13 - base) * t * t * (3 - 2 * t),
      ])
    }
  }
  half.push([15, 0, -15, 0, footDepth, reach, angular ? 3 : 5])
  return {
    window: undefined,
    legs: half.slice(),
    mesh: loft(
      (angular ? bevelElbows(half) : half).reverse(),
      angular || c.style === 'hybrid' ? 1 : c.externalFeet ? 8 : 16,
      corner,
      false,
    ),
  }
}

// Set back each side of the three breaks between grip and Z strut.
// Interpolate whole sections so both rails stay paired on the skew elbow.
function bevelElbows(half: Section[]) {
  const first = half.findIndex((s) => s[5]! > 0) - 1
  return half.flatMap((s, i): Section[] => {
    if (i < first || i > first + 2) return [s]
    return [half[i - 1], half[i + 1]].map((other) => {
      const distance = Math.hypot(
        s[0] - other[0],
        s[1] - other[1],
        s[5]! - other[5]!,
      )
      const t = Math.min(0.25, 0.4 / distance)
      return Array.from({ length: 9 }, (_, j) => {
        const a = s[j] ?? (j === 8 ? s[6]! : 0)
        const b = other[j] ?? (j === 8 ? other[6]! : 0)
        return a + (b - a) * t
      }) as Section
    })
  })
}

// Low bridge with 10 mm uprights and seven scallop crests. The grip span
// follows the mounting pattern, leaving the same bend at both ends.
function simple(c: Config, top: number) {
  const L = simpleLength(c) / 2
  const w = c.sensor ? 14.5 : 12.5
  const angular = c.style === 'stealth' || c.style === 'cnc'
  const corner =
    c.style === 'stealth'
      ? 3.8
      : c.style === 'cnc'
        ? 1.5
        : c.style === 'hybrid'
          ? 3
          : 2.5
  const knee = Math.max(11, c.gap - 15)
  // Place the breaks on the sampled sections to keep each bevel planar.
  const facet = (u: number) => {
    if (c.style === 'cnc') return u <= 0.5 ? 0.38 * u : 0.19 + 1.62 * (u - 0.5)
    if (u < 0.1875) return u * 0.4
    if (u < 0.8125) return 0.075 + (u - 0.1875) * 1.12
    return 0.775 + (u - 0.8125) * 1.2
  }
  const half: Section[] = [[L + 25, 0, L + 15, 0, w, 0, corner]]
  for (let i = 0; i < 32; i++) {
    const t = i / 32,
      a = (t * Math.PI) / 2
    const x = angular ? 1 - facet(t) : Math.cos(a)
    const h = angular ? facet(1 - t) : 1 - Math.sin(a)
    const sweep =
      Math.sin(Math.PI * t) ** 2 *
      (c.style === 'wave'
        ? -2.2 * Math.sin(2 * Math.PI * t)
        : c.style === 'hybrid'
          ? 2.45
          : 0)
    const radius =
      c.style === 'hybrid'
        ? corner + (4.1 - corner) * Math.sin(t * Math.PI) ** 2
        : corner
    half.push([
      L + 25 * x + sweep,
      top - (top - knee) * h,
      L + 15 * x + sweep,
      c.gap - (c.gap - knee) * h,
      w,
      0,
      radius,
      t,
    ])
  }
  for (let i = 0; i <= 96; i++) {
    const x = L * (1 - i / 96)
    const relief = c.fingers ? 2 * (1 - Math.cos((6 * Math.PI * i) / 96)) : 0
    half.push([x, top + crown(c, x), x, c.gap + relief, w, 0, corner])
  }
  return {
    window: undefined,
    legs: half.slice(),
    mesh: loft(
      half,
      angular || c.style === 'hybrid' ? 1 : 6,
      corner,
      c.style === 'wave',
    ),
  }
}

// Reach and angular knee offsets in mm. Rise, lean and taper are ratios.
const standardRails = {
  classic: {
    outerReach: 12,
    innerReach: 9,
    innerLean: 0.61,
    outerRise: 0.64,
    innerRise: 0.64,
    base: 0.42,
    wave: 0.42 + 0.06,
    hybrid: 0.42 + 0.3,
    cnc: 29,
    stealth: 41,
  },
  sport: {
    outerReach: 18,
    innerReach: 19,
    innerLean: 0,
    outerRise: 0.68,
    innerRise: 0.81,
    base: 0.8,
    wave: 0.8 - 0.18,
    hybrid: 1,
    cnc: 29,
    stealth: 41,
  },
  ergo: {
    outerReach: 27,
    innerReach: 12,
    innerLean: 0.37,
    outerRise: 0.79,
    innerRise: 0.81,
    base: 0.98,
    wave: 0.98 - 0.18,
    hybrid: 1,
    cnc: 29,
    stealth: 41,
  },
}
const integratedRails = {
  classic: {
    ...standardRails.classic,
    outerReach: 22,
    innerReach: 14,
    innerLean: 0.32,
    outerRise: 0.72,
    innerRise: 0.75,
    base: 0.73,
    wave: 0.79,
    hybrid: 0.68,
  },
  sport: {
    ...standardRails.sport,
    outerReach: 23,
    innerLean: 0.14,
    base: 0.66,
    wave: 0.55,
    hybrid: 0.82,
    cnc: 34,
    stealth: 37,
  },
  ergo: {
    ...standardRails.ergo,
    innerReach: 16,
    innerLean: 0.22,
    base: 0.83,
    wave: 0.72,
    hybrid: 0.94,
    cnc: 32,
    stealth: 38,
  },
}

export function arch(c: Config, travel: number, top: number) {
  if (c.handle === 'simple') return simple(c, top)
  if (c.handle === 'z') return transverse(c, travel, top)
  const sport = c.handle === 'sport',
    ergo = c.handle === 'ergo'
  const H = c.spacing / 2,
    L = c.length / 2
  // Keep the WOO seat and external mounting envelope unchanged.
  const integrated = !c.sensor && !c.externalFeet
  const shoulder = L - (sport || ergo ? 10 : 6)
  const bottom = c.gap + (c.fingers ? 3 : 0)
  const outside = c.externalFeet ? H - travel - 10 : H + 14 + travel,
    inside = H - (c.externalFeet ? 30 : sport ? 29 : ergo ? 18 : 16) - travel
  const width = c.sensor ? 14.5 : ergo ? 15 : 11
  const half: Section[] = [[outside, 0, inside, 0, width]]
  const bez = (a: number, b: number, d: number, e: number, t: number) => {
    const u = 1 - t
    return u * u * u * a + 3 * t * u * u * b + 3 * u * t * t * d + t * t * t * e
  }
  const cnc = c.style === 'cnc',
    stealth = c.style === 'stealth'
  const gripCorner = c.sensor
    ? 3
    : cnc
      ? 2.5
      : stealth
        ? Math.min(width - 6, 7)
        : ergo
          ? 9
          : sport
            ? 5.4
            : 4.5
  // Outer and inner tangents share a parameter, not a radius. The cartridge
  // and external feet use the original rails to preserve their envelopes.
  const profile = integrated
    ? integratedRails[c.handle]
    : standardRails[c.handle]
  const { outerReach, innerReach, innerLean, outerRise, innerRise } = profile
  const taper =
    c.style === 'wave'
      ? profile.wave
      : c.style === 'hybrid'
        ? profile.hybrid
        : profile.base
  if (cnc || stealth) {
    const bevel = cnc ? 3 : Math.min(width - 2, 7)
    const knee = Math.min(
      outside,
      shoulder + (cnc ? profile.cnc : profile.stealth),
    )
    const innerKnee = Math.min(inside, shoulder + (cnc ? 9 : 12))
    straight(
      half,
      [outside, 11, inside, 11, width, 0, bevel],
      [
        knee,
        top - (cnc ? 7 : 26),
        innerKnee,
        bottom - (cnc ? 5 : 10),
        width,
        0,
        bevel,
      ],
    )
    half.push(
      [
        knee,
        top - (cnc ? 7 : 26),
        innerKnee,
        bottom - (cnc ? 5 : 10),
        width,
        0,
        bevel,
      ],
      [
        shoulder + (knee - shoulder) * (cnc ? 0.76 : 0.21),
        top,
        shoulder + (innerKnee - shoulder) * 0.45,
        bottom,
        width,
        0,
        gripCorner,
      ],
    )
  } else
    for (let i = 0; i < 33; i++) {
      const t = i / 33
      const radius =
        c.style === 'hybrid'
          ? gripCorner + (7 - gripCorner) * Math.sin(Math.PI * t) ** 2
          : c.style === 'wave'
            ? gripCorner + (5 - gripCorner) * Math.sin(Math.PI * t)
            : gripCorner
      const sweep =
        c.style === 'wave'
          ? (integrated && !sport && !ergo ? -2.4 : -4) *
            Math.sin(Math.PI * t) ** 2
          : 0
      half.push([
        // On widely spaced outboard feet the outer rail must clear both
        // ends and the middle of the straight lightening slot.
        (sport && c.externalFeet ? 0 : sweep) +
          bez(
            outside,
            outside - (outside - shoulder) * (1 - taper),
            Math.min(outside, L + outerReach),
            shoulder,
            t,
          ),
        bez(11, top * outerRise, top, top, t),
        sweep +
          bez(
            inside,
            inside - (inside - shoulder) * innerLean,
            Math.min(inside, shoulder + innerReach),
            shoulder,
            t,
          ),
        bez(11, bottom * innerRise, bottom, bottom, t),
        ergo && !c.sensor
          ? 15 + t * t * (3 - 2 * t) - 2.5 * Math.sin(Math.PI * t) ** 2
          : width,
        0,
        radius,
        Math.min(1, t * 1.65),
      ])
    }
  // Sample the central grip independently of the shoulders so the lowest
  // finger ridge stays at the requested clearance, including at X = 0.
  for (let i = 0; i <= 72; i++) {
    const x = shoulder * (1 - i / 72)
    const wave =
      c.fingers && x < 31.5 ? 1.5 * (1 + Math.cos((2 * Math.PI * x) / 21)) : 0
    half.push([
      x,
      top + crown(c, x),
      x,
      bottom - wave,
      ergo && !c.sensor
        ? 16 + 2 * Math.sin((Math.PI * x) / shoulder) ** 2
        : width,
    ])
  }
  // Keep the 15 mm counterbore on a flat face with 0.5 mm spare per
  // side. Crossing the two outer bevels creates peaks in the screw lip.
  const protectFace = (stealth && !ergo) || c.style === 'hybrid'
  const face = protectFace && !c.externalFeet ? 8 : 0
  // A short grip on widely spaced inserts can also lean inwards. Read both
  // rails at the height of each end of the window, before loft reverses half.
  function centre(height: number) {
    function rail(axis: 0 | 2) {
      const z = axis === 0 ? 1 : 3
      const i = half.findIndex((s) => s[z] >= height)
      if (i < 1) throw Error('mesh:body')
      const a = half[i - 1],
        b = half[i]
      const f = (height - a[z]) / (b[z] - a[z])
      return a[axis] + (b[axis] - a[axis]) * f
    }
    return (rail(0) + rail(2)) / 2
  }
  const window =
    sport && c.slots
      ? (() => {
          const x = H - travel - 17
          const limit = (h: number, target: number) =>
            c.externalFeet ? centre(h) : Math.min(target, centre(h))
          const start = limit(c.gap * 0.36, x)
          const end = limit(c.gap * 0.74, x - 2 - Math.max(0, x - L - 10) * 0.1)
          return [
            [start, c.gap * 0.36],
            [end, c.gap * 0.74],
          ] as const
        })()
      : undefined
  return {
    legs: half.slice(),
    mesh: loft(
      half,
      cnc || stealth || c.style === 'hybrid' ? 1 : 6,
      gripCorner,
      c.style === 'wave',
      face,
      shoulder,
      // Slot travel brings the counterbore under the Wave recess.
      // Keep 2 mm between the 7.5 mm channel and the recessed side.
      integrated && !ergo && travel ? width - 7.5 - 2 : 2.5,
    ),
    window,
  }
}
function loft(
  half: Section[],
  steps: number,
  defaultRadius: number,
  detail: boolean,
  minOuterHalfFace = 0,
  shoulder = 0,
  recessDepth = 2.5,
) {
  const rings: Section[] = [
    ...half
      .slice(0, -1)
      .map(([a, b, d, e, w, y = 0, r, t, trailing]): Section => [
        -a,
        b,
        -d,
        e,
        w,
        -y,
        r,
        t,
        trailing,
      ]),
    ...half.reverse(),
  ]
  const vertices: number[] = [],
    indices: number[] = []
  const stride = 4 * (steps === 1 ? 4 : steps + 1) + (detail ? 14 : 0)
  for (const [
    x,
    z,
    u,
    v,
    width,
    offset = 0,
    corner = defaultRadius,
    t = 0,
    trailing,
  ] of rings) {
    const len = Math.hypot(x - u, z - v)
    const innerRadius = Math.min(corner, len / 2 - 0.8)
    const point = (across: number, y: number) =>
      vertices.push(
        u + ((x - u) * across) / len,
        y + offset,
        v + ((z - v) * across) / len,
      )
    for (let q = 0; q < 4; q++) {
      const outerLeg = (q === 0 || q === 3) && Math.abs(x) > shoulder
      const trailingRadius =
        trailing === undefined
          ? innerRadius
          : Math.min(trailing, len / 2 - 0.8, width - 0.5)
      const radius =
        q === (offset > 0 ? 1 : 2)
          ? trailingRadius
          : outerLeg && minOuterHalfFace
            ? Math.min(innerRadius, width - minOuterHalfFace)
            : innerRadius
      if (steps === 1) {
        // Break both edges of the large diagonal facet, leaving the
        // central face flat. Limit the setback on narrow lands.
        const b = Math.min(
          0.4,
          (len / 2 - radius) * 0.35,
          (width - radius) * 0.45,
        )
        const d = b * Math.SQRT1_2
        const sx = q === 0 || q === 3 ? 1 : -1,
          sy = q < 2 ? 1 : -1
        const facet = [
          [radius, -b],
          [radius - d, d],
          [d, radius - d],
          [-b, radius],
        ]
        if (q % 2) facet.reverse()
        for (const [a, h] of facet)
          point(
            (sx > 0 ? len : 0) + sx * (a - radius),
            sy * (width - radius + h),
          )
      } else
        for (let i = 0; i <= steps; i++) {
          const theta = ((q + i / steps) * Math.PI) / 2
          const across =
            (q === 0 || q === 3 ? len - radius : radius) +
            radius * Math.cos(theta)
          const y =
            (q < 2 ? 1 : -1) * (width - radius) + radius * Math.sin(theta)
          point(across, y)
        }
      if (detail && (q === 0 || q === 2)) {
        // Recesses run on the broad faces, not across the printed grip or feet.
        const sign = q === 0 ? 1 : -1
        const wave = Math.sin(Math.PI * t)
        const cut = wave * wave
        const middle = 0.5 + 0.15 * Math.sin(2 * Math.PI * t)
        const span = 0.13 + 0.16 * wave
        for (let j = -3; j <= 3; j++) {
          const ratio = middle - (sign * span * j) / 3
          const depth = (recessDepth * (1 + Math.cos((Math.PI * j) / 3))) / 2
          const inner = sign * offset > 0 ? trailingRadius : innerRadius
          const outer = q === 0 ? radius : innerRadius
          point(
            inner + (len - inner - outer) * ratio,
            sign * (width - cut * depth),
          )
        }
      }
    }
  }
  const last = (rings.length - 1) * stride
  for (let j = 0; j < stride; j++) {
    const next = (j + 1) % stride
    for (let k = 0; k < last; k += stride) {
      const a = k + j,
        b = k + next
      indices.push(a, a + stride, b, b, a + stride, b + stride)
    }
    if (j > 0 && next !== 0)
      indices.push(0, j, next, last, last + next, last + j)
  }
  return {
    numProp: 3,
    vertProperties: new Float32Array(vertices),
    triVerts: new Uint32Array(indices),
  }
}
