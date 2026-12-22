// "Add an old video": Zamar's usual Add button does not take .wmv, .avi and
// the like, because they would not play. This one converts the video to an
// MP4 on the way in and adds that. Under Pictures and in Settings.
import { useEffect, useState } from 'react'
import { sizeText, type ToolStatus } from '../../../../shared/later/record-logic'
import { ADD_KEY, type ConvertProgress } from '../../../../shared/next/keep-logic'
import { refuseIfLocked, useLock } from '../../safety/store'
import { useUi } from '../../ui'
import { keep } from './api'
import './keep.css'

export function AddOldVideo({ dashed }: { dashed?: boolean }) {
  const { t } = useUi()
  const lock = useLock()
  const [tool, setTool] = useState<ToolStatus | null>(null)
  const [askTool, setAskTool] = useState(false)
  const [running, setRunning] = useState<ConvertProgress | null>(null)
  const [notes, setNotes] = useState<{ text: string; bad?: boolean }[]>([])

  useEffect(() => {
    void keep.convert.tool().then(setTool)
    void keep.convert.state().then(setRunning)
    const offs = [keep.convert.onTool(setTool), keep.convert.onProgress(setRunning)]
    return () => offs.forEach((o) => o())
  }, [])

  async function add() {
    setNotes([])
    const r = await keep.convert.add()
    if (!r.ok) {
      if (r.reason === 'noTool') setAskTool(true)
      else if (r.reason === 'busy') setNotes([{ text: t('keep.convert.busy'), bad: true }])
      return
    }
    setNotes([
      ...(r.added ? [{ text: t('keep.convert.added', { n: r.added }) }] : []),
      ...r.failed.map((f) => ({
        text: f.reason === 'space' ? t('keep.convert.space') : f.reason === 'cancelled' ? t('keep.convert.stopped') : t('keep.convert.addFailed', { name: f.name, detail: f.detail ?? '' }),
        bad: true
      }))
    ])
  }

  async function press() {
    if (refuseIfLocked(lock)) return
    if (!tool?.ready) return setAskTool(true)
    await add()
  }

  async function getTool() {
    setNotes([])
    const s = await keep.convert.getTool()
    setTool(s)
    if (!s.ready) return setNotes([{ text: t('keep.convert.toolFailed'), bad: true }])
    setAskTool(false)
    await add()
  }

  const working = running?.key === ADD_KEY
  const pct = running?.progress != null ? Math.round(running.progress * 100) : null
  const toolPct = Math.round((tool?.progress ?? 0) * 100)
  return (
    <div className="keep-add" data-keep="add-video">
      {working ? (
        <div className="line" role="status">
          <span>{pct === null ? t('keep.convert.starting') : t('keep.convert.working', { n: pct })}</span>
          <span className={`keep-bar ${pct === null ? 'wait' : ''}`}>
            <div style={{ width: `${pct ?? 0}%` }} />
          </span>
          <button className="btn" onClick={() => void keep.convert.cancel()}>
            {t('keep.convert.cancel')}
          </button>
        </div>
      ) : (
        <button className={dashed ? 'dashed' : 'btn'} disabled={!!running} onClick={() => void press()}>
          {t('keep.convert.add')}
        </button>
      )}
      {askTool && tool && !tool.ready ? (
        <div className="keystep">
          <div style={{ fontSize: 13, lineHeight: 1.5 }}>{tool.available ? t('keep.convert.needTool', { size: sizeText(tool.size) }) : t('keep.convert.noBuild')}</div>
          {tool.progress != null ? (
            <div className="line" role="status">
              <span>{t('keep.convert.gettingTool', { n: toolPct })}</span>
              <span className="keep-bar">
                <div style={{ width: `${toolPct}%` }} />
              </span>
            </div>
          ) : tool.available ? (
            <div>
              <button className="btn primary" onClick={() => void getTool()}>
                {t('keep.convert.getTool')}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {notes.map((n, i) => (
        <div key={i} className={`note ${n.bad ? 'bad' : ''}`} role="status">
          {n.text}
        </div>
      ))}
    </div>
  )
}
