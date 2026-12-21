import { useState } from 'react'
import { clockText, nextClockTime, type OverlayState } from '../../../shared/safety'
import { useUi } from '../ui'
import { Modal } from './Modal'
import { useNow } from './store'
import { StarterCountdowns } from '../v2/StarterCountdowns'

interface Props {
  overlay: OverlayState
  onClose(): void
}

const remember = (key: string, fallback: string) => localStorage.getItem('zamar.over.' + key) ?? fallback
const keep = (key: string, value: string) => localStorage.setItem('zamar.over.' + key, value)

/** Countdown to the service, a message on the big screen, and a timer for the talk. */
export function OverlayDialog({ overlay, onClose }: Props) {
  const { t } = useUi()
  const api = window.zamar.safety.overlay
  const now = useNow(!!overlay.countdown || !!overlay.timer, 250)
  // countdown
  const [how, setHow] = useState<'until' | 'for'>(() => (remember('how', 'until') === 'for' ? 'for' : 'until'))
  const [time, setTime] = useState(() => remember('time', '10:30'))
  const [minutes, setMinutes] = useState(() => remember('minutes', '5'))
  const [label, setLabel] = useState(() => remember('label', t('over.labelDefault')))
  const [place, setPlace] = useState<'full' | 'corner'>(() => (remember('place', 'full') === 'corner' ? 'corner' : 'full'))
  const [timeError, setTimeError] = useState(false)
  // message
  const [text, setText] = useState(() => overlay.banner?.text ?? '')
  const [where, setWhere] = useState<'top' | 'bottom'>(() => (remember('where', 'bottom') === 'top' ? 'top' : 'bottom'))
  const [after, setAfter] = useState(() => remember('after', '0'))
  const [to, setTo] = useState<'all' | 'stage'>(() => (overlay.banner?.to ?? remember('to', 'all')) === 'stage' ? 'stage' : 'all')
  // talk timer
  const [talk, setTalk] = useState(() => remember('talk', '30'))

  function startCountdown() {
    const endsAt = how === 'until' ? nextClockTime(time, new Date()) : Date.now() + Math.max(1, Math.min(600, Number(minutes) || 0)) * 60000
    if (endsAt === null) return setTimeError(true)
    setTimeError(false)
    keep('how', how)
    keep('time', time)
    keep('minutes', minutes)
    keep('label', label)
    keep('place', place)
    void api.setCountdown({ endsAt, label: label.trim(), place })
  }

  function showMessage() {
    if (!text.trim()) return
    keep('where', where)
    keep('after', after)
    keep('to', to)
    const seconds = Number(after) || 0
    void api.setBanner({ text: text.trim(), place: where, until: seconds ? Date.now() + seconds * 1000 : null, to })
  }

  function startTalk() {
    keep('talk', talk)
    void api.setTimer({ startedAt: Date.now(), length: Math.max(1, Math.min(600, Number(talk) || 0)) * 60000 })
  }

  const left = overlay.timer ? overlay.timer.startedAt + overlay.timer.length - now : 0
  return (
    <Modal title={t('over.title')} width={980} onClose={onClose}>
      <div className="overgrid">
        <section className="overcard">
          <h2 className="h2">{t('over.countdown')}</h2>
          <div className="hint">{t('over.countdownHint')}</div>
          <div className="safetyrow">
            <label className="safetycheck">
              <input type="radio" name="how" checked={how === 'until'} onChange={() => setHow('until')} /> {t('over.until')}
            </label>
            <label className="safetycheck">
              <input type="radio" name="how" checked={how === 'for'} onChange={() => setHow('for')} /> {t('over.for')}
            </label>
          </div>
          {how === 'until' ? (
            <label className="field">
              {t('over.time')}
              <input className="input" value={time} placeholder="10:30" onChange={(e) => setTime(e.target.value)} />
            </label>
          ) : (
            <label className="field">
              {t('over.minutes')}
              <input className="input" type="number" min={1} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
          )}
          {timeError ? (
            <div className="safetybad" role="alert">
              {t('over.badTime')}
            </div>
          ) : null}
          <label className="field">
            {t('over.label')}
            <input className="input" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <div className="safetyrow">
            <label className="safetycheck">
              <input type="radio" name="place" checked={place === 'full'} onChange={() => setPlace('full')} /> {t('over.full')}
            </label>
            <label className="safetycheck">
              <input type="radio" name="place" checked={place === 'corner'} onChange={() => setPlace('corner')} /> {t('over.corner')}
            </label>
          </div>
          <div className="safetyrow">
            <button className="btn primary" onClick={startCountdown}>
              {t('over.start')}
            </button>
            {overlay.countdown ? (
              <button className="btn" onClick={() => void api.setCountdown(null)}>
                {t('over.stop')}
              </button>
            ) : null}
          </div>
          {overlay.countdown ? <div className="overnow">{t('over.running', { time: clockText(overlay.countdown.endsAt - now) })}</div> : null}
          {/* Version 2: ready-made countdowns on starter backgrounds. */}
          <StarterCountdowns />
        </section>

        <section className="overcard">
          <h2 className="h2">{t('over.message')}</h2>
          <div className="hint">{t('over.messageHint')}</div>
          <label className="field">
            {t('over.messageText')}
            <textarea className="input" rows={3} maxLength={240} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="safetyrow">
            <label className="safetycheck">
              <input type="radio" name="where" checked={where === 'bottom'} onChange={() => setWhere('bottom')} /> {t('over.bottom')}
            </label>
            <label className="safetycheck">
              <input type="radio" name="where" checked={where === 'top'} onChange={() => setWhere('top')} /> {t('over.top')}
            </label>
          </div>
          <div className="safetyrow" role="radiogroup" aria-label={t('over.who')}>
            <span className="hint">{t('over.who')}</span>
            <label className="safetycheck">
              <input type="radio" name="to" checked={to === 'all'} onChange={() => setTo('all')} /> {t('over.whoAll')}
            </label>
            <label className="safetycheck">
              <input type="radio" name="to" checked={to === 'stage'} onChange={() => setTo('stage')} /> {t('over.whoStage')}
            </label>
          </div>
          <label className="field">
            {t('over.hideAfter')}
            <select className="select" value={after} onChange={(e) => setAfter(e.target.value)}>
              <option value="0">{t('over.never')}</option>
              <option value="30">{t('over.seconds', { n: 30 })}</option>
              <option value="60">{t('over.seconds', { n: 60 })}</option>
              <option value="120">{t('over.minutesN', { n: 2 })}</option>
              <option value="300">{t('over.minutesN', { n: 5 })}</option>
            </select>
          </label>
          <div className="safetyrow">
            <button className="btn primary" disabled={!text.trim()} onClick={showMessage}>
              {t('over.show')}
            </button>
            {overlay.banner ? (
              <button className="btn" onClick={() => void api.setBanner(null)}>
                {t('over.hide')}
              </button>
            ) : null}
          </div>
          {overlay.banner ? <div className="overnow">{t('over.showing', { text: overlay.banner.text })}</div> : null}
        </section>

        <section className="overcard">
          <h2 className="h2">{t('over.timer')}</h2>
          <div className="hint">{t('over.timerHint')}</div>
          <label className="field">
            {t('over.timerMinutes')}
            <input className="input" type="number" min={1} max={600} value={talk} onChange={(e) => setTalk(e.target.value)} />
          </label>
          <div className="safetyrow">
            <button className="btn primary" onClick={startTalk}>
              {t('over.timerStart')}
            </button>
            {overlay.timer ? (
              <button className="btn" onClick={() => void api.setTimer(null)}>
                {t('over.timerStop')}
              </button>
            ) : null}
          </div>
          {overlay.timer ? (
            <div className={`overnow ${left < 0 ? 'late' : ''}`}>{left >= 0 ? t('over.timerLeft', { time: clockText(left) }) : t('over.timerOver', { time: clockText(-left) })}</div>
          ) : null}
        </section>
      </div>
    </Modal>
  )
}
