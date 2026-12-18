export type Board = {
  id: string
  brand: string
  name: string
  logo?: string
  modelLogo?: string
  spacing: number
  bore?: number
  reference?: { models: string; source: string; manufacturer: boolean }
}
// Model lists and spacing data have different sources. Never infer a bore from a bolt thread.
function range(
  brand: string,
  logo: string,
  spacing: number,
  models: string,
  names: string[],
  year?: number,
): Board[] {
  const manufacturer = brand === 'ROODE'
  const source = manufacturer
    ? 'https://www.roodeboards.com/pages/faq'
    : 'https://wow-group.net/pages/size-compatibility'
  return names.map((model) => {
    const name = year ? model + ' ' + year : model
    return {
      id: (brand + '-' + name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      brand,
      name,
      spacing,
      logo: 'brands/' + logo,
      reference: { models, source, manufacturer },
    }
  })
}
export const catalog = [
  ...range(
    'Cabrinha',
    'cabrinha.png',
    170,
    'https://www.cabrinha.com/collections/twin-tips',
    [
      'Ace',
      'Ace Apex',
      'Spectrum',
      'Stylus',
      'Vapor',
      'Vapor Apex',
      'XCal',
      'XCal Apex',
    ],
    2026,
  ),
  ...range(
    'CORE',
    'core.png',
    200,
    'https://corekites.com/de/kite/boards/uebersicht',
    ['Choice 7', 'Era', 'Fusion 7'],
  ),
  ...range(
    'CrazyFly',
    'crazyfly.ico',
    180,
    'https://www.crazyflykites.com/boards',
    [
      'Acton',
      'Cruiser LW',
      'Raptor',
      'Raptor Extreme',
      'Raptor LTD',
      'Raptor LTD Neon',
    ],
  ),
  ...range(
    'Duotone',
    'duotone.png',
    180,
    'https://www.duotonesports.com/en/uk/kiteboarding/stories/stories/behind-the-design-on-the-2026-twintip-range',
    [
      'Jaime',
      'Jaime SLS',
      'Select',
      'Shred',
      'Soleil',
      'Team Series Big Air SLS',
    ],
    2026,
  ),
  ...range(
    'Eleveight',
    'eleveight.png',
    200,
    'https://eleveight.world/kite/boards/twintips/',
    [
      'Ignition V6',
      'Master V9',
      'Master C+ V8',
      'Master S V6',
      'Process V10',
      'Process C+ V7',
      'Stellar V3',
    ],
  ),
  ...range(
    'Flysurfer',
    'flysurfer.png',
    200,
    'https://flysurfer.com/products/boards/',
    ['Radical 9', 'Shot 2', 'Stage 2', 'Trip 3'],
  ),
  ...range(
    'F-One',
    'fone.ico',
    205,
    'https://www.f-one.world/en/kite/twintip',
    ['Big One', 'One', 'Spark', 'Spark Carbon', 'Trax', 'WTF'],
  ),
  ...range(
    'Lieuwe',
    'lieuwe.png',
    180,
    'https://lieuweboards.com/collections/twintip-kiteboard-types',
    ['Falcon', 'Shotgun', 'Shotgun Air'],
  ),
  ...range(
    'Naish',
    'naish.png',
    215,
    'https://www.naish.com/collections/twintips',
    [
      'Alana',
      'Alana Nvision',
      'Monarch',
      'Monarch Nvision',
      'Motion',
      'Motion Nvision',
      'Traverse EJ',
    ],
    2026,
  ),
  ...range(
    'North',
    'north.svg',
    170,
    'https://northactionsports.com/collections/twintips',
    ['Atmos', 'Atmos Ultra', 'Prime'],
    2026,
  ),
  ...range(
    'North',
    'north.svg',
    170,
    'https://northactionsports.com/collections/twintips',
    ['Focus Hybrid', 'Trace'],
    2025,
  ),
  ...range(
    'Reedin',
    'reedin.png',
    200,
    'https://reedin.com/products/spaceagency/',
    ['SpaceAgency'],
    2026,
  ),
  ...range(
    'Reedin',
    'reedin.png',
    200,
    'https://reedin.com/products/super-e/',
    ['Super E'],
    2026,
  ),
  ...range(
    'ROODE',
    'roode.png',
    180,
    'https://www.roodeboards.com/collections/twintips',
    ['Silica', 'Silica Zero', 'Graphite'],
  ),
]
export const brands = catalog.filter(
  (b, i) => catalog.findIndex((row) => row.brand === b.brand) === i,
)
export function findBoards(query: string, brand: string) {
  const clean = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '')
  return catalog.filter(
    (b) =>
      (!brand || b.brand === brand) &&
      clean(b.brand + b.name).includes(clean(query)),
  )
}
export const boards: Board[] = [
  ...catalog,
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
export const modes = ['inlay', 'engrave', 'raised'] as const
export type Label = { text: string; mode: (typeof modes)[number] }
export const limits = {
  spacing: [160, 220],
  bore: [4, 9],
  gap: [50, 110],
  diameter: [26, 34],
  length: [92, 120],
} as const
export const handles = {
  classic: 'Classic',
  sport: 'Sport',
  ergo: 'Ergo',
  z: 'Z-Handle',
  simple: 'Simple',
} as const
export const slotTravel = 10
export const simpleDefaults = {
  gap: 26,
  diameter: 10,
  externalFeet: true,
  slots: false,
  hybrid: false,
}
export function simpleLength(c: Config) {
  return c.spacing - (c.mount === 'slot' ? slotTravel : 0) - 70
}
export const simpleLimits = {
  ...limits,
  gap: [20, 75],
  diameter: [10, 18],
  length: [80, 150],
} as const
export function simpleSettings(c: Config) {
  const { gap, diameter, length, externalFeet, slots, hybrid } = c
  return { gap, diameter, length, externalFeet, slots, hybrid }
}
export const styles = ['stealth', 'wave', 'cnc', 'hybrid'] as const
export const typefaces = {
  roboto: 'Roboto',
  russo: 'Russo One',
  oswald: 'Oswald',
  slab: 'Roboto Slab',
} as const
export type Typeface = keyof typeof typefaces
export const letterLimits = {
  letterHeight: [3, 11],
  engraveDepth: [0.4, 5],
  inlayDepth: [0.4, 5],
  reliefHeight: [0.4, 3],
} as const
export const letterDefaults = {
  letterHeight: null,
  engraveDepth: 1.5,
  inlayDepth: 1.5,
  reliefHeight: 1,
}
export const profileKey = {
  inlay: 'inlayDepth',
  engrave: 'engraveDepth',
  raised: 'reliefHeight',
} as const
export type Config = {
  version: 9
  letterHeight: number | null
  engraveDepth: number
  inlayDepth: number
  reliefHeight: number
  font: Typeface
  style: 'base' | (typeof styles)[number]
  zProfile: 'smooth' | 'angular'
  sensor: boolean
  externalFeet: boolean
  handle: keyof typeof handles
  mount: 'round' | 'slot'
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
  labels: { top: Label }
}
export const initial: Config = {
  version: 9,
  ...letterDefaults,
  font: 'roboto',
  style: 'base',
  zProfile: 'smooth',
  sensor: false,
  externalFeet: false,
  handle: 'classic',
  mount: 'round',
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
  },
}
export function selectBoard(id: string): Partial<Config> {
  const row = boards.find((b) => b.id === id)
  return row
    ? {
        board: id,
        spacing: row.reference && !row.reference.manufacturer ? 0 : row.spacing,
        bore: row.bore ?? 0,
        spacingManual: false,
        boreManual: !row.bore,
      }
    : { board: 'custom', spacingManual: true, boreManual: true }
}
export function validate(c: Config) {
  if (
    !c ||
    c.version !== 9 ||
    typeof c.font !== 'string' ||
    !Object.prototype.hasOwnProperty.call(typefaces, c.font) ||
    (c.style !== 'base' && !styles.includes(c.style)) ||
    !['smooth', 'angular'].includes(c.zProfile) ||
    typeof c.sensor !== 'boolean' ||
    typeof c.externalFeet !== 'boolean' ||
    !Object.keys(handles).includes(c.handle) ||
    !['round', 'slot'].includes(c.mount) ||
    ![...boards.map((b) => b.id), 'custom'].includes(c.board)
  )
    return 'version'
  const ref = boards.find((b) => b.id === c.board)?.reference
  if (
    ref &&
    (!c.boreManual || (!ref.manufacturer && !c.spacingManual && c.spacing > 0))
  )
    return 'version'
  if (c.angle !== (c.handle === 'z' ? 90 : 0)) return 'angle'
  if (c.handle === 'simple' && !c.externalFeet) return 'version'
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const [min, max] = (c.handle === 'simple' ? simpleLimits : limits)[key]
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
  {
    const l = c.labels?.top
    if (
      !l ||
      typeof l.text !== 'string' ||
      !modes.includes(l.mode) ||
      !/^[a-zA-Zа-яА-ЯёЁ0-9 .+_-]{0,16}$/.test(l.text)
    )
      return 'text'
  }
  for (const key of Object.keys(
    letterLimits,
  ) as (keyof typeof letterLimits)[]) {
    const value = c[key]
    if (key === 'letterHeight' && value === null) continue
    const [min, max] = letterLimits[key]
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < min ||
      value > max
    )
      return key
  }
  const travel = c.mount === 'slot' ? slotTravel : 0
  if (c.handle === 'simple' && c.length !== simpleLength(c)) return 'length'
  if (
    c.handle !== 'simple' &&
    c.angle === 0 &&
    (c.spacing - travel - c.length) / 2 < c.diameter / 2 + 8
  )
    return 'bolt'
  return ''
}
export function parseConfig(raw: string): Config {
  const c = JSON.parse(raw)
  if (c?.version === 1) {
    c.version = 2
    c.handle = c.angle === 90 ? 'z' : 'classic'
    c.mount = 'round'
  }
  if (c?.version === 2) {
    c.version = 3
    c.sensor = false
    c.externalFeet = false
  }
  if (c?.version === 3) {
    c.version = 4
    c.zProfile = 'smooth'
  }
  if (c?.version === 4) {
    c.version = 5
    c.style = 'base'
  }
  if (c?.version === 5) {
    c.version = 6
    if (c.style === 'sport') c.style = 'wave'
  }
  if (c?.version === 6) c.version = 7
  if (c?.version === 7) {
    c.version = 8
    c.font = 'roboto'
  }
  if (c?.version === 8) {
    Object.assign(c, letterDefaults)
    c.version = 9
  }
  const error = validate(c)
  if (error) throw Error(error)
  // Only retain known keys when importing untrusted documents.
  const result = { ...initial }
  for (const key of Object.keys(initial) as (keyof Config)[])
    Object.assign(result, { [key]: c[key] })
  const { body, pad, ink } = result.colors
  result.colors = { body, pad, ink }
  // Legacy side labels must not reappear in saved projects.
  const { text, mode } = c.labels.top
  result.labels = { top: { text, mode } }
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
