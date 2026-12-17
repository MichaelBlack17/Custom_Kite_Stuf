export function hex(rgb: ArrayLike<number>) {
  return (
    '#' + [0, 1, 2].map((i) => rgb[i].toString(16).padStart(2, '0')).join('')
  )
}

function linear(channel: number) {
  const v = channel / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

// Compare shades in OKLab, but keep the original sRGB samples for paint.
function shade(rgb: number[], weight: number) {
  const [r, g, b] = rgb.map(linear)
  const l = Math.cbrt(0.41222147 * r + 0.53633254 * g + 0.05144599 * b)
  const m = Math.cbrt(0.2119035 * r + 0.68069955 * g + 0.10739696 * b)
  const s = Math.cbrt(0.08830246 * r + 0.28171884 * g + 0.6299787 * b)
  const a = 1.9779985 * l - 2.4285922 * m + 0.4505937 * s
  const y = 0.025904 * l + 0.7827718 * m - 0.8086758 * s
  return {
    weight,
    color: hex(rgb),
    light: 0.2104543 * l + 0.7936178 * m - 0.004072 * s,
    a,
    y,
    chroma: Math.hypot(a, y),
    hue: Math.atan2(y, a),
    luminance: 0.2126 * r + 0.7152 * g + 0.0722 * b,
  }
}
type Shade = ReturnType<typeof shade>
function distance(p: Shade, q: Shade) {
  return (p.light - q.light) ** 2 + (p.a - q.a) ** 2 + (p.y - q.y) ** 2
}
function contrast(p: Shade, q: Shade) {
  const x = p.luminance + 0.05,
    y = q.luminance + 0.05
  return Math.max(x / y, y / x)
}

export function photoPalette(pixels: Uint8ClampedArray) {
  // Bound the number of bins even on a noisy photograph. Weight by opacity.
  const bins = new Map<
    number,
    { sum: number[]; weight: number; best: number; sample: number[] }
  >()
  let total = 0
  const key = (i: number) =>
    (pixels[i] >> 4) * 256 + (pixels[i + 1] >> 4) * 16 + (pixels[i + 2] >> 4)
  for (let i = 0; i < pixels.length; i += 4) {
    const w = pixels[i + 3]
    if (!w) continue
    const k = key(i)
    let bin = bins.get(k)
    if (!bin) {
      bin = { sum: [0, 0, 0], weight: 0, best: Infinity, sample: [] }
      bins.set(k, bin)
    }
    for (let j = 0; j < 3; j++) bin.sum[j] += pixels[i + j] * w
    bin.weight += w
    total += w
  }
  if (!total) throw Error('photo')
  // Pick a real pixel nearest each bin centre rather than a synthetic average.
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue
    const bin = bins.get(key(i))!
    let d = 0
    for (let j = 0; j < 3; j++)
      d += (pixels[i + j] - bin.sum[j] / bin.weight) ** 2
    if (d < bin.best) {
      bin.best = d
      bin.sample = [pixels[i], pixels[i + 1], pixels[i + 2]]
    }
  }
  const groups: Shade[] = []
  const byArea = (a: Shade, b: Shade) => b.weight - a.weight
  for (const item of [...bins.values()]
    .map((b) => shade(b.sample, b.weight))
    .sort(byArea)) {
    const near = groups.find((g) => distance(g, item) < 0.075 ** 2)
    if (near) near.weight += item.weight
    else groups.push(item)
  }
  const main = groups
    .sort(byArea)
    .filter((g, i) => i === 0 || g.weight >= total * 0.005)
    .slice(0, 7)
  const body = main[0]
  const ink = main.reduce((best, p) =>
    contrast(body, p) > contrast(body, best) ? p : best,
  )
  // Favour related hues or neutral neighbours, with a bias toward substantial areas.
  function harmony(p: Shade) {
    const affinity =
      body.chroma < 0.035
        ? Math.min(1, p.chroma * 6)
        : p.chroma < 0.035
          ? 0.5
          : (1 + Math.cos(p.hue - body.hue)) / 2
    return (
      affinity +
      Math.sqrt(p.weight / body.weight) * 0.45 +
      Math.min(Math.abs(p.light - body.light), 0.25)
    )
  }
  const pad =
    main
      .filter((p) => p !== body && p !== ink)
      .sort((a, b) => harmony(b) - harmony(a))[0] ?? ink
  return {
    palette: main.map((p) => p.color),
    colors: { body: body.color, pad: pad.color, ink: ink.color },
    contrast: contrast(body, ink),
  }
}
