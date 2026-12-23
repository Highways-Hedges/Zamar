import { useEffect, useState } from 'react'
import type { LiveState } from '../../../shared/types'
import { clockText } from '../../../shared/safety'
import { useUi } from '../ui'
import { useNow, useOverlay } from './store'
import './safety.css'

/**
 * Under the copy of the big screen: what is running over the slides (countdown,
 * message, talk timer) with a way to stop each, and fixing a word on screen.
 */
export function LiveExtras({ live }: { live: LiveState }) {
  const { t } = useUi()
  const overlay = useOverlay()
  const now = useNow(!!overlay.countdown || !!overlay.timer, 250)
  const api = window.zamar.safety
  const slide = live.item?.slides[live.index]
  const words = live.item?.ref.kind === 'song' && slide?.content.kind === 'song' ? slide.content.text : null
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [failed, setFailed] = useState(false)

  // Moving to another slide closes the little editor.
  useEffect(() => {
    setEditing(false)
    setFailed(false)
  }, [words])

  async function save() {
    const ok = await api.fixWords(text)
    if (ok) setEditing(false)
    else setFailed(true)
  }

  // Fixed "just for today": the song stays as it is (src/main/v1a.ts).
  const todayKey = `zamar.fixedToday.${new Date().toDateString()}`
  const fixedToday = (): string[] => {
    try {
      return JSON.parse(localStorage.getItem(todayKey) ?? '[]') as string[]
    } catch {
      return []
    }
  }
  async function saveToday() {
    const ok = await window.zamar.v1a.fixToday(text)
    if (!ok) return setFailed(true)
    localStorage.setItem(todayKey, JSON.stringify([...fixedToday(), text.trim()].slice(-100)))
    setEditing(false)
  }
  const isFixedToday = words !== null && fixedToday().includes(words.trim())

  const left = overlay.timer ? overlay.timer.startedAt + overlay.timer.length - now : 0
  return (
    <>
      {overlay.countdown || overlay.banner || overlay.timer ? (
        <div className="overchips">
          {overlay.countdown ? (
            <div className="overchip">
              <span className="ellipsis">⏱ {t('over.running', { time: clockText(overlay.countdown.endsAt - now) })}</span>
              <button className="linkbtn" onClick={() => void api.overlay.setCountdown(null)}>
                {t('over.stop')}
              </button>
            </div>
          ) : null}
          {overlay.banner ? (
            <div className="overchip">
              <span className="ellipsis">
                {overlay.banner.to === 'stage' ? `${t('over.stageOnly')} ` : ''}
                {t('over.showing', { text: overlay.banner.text })}
              </span>
              <button className="linkbtn" onClick={() => void api.overlay.setBanner(null)}>
                {t('over.hide')}
              </button>
            </div>
          ) : null}
          {overlay.timer ? (
            <div className={`overchip ${left < 0 ? 'late' : ''}`}>
              <span className="ellipsis">{left >= 0 ? t('over.timerLeft', { time: clockText(left) }) : t('over.timerOver', { time: clockText(-left) })}</span>
              <button className="linkbtn" onClick={() => void api.overlay.setTimer(null)}>
                {t('over.timerStop')}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {words !== null && !live.black && !live.logo ? (
        editing ? (
          <div className="fixwords">
            <textarea
              className="input"
              rows={Math.min(8, Math.max(2, text.split('\n').length))}
              value={text}
              autoFocus
              aria-label={t('fix.button')}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  setEditing(false)
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void save()
              }}
            />
            {failed ? (
              <div className="safetybad" role="alert">
                {t('fix.cannot')}
              </div>
            ) : (
              <div className="hint">
                {t('fix.hint')} {t('fix.todayHint')}
              </div>
            )}
            <div className="safetyrow">
              <button className="btn primary" disabled={!text.trim() || text.trim() === words.trim()} onClick={() => void save()}>
                {t('fix.always')}
              </button>
              <button className="btn" title={t('fix.todayHint')} disabled={!text.trim() || text.trim() === words.trim()} onClick={() => void saveToday()}>
                {t('fix.today')}
              </button>
              <button className="btn" onClick={() => setEditing(false)}>
                {t('cancel')}
              </button>
            </div>
          </div>
        ) : (
          <>
          {isFixedToday ? (
            <div className="hint" style={{ color: 'var(--chorus)' }}>
              {t('fix.fixedToday')} ·{' '}
              <button className="linkbtn" onClick={() => void window.zamar.v1a.unfixToday()}>
                {t('fix.undoToday')}
              </button>
            </div>
          ) : null}
          <button
            className="linkbtn fixbtn"
            title={t('fix.hint')}
            onClick={() => {
              setText(words)
              setFailed(false)
              setEditing(true)
            }}
          >
            ✎ {t('fix.button')}
          </button>
          </>
        )
      ) : null}
    </>
  )
}
