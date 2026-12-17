import { useEffect, useState } from 'react'
import { partLabel } from './diagnostics'
import type { Part } from './model'
import type { WallReport } from './walls'

export function WallCheck({
  parts,
  en,
}: {
  parts: Part[] | null
  en: boolean
}) {
  const [open, setOpen] = useState(false)
  const [threshold, setThreshold] = useState('1')
  const [result, setResult] = useState<{
    parts: Part[]
    reports: WallReport[] | null
  }>()
  const t = (ru: string, eng: string) => (en ? eng : ru)
  useEffect(() => {
    if (!open || !parts) return
    const worker = new Worker(new URL('./walls.worker.ts', import.meta.url), {
      type: 'module',
    })
    let active = true
    const finish = (reports: WallReport[] | null) => {
      if (active) setResult({ parts, reports })
      worker.terminate()
    }
    worker.onmessage = ({ data }) => finish(data)
    worker.onerror = () => finish(null)
    worker.postMessage(parts)
    return () => {
      active = false
      worker.terminate()
    }
  }, [parts, open])
  const reports = parts && result?.parts === parts ? result.reports : undefined
  const valid = Number.isFinite(+threshold) && +threshold > 0
  const unit = t('мм', 'mm')
  return (
    <details
      className="section walls"
      onToggle={(e) => {
        setOpen(e.currentTarget.open)
        if (!e.currentTarget.open) setResult(undefined)
      }}
    >
      <summary>{t('Толщина стенок', 'Wall thickness')}</summary>
      <label className="row">
        {t('Порог предупреждения', 'Warning threshold')}, {unit}
        <input
          type="number"
          step="any"
          min="0"
          inputMode="decimal"
          value={threshold}
          aria-invalid={!valid}
          onChange={(e) => setThreshold(e.target.value)}
        />
      </label>
      {!valid && (
        <strong>
          {t('Введите число больше нуля', 'Enter a positive value')}
        </strong>
      )}
      <p>
        {t(
          'Минимум по выборочным замерам. Тонкие места можно пропустить. Прочность не проверяется.',
          'Minimum across samples. Thin areas may be missed. Strength is not assessed.',
        )}
      </p>
      <div aria-live="polite">
        {!parts
          ? t('Ожидание модели', 'Waiting for model')
          : reports === undefined
            ? t('Измеряем…', 'Measuring…')
            : reports === null
              ? t('Ошибка замера', 'Measurement failed')
              : reports.map(({ name, count, minimum }) => (
                  <div className="wall-result" key={name}>
                    <div className="row">
                      <b>{partLabel(name, en)}</b>
                      <b>
                        {minimum
                          ? (minimum.mm < 0.001
                              ? '<0.001'
                              : minimum.mm.toFixed(3)) +
                            ' ' +
                            unit
                          : t('Нет замеров', 'No samples')}
                      </b>
                    </div>
                    {minimum && (
                      <>
                        {valid && minimum.mm < +threshold && (
                          <strong>{t('Ниже порога', 'Below threshold')}</strong>
                        )}
                        <small>
                          XYZ ({unit}) ·{' '}
                          {minimum.point.map((x) => x.toFixed(2)).join(' / ')}
                        </small>
                        <small>
                          {count} {t('зам. в сборке', 'assembly samples')}
                        </small>
                      </>
                    )}
                  </div>
                ))}
      </div>
    </details>
  )
}
