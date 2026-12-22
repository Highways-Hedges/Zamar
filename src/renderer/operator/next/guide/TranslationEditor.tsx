// The translation editor: each English phrase beside its translation. A fix is
// saved the moment the reviewer leaves the box; "Save my fixes to a file" writes
// only what they changed, to send back for everyone.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isRightToLeft, type LanguageInfo } from '../../../../shared/languages'
import {
  countChanges,
  editText,
  holesOf,
  progress,
  putBack,
  rows as makeRows,
  type LanguageChanges,
  type Row,
  type RowFilter,
  type TextMode,
  type TextProblem
} from '../../../../shared/next/guide-translate'
import type { TranslationOpen, TranslationSaved } from '../../../../shared/next/guide-types'
import type { Word } from '../../../../shared/words'
import { useUi } from '../../ui'
import { refuseIfLocked, useLock } from '../../safety/store'
import './guide.css'

const PAGE = 40
const call = <T,>(channel: string, ...args: unknown[]) => window.zamar.next.call<T>(channel, ...args)

export function TranslationEditor({ onClose }: { onClose(): void }) {
  const { t } = useUi()
  const lock = useLock()
  const [list, setList] = useState<LanguageInfo[] | null>(null)
  const [open, setOpen] = useState<TranslationOpen | null>(null)
  const [words, setWords] = useState<Record<string, Partial<Word>>>({})
  const [changes, setChanges] = useState<LanguageChanges | null>(null)
  const [q, setQ] = useState('')
  const [show, setShow] = useState<RowFilter>('all')
  const [limit, setLimit] = useState(PAGE)
  const [problems, setProblems] = useState<Record<string, TextProblem | 'missing'>>({})
  const [note, setNote] = useState<{ text: string; bad?: boolean; send?: boolean } | null>(null)
  const [adding, setAdding] = useState(false)
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  /** Something was changed in this sitting. */
  const dirty = useRef(false)
  /** Saves still on their way to the main process. */
  const saving = useRef<Promise<unknown>>(Promise.resolve())

  const load = useCallback(async (code: string) => {
    setNote(null)
    setProblems({})
    setLimit(PAGE)
    if (!code) return setOpen(null)
    const o = await call<TranslationOpen | null>('guide2:lang:get', code)
    setOpen(o)
    setWords(o?.words ?? {})
    setChanges(o?.changes ?? null)
  }, [])

  useEffect(() => {
    void window.zamar.language.list().then((l) => {
      setList(l)
      // Start on the language Zamar is showing, or the only one there is.
      const now = window.zamar.language.current?.code ?? (l.length === 1 ? l[0].code : '')
      if (now) void load(now)
    })
  }, [load])

  const finish = useCallback(async () => {
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    await saving.current.catch(() => {})
    // The window draws itself again in the corrected words.
    if (dirty.current && open?.inUse) return void window.zamar.language.choose(open.code)
    onClose()
  }, [open, onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Settings is open underneath and also closes on Escape: only this window should.
      e.preventDefault()
      e.stopImmediatePropagation()
      void finish()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [finish])

  const counts = useMemo(() => {
    if (!changes) return { all: 0, todo: 0, mine: 0 }
    return { all: makeRows(words, changes).length, todo: makeRows(words, changes, { show: 'todo' }).length, mine: makeRows(words, changes, { show: 'mine' }).length }
  }, [words, changes])
  const found = useMemo(() => (changes ? makeRows(words, changes, { q, show }) : []), [words, changes, q, show])
  const done = useMemo(() => progress(words), [words])

  /** Change texts of one phrase (`text` null puts it back). The screen changes at once; the file follows. */
  const save = (key: string, modes: TextMode[], text: string | null) => {
    if (!open || !changes) return
    let w = words
    let ch = changes
    const bad: Record<string, TextProblem | 'missing'> = {}
    const good: TextMode[] = []
    for (const mode of modes) {
      const r = text === null ? putBack(w, ch, key, mode) : editText(w, ch, key, mode, text)
      if (r.problem) bad[`${key}/${mode}`] = r.problem
      else {
        if (r.words !== w) good.push(mode)
        w = r.words
        ch = r.changes
      }
    }
    setProblems((p) => {
      const next = { ...p }
      for (const mode of modes) delete next[`${key}/${mode}`]
      return { ...next, ...bad }
    })
    if (!good.length) return
    if (refuseIfLocked(lock)) return
    dirty.current = true
    setWords(w)
    setChanges(ch)
    setNote(null)
    const code = open.code
    saving.current = saving.current
      .catch(() => {})
      .then(async () => {
        for (const mode of good) {
          const r = await call<TranslationSaved>('guide2:lang:saveText', code, key, mode, text)
          if (r.problem) throw new Error(r.problem)
        }
      })
      .catch(async () => {
        // The file and the screen disagree (refused, or the file is gone): show what the file has.
        setNote({ text: t('guide.tr.failed'), bad: true })
        const o = await call<TranslationOpen | null>('guide2:lang:get', code).catch(() => null)
        if (o) {
          setWords(o.words)
          setChanges(o.changes)
        }
      })
  }

  const create = async () => {
    if (refuseIfLocked(lock)) return
    const problem = await call<'code' | 'name' | 'exists' | null>('guide2:lang:create', newCode, newName)
    if (problem) return setNote({ text: t(problem === 'code' ? 'guide.tr.badCode' : problem === 'name' ? 'guide.tr.badName' : 'guide.tr.exists'), bad: true })
    setList(await window.zamar.language.list())
    setAdding(false)
    await load(newCode.trim())
    setNewCode('')
    setNewName('')
  }

  const saveFile = async () => {
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    await saving.current.catch(() => {})
    const r = await call<'saved' | 'nothing' | null>('guide2:lang:saveChangesFile', open!.code)
    if (r === 'saved') setNote({ text: t('guide.tr.savedFile'), send: true })
  }

  const rtl = open ? isRightToLeft(open.code) : false
  const mineCount = changes ? countChanges(changes) : 0

  return createPortal(
    <div className="overlay guide-over" role="dialog" aria-modal="true" aria-label={t('guide.tr.title')}>
      <div className="modal guide-tr">
        <div className="modalhead">
          <h1>{t('guide.tr.title')}</h1>
          {open ? (
            <span className="hint" role="status">
              {t('guide.tr.progress', done)}
            </span>
          ) : null}
          <button className="btn primary" onClick={() => void finish()}>
            {t('done')}
          </button>
        </div>

        <div className="bar">
          <label className="field" style={{ maxWidth: 320 }}>
            {t('guide.tr.which')}
            <select className="select" value={open?.code ?? ''} onChange={(e) => void saving.current.then(() => load(e.target.value))}>
              <option value="">{t('guide.tr.choose')}</option>
              {(list ?? []).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.code})
                </option>
              ))}
            </select>
          </label>
          <button className="btn" onClick={() => setAdding((a) => !a)}>
            {t('guide.tr.new')}
          </button>
          {open ? (
            <button className="btn" disabled={!mineCount} title={t('guide.tr.saveFileHint')} onClick={() => void saveFile()}>
              {t('guide.tr.saveFile')}
            </button>
          ) : null}
        </div>
        {adding ? (
          <div className="newlang">
            <label className="field" style={{ flex: '0 1 260px' }}>
              {t('guide.tr.newCode')}
              <input className="input" value={newCode} maxLength={20} onChange={(e) => setNewCode(e.target.value)} />
            </label>
            <label className="field" style={{ flex: '1 1 260px' }}>
              {t('guide.tr.newName')}
              <input className="input" value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} />
            </label>
            <button className="btn primary" onClick={() => void create()}>
              {t('guide.tr.create')}
            </button>
          </div>
        ) : null}
        {list && !list.length && !adding ? <div className="note">{t('guide.tr.none')}</div> : null}
        {note ? (
          <div className={`note ${note.bad ? 'bad' : ''}`} role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ flex: '1 1 240px' }}>{note.text}</span>
            {note.send ? (
              <button className="btn" onClick={() => void call('guide2:lang:openSendPage')}>
                {t('guide.tr.sendPage')}
              </button>
            ) : null}
          </div>
        ) : null}

        {open && changes ? (
          <>
            <div className="hint">
              {t('guide.tr.rules')} {open.inUse ? t('guide.tr.inUse') : t('guide.tr.notInUse')} {t('guide.tr.kept')}
            </div>
            <div className="bar">
              <label className="field">
                {t('guide.tr.search')}
                <input
                  className="input"
                  type="search"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value)
                    setLimit(PAGE)
                  }}
                />
              </label>
              <div className="chips" role="tablist">
                {(['all', 'todo', 'mine'] as RowFilter[]).map((f) => (
                  <button
                    key={f}
                    role="tab"
                    aria-selected={show === f}
                    className={`btn ${show === f ? 'blue' : ''}`}
                    onClick={() => {
                      setShow(f)
                      setLimit(PAGE)
                    }}
                  >
                    {t(f === 'all' ? 'guide.tr.all' : f === 'todo' ? 'guide.tr.todo' : 'guide.tr.mine', { n: counts[f] })}
                  </button>
                ))}
              </div>
            </div>
            <div className="rows">
              {found.slice(0, limit).map((r) => (
                <RowView key={r.key} row={r} lang={open.code} name={open.name} rtl={rtl} problems={problems} onSave={save} />
              ))}
              {!found.length ? <div className="hint">{t('guide.tr.noRows')}</div> : null}
              {found.length > limit ? (
                <div>
                  <button className="btn" onClick={() => setLimit((n) => n + PAGE)}>
                    {t('guide.tr.more', { n: Math.min(PAGE, found.length - limit) })}
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>,
    document.body
  )
}

interface RowProps {
  row: Row
  lang: string
  name: string
  rtl: boolean
  problems: Record<string, TextProblem | 'missing'>
  onSave(key: string, modes: TextMode[], text: string | null): void
}

function RowView({ row, lang, name, rtl, problems, onSave }: RowProps) {
  const { t } = useUi()
  // English says the same in Pro and Simple: one box fills both.
  const boxes: { modes: TextMode[]; label: string | null }[] = row.oneText
    ? [{ modes: ['pro', 'simple'], label: null }]
    : [
        { modes: ['pro'], label: t('guide.tr.proText') },
        { modes: ['simple'], label: t('guide.tr.simpleText') }
      ]
  return (
    <div className="row" data-key={row.key}>
      <span className="key">{row.key}</span>
      {boxes.map((b) => {
        const mode = b.modes[0]
        const problem = b.modes.map((m) => problems[`${row.key}/${m}`]).find(Boolean)
        const mine = b.modes.some((m) => row.mine[m])
        return (
          <Box
            key={mode}
            label={b.label}
            english={row.en[mode]}
            value={row.tr[mode]}
            lang={lang}
            name={name}
            rtl={rtl}
            mine={mine}
            problem={problem ? (problem === 'holes' ? t('guide.tr.holes', { names: holesOf(row.key, mode).join(' ') }) : problem === 'long' ? t('guide.tr.long') : t('guide.tr.failed')) : null}
            onSave={(text) => onSave(row.key, b.modes, text)}
          />
        )
      })}
    </div>
  )
}

function Box(props: { label: string | null; english: string; value: string; lang: string; name: string; rtl: boolean; mine: boolean; problem: string | null; onSave(text: string | null): void }) {
  const { t } = useUi()
  const { english, value } = props
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const long = english.length > 70 || english.includes('\n')
  const shared = {
    value: text,
    lang: props.lang,
    dir: props.rtl ? ('rtl' as const) : ('ltr' as const),
    'aria-label': `${props.name}${props.label ? ', ' + props.label : ''}: ${english}`,
    'aria-invalid': !!props.problem,
    onBlur: () => text !== value && props.onSave(text)
  }
  return (
    <>
      {props.label ? <span className="which">{props.label}</span> : null}
      <div className="en" lang="en" dir="ltr">
        {english}
      </div>
      <div className="box">
        {long ? (
          <textarea className={`textarea ${value ? '' : 'todo'}`} rows={Math.min(12, Math.max(2, Math.ceil(english.length / 55)))} {...shared} onChange={(e) => setText(e.target.value)} />
        ) : (
          <input className={`input ${value ? '' : 'todo'}`} {...shared} onChange={(e) => setText(e.target.value)} />
        )}
        <div className="under" hidden={!props.problem && !props.mine}>
          {props.problem ? (
            <span className="bad" role="alert">
              {props.problem}
            </span>
          ) : props.mine ? (
            <>
              <span className="mine">{t('guide.tr.changed')}</span>
              <button className="linkbtn" style={{ padding: 0 }} onClick={() => props.onSave(null)}>
                {t('guide.tr.putBack')}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </>
  )
}
