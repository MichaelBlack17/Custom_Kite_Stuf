export type Board = {
  id: string
  brand: string
  name: string
  logo?: string
  modelLogo?: string
  spacing: number
  bore?: number
}
export const boards: Board[] = [
  {
    id: 'cks01',
    brand: 'CKS',
    name: 'Demo 01',
    logo: 'cks.svg',
    modelLogo: 'wave.svg',
    spacing: 180,
    bore: 6.6,
  },
  {
    id: 'cks02',
    brand: 'CKS',
    name: 'Demo 02',
    logo: 'cks.svg',
    spacing: 200,
    bore: 6.6,
  },
  { id: 'test', brand: 'LAB', name: 'Demo 03', spacing: 170 },
]
export function resolveBrand(brand: string) {
  const rows = boards.filter((b) => b.brand === brand)
  return rows.length === 1 ? rows[0] : undefined
}
export const zones = ['top', 'left', 'right'] as const
export const modes = ['inlay', 'engrave', 'raised'] as const
export type Label = { text: string; mode: (typeof modes)[number] }
export const limits = {
  spacing: [160, 220],
  bore: [4, 9],
  gap: [50, 110],
  diameter: [26, 34],
  length: [92, 120],
} as const
export type Config = {
  version: 1
  board: string
  spacing: number
  bore: number
  spacingManual: boolean
  boreManual: boolean
  angle: 0 | 90
  gap: number
  diameter: number
  length: number
  fingers: boolean
  slots: boolean
  hybrid: boolean
  colors: { body: string; pad: string; ink: string }
  labels: Record<(typeof zones)[number], Label>
}
export const initial: Config = {
  version: 1,
  board: 'cks01',
  spacing: 180,
  bore: 6.6,
  spacingManual: false,
  boreManual: false,
  angle: 0,
  gap: 73,
  diameter: 30,
  length: 110,
  fingers: true,
  slots: true,
  hybrid: true,
  colors: { body: '#ff6716', pad: '#182638', ink: '#fff5da' },
  labels: {
    top: { text: 'CKS', mode: 'inlay' },
    left: { text: '', mode: 'raised' },
    right: { text: '', mode: 'raised' },
  },
}
export function selectBoard(id: string): Partial<Config> {
  const row = boards.find((b) => b.id === id)
  return row
    ? {
        board: id,
        spacing: row.spacing,
        bore: row.bore ?? 0,
        spacingManual: false,
        boreManual: !row.bore,
      }
    : { board: 'custom', spacingManual: true, boreManual: true }
}
export function validate(c: Config) {
  if (
    !c ||
    c.version !== 1 ||
    ![...boards.map((b) => b.id), 'custom'].includes(c.board)
  )
    return 'version'
  if (c.angle !== 0 && c.angle !== 90) return 'angle'
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const [min, max] = limits[key]
    if (!Number.isFinite(c[key]) || c[key] < min || c[key] > max) return key
  }
  if (
    [c.spacingManual, c.boreManual, c.hybrid, c.fingers, c.slots].some(
      (x) => typeof x !== 'boolean',
    )
  )
    return 'version'
  for (const key of ['body', 'pad', 'ink'] as const)
    if (
      typeof c.colors?.[key] !== 'string' ||
      !/^#[a-f0-9]{6}$/i.test(c.colors[key])
    )
      return 'version'
  for (const z of zones) {
    const l = c.labels?.[z]
    if (
      !l ||
      typeof l.text !== 'string' ||
      !modes.includes(l.mode) ||
      !/^[a-zA-Zа-яА-ЯёЁ0-9 .+_-]{0,16}$/.test(l.text)
    )
      return 'text'
  }
  if (c.angle === 0 && c.spacing / 2 - c.length / 2 < c.diameter / 2 + 8)
    return 'bolt'
  return ''
}
export function parseConfig(raw: string): Config {
  const c = JSON.parse(raw)
  const error = validate(c)
  if (error) throw Error(error)
  // Only retain known keys when importing untrusted documents.
  const result = { ...initial }
  for (const key of Object.keys(initial) as (keyof Config)[])
    Object.assign(result, { [key]: c[key] })
  const { body, pad, ink } = result.colors
  result.colors = { body, pad, ink }
  result.labels = Object.fromEntries(
    zones.map((z) => [z, { text: c.labels[z].text, mode: c.labels[z].mode }]),
  ) as Config['labels']
  return result
}
export class Latest {
  revision = 0
  next() {
    return ++this.revision
  }
  accepts(id: number) {
    return this.revision === id
  }
}
