// Settings → People and permissions, and Campuses. Setting these up is Pro only.

import { useEffect, useState } from 'react'
import type { BibleInfo } from '../../../../shared/types'
import { ROLES, type LogEntry, type Person, type Role, type RolesState } from '../../../../shared/later/roles-rules'
import type { WordKey } from '../../../../shared/words'
import { useUi } from '../../ui'
import { Modal } from '../../safety/Modal'
import { rolesApi, rolesErrorCode } from './client'
import { useRoles } from './store'
import { roleWord } from './words'
import { RecoveryCode } from './RecoveryCode'

const ROLE_HINT: Record<Role, WordKey> = { admin: 'roles.pro.roleAdmin', planner: 'roles.pro.rolePlanner', operator: 'roles.pro.roleOperator' }

/** The words for a refused set-up change. */
function useErrorText() {
  const { t } = useUi()
  return (e: unknown): string => {
    const code = rolesErrorCode(e)
    return code ? t(`roles.pro.err.${code}` as WordKey) : e instanceof Error ? e.message : String(e)
  }
}

export function RolesSettingsSection() {
  const { t, pro } = useUi()
  const s = useRoles()
  const [code, setCode] = useState<string | null>(null)
  const isAdmin = !s.on || s.person?.role === 'admin'
  if (!pro) {
    return s.on ? (
      <>
        <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('roles.pro.title')}</h2>
        <div className="hint">{t('roles.onSimple')}</div>
      </>
    ) : null
  }
  return (
    <div className="roles-settings">
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('roles.pro.title')}</h2>
      <div className="hint">{t('roles.pro.intro')}</div>
      {!s.on ? <TurnOn onCode={setCode} /> : isAdmin ? <People state={s} onCode={setCode} /> : <div className="hint">{t('roles.pro.onNow')}</div>}
      {isAdmin ? <Campuses state={s} /> : null}
      {code ? <RecoveryCode code={code} lead={t('roles.pro.codeBody')} onDone={() => setCode(null)} /> : null}
    </div>
  )
}

function TurnOn({ onCode }: { onCode(code: string): void }) {
  const { t } = useUi()
  const errorText = useErrorText()
  const [hasAdmin, setHasAdmin] = useState(false)
  const [asking, setAsking] = useState(false)
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    void rolesApi.people().then((list) => setHasAdmin(list.some((p) => p.role === 'admin')))
  }, [])

  async function turnOn() {
    setNote('')
    try {
      const r = await rolesApi.setOn(true, hasAdmin ? undefined : { name, pin })
      if (r.code) onCode(r.code)
    } catch (e) {
      setNote(errorText(e))
    }
  }

  return (
    <>
      <div className="hint">{t('roles.pro.off')}</div>
      {!asking ? (
        <div>
          <button className="btn" onClick={() => (hasAdmin ? void turnOn() : setAsking(true))}>
            {t('roles.pro.turnOn')}
          </button>
        </div>
      ) : (
        <form
          className="roles-form"
          onSubmit={(e) => {
            e.preventDefault()
            void turnOn()
          }}
        >
          <div style={{ fontWeight: 600 }}>{t('roles.pro.firstAdmin')}</div>
          <label className="field">
            {t('roles.pro.name')}
            <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            {t('roles.pro.pin')}
            <PinInput value={pin} onChange={setPin} />
          </label>
          {note ? <div className="roles-note bad">{note}</div> : null}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn primary" type="submit" disabled={!name.trim() || pin.length < 4}>
              {t('roles.pro.turnOn').replace('…', '')}
            </button>
            <button className="btn" type="button" onClick={() => setAsking(false)}>
              {t('cancel')}
            </button>
          </div>
        </form>
      )}
    </>
  )
}

function PinInput({ value, onChange, placeholder }: { value: string; onChange(v: string): void; placeholder?: string }) {
  return (
    <input
      className="input"
      type="password"
      inputMode="numeric"
      autoComplete="new-password"
      maxLength={8}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 8))}
    />
  )
}

function People({ state, onCode }: { state: RolesState; onCode(code: string): void }) {
  const { t } = useUi()
  const errorText = useErrorText()
  const [people, setPeople] = useState<Person[]>([])
  const [editing, setEditing] = useState<Person | 'new' | null>(null)
  const [note, setNote] = useState('')
  const [log, setLog] = useState(false)
  useEffect(() => {
    void rolesApi.people().then(setPeople)
  }, [state])

  async function remove(p: Person) {
    setNote('')
    try {
      setPeople(await rolesApi.removePerson(p.id))
    } catch (e) {
      setNote(errorText(e))
    }
  }

  const campusName = (id: string) => state.campuses.find((c) => c.id === id)?.name ?? ''
  return (
    <>
      <div className="hint">{t('roles.pro.onNow')}</div>
      <div className="roles-people" role="list" aria-label={t('roles.pro.people')}>
        {people.map((p) =>
          editing !== 'new' && editing?.id === p.id ? (
            <PersonForm key={p.id} person={p} state={state} onDone={(list) => (list && setPeople(list), setEditing(null))} />
          ) : (
            <div key={p.id} role="listitem" className="roles-row">
              <span style={{ fontWeight: 600 }}>
                {p.name} {state.person?.id === p.id ? <span className="hint">{t('roles.pro.you')}</span> : null}
              </span>
              <span className="chip">{t(roleWord(p.role))}</span>
              <span className="hint" style={{ flex: 1 }}>
                {state.campuses.length && p.role !== 'admin' ? (p.campuses.length ? p.campuses.map(campusName).join(', ') : t('roles.pro.allCampuses')) : ''}
              </span>
              <button className="btn" onClick={() => setEditing(p)}>
                {t('roles.pro.edit')}
              </button>
              <button
                className="btn"
                disabled={state.person?.id === p.id}
                title={state.person?.id === p.id ? t('roles.pro.err.notYourself') : undefined}
                onClick={() => void remove(p)}
              >
                {t('roles.pro.remove')}
              </button>
            </div>
          )
        )}
      </div>
      {editing === 'new' ? <PersonForm person={null} state={state} onDone={(list) => (list && setPeople(list), setEditing(null))} /> : null}
      {note ? <div className="roles-note bad">{note}</div> : null}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => setEditing('new')} disabled={editing === 'new'}>
          + {t('roles.pro.add')}
        </button>
        <button className="btn" onClick={() => setLog(true)}>
          {t('roles.pro.log')}
        </button>
        <button className="btn" onClick={async () => onCode(await rolesApi.createRecovery())}>
          {t('roles.pro.newCode')}
        </button>
        <button className="btn" onClick={() => void rolesApi.setOn(false)}>
          {t('roles.pro.turnOff')}
        </button>
      </div>
      {log ? <LogDialog onClose={() => setLog(false)} /> : null}
    </>
  )
}

function PersonForm({ person, state, onDone }: { person: Person | null; state: RolesState; onDone(list: Person[] | null): void }) {
  const { t } = useUi()
  const errorText = useErrorText()
  const [name, setName] = useState(person?.name ?? '')
  const [role, setRole] = useState<Role>(person?.role ?? 'operator')
  const [pin, setPin] = useState('')
  const [campuses, setCampuses] = useState<string[]>(person?.campuses ?? [])
  const [note, setNote] = useState('')

  async function save() {
    setNote('')
    try {
      onDone(await rolesApi.savePerson({ id: person?.id, name, role, campuses, pin: pin || undefined }))
    } catch (e) {
      setNote(errorText(e))
    }
  }

  return (
    <form
      className="roles-form"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label className="field">
          {t('roles.pro.name')}
          <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          {person ? t('roles.pro.pinKeep') : t('roles.pro.pin')}
          <PinInput value={pin} onChange={setPin} />
        </label>
      </div>
      <div className="field" role="radiogroup" aria-label={t('roles.pro.role')}>
        {t('roles.pro.role')}
        {ROLES.map((r) => (
          <label key={r} style={{ display: 'flex', gap: 8, alignItems: 'baseline', color: 'var(--text)', fontSize: 13 }}>
            <input type="radio" name={`role-${person?.id ?? 'new'}`} checked={role === r} onChange={() => setRole(r)} />
            {t(ROLE_HINT[r])}
          </label>
        ))}
      </div>
      {state.campuses.length > 1 && role !== 'admin' ? (
        <div className="field">
          {t('roles.pro.campusesFor')}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', color: 'var(--text)', fontSize: 13 }}>
            {state.campuses.map((c) => (
              <label key={c.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={campuses.includes(c.id)}
                  onChange={(e) => setCampuses((list) => (e.target.checked ? [...list, c.id] : list.filter((x) => x !== c.id)))}
                />
                {c.name}
              </label>
            ))}
            <span className="hint">{campuses.length ? '' : t('roles.pro.allCampuses')}</span>
          </div>
        </div>
      ) : null}
      {note ? <div className="roles-note bad">{note}</div> : null}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn primary" type="submit" disabled={!name.trim() || (!person && pin.length < 4)}>
          {t('roles.pro.save')}
        </button>
        <button className="btn" type="button" onClick={() => onDone(null)}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}

function LogDialog({ onClose }: { onClose(): void }) {
  const { t } = useUi()
  const [rows, setRows] = useState<LogEntry[] | null>(null)
  useEffect(() => {
    void rolesApi.log().then(setRows)
  }, [])
  return (
    <Modal title={t('roles.pro.log')} width={720} onClose={onClose}>
      <div className="hint">{t('roles.pro.logHint')}</div>
      {rows && !rows.length ? <div className="hint">{t('roles.pro.logEmpty')}</div> : null}
      {rows?.length ? (
        <div className="roles-log">
          <table>
            <thead>
              <tr>
                <th>{t('roles.pro.logWhen')}</th>
                <th>{t('roles.pro.logWho')}</th>
                <th>{t('roles.pro.logWhat')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{new Date(r.at).toLocaleString()}</td>
                  <td>{r.person}</td>
                  <td>
                    <code>{r.action}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Modal>
  )
}

function Campuses({ state }: { state: RolesState }) {
  const { t } = useUi()
  const errorText = useErrorText()
  const [bibles, setBibles] = useState<BibleInfo[]>([])
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    void window.zamar.bibles.list().then(setBibles)
  }, [])

  async function run(fn: () => Promise<unknown>) {
    setNote('')
    try {
      await fn()
    } catch (e) {
      setNote(errorText(e))
    }
  }

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('roles.pro.campuses')}</h2>
      <div className="hint">{t('roles.pro.campusesIntro')}</div>
      {state.campuses.length ? (
        <>
          <label className="field" style={{ maxWidth: 360 }}>
            {t('roles.pro.thisComputer')}
            <select className="select" value={state.campusId} onChange={(e) => void run(() => rolesApi.setCampus(e.target.value))}>
              {state.campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="hint">{t('roles.pro.lookHint')}</div>
          <div className="roles-people" role="list" aria-label={t('roles.pro.campuses')}>
            {state.campuses.map((c, i) => (
              <div key={c.id} role="listitem" className="roles-row">
                <input
                  className="input"
                  aria-label={t('roles.pro.campusName')}
                  defaultValue={c.name}
                  style={{ flex: 1, minWidth: 120 }}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && void run(() => rolesApi.saveCampus({ ...c, name: e.target.value }))}
                />
                <select
                  className="select"
                  aria-label={t('roles.pro.bible')}
                  title={t('roles.pro.bible')}
                  value={c.bibleId}
                  onChange={(e) => void run(() => rolesApi.saveCampus({ ...c, bibleId: e.target.value }))}
                >
                  <option value="">
                    {t('roles.pro.bible')}: {t('roles.pro.bibleKeep')}
                  </option>
                  {bibles.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.abbreviation || b.name}
                    </option>
                  ))}
                </select>
                {i === 0 && state.campuses.length > 1 ? (
                  <span className="hint">{t('roles.pro.firstCampus')}</span>
                ) : (
                  <button className="btn" onClick={() => void run(() => rolesApi.removeCampus(c.id))}>
                    {t('roles.pro.remove')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      ) : null}
      <form
        style={{ display: 'flex', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          void run(async () => {
            await rolesApi.saveCampus({ name })
            setName('')
          })
        }}
      >
        <input
          className="input"
          placeholder={t('roles.pro.campusName')}
          aria-label={t('roles.pro.campusName')}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn" type="submit" disabled={!name.trim()}>
          + {t('roles.pro.addCampus')}
        </button>
      </form>
      {note ? <div className="roles-note bad">{note}</div> : null}
    </>
  )
}
