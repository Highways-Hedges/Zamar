// "Who is running today?": tap your name, type your PIN. Covers the whole
// window, but the big screen is a different window and keeps what it shows.

import { useEffect, useRef, useState } from 'react'
import type { Person, RolesState } from '../../../../shared/later/roles-rules'
import { useUi } from '../../ui'
import { rolesApi } from './client'
import { roleWord } from './words'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']

export function SignIn({ state, onCode }: { state: RolesState; onCode(code: string): void }) {
  const { t } = useUi()
  const [who, setWho] = useState<Person | null>(null)
  const [pin, setPin] = useState('')
  const [note, setNote] = useState('')
  const [forgot, setForgot] = useState(false)
  const pinRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (who) pinRef.current?.focus()
  }, [who])

  // Blanking the big screen works without signing in, for emergencies.
  const [black, setBlack] = useState(false)
  useEffect(() => {
    void window.zamar.live.get().then((l) => setBlack(l.black))
    return window.zamar.live.onChange((l) => setBlack(l.black))
  }, [])

  async function go() {
    if (!who || !pin) return
    const r = await rolesApi.signIn(who.id, pin)
    setPin('')
    if (!r.ok) setNote(r.wait ? t('roles.signin.wait', { n: r.wait }) : t('roles.signin.wrong'))
  }

  function press(k: string) {
    setNote('')
    if (k === '⌫') setPin((p) => p.slice(0, -1))
    else if (k) setPin((p) => (p + k).slice(0, 8))
    pinRef.current?.focus()
  }

  return (
    <div className="overlay centered roles-signin" role="dialog" aria-modal="true" aria-label={t('roles.signin.title')}>
      <div className="welcome roles-card">
        {forgot ? (
          <Recover admins={state.people.filter((p) => p.role === 'admin')} onBack={() => setForgot(false)} onCode={onCode} />
        ) : (
          <>
            <h1>{t('roles.signin.title')}</h1>
            <p className="hint">{t('roles.signin.hint')}</p>
            {state.people.length ? (
              <div className="roles-names" role="list">
                {state.people.map((p) => (
                  <button
                    key={p.id}
                    role="listitem"
                    className={`card ${who?.id === p.id ? 'active' : ''}`}
                    onClick={() => {
                      setWho(p)
                      setPin('')
                      setNote('')
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{p.name}</div>
                    <div className="sub">{t(roleWord(p.role))}</div>
                  </button>
                ))}
              </div>
            ) : (
              <p>{t('roles.signin.nobody')}</p>
            )}
            {who ? (
              <form
                className="roles-pin"
                onSubmit={(e) => {
                  e.preventDefault()
                  void go()
                }}
              >
                <label className="field">
                  {t('roles.signin.pinFor', { name: who.name })}
                  <input
                    ref={pinRef}
                    className="input roles-pininput"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    value={pin}
                    onChange={(e) => {
                      setNote('')
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 8))
                    }}
                  />
                </label>
                <div className="roles-keypad">
                  {KEYS.map((k, i) =>
                    k ? (
                      <button key={i} type="button" className="btn" onClick={() => press(k)} aria-label={k === '⌫' ? 'Delete' : k}>
                        {k}
                      </button>
                    ) : (
                      <span key={i} />
                    )
                  )}
                </div>
                {note ? (
                  <div className="roles-note bad" role="alert">
                    {note}
                  </div>
                ) : null}
                <button className="btn primary" type="submit" disabled={pin.length < 4}>
                  {t('roles.signin.go')}
                </button>
              </form>
            ) : null}
            <div className="roles-foot">
              <span className="hint">{t('roles.signin.screenSafe')}</span>
              <button
                className={`btn ${black ? 'on' : ''}`}
                aria-pressed={black}
                title={t('header.blackHint')}
                onClick={() => void window.zamar.live.setBlack(!black)}
              >
                {t('header.black')}
              </button>
              <button className="linkbtn" onClick={() => setForgot(true)}>
                {t('roles.signin.forgot')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Forgot the Admin PIN: the recovery code sets a new one, then shows a fresh code. */
function Recover({ admins, onBack, onCode }: { admins: Person[]; onBack(): void; onCode(code: string): void }) {
  const { t } = useUi()
  const [code, setCode] = useState('')
  const [id, setId] = useState(admins[0]?.id ?? '')
  const [pin, setPin] = useState('')
  const [note, setNote] = useState('')

  async function go() {
    setNote('')
    try {
      const r = await rolesApi.recover(code, id, pin)
      // Signed in now: the code is shown over the main window, since this screen closes.
      if (r.ok) onCode(r.code)
      else setNote(r.wait ? t('roles.signin.wait', { n: r.wait }) : t('roles.recover.wrong'))
    } catch {
      setNote(t('roles.pro.err.badPin'))
    }
  }

  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault()
        void go()
      }}
    >
      <h1>{t('roles.recover.title')}</h1>
      <p className="hint">{t('roles.recover.hint')}</p>
      <label className="field">
        {t('roles.recover.code')}
        <input className="input" autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoComplete="off" />
      </label>
      <label className="field">
        {t('roles.recover.who')}
        <select className="select" value={id} onChange={(e) => setId(e.target.value)}>
          {admins.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t('roles.recover.newPin')}
        <input
          className="input"
          type="password"
          inputMode="numeric"
          maxLength={8}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
          autoComplete="off"
        />
      </label>
      {note ? (
        <div className="roles-note bad" role="alert">
          {note}
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <button type="button" className="linkbtn" onClick={onBack}>
          {t('back')}
        </button>
        <button className="btn primary" type="submit" disabled={!code.trim() || !id || pin.length < 4}>
          {t('roles.recover.go')}
        </button>
      </div>
    </form>
  )
}
