import { restoreProject, projectKey, shareURL, readLink } from './projects.ts'
import { hex, photoPalette } from './palette.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  boards,
  brands,
  findBoards,
  handles,
  styles,
  slotTravel,
  initial,
  limits as standardLimits,
  simpleDefaults,
  simpleLimits,
  simpleLength,
  simpleSettings,
  parseConfig,
  selectBoard,
  validate,
  modes,
  typefaces,
  profileKey,
  letterLimits,
  type Typeface,
  Latest,
  type Config,
  type Board,
} from './config'
import { crown } from './windows'
import { WallCheck } from './WallCheck'
import { partLabel } from './diagnostics'
import type { Mode } from './scene'
import { Viewer } from './Viewer'
import { download, exportFiles } from './files'
import type { Part } from './model'
import './style.css'
import './fonts.css'

const swatches = [
  '#ff6716',
  '#ff3155',
  '#fbc637',
  '#14d8af',
  '#3773fd',
  '#273243',
  '#f6f7fa',
]
function Logo({ board }: { board?: Board }) {
  const [failed, fail] = useState<string[]>([])
  const url = [board?.modelLogo, board?.logo].find(
    (src) => src && !failed.includes(src),
  )
  return url ? (
    <img
      className={board?.reference ? 'brandLogo' : undefined}
      width="40"
      height="23"
      src={url}
      alt=""
      onError={() => fail([...failed, url])}
    />
  ) : null
}
function Seg({
  items,
  value,
  change,
  id,
}: {
  items: string[]
  value: number
  change: (i: number) => void
  id?: string
}) {
  return (
    <div className="segment" id={id}>
      {items.map((s, i) => (
        <button
          key={s}
          aria-pressed={i === value}
          className={i === value ? 'on' : ''}
          onClick={() => change(i)}
        >
          {s}
        </button>
      ))}
    </div>
  )
}
function useBuild(c: Config) {
  const worker = useRef<Worker | null>(null),
    revision = useRef(new Latest())
  const [result, set] = useState<{ key: string; parts: Part[]; error: string }>(
    { key: '', parts: [], error: '' },
  )
  const key = JSON.stringify({ ...c, colors: initial.colors })
  const issue = validate(c)
  useEffect(() => {
    const w = (worker.current = new Worker(
      new URL('./worker.ts', import.meta.url),
      { type: 'module' },
    ))
    let busy = false
    function send() {
      if (!pending.current || busy) return
      busy = true
      w.postMessage(pending.current)
      pending.current = null
    }
    wake.current = send
    w.onmessage = ({ data }) => {
      busy = false
      if (revision.current.accepts(data.id))
        set({ key: data.key, error: data.error || '', parts: data.parts || [] })
      send()
    }
    w.onerror = () => {
      busy = false
      set({ key: 'failed', error: 'mesh', parts: [] })
    }
    return () => w.terminate()
  }, [])
  const pending = useRef<{ id: number; key: string; config: Config } | null>(
      null,
    ),
    wake = useRef(() => {})
  useEffect(() => {
    const id = revision.current.next()
    pending.current = null
    if (issue) return
    const timer = setTimeout(() => {
      pending.current = { id, key, config: JSON.parse(key) }
      wake.current()
    }, 60)
    return () => clearTimeout(timer)
  }, [key, issue])
  const error =
    issue || (result.key === key || result.key === 'failed' ? result.error : '')
  return {
    parts: result.parts,
    error,
    ready: !error && key === result.key && result.parts.length > 0,
  }
}
export default function App() {
  const [saved] = useState(restoreProject)
  const [warning, warn] = useState(saved.warning)
  const [link, setLink] = useState('')
  const [c, set] = useState(saved.config),
    [surf, theme] = useState(location.hash !== '#engineering'),
    [advanced, mode] = useState(false)
  const [en, lang] = useState(false),
    [view, show] = useState<Mode>('assembly'),
    [wire, setWire] = useState(false),
    [dims, measure] = useState(!surf)
  const [dialog, open] = useState(''),
    [message, say] = useState('')
  const [colorKey, target] = useState<keyof Config['colors']>('body')
  const photo = useRef<HTMLCanvasElement>(null),
    [scheme, setScheme] = useState<ReturnType<typeof photoPalette>>(),
    photoRevision = useRef(0),
    [beforePhoto, setBeforePhoto] = useState<Config['colors']>()

  const modal = useRef<HTMLDialogElement>(null)
  const { parts, error, ready } = useBuild(c)
  const incoming = useRef<{ candidate: Config; previous: Config } | null>(null)
  const current = useRef(c)
  useEffect(() => {
    current.current = c
    const load = incoming.current
    if (load && load.candidate === c && error) {
      incoming.current = null
      set(load.previous)
      warn('link')
      return
    }
    if (error && c === saved.config && c !== initial && error !== 'mesh') {
      set(initial)
      warn('invalid')
      return
    }
    if (!ready) return
    incoming.current = null
    try {
      localStorage.setItem(projectKey, JSON.stringify(c))
      warn((old) => (old === 'offline' ? '' : old))
    } catch {
      warn('offline')
    }
  }, [c, ready, error, saved])
  useEffect(() => {
    function receive() {
      if (!location.hash.startsWith('#project')) return
      try {
        const candidate = readLink(location.hash)
        incoming.current = {
          candidate,
          previous: incoming.current?.previous ?? current.current,
        }
        set(candidate)
        warn('')
        open('')
      } catch {
        warn('link')
      }
      // A reload after editing must restore the latest local revision.
      history.replaceState(
        history.state,
        '',
        location.pathname + location.search,
      )
    }
    receive()
    window.addEventListener('hashchange', receive)
    return () => window.removeEventListener('hashchange', receive)
  }, [])
  const simple = c.handle === 'simple'
  const limits = simple ? simpleLimits : standardLimits
  const previous = useRef(simpleSettings(initial))
  const low = useRef({ ...simpleDefaults, length: 110 })
  const [hideCover, setHideCover] = useState(false)
  const visible = useMemo(
    () =>
      hideCover && c.sensor
        ? parts.filter((p) => p.name !== 'sensor-cover')
        : parts,
    [parts, hideCover, c.sensor],
  )
  const t = (ru: string, eng: string) => (en ? eng : ru)
  const title = handles[c.handle]
  const styleNames = {
    stealth: 'Stealth',
    wave: 'Wave',
    cnc: 'CNC',
    hybrid: 'Hybrid',
  }
  const rise = crown(c, 0)
  const perforated = c.slots && !c.sensor
  const styleInfo = {
    stealth: perforated
      ? t(
          'Длинные скосы, широкие фаски и клиновидные окна',
          'Long shoulder cuts, wide bevels and swept windows',
        )
      : t(
          'Длинные скосы и широкие фаски',
          'Long shoulder cuts and wide bevels',
        ),
    wave: perforated
      ? t(
          'Изогнутый хват и волнообразные окна',
          'Arched grip and flowing windows',
        )
      : t(
          'Приталенные стойки и плавный рельеф',
          'Swept arms and flowing contours',
        ),
    cnc: perforated
      ? t(
          'Наклонные соты и гранёные окна',
          'Slanted honeycomb and faceted openings',
        )
      : t(
          'Срезанные углы и рельеф из наклонных сот',
          'Clipped corners and recessed honeycomb',
        ),
    hybrid: perforated
      ? t('Пологий свод и диагональные перемычки', 'Low arch and diagonal ribs')
      : t(
          'Скруглённые плечи и гранёные стойки',
          'Rounded shoulders and faceted struts',
        ),
  }
  const fileTitle =
    c.style !== 'base'
      ? title + '-' + styleNames[c.style]
      : c.angle
        ? title + '-' + c.zProfile
        : title
  const profiles = {
    smooth: t('Плавный', 'Smooth'),
    angular: t('Гранёный', 'Angular'),
  }
  const [query, search] = useState(''),
    [brand, filter] = useState('')
  const results = findBoards(query, brand)
  const board = boards.find((b) => b.id === c.board)
  const label = c.labels.top
  const paintParts = {
    body: t('Корпус', 'Body'),
    pad: t('Накладка', 'Pad'),
    ink: t('Надпись', 'Lettering'),
  }
  const mm = t('мм', 'mm')
  const names = {
    spacing: t('Межосевое расстояние', 'Bolt spacing'),
    bore:
      c.mount === 'slot'
        ? t('Ширина паза', 'Slot width')
        : t('Диаметр отверстий', 'Hole diameter'),
    gap: t('Просвет под ручкой', 'Grip clearance'),
    diameter: simple
      ? t('Толщина хвата', 'Grip thickness')
      : t('Диаметр хвата', 'Grip diameter'),
    length: t('Длина хвата', 'Grip length'),
  }
  const letterNames = {
    letterHeight: t('Высота букв', 'Letter height'),
    inlayDepth: t('Глубина паза', 'Inlay depth'),
    engraveDepth: t('Глубина гравировки', 'Engraving depth'),
    reliefHeight: t('Высота рельефа', 'Relief height'),
  }
  const messages: Record<string, string> = {
    letterWidth: t(
      'Строка шире 70 мм. Уменьшите высоту букв или сократите текст.',
      'Text exceeds 70 mm. Reduce letter height or shorten the text.',
    ),
    letterCut: t(
      'Вырез выходит за стенку. Уменьшите глубину или отключите прорези.',
      'Cut crosses the wall. Reduce depth or disable lightening slots.',
    ),
    version: t('Некорректный файл или версия', 'Invalid file or version'),
    angle: t('Допустимы только 0° и 90°', 'Only 0° and 90° allowed'),
    bolt: t(
      'Недостаточно места для болта. Уменьшите длину хвата.',
      'Bolt clearance too small. Shorten the grip.',
    ),
    text: t(
      'Сократите текст. Допустимы буквы RU/EN, цифры и .+-_',
      'Shorten the text. Use RU/EN letters, numbers or .+-_',
    ),
    degenerate: t('Вырожденная грань', 'Degenerate face'),
    edge: t(
      'Открытое ребро или неверная ориентация граней',
      'Open edge or inconsistent faces',
    ),
    volume: t('Неположительный объём', 'Non-positive volume'),
    vertex: t(
      'Несколько участков сетки соединены только вершиной',
      'Multiple face fans at a vertex',
    ),
    selfIntersection: t(
      'Самопересечение поверхности. Измените размеры или оформление.',
      'Self-intersecting surface. Adjust dimensions or styling.',
    ),
    integrity: t('Нарушена целостность детали', 'Disconnected or invalid part'),
    mesh: t(
      'Ошибка сетки. Измените параметры.',
      'Mesh error. Adjust settings.',
    ),
    photo: t('Не удалось открыть фото', 'Unable to open image'),
  }
  function explain(code: string): string {
    const [reason, ...namesOfParts] = code.split(':')
    if (namesOfParts.length)
      return (
        namesOfParts.map((n) => partLabel(n, en)).join(' + ') +
        ' — ' +
        explain(reason)
      )
    if (code === 'overlap')
      return t(
        'Детали пересекаются. Увеличьте длину хвата или просвет.',
        'Parts overlap. Increase grip length or clearance.',
      )
    if (Object.prototype.hasOwnProperty.call(letterLimits, code)) {
      const k = code as keyof typeof letterLimits
      return letterNames[k] + ' · ' + letterLimits[k].join('–') + ' ' + mm
    }
    if (code in limits) {
      const k = code as keyof typeof limits
      return names[k] + ' · ' + limits[k].join('–') + ' ' + mm
    }
    return messages[code] || messages.mesh
  }
  function update(delta: Partial<Config>) {
    set((old) => {
      const next = { ...old, ...delta }
      if (next.handle === 'simple') next.length = simpleLength(next)
      return next
    })
    say('')
  }
  function chooseHandle(handle: Config['handle']) {
    const entering = handle === 'simple'
    if (entering !== simple) {
      if (entering) previous.current = simpleSettings(c)
      else low.current = simpleSettings(c)
    }
    update({
      ...(entering === simple ? {} : entering ? low.current : previous.current),
      handle,
      angle: handle === 'z' ? 90 : 0,
    })
  }
  function paint(color: string) {
    update({ colors: { ...c.colors, [colorKey]: color } })
  }
  function mark(delta: Partial<typeof label>) {
    update({ labels: { top: { ...label, ...delta } } })
  }
  useEffect(() => {
    document.body.classList.toggle('surf', surf)
    document.documentElement.lang = en ? 'en' : 'ru'
  }, [surf, en])
  useEffect(() => {
    setLink('')
    if (dialog !== 'photo') {
      photoRevision.current++
      setBeforePhoto(undefined)
    }
    if (dialog === 'boards') {
      search('')
      filter('')
    }
    if (dialog) modal.current?.showModal()
    else modal.current?.close()
    say('')
  }, [dialog])
  function letterDimension(k: keyof typeof letterLimits) {
    const [min, max] = letterLimits[k]
    const value = c[k]
    const auto = value === null
    const invalid =
      error === k ||
      (k === 'letterHeight' ? error === 'letterWidth' : error === 'letterCut')
    const edit = (s: string) => update({ [k]: Number(s) })
    return (
      <div className="field letter-size" key={k}>
        <div className="row">
          <label htmlFor={k}>{letterNames[k]}</label>
          {k === 'letterHeight' && (
            <label className="auto-size">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) =>
                  update({ letterHeight: e.target.checked ? null : 8 })
                }
              />
              {t('Авто', 'Auto')}
            </label>
          )}
          <span className="val">
            <input
              id={k}
              type="number"
              step="0.1"
              min={min}
              max={max}
              inputMode="decimal"
              aria-invalid={invalid}
              value={value || ''}
              placeholder={auto ? t('Авто', 'Auto') : ''}
              onChange={(e) => edit(e.target.value)}
            />{' '}
            {mm}
          </span>
        </div>
        {!auto && (
          <input
            type="range"
            min={min}
            max={max}
            step="0.1"
            aria-label={letterNames[k] + ' ±'}
            value={value}
            onChange={(e) => edit(e.target.value)}
          />
        )}
      </div>
    )
  }
  function number(k: keyof typeof limits, slider = false) {
    const [min, max] = limits[k]
    const mountField = k === 'spacing' || k === 'bore'
    const invalid = !Number.isFinite(c[k]) || c[k] < min || c[k] > max
    const hint = mountField && invalid ? 'mount-error-' + k : undefined
    function edit(s: string) {
      update({
        [k]: Number(s),
        ...(k === 'spacing'
          ? { spacingManual: true }
          : k === 'bore'
            ? { boreManual: true }
            : {}),
      })
    }
    return (
      <div className="field">
        <label className="row">
          {names[k]}
          <span className="val">
            <input
              aria-label={names[k]}
              type="number"
              step="any"
              min={min}
              max={max}
              inputMode="decimal"
              aria-invalid={invalid || error === k}
              aria-describedby={hint}
              value={c[k] || ''}
              onChange={(e) => edit(e.target.value)}
            />{' '}
            {mm}
          </span>
        </label>
        {hint && (
          <small className="mountHint" id={hint}>
            {t('Диапазон', 'Range')} · {min}–{max} {mm}
          </small>
        )}
        {slider && (
          <input
            aria-label={names[k] + ' ±'}
            type="range"
            min={min}
            max={max}
            value={c[k]}
            onChange={(e) => edit(e.target.value)}
          />
        )}
      </div>
    )
  }
  function toggle(
    k: 'fingers' | 'slots' | 'hybrid' | 'sensor' | 'externalFeet',
    caption: string,
  ) {
    return (
      <button
        role="switch"
        aria-checked={c[k]}
        className="row toggle"
        onClick={() => update({ [k]: !c[k] })}
      >
        {caption}
        <i className="switch" />
      </button>
    )
  }
  function file(format: 'stl' | '3mf') {
    if (!ready) return
    try {
      download(
        'CKS-' +
          fileTitle +
          '-' +
          c.mount +
          (format === 'stl' ? '-STL.zip' : '.3mf'),
        exportFiles(parts, c.colors, format),
      )
    } catch (e) {
      say(explain((e as Error).message))
    }
  }
  async function loadPhoto(f: File) {
    const revision = ++photoRevision.current
    let img: ImageBitmap | undefined
    try {
      img = await createImageBitmap(f)
      const can = photo.current
      if (!can || revision !== photoRevision.current) return
      const scale = Math.min(1, 800 / img.width, 800 / img.height)
      const source = document.createElement('canvas')
      source.width = Math.max(1, Math.round(img.width * scale))
      source.height = Math.max(1, Math.round(img.height * scale))
      const ctx = source.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, 0, 0, source.width, source.height)
      const next = photoPalette(
        ctx.getImageData(0, 0, source.width, source.height).data,
      )
      can.width = source.width
      can.height = source.height
      can
        .getContext('2d', { willReadFrequently: true })!
        .drawImage(source, 0, 0)
      setBeforePhoto(c.colors)
      setScheme(next)
      update({ colors: next.colors })
      say('')
    } catch {
      if (revision === photoRevision.current) say(messages.photo)
    } finally {
      img?.close()
    }
  }
  function colors(list: string[]) {
    return (
      <div className="swatches">
        {list.map((v) => (
          <button
            key={v}
            title={v}
            aria-label={v}
            style={{ '--c': v } as React.CSSProperties}
            className={v === c.colors[colorKey] ? 'on' : ''}
            onClick={() => paint(v)}
          />
        ))}
      </div>
    )
  }
  const boardName = (b?: Board, current = false) => (
    <>
      <Logo key={b?.id} board={b} />
      {b ? b.brand + ' · ' + b.name : t('Свои размеры', 'Custom sizes')}
      <small>
        {current
          ? (c.spacing || '—') + ' ' + mm
          : b
            ? (b.reference && !b.reference.manufacturer ? '≈ ' : '') +
              b.spacing +
              ' ' +
              mm
            : ''}
      </small>
    </>
  )
  const boardOption = (b: Board) => (
    <button
      key={b.id}
      data-board={b.id}
      className="board"
      aria-pressed={c.board === b.id}
      onClick={() => {
        update(selectBoard(b.id))
        open('')
      }}
    >
      {boardName(b)}
    </button>
  )
  const json = () =>
    download(
      'CKS-' + fileTitle + '-' + c.mount + '.json',
      JSON.stringify(c, null, 2),
    )
  const modalTitles: Record<string, string> = {
    boards: t('Выбор доски', 'Choose board'),
    files: t('Мои проекты', 'My projects'),
    photo: t('Цвет по фото', 'Photo palette'),
    export: t('Экспорт модели', 'Export model'),
  }
  return (
    <>
      <header>
        <div className="brand">
          <i className="mark" />
          Custom Kite Stuff
        </div>
        <Seg
          items={['Engineering', 'Freeride']}
          value={+surf}
          change={(i) => {
            theme(!!i)
            measure(!i)
            location.hash = i ? 'freeride' : 'engineering'
          }}
        />
        <div className="nav">
          <button className="projects" onClick={() => open('files')}>
            ▱　{modalTitles.files}
          </button>
          <button onClick={() => lang(!en)}>{en ? 'RU' : 'EN'}</button>
        </div>
      </header>
      <main>
        <div className="stage">
          <div className="caption">
            <div className="eyebrow">CKS–01　/　{t('РУЧКА', 'HANDLE')}</div>
            <h1>{title}</h1>
            <div className="sub">
              {c.hybrid ? 'PETG + TPU' : 'PETG'}　·　
              {c.style !== 'base'
                ? styleNames[c.style] + ' · ' + c.angle + '°'
                : c.angle
                  ? profiles[c.zProfile] + ' · 90°'
                  : t('Продольный хват', 'Longitudinal grip')}
            </div>
          </div>

          <div className="views">
            <button
              className="dims"
              aria-pressed={dims && view === 'assembly'}
              aria-label={t('Размеры', 'Dimensions')}
              title={t('Размеры', 'Dimensions')}
              onClick={() => {
                measure(view !== 'assembly' || !dims)
                show('assembly')
              }}
            >
              <svg viewBox="0 0 24 24">
                <path d="M3 5v14M21 5v14M3 12h18M8 8l-5 4 5 4m8-8 5 4-5 4" />
              </svg>
              <span>{t('Размеры', 'Dimensions')}</span>
            </button>
            <button
              className="spread"
              disabled={visible.length < 2 && view !== 'spread'}
              aria-label={t('Разнести', 'Explode')}
              title={t('Разнести', 'Explode')}
              aria-pressed={view === 'spread'}
              onClick={() => show(view === 'spread' ? 'assembly' : 'spread')}
            >
              <svg viewBox="0 0 24 24">
                <path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5" />
              </svg>
              <span>{t('Разнести', 'Explode')}</span>
            </button>
            <button
              className="wire"
              aria-pressed={wire}
              aria-label={t('Сетка', 'Wireframe')}
              title={t('Сетка треугольников', 'Triangle wireframe')}
              onClick={() => setWire(!wire)}
            >
              <svg viewBox="0 0 24 24">
                <path d="M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9M3 17l9-4 9 4M12 3v10" />
              </svg>
              <span>{t('Сетка', 'Wireframe')}</span>
            </button>
          </div>
          <Viewer
            wire={wire}
            angle={c.angle}
            parts={visible}
            colors={c.colors}
            en={en}
            mode={view}
            dims={dims && ready && view === 'assembly'}
            spacing={c.spacing}
            gap={c.gap}
            bore={c.bore}
            ready={ready}
          />
          {!ready && (
            <div className="notice" role="status">
              {error ? explain(error) : t('Построение…', 'Building…')}
            </div>
          )}
        </div>
        <aside>
          <div className="settings">
            {warning && (
              <p role="alert" className="project-warning">
                {warning === 'link'
                  ? t(
                      'Ссылка повреждена. Сохранён прежний проект.',
                      'Invalid link. Your previous project is unchanged.',
                    )
                  : warning === 'invalid'
                    ? t(
                        'Локальная копия повреждена. Открыт стандартный проект.',
                        'Invalid local copy. Showing the default project.',
                      )
                    : t(
                        'Автосохранение недоступно. Сохраните проект в JSON.',
                        'Autosave unavailable. Save your project as JSON.',
                      )}
                <button
                  onClick={() => warn('')}
                  aria-label={t('Скрыть', 'Dismiss')}
                >
                  ×
                </button>
              </p>
            )}
            <div className="row">
              <h2>{t('Настройки', 'Settings')}</h2>
              <Seg
                items={['Basic', 'Advanced']}
                value={+advanced}
                change={(i) => mode(!!i)}
              />
            </div>
            <div>
              <div className="row label">
                {t('Доска', 'Board')}
                <button className="accent" onClick={() => open('boards')}>
                  {t('Изменить', 'Change')}
                </button>
              </div>
              <button className="board" onClick={() => open('boards')}>
                {boardName(board, true)}⌄
              </button>
              <details
                open={
                  c.board === 'custom' ||
                  !board?.bore ||
                  error === 'spacing' ||
                  error === 'bore' ||
                  undefined
                }
              >
                <summary>
                  {t('Размеры', 'Dimensions')} · {c.spacing || '—'} /{' '}
                  {c.mount === 'slot' ? '↔' : 'Ø'} {c.bore || '—'} {mm}
                </summary>
                <div className="mountFields">
                  {number('spacing')}
                  {number('bore')}
                </div>
                <small>
                  {[c.spacingManual, c.boreManual]
                    .map((m, i) =>
                      (i ? c.bore : c.spacing) <= 0
                        ? '—'
                        : m
                          ? t('вручную', 'manual')
                          : board?.reference
                            ? t('производитель', 'manufacturer')
                            : t('демоданные', 'demo'),
                    )
                    .join(' / ')}
                </small>
              </details>
              {board?.reference && (
                <div className="sourceInfo">
                  <div>
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={board.reference.models}
                    >
                      {t('Линейка', 'Models')} ↗
                    </a>{' '}
                    ·{' '}
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={board.reference.source}
                    >
                      {board.reference.manufacturer ? 'ROODE FAQ' : 'WOW'} ↗
                    </a>
                  </div>
                  {board.reference.manufacturer ? (
                    t(
                      'Для твинтипов ROODE указано 180 мм, резьба M6, глубина 7 мм.',
                      'ROODE twintips specify 180 mm, M6 thread, 7 mm depth.',
                    )
                  ) : (
                    <>
                      {t('Ориентир по бренду', 'Brand guide')}
                      {board.brand === 'North' ? ' (2020+)' : ''} ·{' '}
                      {board.spacing} {mm}.{' '}
                      {t(
                        'Сверьте центры закладных на доске.',
                        'Check insert centres on your board.',
                      )}
                      {!c.spacing && (
                        <button
                          className="accent confirmSpacing"
                          onClick={() =>
                            update({
                              spacing: board.spacing,
                              spacingManual: true,
                            })
                          }
                        >
                          {t('Замер совпал', 'Measured match')} ·{' '}
                          {board.spacing} {mm}
                        </button>
                      )}
                    </>
                  )}
                  {!c.bore && (
                    <div>
                      {t(
                        'Введите диаметр прохода в ручке по замеру.',
                        'Enter the measured clearance hole diameter.',
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="section">
              <h3>{t('Геометрия', 'Geometry')}</h3>
              <div className="choice">
                {(Object.keys(handles) as Config['handle'][]).map((handle) => (
                  <button
                    key={handle}
                    className={c.handle === handle ? 'selected' : ''}
                    aria-pressed={c.handle === handle}
                    onClick={() => chooseHandle(handle)}
                  >
                    <svg
                      aria-hidden="true"
                      width="30"
                      height="22"
                      viewBox="0 0 30 22"
                    >
                      <path
                        d={
                          {
                            classic:
                              'M2 18L6 6Q7 4 9 4H21Q23 4 24 6L28 18M6 18L10 8H20L24 18',
                            sport:
                              'M1 18L5 9Q7 3 12 3H18Q23 3 25 9L29 18M9 18V12Q9 8 13 8H17Q21 8 21 12V18M5 15L6 12M25 15L24 12',
                            ergo: 'M2 18Q2 3 15 3T28 18M7 18Q8 8 15 8T23 18M11 4L12 8M19 4L18 8',
                            z: 'M5 18Q24 6 24 5Q24 3 21 3H6Q3 3 3 6Q3 10 22 18M2 18H8M19 18H25',
                            simple:
                              'M1 16H5V13Q5 6 12 6H18Q25 6 25 13V16H29M8 16V13Q8 9 12 9H18Q22 9 22 13V16',
                          }[handle]
                        }
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                    {handles[handle]} · {handle === 'z' ? 90 : 0}°
                  </button>
                ))}
              </div>
              <div className="handle-style">
                <div className="row">
                  <h3>{t('Стиль ручки', 'Handle style')}</h3>
                  <button
                    className="base-style"
                    aria-pressed={c.style === 'base'}
                    onClick={() => update({ style: 'base' })}
                  >
                    {t('Базовый', 'Original')}
                  </button>
                </div>
                <div className="style-options">
                  {styles.map((style) => (
                    <button
                      key={style}
                      aria-pressed={c.style === style}
                      onClick={() => update({ style })}
                    >
                      <img
                        src={'styles/' + c.handle + '-' + style + '.png'}
                        width="56"
                        height="35"
                        alt=""
                      />
                      {styleNames[style]}
                    </button>
                  ))}
                </div>
                {c.style !== 'base' && (
                  <small>
                    {styleInfo[c.style]}
                    {rise > 0 && (
                      <>
                        {' '}
                        · {t('Подъём', 'Rise')} +{Number(rise.toFixed(3))} {mm}
                      </>
                    )}
                  </small>
                )}
              </div>
              {c.angle === 90 && c.style === 'base' && (
                <div className="z-profile">
                  <h3>{t('Профиль Z-Handle', 'Z-Handle profile')}</h3>
                  <div className="segment">
                    {(['smooth', 'angular'] as const).map((profile) => (
                      <button
                        key={profile}
                        className={profile === c.zProfile ? 'on' : ''}
                        aria-pressed={profile === c.zProfile}
                        onClick={() => update({ zProfile: profile })}
                      >
                        <svg
                          aria-hidden="true"
                          width="38"
                          height="28"
                          viewBox="0 0 42 32"
                        >
                          <path
                            d={
                              profile === 'smooth'
                                ? 'M19 29L6 15C1 9 5 4 11 4H31C37 4 41 9 36 15L23 24'
                                : 'M19 29L4 14V9L9 4H33L38 9V14L23 24'
                            }
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinejoin={
                              profile === 'smooth' ? 'round' : 'miter'
                            }
                          />
                        </svg>
                        {profiles[profile]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mount-select">
                <h3>{t('Тип крепления', 'Mount type')}</h3>
                <Seg
                  items={[
                    t('Отверстия', 'Round holes'),
                    t('Продольные пазы', 'Slotted'),
                  ]}
                  value={c.mount === 'slot' ? 1 : 0}
                  change={(i) => update({ mount: i ? 'slot' : 'round' })}
                />
                {c.mount === 'slot' && c.spacing > 0 && c.bore > 0 && (
                  <small>
                    {t('Между центрами', 'Bolt spacing')}{' '}
                    {c.spacing - slotTravel}–{c.spacing + slotTravel} {mm} ·{' '}
                    {t('паз', 'slot')} {+(c.bore + slotTravel).toFixed(2)} ×{' '}
                    {c.bore} {mm}
                  </small>
                )}
              </div>
              {simple ? (
                <small>
                  {t(
                    'Вынесенные площадки · длина хвата',
                    'Outboard feet · grip length',
                  )}{' '}
                  {c.length > 0 ? c.length : '—'} {mm}
                </small>
              ) : (
                toggle(
                  'externalFeet',
                  t('Вынесенные площадки', 'Outboard feet'),
                )
              )}
              {number('gap', true)}
              {advanced && (
                <>
                  {!simple && number('length', true)}
                  {!c.sensor && number('diameter', true)}
                </>
              )}
              {toggle('fingers', t('Разделители пальцев', 'Finger rests'))}
              {(!c.sensor || c.handle === 'sport') &&
                toggle('slots', t('Облегчающие прорези', 'Lightening slots'))}
              {toggle('hybrid', t('Мягкая накладка TPU', 'TPU grip pad'))}
              {toggle(
                'sensor',
                t('Отсек для датчика WOO', 'WOO sensor pocket'),
              )}
              {c.sensor && (
                <div className="sensor-note">
                  <strong>
                    {t('Опытная посадка', 'Experimental fit')} · 50 × 21 × 18{' '}
                    {mm}
                  </strong>
                  <small>
                    {t(
                      'Проверьте размер датчика. Хват 29 × 34 мм, без центральной прорези. Крышка экспортируется отдельно в составе сборки.',
                      'Check your sensor size. Grip 29 × 34 mm without a central slot. The cover is exported as a separate part of the assembly.',
                    )}
                  </small>
                  <button
                    className="accent"
                    aria-pressed={hideCover}
                    onClick={() => setHideCover(!hideCover)}
                  >
                    {hideCover
                      ? t('Показать крышку', 'Show cover')
                      : t('Скрыть крышку', 'Hide cover')}
                  </button>
                </div>
              )}
            </div>
            <div className="section">
              <div className="row">
                <h3>{t('Цвет', 'Color')}</h3>
                <button className="accent" onClick={() => open('photo')}>
                  ◉ {t('По фото', 'From photo')}
                </button>
              </div>
              <Seg
                items={[
                  t('Корпус', 'Body'),
                  t('Накладка', 'Pad'),
                  t('Вставки', 'Inlays'),
                ]}
                value={['body', 'pad', 'ink'].indexOf(colorKey)}
                change={(i) => target((['body', 'pad', 'ink'] as const)[i])}
              />
              <div className="row">
                {colors(swatches)}
                <input
                  aria-label={t('Свой цвет', 'Custom color')}
                  type="color"
                  value={c.colors[colorKey]}
                  onChange={(e) => paint(e.target.value)}
                />
              </div>
              {colorKey === 'pad' && !c.hybrid && (
                <small>
                  {t('Включите мягкую накладку', 'Enable the TPU pad')}
                </small>
              )}
              {colorKey === 'ink' && (
                <small>
                  {t(
                    'Цвет для вставок и крышки датчика',
                    'Color for inlay lettering and sensor cover',
                  )}
                </small>
              )}
            </div>
            <details className="section lettering">
              <summary>
                {t('Надпись сверху', 'Top lettering')}{' '}
                <b>{c.labels.top.text}　✎</b>
              </summary>
              <input
                type="text"
                maxLength={16}
                aria-label={t('Надпись', 'Text')}
                value={label.text}
                onChange={(e) => mark({ text: e.target.value })}
              />
              <fieldset>
                <legend>{t('Шрифт', 'Font')}</legend>
                <div className="font-grid">
                  {(Object.keys(typefaces) as Typeface[]).map((font) => (
                    <label key={font}>
                      <input
                        type="radio"
                        name="font"
                        aria-label={typefaces[font]}
                        checked={c.font === font}
                        onChange={() => update({ font })}
                      />
                      <span>
                        <b
                          aria-hidden="true"
                          style={{ fontFamily: 'CKS-' + font }}
                        >
                          {label.text.trim() || t('Кайт', 'Kite')}
                        </b>
                        {typefaces[font]}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Seg
                items={[
                  t('Вставка', 'Inlay'),
                  t('Гравировка', 'Engrave'),
                  t('Рельеф', 'Raised'),
                ]}
                value={modes.indexOf(label.mode)}
                change={(i) => mark({ mode: modes[i] })}
              />
              {letterDimension('letterHeight')}
              {letterDimension(profileKey[label.mode])}
              {error &&
                (error in letterLimits ||
                  error === 'letterWidth' ||
                  error === 'letterCut') && (
                  <small className="mountHint" role="alert">
                    {explain(error)}
                  </small>
                )}
            </details>
            <WallCheck parts={ready ? parts : null} en={en} />
          </div>
          <footer>
            <button
              aria-label={modalTitles.files}
              onClick={() => open('files')}
            >
              <svg width="20" height="22" viewBox="0 0 24 24">
                <path
                  d="M5 3h14v18l-7-5-7 5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </button>
            <button
              className="cta"
              disabled={!ready}
              onClick={() => open('export')}
            >
              ↓　{t('Экспорт', 'Export')} STL / 3MF
            </button>
          </footer>
        </aside>
      </main>
      <dialog ref={modal} onCancel={() => open('')}>
        <div className="row">
          <h2>{modalTitles[dialog]}</h2>
          <button aria-label={t('Закрыть', 'Close')} onClick={() => open('')}>
            ✕
          </button>
        </div>
        {dialog === 'boards' && (
          <div className="catalog">
            <input
              type="search"
              aria-label={t('Поиск доски', 'Find board')}
              placeholder={t('Бренд, модель или год', 'Brand, model or year')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <div className="makers">
              {brands.map((b) => (
                <button
                  key={b.brand}
                  aria-pressed={brand === b.brand}
                  onClick={() => filter(brand === b.brand ? '' : b.brand)}
                >
                  <Logo board={b} />
                  {b.brand}
                </button>
              ))}
            </div>
            <div className="row">
              <button
                className="accent"
                onClick={() => {
                  update(selectBoard('custom'))
                  open('')
                }}
              >
                {t('Свои размеры', 'Custom sizes')}
              </button>
              <button
                className="accent"
                onClick={() => {
                  filter('')
                  search('')
                }}
              >
                {t('Все модели', 'All models')} · {results.length}
              </button>
            </div>
            <small>
              {t(
                '≈ Ориентир по бренду. Сверьте с доской.',
                '≈ Brand estimate. Check your board.',
              )}
            </small>
            <div className="results" key={brand + ':' + query}>
              {!results.length && (
                <p>
                  {t(
                    'Нет совпадений. Сбросьте фильтр или введите свои размеры.',
                    'No matches. Reset filters or use custom sizes.',
                  )}
                </p>
              )}
              {results.map((b) => boardOption(b))}
              {!brand && !query && (
                <details className="examples">
                  <summary>{t('Учебные примеры', 'Demo boards')}</summary>
                  {boards
                    .filter((b) => !b.reference)
                    .map((b) => boardOption(b))}
                </details>
              )}
            </div>
          </div>
        )}
        {dialog === 'files' && (
          <>
            <p>
              {warning === 'offline'
                ? t('Автосохранение недоступно', 'Autosave unavailable')
                : t(
                    'Браузер автоматически сохраняет последнюю корректную модель на этом устройстве.',
                    'This browser automatically saves the last valid model on this device.',
                  )}
            </p>
            <button className="action" disabled={!!error} onClick={json}>
              {t('Сохранить', 'Save')} JSON ↓
            </button>
            <label className="action">
              {t('Загрузить', 'Load')} JSON ↑
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  e.target.value = ''
                  try {
                    if (f.size > 100000) throw Error('version')
                    const imported = parseConfig(await f.text())
                    previous.current = simpleSettings(initial)
                    low.current = { ...simpleDefaults, length: 110 }
                    set(imported)
                    open('')
                  } catch (e) {
                    say(
                      explain(
                        e instanceof SyntaxError
                          ? 'version'
                          : (e as Error).message,
                      ),
                    )
                  }
                }}
              />
            </label>
            <button
              className="share"
              disabled={!ready}
              onClick={async () => {
                const url = shareURL(location.href, c)
                setLink(url)
                say('')
                try {
                  await navigator.clipboard.writeText(url)
                  say(t('Ссылка скопирована', 'Link copied'))
                } catch {
                  say(
                    t(
                      'Выделите ссылку и скопируйте вручную.',
                      'Select the link and copy it manually.',
                    ),
                  )
                }
              }}
            >
              {t('Поделиться ссылкой', 'Share link')}
            </button>
            {link && (
              <input
                className="action project-link"
                readOnly
                aria-label={t('Ссылка на проект', 'Project link')}
                value={link}
                onFocus={(e) => e.target.select()}
              />
            )}
            <p>
              {t(
                'Ссылка содержит параметры и текст надписи без фотографии. Получателю нужен доступ к этому сайту.',
                'The link includes settings and lettering without the photo. The recipient needs access to this site.',
              )}
            </p>
          </>
        )}
        {dialog === 'export' && (
          <>
            <p>
              {t(
                'Экспериментальная модель. Сверьте крепления с доской. Прочность для катания не проверена.',
                'Experimental design. Check your mounts. Strength for riding is unverified.',
              )}
            </p>
            <p>
              {t(
                'В Bambu Studio проверьте цвета и назначьте филаменты каждой детали вручную.',
                'In Bambu Studio, verify colors and assign each part a filament manually.',
              )}
            </p>
            <button
              disabled={!ready}
              className="action"
              onClick={() => file('stl')}
            >
              STL · {parts.length} {t('дет.', 'parts')} · ZIP ↓
            </button>
            <button
              disabled={!ready}
              className="action"
              onClick={() => file('3mf')}
            >
              3MF · {t('Сборка', 'Assembly')} ↓
            </button>
          </>
        )}
        <div hidden={dialog !== 'photo'} className="photo-panel">
          <p>
            {t(
              'Заполните кадр доской. Самый частый цвет получит корпус, близкий по тону — накладка, самый контрастный — надпись. Фото остаётся на устройстве.',
              'Fill the frame with the board. The body gets the dominant color, the pad a matching shade and the lettering the strongest contrast. Your photo stays on this device.',
            )}
          </p>
          <label className="action">
            {t('Открыть фотографию', 'Open photo')}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) loadPhoto(f)
                e.target.value = ''
              }}
            />
          </label>
          <canvas
            hidden={!scheme}
            ref={photo}
            onClick={(e) => {
              const el = e.currentTarget,
                rect = el.getBoundingClientRect()
              const pixel = el
                .getContext('2d')!
                .getImageData(
                  ((e.clientX - rect.x) * el.width) / rect.width,
                  ((e.clientY - rect.y) * el.height) / rect.height,
                  1,
                  1,
                ).data
              if (pixel[3]) paint(hex(pixel))
            }}
          />
          {scheme && (
            <>
              <div className="paint-parts">
                {(['body', 'pad', 'ink'] as const).map((key) => (
                  <button
                    key={key}
                    aria-pressed={key === colorKey}
                    onClick={() => target(key)}
                  >
                    <span style={{ backgroundColor: c.colors[key] }} />
                    {paintParts[key]}
                    <strong>{c.colors[key]}</strong>
                  </button>
                ))}
              </div>
              <small>
                {t(
                  'Выберите деталь, затем оттенок на фото или в палитре.',
                  'Select a part, then tap the photo or a swatch.',
                )}
              </small>
              {colors(scheme.palette)}
              {scheme.contrast < 3 && (
                <p role="status">
                  {t(
                    'В палитре мало контраста. Для читаемой надписи попробуйте другой снимок.',
                    'Low palette contrast. Try another photo for clearer lettering.',
                  )}
                </p>
              )}
              {label.mode !== 'inlay' && (
                <p>
                  {t(
                    'Отдельный цвет надписи виден в режиме «Вставка». Гравировка и рельеф сохраняют цвет корпуса.',
                    'Choose Inlay to see the lettering color. Engraved and raised letters share the body color.',
                  )}
                </p>
              )}
              {!c.hybrid && (
                <p>
                  {t(
                    'Цвет накладки появится при её включении.',
                    'Enable the pad to see its color.',
                  )}
                </p>
              )}
              <div className="row">
                <button
                  className="accent"
                  onClick={() => update({ colors: scheme.colors })}
                >
                  {t('Автоподбор', 'Auto colors')}
                </button>
                {beforePhoto && (
                  <button
                    className="accent"
                    onClick={() => update({ colors: beforePhoto })}
                  >
                    {t('Вернуть прежние', 'Restore previous')}
                  </button>
                )}
                <button className="accent" onClick={() => open('')}>
                  {t('Готово', 'Done')}
                </button>
              </div>
            </>
          )}
        </div>
        {message && <p role="alert">{message}</p>}
      </dialog>
    </>
  )
}
