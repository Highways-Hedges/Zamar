// Settings: control Zamar from a Stream Deck / Companion (web links), OSC and MIDI.
// Pro only; Simple shows one line saying a church helper can set it up.

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { buttonUrl, CONTROL_BUTTONS, noteName, type ControlButton, type ControlPatch, type ControlStatus, type MidiTrigger } from '../../../shared/v2/control'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'
import { cancelLearn, learnMidi, midiSnapshot, subscribeMidi } from './controlMidi'

const LABELS: Record<ControlButton, WordKey> = {
  next: 'control.btn.next',
  prev: 'control.btn.prev',
  'slide/1': 'control.btn.slide1',
  'item/next': 'control.btn.itemNext',
  'item/prev': 'control.btn.itemPrev',
  'black/toggle': 'control.btn.black',
  'clear/toggle': 'control.btn.clear',
  'logo/toggle': 'control.btn.logo',
  'pause/toggle': 'control.btn.pause',
  restart: 'control.btn.restart',
  'countdown/stop': 'control.btn.countdownStop',
  'message/hide': 'control.btn.messageHide'
}

const h3: CSSProperties = { margin: '10px 0 0', fontSize: 13.5 }
const box: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 10, background: 'var(--raised)', border: '1px solid var(--line2)' }
const row: CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }
const check: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10 }
const mono: CSSProperties = { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 12.5, userSelect: 'all', overflowWrap: 'anywhere' }
const small: CSSProperties = { padding: '4px 9px', fontSize: 12 }

/** A port box that only takes effect when the person presses the button (no restart on every key). */
function PortField({ value, onApply }: { value: number; onApply(port: number): void }) {
  const { t } = useUi()
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const n = Number(text)
  const ok = Number.isInteger(n) && n >= 1024 && n <= 65535
  return (
    <span style={row}>
      <label style={check}>
        {t('control.port')}
        <input className="input" style={{ width: 84 }} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 5))} />
      </label>
      {ok && n !== value ? (
        <button className="btn" style={small} onClick={() => onApply(n)}>
          {t('control.apply')}
        </button>
      ) : null}
    </span>
  )
}

export function triggerText(t: ReturnType<typeof useUi>['t'], tr: MidiTrigger): string {
  const ch = tr.channel + 1
  if (tr.type === 'note') return t('control.midi.note', { name: `${noteName(tr.number)} / ${tr.number}`, ch })
  if (tr.type === 'cc') return t('control.midi.cc', { n: tr.number, ch })
  return t('control.midi.pc', { n: tr.number + 1, ch })
}

export function ControlSettings() {
  const { t, pro } = useUi()
  const api = window.zamar.v2.control
  const [st, setSt] = useState<ControlStatus | null>(null)
  const [copied, setCopied] = useState('')
  const midi = useSyncExternalStore(subscribeMidi, midiSnapshot)

  useEffect(() => {
    void api.status().then(setSt)
    const off = api.onStatus(setSt)
    return () => {
      off()
      cancelLearn()
    }
  }, [api])

  if (!pro) {
    return (
      <>
        <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('control.title')}</h2>
        <div className="hint">{t('control.simple')}</div>
      </>
    )
  }
  if (!st) return null

  const s = st.settings
  const set = (patch: ControlPatch) => void api.set(patch).then(setSt)
  const copy = (id: string, text: string) => {
    void api.copy(text).then(() => {
      setCopied(id)
      setTimeout(() => setCopied((c) => (c === id ? '' : c)), 1500)
    })
  }
  const link = (button: string) => buttonUrl('127.0.0.1', st.http.port, button, s.key)
  const lanHost = st.http.addresses.find((a) => a !== '127.0.0.1')
  const mapOf = (b: ControlButton) => s.midi.maps.find((m) => m.button === b)
  const ago = st.last ? Math.max(0, Math.round((Date.now() - st.last.at) / 1000)) : 0
  const midiOn = s.midi.on
  const httpOn = s.http.on

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('control.title')}</h2>
      <div className="hint">{t('control.intro')}</div>

      {/* ---- web links */}
      <h3 style={h3}>{t('control.http.title')}</h3>
      <div style={box}>
        <label style={{ ...check, fontWeight: 600 }}>
          <input type="checkbox" checked={httpOn} onChange={(e) => set({ http: { on: e.target.checked } })} /> {t('control.http.on')}
        </label>
        {httpOn && st.http.running ? (
          <div className="saved" role="status">
            {t('control.http.listening', { address: `http://127.0.0.1:${st.http.port}` })}
          </div>
        ) : null}
        {httpOn && st.http.problem ? (
          <div className="note bad" role="alert">
            {st.http.problem === 'in-use' ? t('control.http.inUse', { port: s.http.port }) : t('control.http.failed')}
          </div>
        ) : null}
        <div style={row}>
          <PortField value={s.http.port} onApply={(port) => set({ http: { port } })} />
        </div>
        <label style={check}>
          <input type="checkbox" checked={s.http.lan} onChange={(e) => set({ http: { lan: e.target.checked } })} /> {t('control.http.lan')}
        </label>
        {httpOn && s.http.lan && lanHost ? <div className="hint">{t('control.http.lanAddress', { address: `http://${lanHost}:${st.http.port}` })}</div> : null}
        {httpOn ? (
          <>
            <div style={row}>
              <span style={{ fontWeight: 600 }}>{t('control.key')}</span>
              <span style={mono}>{s.key}</span>
            </div>
            <div className="hint">{t('control.keyHint')}</div>
            <div style={row}>
              <button className="btn" style={small} onClick={() => copy('key', s.key)}>
                {copied === 'key' ? t('control.copied') : t('control.copyKey')}
              </button>
              <button className="btn" style={small} onClick={() => void api.newKey().then(setSt)}>
                {t('control.newKey')}
              </button>
              <span className="hint" style={{ flex: '1 1 200px' }}>
                {t('control.newKeyHint')}
              </span>
            </div>
            <div className="hint">{t('control.http.howTo')}</div>
          </>
        ) : null}
      </div>

      {/* ---- OSC */}
      <h3 style={h3}>{t('control.osc.title')}</h3>
      <div style={box}>
        <label style={{ ...check, fontWeight: 600 }}>
          <input type="checkbox" checked={s.osc.on} onChange={(e) => set({ osc: { on: e.target.checked } })} /> {t('control.osc.on')}
        </label>
        {s.osc.on && st.osc.running ? (
          <div className="saved" role="status">
            {t('control.osc.listening', { port: st.osc.port })}
          </div>
        ) : null}
        {s.osc.on && st.osc.problem ? (
          <div className="note bad" role="alert">
            {st.osc.problem === 'in-use' ? t('control.osc.inUse', { port: s.osc.port }) : t('control.osc.failed')}
          </div>
        ) : null}
        <div style={row}>
          <PortField value={s.osc.port} onApply={(port) => set({ osc: { port } })} />
        </div>
        <label style={check}>
          <input type="checkbox" checked={s.osc.localOnly} onChange={(e) => set({ osc: { localOnly: e.target.checked } })} /> {t('control.osc.localOnly')}
        </label>
        {!s.osc.localOnly ? <div className="hint">{t('control.osc.openHint')}</div> : null}
        {s.osc.on && !s.osc.localOnly && st.osc.addresses.length > 1 ? (
          <div className="hint">{t('control.osc.addresses', { address: `${st.osc.addresses[1]}:${st.osc.port}` })}</div>
        ) : null}
        {s.osc.on ? (
          <>
            <div className="hint">{t('control.osc.howTo')}</div>
            <FeedbackFields host={s.osc.feedbackHost} port={s.osc.feedbackPort} onSave={(feedbackHost, feedbackPort) => set({ osc: { feedbackHost, feedbackPort } })} />
          </>
        ) : null}
      </div>

      {/* ---- MIDI */}
      <h3 style={h3}>{t('control.midi.title')}</h3>
      <div style={box}>
        <label style={{ ...check, fontWeight: 600 }}>
          <input type="checkbox" checked={midiOn} onChange={(e) => set({ midi: { on: e.target.checked } })} /> {t('control.midi.on')}
        </label>
        {midiOn ? (
          <>
            {!midi.supported ? (
              <div className="note bad">{t('control.midi.unsupported')}</div>
            ) : midi.failed ? (
              <div className="note bad">{t('control.midi.failed')}</div>
            ) : midi.devices.length ? (
              <div className="saved" role="status">
                {t('control.midi.devices', { names: midi.devices.join(', ') })}
              </div>
            ) : (
              <div className="hint">{t('control.midi.none')}</div>
            )}
            {midi.lastPress ? <div className="hint">{t('control.midi.last', { what: triggerText(t, midi.lastPress) })}</div> : null}
            <div className="hint">{t('control.midi.howTo')}</div>
          </>
        ) : null}
      </div>

      {/* ---- the actions: a link to copy and a MIDI press for each */}
      {httpOn || midiOn ? (
        <div style={{ display: 'grid', gridTemplateColumns: `minmax(140px, 1fr)${httpOn ? ' auto' : ''}${midiOn ? ' minmax(120px, auto) auto' : ''}`, gap: '6px 10px', alignItems: 'center' }}>
          {CONTROL_BUTTONS.map((b) => {
            const m = mapOf(b)
            const learning = midi.learning === b
            return (
              <div key={b} style={{ display: 'contents' }}>
                <span>{t(LABELS[b])}</span>
                {httpOn ? (
                  <button className="btn" style={small} title={link(b)} onClick={() => copy(b, link(b))}>
                    {copied === b ? t('control.copied') : t('control.copyLink')}
                  </button>
                ) : null}
                {midiOn ? (
                  <>
                    <span className="hint">{learning ? t('control.midi.press') : m ? triggerText(t, m.trigger) : t('control.midi.unset')}</span>
                    <span style={{ display: 'flex', gap: 6 }}>
                      <button
                        className={learning ? 'btn on' : 'btn'}
                        style={small}
                        disabled={!midi.devices.length && !learning}
                        onClick={() => (learning ? cancelLearn() : learnMidi(b, (tr) => void api.learn(b, tr).then(setSt)))}
                      >
                        {learning ? t('cancel') : t('control.midi.learn')}
                      </button>
                      {m ? (
                        <button className="linkbtn" style={{ fontSize: 12 }} onClick={() => void api.learn(b, null).then(setSt)}>
                          {t('control.midi.forget')}
                        </button>
                      ) : null}
                    </span>
                  </>
                ) : null}
              </div>
            )
          })}
          {httpOn ? (
            <div style={{ display: 'contents' }}>
              <span>{t('control.btn.state')}</span>
              <button className="btn" style={small} title={link('state')} onClick={() => copy('state', link('state'))}>
                {copied === 'state' ? t('control.copied') : t('control.copyLink')}
              </button>
              {midiOn ? (
                <>
                  <span />
                  <span />
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {st.last ? (
        <div className="hint" role="status">
          {t('control.last', { what: st.last.what, from: t(`control.from.${st.last.from}` as WordKey) })} · {ago}s
        </div>
      ) : null}
    </>
  )
}

/** Where to send what is showing, for desks and Companion buttons that light up. */
function FeedbackFields({ host, port, onSave }: { host: string; port: number; onSave(host: string, port: number): void }) {
  const { t } = useUi()
  const [h, setH] = useState(host)
  const [p, setP] = useState(String(port))
  useEffect(() => setH(host), [host])
  useEffect(() => setP(String(port)), [port])
  const n = Number(p)
  const changed = h.trim() !== host || n !== port
  const ok = Number.isInteger(n) && n >= 1024 && n <= 65535 && (h.trim() === '' || /^[a-zA-Z0-9.:-]+$/.test(h.trim()))
  return (
    <>
      <div style={{ fontWeight: 600, marginTop: 4 }}>{t('control.osc.feedback')}</div>
      <div style={row}>
        <label style={check}>
          {t('control.osc.feedbackHost')}
          <input className="input" style={{ width: 150 }} value={h} placeholder="127.0.0.1" onChange={(e) => setH(e.target.value.slice(0, 120))} />
        </label>
        <label style={check}>
          {t('control.port')}
          <input className="input" style={{ width: 84 }} inputMode="numeric" value={p} onChange={(e) => setP(e.target.value.replace(/\D/g, '').slice(0, 5))} />
        </label>
        {changed && ok ? (
          <button className="btn" style={small} onClick={() => onSave(h.trim(), n)}>
            {t('control.apply')}
          </button>
        ) : null}
      </div>
      <div className="hint">{t('control.osc.feedbackHint')}</div>
    </>
  )
}
