import { useEffect, useRef, useState } from 'react'
import {
  boards,
  initial,
  limits,
  parseConfig,
  selectBoard,
  validate,
  zones,
  modes,
  Latest,
  type Config,
  type Board,
} from './config'
import { Viewer } from './Viewer'
import { download, exportFiles } from './files'
import type { Part } from './model'
import './style.css'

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
function hex(rgb: ArrayLike<number>) {
  return (
    '#' + [0, 1, 2].map((i) => rgb[i].toString(16).padStart(2, '0')).join('')
  )
}
export default function App() {
  const [c, set] = useState(initial),
    [surf, theme] = useState(location.hash !== '#engineering'),
    [advanced, mode] = useState(false)
  const [en, lang] = useState(false),
    [dims, measure] = useState(!surf)
  const [dialog, open] = useState(''),
    [message, say] = useState('')
  const [zone, choose] = useState<(typeof zones)[number]>('top'),
    [colorKey, target] = useState<keyof Config['colors']>('body')
  const photo = useRef<HTMLCanvasElement>(null),
    [palette, paletteSet] = useState<string[]>([])
  const modal = useRef<HTMLDialogElement>(null)
  const { parts, error, ready } = useBuild(c)
  const t = (ru: string, eng: string) => (en ? eng : ru)
  const title = c.angle ? 'Z-Handle' : 'Classic'
  const board = boards.find((b) => b.id === c.board)
  const label = c.labels[zone]
  const mm = t('мм', 'mm')
  const names = {
    spacing: t('Межосевое расстояние', 'Bolt spacing'),
    bore: t('Диаметр отверстий', 'Hole diameter'),
    gap: t('Просвет под ручкой', 'Grip clearance'),
    diameter: t('Диаметр хвата', 'Grip diameter'),
    length: t('Длина хвата', 'Grip length'),
  }
  const messages: Record<string, string> = {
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
    mesh: t(
      'Ошибка сетки. Измените параметры.',
      'Mesh error. Adjust settings.',
    ),
    photo: t('Не удалось открыть фото', 'Unable to open image'),
  }
  function explain(code: string) {
    if (code === 'overlap')
      return t(
        'Детали пересекаются. Увеличьте длину хвата или просвет.',
        'Parts overlap. Increase grip length or clearance.',
      )
    if (code in limits) {
      const k = code as keyof typeof limits
      return names[k] + ' · ' + limits[k].join('–') + ' ' + mm
    }
    return messages[code] || messages.mesh
  }
  function update(delta: Partial<Config>) {
    set((old) => ({ ...old, ...delta }))
    say('')
  }
  function paint(color: string) {
    update({ colors: { ...c.colors, [colorKey]: color } })
  }
  function mark(delta: Partial<typeof label>) {
    update({ labels: { ...c.labels, [zone]: { ...label, ...delta } } })
  }
  useEffect(() => {
    document.body.classList.toggle('surf', surf)
    document.documentElement.lang = en ? 'en' : 'ru'
  }, [surf, en])
  useEffect(() => {
    if (dialog) modal.current?.showModal()
    else modal.current?.close()
    say('')
  }, [dialog])
  function number(k: keyof typeof limits, slider = false) {
    const [min, max] = limits[k]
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
              value={c[k] || ''}
              onChange={(e) => edit(e.target.value)}
            />{' '}
            {mm}
          </span>
        </label>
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
  function toggle(k: 'fingers' | 'slots' | 'hybrid', caption: string) {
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
        'CKS-' + c.angle + (format === 'stl' ? '-STL.zip' : '.3mf'),
        exportFiles(parts, c.colors, format),
      )
    } catch {
      say(messages.mesh)
    }
  }
  async function loadPhoto(f: File) {
    try {
      const img = await createImageBitmap(f),
        can = photo.current!
      can.width = 480
      can.height = Math.max(
        1,
        Math.min(800, Math.round((480 * img.height) / img.width)),
      )
      const ctx = can.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0, can.width, can.height)
      img.close()
      const pixels = ctx.getImageData(0, 0, can.width, can.height).data
      const counts = new Map<string, { color: string; n: number }>()
      for (let i = 0; i < pixels.length; i += 16) {
        const key = [0, 1, 2].map((j) => pixels[i + j] >> 5).join('')
        const group = counts.get(key) ?? {
          color: hex(pixels.subarray(i, i + 3)),
          n: 0,
        }
        group.n++
        counts.set(key, group)
      }
      paletteSet(
        [...counts.values()]
          .sort((a, b) => b.n - a.n)
          .slice(0, 7)
          .map((g) => g.color),
      )
      say('')
    } catch {
      say(messages.photo)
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
            ? b.spacing + ' ' + mm
            : ''}
      </small>
    </>
  )
  const json = () =>
    download('CKS-' + c.angle + '.json', JSON.stringify(c, null, 2))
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
          Custom Kite Stuf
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
              {c.angle
                ? t('Поперечный хват', 'Transverse grip')
                : t('Продольный хват', 'Longitudinal grip')}
            </div>
          </div>
          <button
            className={'dims ' + (dims ? 'on' : '')}
            aria-label={t('Размеры', 'Dimensions')}
            onClick={() => measure(!dims)}
          >
            ↔ <span>{t('Размеры', 'Dimensions')}</span>
          </button>
          <Viewer parts={parts} colors={c.colors} en={en} />
          {dims && ready && (
            <div className="measurements">
              ↔ {c.spacing} {mm}　↕ {c.gap} {mm}　Ø {c.bore} {mm}
            </div>
          )}
          {!ready && (
            <div className="notice" role="status">
              {error ? explain(error) : t('Построение…', 'Building…')}
            </div>
          )}
        </div>
        <aside>
          <div className="settings">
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
                  {t('Крепления', 'Mounts')} · {c.spacing || '—'} / Ø{' '}
                  {c.bore || '—'} {mm}
                </summary>
                {number('spacing')}
                {number('bore')}
                <small>
                  {[c.spacingManual, c.boreManual]
                    .map((m) =>
                      m ? t('вручную', 'manual') : t('демоданные', 'demo'),
                    )
                    .join(' / ')}
                </small>
              </details>
            </div>
            <div className="section">
              <h3>{t('Геометрия', 'Geometry')}</h3>
              <div className="choice">
                {([0, 90] as const).map((a) => (
                  <button
                    key={a}
                    className={c.angle === a ? 'selected' : ''}
                    aria-pressed={c.angle === a}
                    onClick={() => update({ angle: a })}
                  >
                    <svg width="26" height="22" viewBox="0 0 26 22">
                      <path
                        d={
                          a
                            ? 'M1 18h4L16 4h6L10 18h15M3 4h13'
                            : 'M1 18h4L9 4h8l4 14h4'
                        }
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                    </svg>
                    {a ? 'Z-Handle' : 'Classic'} · {a}°
                  </button>
                ))}
              </div>
              {number('gap', true)}
              {advanced && (
                <>
                  {number('length', true)}
                  {number('diameter', true)}
                </>
              )}
              {toggle('fingers', t('Разделители пальцев', 'Finger rests'))}
              {toggle('slots', t('Облегчающие прорези', 'Lightening slot'))}
              {toggle('hybrid', t('Мягкая накладка TPU', 'TPU grip pad'))}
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
                    'Цвет для надписей типа «Вставка»',
                    'Color for inlay lettering',
                  )}
                </small>
              )}
            </div>
            <details className="section lettering">
              <summary>
                {t('Надписи', 'Lettering')} <b>{c.labels.top.text}　✎</b>
              </summary>
              <Seg
                items={[
                  t('Сверху', 'Top'),
                  t('Слева', 'Left'),
                  t('Справа', 'Right'),
                ]}
                value={zones.indexOf(zone)}
                change={(i) => choose(zones[i])}
              />
              <input
                type="text"
                maxLength={16}
                aria-label={t('Надпись', 'Text')}
                value={label.text}
                onChange={(e) => mark({ text: e.target.value })}
              />
              <Seg
                items={[
                  t('Вставка', 'Inlay'),
                  t('Гравировка', 'Engrave'),
                  t('Рельеф', 'Raised'),
                ]}
                value={modes.indexOf(label.mode)}
                change={(i) => mark({ mode: modes[i] })}
              />
            </details>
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
          <>
            <p>
              {t(
                'Учебные примеры. Для своей доски укажите замеры в миллиметрах.',
                'Demo data. Enter measured dimensions in millimeters for your board.',
              )}
            </p>
            {[...boards, undefined].map((b) => (
              <button
                key={b?.id || 'custom'}
                className="board"
                onClick={() => {
                  update(selectBoard(b?.id || 'custom'))
                  open('')
                }}
              >
                {boardName(b)}
              </button>
            ))}
          </>
        )}
        {dialog === 'files' && (
          <>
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
                    set(parseConfig(await f.text()))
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
        <div hidden={dialog !== 'photo'}>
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
            hidden={!palette.length}
            ref={photo}
            onClick={(e) => {
              const el = e.currentTarget,
                rect = el.getBoundingClientRect()
              paint(
                hex(
                  el
                    .getContext('2d')!
                    .getImageData(
                      ((e.clientX - rect.x) * el.width) / rect.width,
                      ((e.clientY - rect.y) * el.height) / rect.height,
                      1,
                      1,
                    ).data,
                ),
              )
            }}
          />
          <p>
            {t(
              'Нажмите на фото или выберите оттенок. Снимок остаётся на устройстве.',
              'Tap the photo or choose a swatch. Your image stays on this device.',
            )}
          </p>
          {colors(palette)}
        </div>
        {message && <p role="alert">{message}</p>}
      </dialog>
    </>
  )
}
