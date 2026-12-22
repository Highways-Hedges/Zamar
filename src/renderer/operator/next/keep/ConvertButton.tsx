// "Convert to MP4" for one old video: beside a line of the check before the
// service, and in the list of old videos in Settings. The first press fetches
// the video tool when this computer does not have it yet.
import { useEffect, useState } from 'react'
import { sizeText, type ToolStatus } from '../../../../shared/later/record-logic'
import { targetKey, type ConvertProgress, type ConvertTarget } from '../../../../shared/next/keep-logic'
import type { WordKey } from '../../../../shared/words'
import { refuseIfLocked, useLock } from '../../safety/store'
import { useUi } from '../../ui'
import { keep } from './api'
import './keep.css'

interface Props {
  target: ConvertTarget
  /** The entry now points at an MP4 (the check runs again, the list reloads). */
  onDone(): void
}

const WHY: Record<string, WordKey> = {
  space: 'keep.convert.space',
  busy: 'keep.convert.busy',
  missing: 'keep.convert.missing',
  cancelled: 'keep.convert.stopped'
}

export function ConvertButton({ target, onDone }: Props) {
  const { t } = useUi()
  const lock = useLock()
  const key = targetKey(target)
  const [tool, setTool] = useState<ToolStatus | null>(null)
  const [askTool, setAskTool] = useState(false)
  const [running, setRunning] = useState<ConvertProgress | null>(null)
  const [mine, setMine] = useState(false)
  const [note, setNote] = useState<{ text: string; good?: boolean } | null>(null)

  useEffect(() => {
    void keep.convert.tool().then(setTool)
    void keep.convert.state().then(setRunning)
    const offs = [keep.convert.onTool(setTool), keep.convert.onProgress(setRunning)]
    return () => offs.forEach((o) => o())
  }, [])

  async function convert() {
    setNote(null)
    setMine(true)
    try {
      const r = await keep.convert.run(target)
      if (r.ok) {
        // The moving background belongs to the look, which is saved the usual way so every screen follows.
        if (target.kind === 'background') await window.zamar.settings.setTheme({ backgroundVideo: r.file } as Parameters<typeof window.zamar.settings.setTheme>[0])
        setNote({ text: t('keep.convert.done'), good: true })
        onDone()
      } else if (r.reason === 'noTool') setAskTool(true)
      else setNote({ text: WHY[r.reason] ? t(WHY[r.reason]) : t('keep.convert.failed', { detail: r.detail ?? '' }) })
    } finally {
      setMine(false)
    }
  }

  async function press() {
    if (refuseIfLocked(lock)) return
    if (!tool?.ready) return setAskTool(true)
    await convert()
  }

  async function getTool() {
    setNote(null)
    const s = await keep.convert.getTool()
    setTool(s)
    if (!s.ready) return setNote({ text: t('keep.convert.toolFailed') })
    setAskTool(false)
    await convert()
  }

  const working = running?.key === key || mine
  const pct = running?.progress != null ? Math.round(running.progress * 100) : null
  const fetching = tool?.progress != null
  return (
    <span className="keep-convert" data-keep-convert={key}>
      {working ? (
        <span className="line" role="status">
          <span>{pct === null ? t('keep.convert.starting') : t('keep.convert.working', { n: pct })}</span>
          <span className={`keep-bar ${pct === null ? 'wait' : ''}`}>
            <div style={{ width: `${pct ?? 0}%` }} />
          </span>
          <button className="btn" onClick={() => void keep.convert.cancel()}>
            {t('keep.convert.cancel')}
          </button>
        </span>
      ) : note?.good ? (
        <span className="good" role="status">
          ✓ {note.text}
        </span>
      ) : askTool && tool && !tool.ready ? (
        <>
          <span className="hint">{tool.available ? t('keep.convert.needTool', { size: sizeText(tool.size) }) : t('keep.convert.noBuild')}</span>
          {fetching ? (
            <span className="line" role="status">
              <span>{t('keep.convert.gettingTool', { n: Math.round((tool.progress ?? 0) * 100) })}</span>
              <span className="keep-bar">
                <div style={{ width: `${Math.round((tool.progress ?? 0) * 100)}%` }} />
              </span>
            </span>
          ) : tool.available ? (
            <button className="btn primary" onClick={() => void getTool()}>
              {t('keep.convert.getTool')}
            </button>
          ) : null}
        </>
      ) : (
        <button className="btn" disabled={!!running} onClick={() => void press()}>
          {t('keep.convert.button')}
        </button>
      )}
      {note && !note.good ? (
        <span className="bad" role="alert">
          {note.text}
        </span>
      ) : null}
    </span>
  )
}
