// Add-ons made by other people: the operator window's parts.
// Settings → Add-ons (installed list, add from file, find online), the
// "Add this?" box, and the add-ons' slide looks next to the text settings.

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Theme } from '../../../../shared/types'
import type { WordKey, Translate } from '../../../../shared/words'
import {
  applyLook,
  compareVersions,
  CONTENT_KINDS,
  formatSize,
  type AddonCounts,
  type AddonLookChoice,
  type AddonPreview,
  type AddonSummary,
  type CatalogueEntry
} from '../../../../shared/later/addons-manifest'
import { isLockedError } from '../../../../shared/safety'
import { useUi } from '../../ui'
import { addonsApi, errorText, offers } from './client'

/** "slide looks (3), songs (12)" */
function countsText(t: Translate, c: Partial<AddonCounts>): string {
  return CONTENT_KINDS.filter((k) => (c[k] ?? 0) > 0)
    .map((k) => t(`addons.count.${k}` as WordKey, { n: c[k] ?? 0 }))
    .join(', ')
}

/** Check a file dropped onto the window and ask "Add this?". */
export function offerAddonFile(file: string): void {
  addonsApi.inspect(file).then(offers.show, (e) => refused(e))
}

let refused: (e: unknown) => void = () => {}

/** Its part of the Settings window. */
export function AddonsSettings() {
  const { t, pro } = useUi()
  const [list, setList] = useState<AddonSummary[]>([])
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  // undefined: not asked yet; null: looking.
  const [online, setOnline] = useState<CatalogueEntry[] | null | undefined>(undefined)
  const [getting, setGetting] = useState('')
  const [asking, setAsking] = useState('')

  useEffect(() => {
    void addonsApi.list().then(setList)
    return addonsApi.onChanged(setList)
  }, [])

  async function fromFile() {
    setNote(null)
    try {
      const p = await addonsApi.pickFile()
      if (p) offers.show(p)
    } catch (e) {
      setNote({ text: errorText(t, e), bad: true })
    }
  }

  async function find() {
    setNote(null)
    setOnline(null)
    try {
      setOnline(await addonsApi.catalogue())
    } catch (e) {
      setOnline(undefined)
      setNote({ text: errorText(t, e), bad: true })
    }
  }

  async function download(c: CatalogueEntry) {
    setNote(null)
    setGetting(c.id)
    try {
      offers.show(await addonsApi.download(c.id))
    } catch (e) {
      setNote({ text: errorText(t, e), bad: true })
    } finally {
      setGetting('')
    }
  }

  async function setOn(a: AddonSummary, on: boolean) {
    setNote(null)
    try {
      await addonsApi.setOn(a.id, on)
    } catch (e) {
      setNote({ text: errorText(t, e), bad: true })
    }
  }

  async function remove(a: AddonSummary) {
    setAsking('')
    try {
      const res = await addonsApi.remove(a.id)
      setNote({ text: res.keptSongs ? t('addons.removedKept', { name: a.name, n: res.keptSongs }) : t('addons.removed', { name: a.name }) })
    } catch (e) {
      setNote({ text: errorText(t, e), bad: true })
    }
  }

  return (
    <section aria-label={t('addons.title')} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('addons.title')}</h2>
      <div className="hint" style={{ lineHeight: 1.5 }}>
        {t('addons.intro')}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: 10, border: '1px dashed #3a4252', borderRadius: 8 }}>
        <button className="btn" onClick={() => void fromFile()}>
          {t('addons.fromFile')}
        </button>
        <button className="btn" disabled={online === null} onClick={() => void find()}>
          {online === null ? t('addons.finding') : t('addons.find')}
        </button>
        <span className="hint">{t('addons.dropHere')}</span>
      </div>
      {note ? (
        <div className={`note ${note.bad ? 'bad' : ''}`} role="status">
          {note.text}
        </div>
      ) : null}

      {list.length ? (
        <div className="list" role="list" aria-label={t('addons.title')}>
          {list.map((a) => (
            <div key={a.id} role="listitem" className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6, opacity: a.on ? 1 : 0.7 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, flex: '1 1 160px' }}>{a.name}</span>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={a.on} onChange={(e) => void setOn(a, e.target.checked)} /> {t('addons.on')}
                </label>
                {asking === a.id ? null : (
                  <button className="btn danger" onClick={() => setAsking(a.id)}>
                    {t('addons.remove')}
                  </button>
                )}
              </div>
              <div className="hint">
                {t('addons.by', { version: a.version, author: a.author })}
                {a.homepage ? (
                  <>
                    {' · '}
                    <button className="linkbtn" style={{ padding: 0 }} onClick={() => void addonsApi.openHomepage(a.id)}>
                      {t('addons.homepage')} ↗
                    </button>
                  </>
                ) : null}
              </div>
              <div style={{ fontSize: 13 }}>{t('addons.adds', { list: countsText(t, a.counts) })}</div>
              {pro ? <div className="hint">{a.description}</div> : null}
              {asking === a.id ? (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span>{t('addons.removeAsk', { name: a.name })}</span>
                  <button className="btn danger" onClick={() => void remove(a)}>
                    {t('addons.removeYes')}
                  </button>
                  <button className="btn" onClick={() => setAsking('')}>
                    {t('addons.keep')}
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="hint">{t('addons.none')}</div>
      )}
      {list.length ? <div className="hint">{t('addons.offHint')}</div> : null}

      {online && !online.length ? <div className="note">{t('addons.online.none')}</div> : null}
      {online?.length ? (
        <>
          <div className="hint">{t('addons.online.hint')}</div>
          <div className="list" role="list" aria-label={t('addons.find')}>
            {online.map((c) => {
              const have = list.find((a) => a.id === c.id)
              const newer = have && compareVersions(c.version, have.version) > 0
              return (
                <div key={c.id} role="listitem" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                    <div className="hint">
                      {t('addons.by', { version: c.version, author: c.author })} · {formatSize(c.size)}
                    </div>
                    {c.description ? <div className="hint">{c.description}</div> : null}
                    {c.counts ? <div className="hint">{t('addons.adds', { list: countsText(t, c.counts) })}</div> : null}
                  </div>
                  <button className="btn" disabled={!!getting || (!!have && !newer)} onClick={() => void download(c)}>
                    {getting === c.id ? t('addons.online.getting') : have ? (newer ? t('addons.online.update') : t('addons.online.have')) : t('addons.online.get')}
                  </button>
                </div>
              )
            })}
          </div>
        </>
      ) : null}

      {pro ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="linkbtn" style={{ padding: 0 }} onClick={() => void addonsApi.openGuide()}>
            {t('addons.pro.make')} ↗
          </button>
          <span className="hint">{t('addons.pro.makeHint')}</span>
        </div>
      ) : null}
    </section>
  )
}

type AskState = { kind: 'ask'; p: AddonPreview } | { kind: 'busy'; p: AddonPreview } | { kind: 'done'; lines: string[] } | { kind: 'error'; text: string }

/** "Add this?": what the add-on holds, then Add or Cancel. Shown above everything, Settings included. */
function AskDialog() {
  const { t } = useUi()
  const [state, setState] = useState<AskState | null>(null)
  const [lockNote, setLockNote] = useState('')

  useEffect(() => {
    const show = (p: AddonPreview | null) => {
      setLockNote('')
      setState(p ? { kind: 'ask', p } : null)
    }
    refused = (e) => setState({ kind: 'error', text: errorText(t, e) })
    const offs = [offers.subscribe(show), addonsApi.onOffer(offers.show), addonsApi.onRefused((m) => refused(new Error(m)))]
    // Files double-clicked before the window was ready.
    void addonsApi.pending().then((list) => list.forEach(offers.show))
    return () => offs.forEach((o) => o())
  }, [t])

  useEffect(() => {
    if (!state || state.kind === 'busy') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function close() {
    if (state?.kind === 'ask') void addonsApi.cancel(state.p.token)
    offers.close()
    setState(null)
  }

  async function add(p: AddonPreview) {
    setState({ kind: 'busy', p })
    try {
      const res = await addonsApi.install(p.token)
      offers.close()
      const lines = [t('addons.added', { name: res.summary.name })]
      if (res.skippedSongs) lines.push(t('addons.addedSkipped', { n: res.skippedSongs }))
      if (res.keptSongs) lines.push(t('addons.addedKept', { n: res.keptSongs }))
      if (res.skippedLanguages) lines.push(t('addons.addedLanguages', { n: res.skippedLanguages }))
      if (res.summary.counts.looks) lines.push(t('addons.addedLooks'))
      setState({ kind: 'done', lines })
    } catch (e) {
      // Locked: keep the offer, so it can be added after unlocking.
      if (isLockedError(e)) {
        setLockNote(t('addons.locked'))
        setState({ kind: 'ask', p })
        return
      }
      offers.close()
      setState({ kind: 'error', text: errorText(t, e) })
    }
  }

  if (!state) return null
  const m = state.kind === 'ask' || state.kind === 'busy' ? state.p.manifest : null
  return createPortal(
    <div className="overlay centered" style={{ zIndex: 50 }} role="dialog" aria-modal="true" aria-label={t('addons.ask.title')}>
      <div className="modal" style={{ width: 'min(560px, 100%)' }}>
        {state.kind === 'ask' || state.kind === 'busy' ? (
          <>
            <h1 style={{ margin: 0, fontSize: 20 }}>{t('addons.ask.title')}</h1>
            <div>
              <div style={{ fontWeight: 700, fontSize: 17 }}>{m!.name}</div>
              <div className="hint">{t('addons.ask.by', { author: m!.author, version: m!.version, size: formatSize(state.p.size) })}</div>
            </div>
            <div style={{ lineHeight: 1.5 }}>{m!.description}</div>
            <div>
              <div className="label">{t('addons.ask.contains')}</div>
              <ul style={{ margin: '6px 0 0', paddingLeft: 20, lineHeight: 1.6 }}>
                {CONTENT_KINDS.filter((k) => state.p.counts[k] > 0).map((k) => (
                  <li key={k}>{t(`addons.count.${k}` as WordKey, { n: state.p.counts[k] })}</li>
                ))}
              </ul>
            </div>
            <div className="hint">{t('addons.ask.licence', { licence: m!.licence })}</div>
            <div className="hint">{t('addons.ask.safe')}</div>
            {state.p.older ? (
              <div className="note bad">{t('addons.ask.older', { version: state.p.replaces ?? '' })}</div>
            ) : state.p.replaces ? (
              <div className="note">{t('addons.ask.replaces', { version: state.p.replaces })}</div>
            ) : null}
            {lockNote ? (
              <div className="note bad" role="status">
                {lockNote}
              </div>
            ) : null}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button className="btn" disabled={state.kind === 'busy'} onClick={close}>
                {t('addons.cancel')}
              </button>
              <button className="btn primary" disabled={state.kind === 'busy' || !!state.p.older} onClick={() => void add(state.p)}>
                {state.kind === 'busy' ? t('addons.adding') : state.p.replaces ? t('addons.ask.update') : t('addons.ask.add')}
              </button>
            </div>
          </>
        ) : (
          <>
            {state.kind === 'done' ? (
              state.lines.map((l, i) => (
                <div key={i} style={i === 0 ? { fontWeight: 700, fontSize: 17 } : { lineHeight: 1.5 }}>
                  {l}
                </div>
              ))
            ) : (
              <div className="note bad" role="alert">
                {state.text}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn primary" onClick={close}>
                {t('done')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}

/** Its button(s) in the top bar, if any. It also holds the "Add this?" box, which can open at any time. */
export function AddonsToolbar() {
  return <AskDialog />
}

/** Slide looks from add-ons that are on, as one-click choices next to the text settings. */
export function AddonLooks({ theme, onTheme }: { theme: Theme; onTheme(t: Theme): void }) {
  const { t } = useUi()
  const [looks, setLooks] = useState<AddonLookChoice[]>([])
  const [note, setNote] = useState('')
  useEffect(() => {
    void addonsApi.looks().then(setLooks)
    return addonsApi.onChanged(() => void addonsApi.looks().then(setLooks))
  }, [])
  if (!looks.length) return null

  async function use(l: AddonLookChoice) {
    setNote('')
    try {
      onTheme(await window.zamar.settings.setTheme(applyLook(theme, l.look)))
    } catch (e) {
      setNote(isLockedError(e) ? t('addons.locked') : t('addons.err.generic'))
    }
  }

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('addons.looks.title')}</h2>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {looks.map((l, i) => {
          const pic = l.look.backgroundImage ? window.zamar.settings.mediaUrl(l.look.backgroundImage) : null
          return (
            <button
              key={`${l.addonId}-${i}`}
              title={`${l.name} · ${l.addonName}`}
              aria-label={`${l.name} · ${l.addonName}`}
              onClick={() => void use(l)}
              style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'stretch', background: 'none', border: 'none', padding: 0, width: 120 }}
            >
              <span
                style={{
                  height: 68,
                  borderRadius: 6,
                  border: '2px solid #333A48',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: l.look.align === 'left' ? 'flex-start' : 'center',
                  padding: '0 8px',
                  background: pic ? `center / cover no-repeat url("${pic}"), ${l.look.background ?? theme.background}` : (l.look.background ?? theme.background),
                  color: l.look.color ?? theme.color,
                  fontFamily: l.look.fontFamily ?? theme.fontFamily,
                  fontSize: 20,
                  fontWeight: 600,
                  textShadow: (l.look.shadow ?? theme.shadow) ? '0 1px 3px rgba(0,0,0,.8)' : 'none'
                }}
              >
                Aa
              </span>
              <span style={{ fontSize: 12, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
            </button>
          )
        })}
      </div>
      <div className="hint">{t('addons.looks.hint')}</div>
      {note ? (
        <div className="note bad" role="status">
          {note}
        </div>
      ) : null}
    </>
  )
}
